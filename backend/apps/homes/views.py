from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .models import HomeMembership, Room
from .permissions import HomeScopedViewSetMixin, accessible_homes, ensure_can_manage
from .serializers import HomeSerializer, MembershipSerializer, RoomSerializer

__all__ = ["accessible_homes", "HomeViewSet", "RoomViewSet"]


class HomeViewSet(viewsets.ModelViewSet):
    serializer_class = HomeSerializer

    def get_queryset(self):
        return accessible_homes(self.request.user).select_related("owner").prefetch_related("rooms", "memberships__user")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    def perform_update(self, serializer):
        ensure_can_manage(self.request.user, serializer.instance, "Solo propietarios o administradores pueden modificar el hogar.")
        serializer.save()

    def perform_destroy(self, instance):
        if not (self.request.user.is_staff or instance.owner_id == self.request.user.id):
            raise PermissionDenied("Solo el propietario puede eliminar el hogar.")
        instance.delete()

    @action(detail=True, methods=["get", "post"], url_path="members")
    def members(self, request, pk=None):
        home = self.get_object()
        if request.method == "GET":
            return Response(MembershipSerializer(home.memberships.select_related("user"), many=True).data)
        ensure_can_manage(request.user, home, "No tienes permisos para administrar miembros.")
        serializer = MembershipSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        if user.id == home.owner_id:
            return Response({"detail": "El propietario ya tiene acceso total."}, status=status.HTTP_400_BAD_REQUEST)
        membership, created = HomeMembership.objects.update_or_create(home=home, user=user, defaults={"role": serializer.validated_data["role"]})
        return Response(MembershipSerializer(membership).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=["delete"], url_path=r"members/(?P<user_id>\d+)")
    def remove_member(self, request, pk=None, user_id=None):
        home = self.get_object()
        ensure_can_manage(request.user, home, "No tienes permisos para administrar miembros.")
        deleted, _ = home.memberships.filter(user_id=user_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT if deleted else status.HTTP_404_NOT_FOUND)


class RoomViewSet(HomeScopedViewSetMixin, viewsets.ModelViewSet):
    serializer_class = RoomSerializer
    manage_message = "No tienes permisos para modificar habitaciones en este hogar."

    def get_queryset(self):
        queryset = Room.objects.select_related("home").filter(home__in=accessible_homes(self.request.user))
        home_id = self.request.query_params.get("home")
        return queryset.filter(home_id=home_id) if home_id and home_id.isdigit() else queryset
