from decimal import Decimal, InvalidOperation

from rest_framework import serializers

from apps.devices.models import Device, Telemetry
from apps.homes.permissions import HomeScopedSerializerMixin
from .models import Alert, AutomationExecution, AutomationRule


class AlertSerializer(serializers.ModelSerializer):
    device_name = serializers.CharField(source="device.name", read_only=True)

    class Meta:
        model = Alert
        fields = ["id", "home", "device", "device_name", "alert_type", "severity", "status", "title", "message", "created_at", "updated_at", "resolved_at"]
        read_only_fields = fields


class AutomationExecutionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AutomationExecution
        fields = ["id", "rule", "status", "detail", "payload", "executed_at"]
        read_only_fields = fields


class AutomationRuleSerializer(HomeScopedSerializerMixin, serializers.ModelSerializer):
    immutable_home = True
    recent_executions = serializers.SerializerMethodField()

    class Meta:
        model = AutomationRule
        fields = ["id", "home", "name", "enabled", "trigger_type", "trigger_config", "action_type", "action_config", "last_triggered_at", "created_at", "updated_at", "recent_executions"]
        read_only_fields = ["id", "last_triggered_at", "created_at", "updated_at", "recent_executions"]

    def get_recent_executions(self, obj):
        executions = sorted(obj.executions.all(), key=lambda item: item.executed_at, reverse=True)[:5]
        return AutomationExecutionSerializer(executions, many=True).data

    def validate(self, attrs):
        home = attrs.get("home", getattr(self.instance, "home", None))
        trigger_type = attrs.get("trigger_type", getattr(self.instance, "trigger_type", None))
        trigger = attrs.get("trigger_config", getattr(self.instance, "trigger_config", {}))
        action_type = attrs.get("action_type", getattr(self.instance, "action_type", None))
        action = attrs.get("action_config", getattr(self.instance, "action_config", {}))
        if not isinstance(trigger, dict):
            raise serializers.ValidationError({"trigger_config": "Debe ser un objeto JSON."})
        if not isinstance(action, dict):
            raise serializers.ValidationError({"action_config": "Debe ser un objeto JSON."})

        def device_in_home(device_id) -> bool:
            return isinstance(device_id, int) and not isinstance(device_id, bool) and home is not None and Device.objects.filter(id=device_id, home=home).exists()

        if trigger_type == AutomationRule.TriggerType.RESOURCE_THRESHOLD:
            if trigger.get("metric") not in {Telemetry.Metric.ENERGY_KWH, Telemetry.Metric.WATER_L, Telemetry.Metric.GAS_M3} or "threshold" not in trigger:
                raise serializers.ValidationError({"trigger_config": "Se requieren metric de recurso y threshold."})
            try:
                threshold = Decimal(str(trigger["threshold"]))
            except (InvalidOperation, ValueError):
                threshold = None
            if isinstance(trigger["threshold"], bool) or threshold is None or not threshold.is_finite() or threshold < 0:
                raise serializers.ValidationError({"trigger_config": "threshold debe ser un número mayor o igual que cero."})
            if trigger.get("operator", "gte") not in {"gte", "lte"}:
                raise serializers.ValidationError({"trigger_config": "operator debe ser gte o lte."})
        elif trigger_type == AutomationRule.TriggerType.DEVICE_STATUS:
            if trigger.get("status") not in Device.Status.values or not device_in_home(trigger.get("deviceId")):
                raise serializers.ValidationError({"trigger_config": "Se requieren un deviceId del mismo hogar y un status válido."})
        cooldown = trigger.get("cooldownMinutes", 5)
        if isinstance(cooldown, bool) or not isinstance(cooldown, int) or not 0 <= cooldown <= 10080:
            raise serializers.ValidationError({"trigger_config": "cooldownMinutes debe ser un entero entre 0 y 10080."})

        if action_type == AutomationRule.ActionType.DEVICE_COMMAND:
            command = action.get("command")
            if not device_in_home(action.get("deviceId")) or not isinstance(command, dict) or not isinstance(command.get("action"), str):
                raise serializers.ValidationError({"action_config": "Se requieren un deviceId del mismo hogar y un command con action."})
        elif action_type == AutomationRule.ActionType.CREATE_ALERT:
            if action.get("severity", Alert.Severity.INFO) not in Alert.Severity.values:
                raise serializers.ValidationError({"action_config": "severity debe ser INFO, WARNING o CRITICAL."})
        return attrs
