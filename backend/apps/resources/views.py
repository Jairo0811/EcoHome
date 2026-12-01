from rest_framework import status, viewsets
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.devices.models import Telemetry
from apps.homes.permissions import HomeScopedViewSetMixin, accessible_homes
from .models import ResourceLimit
from .serializers import ResourceLimitSerializer
from .services import RANGE_DAYS, consumption_history, consumption_summary


class ResourceLimitViewSet(HomeScopedViewSetMixin, viewsets.ModelViewSet):
    serializer_class = ResourceLimitSerializer
    manage_message = "No tienes permisos para modificar los límites de este hogar."

    def get_queryset(self):
        queryset = ResourceLimit.objects.select_related("home").filter(home__in=accessible_homes(self.request.user))
        home_id = self.request.query_params.get("home")
        return queryset.filter(home_id=home_id) if home_id and home_id.isdigit() else queryset


@api_view(["GET"])
def summary(request):
    range_name = request.query_params.get("range", "day")
    if range_name not in RANGE_DAYS:
        return Response({"detail": "range debe ser day, week o month."}, status=status.HTTP_400_BAD_REQUEST)
    home_id = request.query_params.get("home")
    if home_id is not None and not home_id.isdigit():
        return Response({"detail": "home debe ser un identificador numérico."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(consumption_summary(request.user, home_id, range_name))


@api_view(["GET"])
def history(request):
    metric = request.query_params.get("metric", Telemetry.Metric.ENERGY_KWH)
    if metric not in {Telemetry.Metric.ENERGY_KWH, Telemetry.Metric.WATER_L, Telemetry.Metric.GAS_M3}:
        return Response({"detail": "Métrica de recurso no válida."}, status=status.HTTP_400_BAD_REQUEST)
    home_id = request.query_params.get("home")
    if home_id is not None and not home_id.isdigit():
        return Response({"detail": "home debe ser un identificador numérico."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        days = int(request.query_params.get("days", "30"))
    except ValueError:
        return Response({"detail": "days debe ser un número entero."}, status=status.HTTP_400_BAD_REQUEST)
    return Response({"metric": metric, "days": min(max(days, 1), 90), "history": consumption_history(request.user, metric, home_id, days)})
