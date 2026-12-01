import csv
from datetime import timedelta

from django.http import HttpResponse
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.devices.models import Telemetry
from .services import dashboard_report, scoped_homes

CSV_MAX_ROWS = 5000


def _home_param(request):
    home_id = request.query_params.get("home")
    return home_id if home_id and home_id.isdigit() else None


def _csv_safe(value):
    """Evita inyección de fórmulas al abrir el CSV en hojas de cálculo."""
    text = str(value)
    return f"'{text}" if text[:1] in {"=", "+", "-", "@", "\t", "\r"} else text


@api_view(["GET"])
def overview(request):
    try:
        days = int(request.query_params.get("days", "30"))
    except ValueError:
        days = 30
    return Response(dashboard_report(request.user, days, _home_param(request)))


@api_view(["GET"])
def consumption_csv(request):
    try:
        days = min(max(int(request.query_params.get("days", "90")), 1), 90)
    except ValueError:
        days = 90
    homes = scoped_homes(request.user, _home_param(request))
    since = timezone.now() - timedelta(days=days)
    rows = (
        Telemetry.objects.select_related("device", "device__home")
        .filter(device__home__in=homes, recorded_at__gte=since)
        .order_by("-recorded_at")[:CSV_MAX_ROWS]
    )
    stamp = timezone.localdate().isoformat()
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="ecohome-consumo-{stamp}.csv"'
    response.write("\ufeff")  # BOM para que Excel reconozca UTF-8 (tildes, m³).
    writer = csv.writer(response)
    writer.writerow(["home", "device", "metric", "value", "unit", "recorded_at"])
    for row in rows:
        writer.writerow([_csv_safe(row.device.home.name), _csv_safe(row.device.name), row.metric, row.value, row.unit, row.recorded_at.isoformat()])
    return response
