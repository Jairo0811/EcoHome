from datetime import timedelta

from django.conf import settings
from django.db.models import F, Sum
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.devices.models import Device, Telemetry
from apps.homes.permissions import accessible_homes
from apps.iot.presence import mark_stale_devices


def metric_total(queryset, metric: str, since) -> float:
    value = queryset.filter(metric=metric, recorded_at__gte=since).aggregate(total=Sum("value")).get("total")
    return float(value or 0)


@api_view(["GET"])
def summary(request):
    since = timezone.now() - timedelta(hours=24)
    homes = accessible_homes(request.user)
    home_id = request.query_params.get("home")
    if home_id and home_id.isdigit():
        homes = homes.filter(id=home_id)
    # Garantiza estados reales aunque el listener MQTT no esté en ejecución.
    mark_stale_devices(homes=homes)
    devices = Device.objects.select_related("room", "home").filter(home__in=homes)
    telemetry = Telemetry.objects.select_related("device", "device__home").filter(device__home__in=homes)
    recent_devices = devices.order_by(F("last_seen_at").desc(nulls_last=True), "name")[:5]
    return Response({
        "homes": homes.count(),
        "devices": {"total": devices.count(), "online": devices.filter(status=Device.Status.ONLINE).count(), "warning": devices.filter(status=Device.Status.WARNING).count(), "offline": devices.filter(status=Device.Status.OFFLINE).count()},
        "offlineAfterSeconds": settings.DEVICE_OFFLINE_AFTER_SECONDS,
        "consumption24h": {
            "energyKwh": metric_total(telemetry, Telemetry.Metric.ENERGY_KWH, since),
            "waterLiters": metric_total(telemetry, Telemetry.Metric.WATER_L, since),
            "gasM3": metric_total(telemetry, Telemetry.Metric.GAS_M3, since),
        },
        "recentDevices": [{"id": d.id, "name": d.name, "type": d.device_type, "status": d.status, "room": d.room.name if d.room else None, "lastSeenAt": d.last_seen_at} for d in recent_devices],
    })
