from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.homes.permissions import HomeScopedViewSetMixin, accessible_homes, ensure_can_operate
from .models import Alert, AutomationRule
from .serializers import AlertSerializer, AutomationExecutionSerializer, AutomationRuleSerializer
from .services import execute_rule


class AlertViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AlertSerializer

    def get_queryset(self):
        queryset = Alert.objects.select_related("home", "device").filter(home__in=accessible_homes(self.request.user))
        home_id = self.request.query_params.get("home")
        if home_id and home_id.isdigit():
            queryset = queryset.filter(home_id=home_id)
        status_filter = self.request.query_params.get("status")
        return queryset.filter(status=status_filter) if status_filter in Alert.Status.values else queryset

    @action(detail=True, methods=["post"])
    def acknowledge(self, request, pk=None):
        alert = self.get_object()
        ensure_can_operate(request.user, alert.home, "Tu rol solo permite consultar alertas.")
        alert.status = Alert.Status.ACKNOWLEDGED
        alert.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(alert).data)

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        alert = self.get_object()
        ensure_can_operate(request.user, alert.home, "Tu rol solo permite consultar alertas.")
        alert.status = Alert.Status.RESOLVED
        alert.resolved_at = timezone.now()
        alert.save(update_fields=["status", "resolved_at", "updated_at"])
        return Response(self.get_serializer(alert).data)


class AutomationRuleViewSet(HomeScopedViewSetMixin, viewsets.ModelViewSet):
    serializer_class = AutomationRuleSerializer
    manage_message = "No tienes permisos para modificar automatizaciones en este hogar."

    def get_queryset(self):
        queryset = AutomationRule.objects.select_related("home").prefetch_related("executions").filter(home__in=accessible_homes(self.request.user))
        home_id = self.request.query_params.get("home")
        return queryset.filter(home_id=home_id) if home_id and home_id.isdigit() else queryset

    @action(detail=True, methods=["post"])
    def execute(self, request, pk=None):
        rule = self.get_object()
        self.ensure_manage(rule.home)
        execution = execute_rule(rule, force=True)
        if not execution:
            return Response({"status": "not_executed", "detail": "La regla está deshabilitada."}, status=status.HTTP_409_CONFLICT)
        return Response(AutomationExecutionSerializer(execution).data, status=status.HTTP_202_ACCEPTED)
