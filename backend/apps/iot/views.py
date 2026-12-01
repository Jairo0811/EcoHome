from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.devices.models import Device
from apps.devices.validation import TelemetryValidationError
from apps.homes.permissions import accessible_homes
from .services import (
    CommandError,
    command_topic,
    ingest_message,
    mqtt_configuration,
    publish_command,
    telemetry_topic,
    validate_command,
)


@api_view(["GET"])
def configuration(request):
    return Response(mqtt_configuration())


@api_view(["GET"])
def topics(request):
    devices = Device.objects.filter(home__in=accessible_homes(request.user)).select_related("home")
    return Response([
        {"deviceId": d.id, "externalId": d.external_id, "telemetryTopic": telemetry_topic(d), "commandTopic": command_topic(d)}
        for d in devices
    ])


def _device_for(request, **lookup):
    return Device.objects.select_related("home").filter(home__in=accessible_homes(request.user), **lookup).first()


@api_view(["POST"])
def ingest(request, external_id: str):
    device = _device_for(request, external_id=external_id)
    if not device:
        return Response({"detail": "Dispositivo no encontrado."}, status=status.HTTP_404_NOT_FOUND)
    if not device.home.user_can_manage(request.user):
        return Response({"detail": "No tienes permisos para este dispositivo."}, status=status.HTTP_403_FORBIDDEN)
    try:
        result = ingest_message(external_id, request.data, home_id=device.home_id)
    except TelemetryValidationError as exc:
        return Response({"detail": "Lectura inválida.", "errors": exc.errors}, status=status.HTTP_400_BAD_REQUEST)
    return Response(
        {"deviceId": result.device_id, "telemetryId": result.telemetry_id, "status": result.status, "duplicate": result.duplicate},
        status=status.HTTP_202_ACCEPTED,
    )


@api_view(["POST"])
def command(request, device_id: int):
    device = _device_for(request, id=device_id)
    if not device:
        return Response({"detail": "Dispositivo no encontrado."}, status=status.HTTP_404_NOT_FOUND)
    if not device.home.user_can_manage(request.user):
        return Response({"detail": "No tienes permisos para controlar este dispositivo."}, status=status.HTTP_403_FORBIDDEN)
    try:
        payload = validate_command(request.data)
    except TelemetryValidationError as exc:
        return Response({"detail": "Comando inválido.", "errors": exc.errors}, status=status.HTTP_400_BAD_REQUEST)
    try:
        publish_command(device, payload)
    except CommandError as exc:
        return Response({"detail": f"No se pudo enviar el comando: {exc}"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"status": "published", "topic": command_topic(device)}, status=status.HTTP_202_ACCEPTED)
