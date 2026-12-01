import re

from rest_framework import serializers

from apps.homes.permissions import HomeScopedSerializerMixin
from .models import Device, Telemetry
from .validation import TelemetryValidationError, validate_reading

EXTERNAL_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$")


class DeviceSerializer(HomeScopedSerializerMixin, serializers.ModelSerializer):
    home_scoped_relations = {"room": "home"}
    room_name = serializers.CharField(source="room.name", read_only=True)
    home_name = serializers.CharField(source="home.name", read_only=True)

    class Meta:
        model = Device
        fields = ["id", "home", "home_name", "room", "room_name", "external_id", "name", "device_type", "status", "last_seen_at", "created_at", "updated_at"]
        # El estado lo determinan la telemetría y la detección de inactividad.
        read_only_fields = ["id", "status", "last_seen_at", "created_at", "updated_at"]

    def validate_external_id(self, value):
        value = value.strip()
        if not EXTERNAL_ID_PATTERN.match(value):
            raise serializers.ValidationError("Usa solo letras, números, guiones, puntos o guiones bajos (se usa en el tópico MQTT).")
        return value

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("El nombre del dispositivo es obligatorio.")
        return value

    def validate(self, attrs):
        home = attrs.get("home") or getattr(self.instance, "home", None)
        if "room" in attrs:
            room = attrs["room"]
            if room and home and room.home_id != home.id:
                raise serializers.ValidationError({"room": "La habitación debe pertenecer al mismo hogar del dispositivo."})
        elif self.instance is not None and self.instance.room_id and home and self.instance.room.home_id != home.id:
            # Al trasladar el dispositivo, su habitación anterior deja de ser válida.
            attrs["room"] = None
        return attrs


class TelemetrySerializer(HomeScopedSerializerMixin, serializers.ModelSerializer):
    home_scoped_relations = {"device": "home"}
    unit = serializers.CharField(required=False, allow_blank=True, max_length=16)
    recorded_at = serializers.DateTimeField(required=False)

    class Meta:
        model = Telemetry
        fields = ["id", "device", "metric", "value", "unit", "recorded_at"]
        read_only_fields = ["id"]

    def validate(self, attrs):
        try:
            reading = validate_reading(attrs["metric"], attrs["value"], attrs.get("unit"), attrs.get("recorded_at"))
        except TelemetryValidationError as exc:
            raise serializers.ValidationError(exc.errors) from None
        attrs.update(value=reading.value, unit=reading.unit, recorded_at=reading.recorded_at)
        return attrs
