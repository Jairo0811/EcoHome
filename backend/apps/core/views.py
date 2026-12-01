import os
from pathlib import Path

from django.db import connection
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

# VERSION en la raíz del repositorio; en la imagen Docker se usa la variable APP_VERSION.
_VERSION_FILE = Path(__file__).resolve().parents[3] / "VERSION"
APP_VERSION = _VERSION_FILE.read_text().strip() if _VERSION_FILE.exists() else "1.2.0"


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response(
        {
            "status": "ok",
            "service": "EcoHome API",
            "version": os.getenv("APP_VERSION", APP_VERSION),
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def readiness(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return Response({"status": "ready", "database": "ok"})
    except Exception:
        return Response(
            {"status": "not_ready", "database": "unavailable"},
            status=503,
        )
