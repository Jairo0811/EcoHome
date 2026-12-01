"""Detección de dispositivos inactivos.

Un dispositivo pasa a ``OFFLINE`` cuando no envía mensajes durante
``DEVICE_OFFLINE_AFTER_SECONDS`` (300 s por defecto). Se genera una alerta
``DEVICE_OFFLINE`` que se resuelve automáticamente al recibir un nuevo mensaje.

El barrido se ejecuta periódicamente en ``run_mqtt_listener``, bajo demanda con
``python manage.py mark_stale_devices`` y al consultar el resumen del dashboard.
"""
from django.db.models import Q
from django.utils import timezone

from apps.devices.models import Device
from .services import offline_threshold


def _dedup_key(device_id: int) -> str:
    return f"device-offline:{device_id}"


def mark_stale_devices(homes=None, now=None) -> list[int]:
    from apps.automation.models import Alert
    from apps.automation.services import upsert_alert

    now = now or timezone.now()
    cutoff = now - offline_threshold()
    is_stale = Q(last_seen_at__lt=cutoff) | Q(last_seen_at__isnull=True)
    stale = Device.objects.select_related("home").exclude(status=Device.Status.OFFLINE).filter(is_stale)
    if homes is not None:
        stale = stale.filter(home__in=homes)
    marked = []
    for device in stale:
        updated = Device.objects.filter(pk=device.pk).exclude(status=Device.Status.OFFLINE).filter(is_stale).update(status=Device.Status.OFFLINE, updated_at=now)
        if not updated:
            continue
        marked.append(device.id)
        upsert_alert(
            home=device.home,
            device=device,
            alert_type=Alert.AlertType.DEVICE_OFFLINE,
            severity=Alert.Severity.WARNING,
            title=f"{device.name} sin conexión",
            message=(
                f"Sin mensajes desde {timezone.localtime(device.last_seen_at):%d/%m/%Y %H:%M}."
                if device.last_seen_at else "El dispositivo nunca ha enviado mensajes."
            ),
            dedup_key=_dedup_key(device.id),
        )
    return marked


def resolve_offline_alert(device) -> None:
    from apps.automation.models import Alert

    Alert.objects.filter(
        home_id=device.home_id, dedup_key=_dedup_key(device.id), status__in=[Alert.Status.OPEN, Alert.Status.ACKNOWLEDGED]
    ).update(status=Alert.Status.RESOLVED, resolved_at=timezone.now(), updated_at=timezone.now())
