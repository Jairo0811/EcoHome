"""Validación compartida de lecturas de telemetría (HTTP, MQTT y simulador).

Semántica de consumo
--------------------
Las métricas de recursos (``ENERGY_KWH``, ``WATER_L``, ``GAS_M3``) se
interpretan como **incrementos**: cada lectura representa el consumo desde
la lectura anterior del mismo dispositivo, no el valor acumulado del
contador. Por eso los totales se obtienen sumando lecturas y los valores
negativos se rechazan. ``TEMPERATURE_C`` y ``HUMIDITY_PCT`` son medidas
instantáneas y no se suman en los resúmenes de consumo.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation

from django.utils import timezone
from django.utils.dateparse import parse_datetime

from .models import Telemetry

M = Telemetry.Metric

CANONICAL_UNITS = {M.ENERGY_KWH: "kWh", M.WATER_L: "L", M.GAS_M3: "m³", M.TEMPERATURE_C: "°C", M.HUMIDITY_PCT: "%"}
UNIT_ALIASES = {
    M.ENERGY_KWH: {"kwh"},
    M.WATER_L: {"l", "litro", "litros"},
    M.GAS_M3: {"m³", "m3"},
    M.TEMPERATURE_C: {"°c", "c", "ºc"},
    M.HUMIDITY_PCT: {"%", "pct"},
}
# Rangos plausibles por lectura individual. Las métricas de recursos son incrementos.
VALUE_RANGES = {
    M.ENERGY_KWH: (Decimal("0"), Decimal("1000")),
    M.WATER_L: (Decimal("0"), Decimal("100000")),
    M.GAS_M3: (Decimal("0"), Decimal("1000")),
    M.TEMPERATURE_C: (Decimal("-50"), Decimal("100")),
    M.HUMIDITY_PCT: (Decimal("0"), Decimal("100")),
}
RESOURCE_METRICS = (M.ENERGY_KWH, M.WATER_L, M.GAS_M3)
MAX_FUTURE_SKEW = timedelta(minutes=5)
MAX_PAST_AGE = timedelta(days=90)


class TelemetryValidationError(ValueError):
    def __init__(self, errors: dict[str, str]):
        super().__init__("; ".join(f"{k}: {v}" for k, v in errors.items()))
        self.errors = errors


@dataclass(frozen=True)
class Reading:
    metric: str
    value: Decimal
    unit: str
    recorded_at: datetime


def normalize_unit(metric: str, unit) -> str:
    canonical = CANONICAL_UNITS[metric]
    if unit in (None, ""):
        return canonical
    if not isinstance(unit, str):
        raise TelemetryValidationError({"unit": "La unidad debe ser texto."})
    cleaned = unit.strip()
    if cleaned == canonical or cleaned.lower() in UNIT_ALIASES[metric]:
        return canonical
    raise TelemetryValidationError({"unit": f"Unidad «{cleaned}» incompatible con {metric}; se esperaba {canonical}."})


def parse_value(metric: str, raw) -> Decimal:
    if isinstance(raw, bool) or raw is None or raw == "":
        raise TelemetryValidationError({"value": "Se requiere un valor numérico."})
    try:
        value = Decimal(str(raw))
    except (InvalidOperation, ValueError):
        raise TelemetryValidationError({"value": "El valor debe ser numérico."}) from None
    if not value.is_finite():
        raise TelemetryValidationError({"value": "El valor debe ser un número finito."})
    low, high = VALUE_RANGES[metric]
    if value < low or value > high:
        raise TelemetryValidationError({"value": f"Valor fuera de rango para {metric} ({low} a {high})."})
    return value.quantize(Decimal("0.001"))


def parse_recorded_at(raw, now=None) -> datetime:
    now = now or timezone.now()
    if raw in (None, ""):
        return now
    if isinstance(raw, datetime):
        moment = raw
    elif isinstance(raw, str):
        moment = parse_datetime(raw.strip())
        if moment is None:
            raise TelemetryValidationError({"recorded_at": "Fecha inválida; usa ISO 8601 (ej. 2026-11-24T10:00:00Z)."})
    else:
        raise TelemetryValidationError({"recorded_at": "Fecha inválida; usa ISO 8601."})
    if timezone.is_naive(moment):
        moment = timezone.make_aware(moment, timezone.get_default_timezone())
    if moment > now + MAX_FUTURE_SKEW:
        raise TelemetryValidationError({"recorded_at": "La fecha de la lectura está en el futuro."})
    if moment < now - MAX_PAST_AGE:
        raise TelemetryValidationError({"recorded_at": "La lectura es demasiado antigua (máximo 90 días)."})
    return moment


def validate_reading(metric, value, unit=None, recorded_at=None, now=None) -> Reading:
    if metric not in M.values:
        raise TelemetryValidationError({"metric": f"Métrica no soportada. Valores válidos: {', '.join(M.values)}."})
    return Reading(metric, parse_value(metric, value), normalize_unit(metric, unit), parse_recorded_at(recorded_at, now))


def is_duplicate(device, reading: Reading) -> bool:
    """Una lectura idéntica (dispositivo, métrica, instante y valor) ya registrada."""
    return Telemetry.objects.filter(device=device, metric=reading.metric, recorded_at=reading.recorded_at, value=reading.value).exists()
