from rest_framework import status, viewsets
from rest_framework.response import Response

from apps.homes.permissions import HomeScopedViewSetMixin, accessible_homes, ensure_can_manage
from apps.iot.services import ingest_message
from .models import Device, Telemetry
from .serializers import DeviceSerializer, TelemetrySerializer


class DeviceViewSet(HomeScopedViewSetMixin, viewsets.ModelViewSet):
    serializer_class = DeviceSerializer
    manage_message = "No tienes permisos para modificar dispositivos en este hogar."

    def get_queryset(self):
        queryset = Device.objects.select_related("home", "room").filter(home__in=accessible_homes(self.request.user))
        home_id = self.request.query_params.get("home")
        return queryset.filter(home_id=home_id) if home_id and home_id.isdigit() else queryset


class TelemetryViewSet(viewsets.ModelViewSet):
    """Consulta de telemetría y registro manual a través de la misma tubería de ingesta."""

    serializer_class = TelemetrySerializer
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return Telemetry.objects.select_related("device", "device__home").filter(device__home__in=accessible_homes(self.request.user))

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        device = serializer.validated_data["device"]
        ensure_can_manage(request.user, device.home, "No tienes permisos para registrar telemetría en este hogar.")
        data = serializer.validated_data
        result = ingest_message(device.external_id, {
            "metric": data["metric"], "value": str(data["value"]), "unit": data["unit"], "recorded_at": data["recorded_at"],
        }, home_id=device.home_id)
        if result.telemetry_id is None:
            return Response({"detail": "Lectura duplicada; no se registró de nuevo.", "duplicate": True}, status=status.HTTP_200_OK)
        return Response(self.get_serializer(Telemetry.objects.get(pk=result.telemetry_id)).data, status=status.HTTP_201_CREATED)
