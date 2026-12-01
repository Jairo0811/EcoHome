"""Reglas de autorización por hogar reutilizadas por todas las apps.

Matriz de roles efectiva (EcoHome v1.2):

=========  ==========  =========  ===============================
Rol        Consultar   Operar     Administrar configuración
=========  ==========  =========  ===============================
OWNER      sí          sí         sí (y eliminar el hogar)
ADMIN      sí          sí         sí
MEMBER     sí          sí         no
VIEWER     sí          no         no
=========  ==========  =========  ===============================

* **Operar**: reconocer/resolver alertas y regenerar recomendaciones.
* **Administrar**: hogares, habitaciones, dispositivos, límites, reglas,
  miembros, modo de seguridad, comandos, simulador e ingesta HTTP.
"""
from django.db.models import Q
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from .models import Home


def accessible_homes(user):
    queryset = Home.objects.all()
    if not user or not user.is_authenticated:
        return queryset.none()
    if user.is_staff:
        return queryset
    return queryset.filter(Q(owner=user) | Q(memberships__user=user)).distinct()


def ensure_can_manage(user, home, message="No tienes permisos para modificar este hogar."):
    if not home.user_can_manage(user):
        raise PermissionDenied(message)


def ensure_can_operate(user, home, message="Tu rol en este hogar es de solo lectura."):
    if not home.user_can_operate(user):
        raise PermissionDenied(message)


class HomeScopedSerializerMixin:
    """Limita las relaciones escribibles a objetos de hogares accesibles.

    Un identificador de un hogar ajeno se comporta como inexistente (400),
    sin revelar si el objeto existe. ``immutable_home`` impide trasladar el
    objeto a otro hogar después de crearlo.
    """

    immutable_home = False

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        user = getattr(request, "user", None)
        homes = accessible_homes(user)
        home_field = fields.get("home")
        if home_field is not None and not home_field.read_only:
            home_field.queryset = homes
        for name in getattr(self, "home_scoped_relations", {}):
            field = fields.get(name)
            if field is not None and not field.read_only:
                lookup = self.home_scoped_relations[name]
                field.queryset = field.queryset.filter(**{f"{lookup}__in": homes})
        return fields

    def validate_home(self, home):
        if self.immutable_home and self.instance is not None and home.pk != self.instance.home_id:
            raise serializers.ValidationError("No es posible trasladar este elemento a otro hogar.")
        return home


class HomeScopedViewSetMixin:
    """Verifica permisos de gestión sobre el hogar original y el de destino."""

    manage_message = "No tienes permisos para modificar elementos de este hogar."

    def get_home_of(self, obj):
        return obj.home

    def ensure_manage(self, home):
        ensure_can_manage(self.request.user, home, self.manage_message)

    def perform_create(self, serializer):
        self.ensure_manage(serializer.validated_data["home"])
        serializer.save()

    def perform_update(self, serializer):
        self.ensure_manage(self.get_home_of(serializer.instance))
        target = serializer.validated_data.get("home")
        if target is not None and target.pk != serializer.instance.home_id:
            self.ensure_manage(target)
        serializer.save()

    def perform_destroy(self, instance):
        self.ensure_manage(self.get_home_of(instance))
        instance.delete()
