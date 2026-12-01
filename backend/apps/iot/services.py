import json
import logging
import os
import ssl
from dataclasses import dataclass
from datetime import timedelta

import paho.mqtt.client as mqtt
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.devices.models import Device, Telemetry
from apps.devices.validation import TelemetryValidationError, is_duplicate, validate_reading

logger = logging.getLogger(__name__)

TOPIC_PREFIX = "ecohome"
MAX_COMMAND_BYTES = 2048


class DeviceNotFound(LookupError):
    pass


class TopicMismatch(ValueError):
    """El hogar indicado en el tópico MQTT no corresponde al dispositivo."""


class CommandError(RuntimeError):
    """El broker MQTT no confirmó la publicación del comando."""


@dataclass(frozen=True)
class IngestResult:
    device_id: int
    telemetry_id: int | None
    status: str
    duplicate: bool = False


def telemetry_topic(device: Device) -> str:
    return f"{TOPIC_PREFIX}/{device.home_id}/devices/{device.external_id}"


def command_topic(device: Device) -> str:
    return f"{TOPIC_PREFIX}/{device.home_id}/devices/{device.external_id}/commands"


def parse_telemetry_topic(topic: str) -> tuple[str, str]:
    """Devuelve ``(home_id, external_id)`` de ``ecohome/<home>/devices/<external_id>``."""
    parts = topic.split("/")
    if len(parts) != 4 or parts[0] != TOPIC_PREFIX or parts[2] != "devices" or not parts[1].isdigit() or not parts[3]:
        raise TopicMismatch(f"Tópico no reconocido: {topic}")
    return parts[1], parts[3]


def mqtt_configuration() -> dict:
    return {"host": os.getenv("MQTT_HOST", "localhost"), "port": int(os.getenv("MQTT_PORT", "1883")), "tls": os.getenv("MQTT_TLS", "false").lower() == "true", "username": os.getenv("MQTT_USERNAME", "")}


def build_client(client_id: str = "ecohome-api") -> mqtt.Client:
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id)
    username = os.getenv("MQTT_USERNAME")
    password = os.getenv("MQTT_PASSWORD")
    if username:
        client.username_pw_set(username, password)
    if os.getenv("MQTT_TLS", "false").lower() == "true":
        client.tls_set(cert_reqs=ssl.CERT_REQUIRED)
    return client


def parse_payload(raw: str | bytes) -> dict:
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8")
    value = json.loads(raw)
    if not isinstance(value, dict):
        raise TelemetryValidationError({"payload": "El payload MQTT debe ser un objeto JSON."})
    return value


def ingest_message(external_id: str, payload: dict, *, home_id: str | int | None = None, now=None) -> IngestResult:
    """Valida y registra un mensaje de dispositivo (latido y/o lectura).

    * Un mensaje sin ``metric`` ni ``value`` es un latido: solo actualiza estado.
    * Si se indica ``home_id`` (tópico MQTT) debe coincidir con el hogar del dispositivo.
    * Las lecturas repetidas (mismo dispositivo, métrica, instante y valor) se ignoran.
    """
    now = now or timezone.now()
    if not isinstance(payload, dict):
        raise TelemetryValidationError({"payload": "El payload debe ser un objeto JSON."})
    device = Device.objects.select_related("home").filter(external_id=external_id).first()
    if device is None:
        raise DeviceNotFound(external_id)
    if home_id is not None and str(device.home_id) != str(home_id):
        raise TopicMismatch(f"El dispositivo {external_id} no pertenece al hogar {home_id}.")

    reading = None
    if payload.get("metric") is not None or payload.get("value") is not None:
        reading = validate_reading(payload.get("metric"), payload.get("value"), payload.get("unit"), payload.get("recorded_at"), now)

    status = payload.get("status", Device.Status.ONLINE)
    if status not in Device.Status.values:
        status = Device.Status.WARNING

    telemetry = None
    duplicate = False
    with transaction.atomic():
        was_offline = device.status == Device.Status.OFFLINE
        device.status = status
        device.last_seen_at = now
        device.save(update_fields=["status", "last_seen_at", "updated_at"])
        if reading is not None:
            duplicate = is_duplicate(device, reading)
            if not duplicate:
                telemetry = Telemetry.objects.create(device=device, metric=reading.metric, value=reading.value, unit=reading.unit, recorded_at=reading.recorded_at)

    if was_offline and status != Device.Status.OFFLINE:
        from apps.iot.presence import resolve_offline_alert
        resolve_offline_alert(device)
    if telemetry is not None:
        try:
            from apps.automation.services import evaluate_home
            evaluate_home(device.home)
        except Exception:
            logger.exception("No se pudieron evaluar alertas/automatizaciones para el hogar %s", device.home_id)
    return IngestResult(device.id, telemetry.id if telemetry else None, device.status, duplicate)


def validate_command(payload) -> dict:
    if not isinstance(payload, dict):
        raise TelemetryValidationError({"command": "El comando debe ser un objeto JSON."})
    action = payload.get("action")
    if not isinstance(action, str) or not action.strip() or len(action) > 64:
        raise TelemetryValidationError({"action": "Se requiere un campo action de texto (máximo 64 caracteres)."})
    if len(json.dumps(payload)) > MAX_COMMAND_BYTES:
        raise TelemetryValidationError({"command": f"El comando supera {MAX_COMMAND_BYTES} bytes."})
    return payload


def publish_command(device: Device, payload: dict, timeout: float = 5.0) -> None:
    """Publica un comando con QoS 1 y espera la confirmación del broker."""
    config = mqtt_configuration()
    client = build_client(f"ecohome-command-{device.id}-{int(timezone.now().timestamp() * 1000)}")
    try:
        client.connect(config["host"], config["port"], keepalive=20)
    except OSError as exc:
        raise CommandError(f"No se pudo conectar al broker MQTT: {exc}") from exc
    client.loop_start()
    try:
        info = client.publish(command_topic(device), json.dumps(payload), qos=1)
        info.wait_for_publish(timeout=timeout)
        if not info.is_published():
            raise CommandError("El broker MQTT no confirmó el comando a tiempo.")
    except (RuntimeError, ValueError) as exc:
        if isinstance(exc, CommandError):
            raise
        raise CommandError(str(exc)) from exc
    finally:
        client.disconnect()
        client.loop_stop()


def offline_threshold() -> timedelta:
    return timedelta(seconds=getattr(settings, "DEVICE_OFFLINE_AFTER_SECONDS", 300))
