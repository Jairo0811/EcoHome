from rest_framework import serializers

from apps.homes.permissions import HomeScopedSerializerMixin
from .models import ResourceLimit
from .services import RESOURCE_METRICS


class ResourceLimitSerializer(HomeScopedSerializerMixin, serializers.ModelSerializer):
    immutable_home = True

    class Meta:
        model = ResourceLimit
        fields = ["id", "home", "metric", "daily_limit", "warning_percent", "active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_metric(self, value):
        if value not in RESOURCE_METRICS:
            raise serializers.ValidationError("Solo se admiten límites de energía, agua o gas.")
        return value

    def validate_daily_limit(self, value):
        if value <= 0:
            raise serializers.ValidationError("El límite diario debe ser mayor que cero.")
        return value
