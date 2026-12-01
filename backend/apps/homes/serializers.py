from zoneinfo import available_timezones

from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import Home, HomeMembership, Room
from .permissions import HomeScopedSerializerMixin

User = get_user_model()


class RoomSerializer(HomeScopedSerializerMixin, serializers.ModelSerializer):
    immutable_home = True
    device_count = serializers.IntegerField(source="devices.count", read_only=True)

    class Meta:
        model = Room
        fields = ["id", "home", "name", "device_count", "created_at"]
        read_only_fields = ["id", "device_count", "created_at"]

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("El nombre de la habitación es obligatorio.")
        return value


class MembershipSerializer(serializers.ModelSerializer):
    """Miembros del hogar. Al crear se acepta ``user_id`` o ``username``."""

    username = serializers.CharField(required=False, write_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    user_id = serializers.PrimaryKeyRelatedField(source="user", queryset=User.objects.all(), required=False)

    class Meta:
        model = HomeMembership
        fields = ["id", "home", "user_id", "username", "email", "role", "created_at"]
        read_only_fields = ["id", "home", "email", "created_at"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["username"] = instance.user.username
        data["user_id"] = instance.user_id
        return data

    def validate(self, attrs):
        username = attrs.pop("username", None)
        if "user" not in attrs:
            if not username:
                raise serializers.ValidationError({"username": "Indica el usuario que deseas añadir."})
            user = User.objects.filter(username__iexact=username.strip()).first()
            if user is None:
                raise serializers.ValidationError({"username": "No existe un usuario con ese nombre."})
            attrs["user"] = user
        return attrs


class HomeSerializer(serializers.ModelSerializer):
    rooms = RoomSerializer(many=True, read_only=True)
    memberships = MembershipSerializer(many=True, read_only=True)
    owner = serializers.StringRelatedField(read_only=True)
    my_role = serializers.SerializerMethodField()
    permissions = serializers.SerializerMethodField()
    device_count = serializers.IntegerField(source="devices.count", read_only=True)

    class Meta:
        model = Home
        fields = ["id", "owner", "name", "address", "timezone", "my_role", "permissions", "device_count", "created_at", "updated_at", "rooms", "memberships"]
        read_only_fields = ["id", "owner", "my_role", "permissions", "device_count", "created_at", "updated_at"]

    def _user(self):
        request = self.context.get("request")
        return getattr(request, "user", None)

    def get_my_role(self, obj):
        return obj.user_role(self._user())

    def get_permissions(self, obj):
        return obj.permissions_for(self._user())

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("El nombre del hogar es obligatorio.")
        return value

    def validate_timezone(self, value):
        if value not in available_timezones():
            raise serializers.ValidationError("Zona horaria no válida (ejemplo: America/Santo_Domingo).")
        return value
