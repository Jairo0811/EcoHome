"""Pruebas negativas de autorización y aislamiento entre hogares.

Cada caso intenta un acceso o una modificación que debe ser rechazada.
El escenario base tiene dos hogares independientes y un usuario por rol.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.automation.models import Alert, AutomationRule
from apps.devices.models import Device, Telemetry
from apps.recommendations.models import Recommendation
from apps.resources.models import ResourceLimit
from .models import Home, HomeMembership, Room

User = get_user_model()


class HomeIsolationBase(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user("owner", password="StrongPass123!")
        self.admin = User.objects.create_user("admin", password="StrongPass123!")
        self.member = User.objects.create_user("member", password="StrongPass123!")
        self.viewer = User.objects.create_user("viewer", password="StrongPass123!")
        self.other_owner = User.objects.create_user("other", password="StrongPass123!")

        self.home = Home.objects.create(owner=self.owner, name="Casa A")
        HomeMembership.objects.create(home=self.home, user=self.admin, role=HomeMembership.Role.ADMIN)
        HomeMembership.objects.create(home=self.home, user=self.member, role=HomeMembership.Role.MEMBER)
        HomeMembership.objects.create(home=self.home, user=self.viewer, role=HomeMembership.Role.VIEWER)
        self.room = Room.objects.create(home=self.home, name="Sala")
        self.device = Device.objects.create(home=self.home, room=self.room, external_id="a-plug", name="Enchufe A", device_type=Device.DeviceType.SMART_PLUG)
        self.limit = ResourceLimit.objects.create(home=self.home, metric=Telemetry.Metric.ENERGY_KWH, daily_limit=Decimal("10"))
        self.rule = AutomationRule.objects.create(
            home=self.home, name="Aviso", trigger_type=AutomationRule.TriggerType.RESOURCE_THRESHOLD,
            trigger_config={"metric": "ENERGY_KWH", "threshold": 5}, action_type=AutomationRule.ActionType.CREATE_ALERT, action_config={},
        )
        self.alert = Alert.objects.create(home=self.home, alert_type=Alert.AlertType.AUTOMATION, title="Prueba")

        self.other_home = Home.objects.create(owner=self.other_owner, name="Casa B")
        self.other_room = Room.objects.create(home=self.other_home, name="Cocina B")
        self.other_device = Device.objects.create(home=self.other_home, external_id="b-meter", name="Medidor B", device_type=Device.DeviceType.ENERGY_METER)

        # Hogar secundario administrado por el mismo propietario.
        self.second_home = Home.objects.create(owner=self.owner, name="Casa A2")
        self.second_room = Room.objects.create(home=self.second_home, name="Estudio")

    def as_user(self, user):
        self.client.force_authenticate(user)


class CrossHomeMoveTests(HomeIsolationBase):
    """Un objeto no puede trasladarse a un hogar sin permisos de gestión."""

    def test_room_cannot_move_to_foreign_home(self):
        self.as_user(self.owner)
        response = self.client.patch(f"/api/v1/rooms/{self.room.id}/", {"home": self.other_home.id}, format="json")
        self.assertEqual(response.status_code, 400)
        self.room.refresh_from_db()
        self.assertEqual(self.room.home_id, self.home.id)

    def test_room_home_is_immutable_even_between_own_homes(self):
        self.as_user(self.owner)
        response = self.client.patch(f"/api/v1/rooms/{self.room.id}/", {"home": self.second_home.id}, format="json")
        self.assertEqual(response.status_code, 400)
        self.room.refresh_from_db()
        self.assertEqual(self.room.home_id, self.home.id)

    def test_admin_cannot_move_device_to_foreign_home(self):
        self.as_user(self.admin)
        response = self.client.patch(f"/api/v1/devices/{self.device.id}/", {"home": self.other_home.id, "room": None}, format="json")
        self.assertEqual(response.status_code, 400)
        self.device.refresh_from_db()
        self.assertEqual(self.device.home_id, self.home.id)

    def test_admin_cannot_move_device_to_home_where_not_manager(self):
        HomeMembership.objects.create(home=self.other_home, user=self.admin, role=HomeMembership.Role.VIEWER)
        self.as_user(self.admin)
        response = self.client.patch(f"/api/v1/devices/{self.device.id}/", {"home": self.other_home.id, "room": None}, format="json")
        self.assertEqual(response.status_code, 400)
        self.device.refresh_from_db()
        self.assertEqual(self.device.home_id, self.home.id)

    def test_device_home_is_immutable_even_between_managed_homes(self):
        Telemetry.objects.create(device=self.device, metric=Telemetry.Metric.ENERGY_KWH, value=Decimal("3"), unit="kWh", recorded_at=timezone.now())
        self.as_user(self.owner)
        response = self.client.patch(f"/api/v1/devices/{self.device.id}/", {"home": self.second_home.id}, format="json")
        self.assertEqual(response.status_code, 400, response.data)
        self.device.refresh_from_db()
        self.assertEqual(self.device.home_id, self.home.id)
        self.assertEqual(self.device.room_id, self.room.id)
        summary = self.client.get(f"/api/v1/resources/summary/?home={self.second_home.id}")
        self.assertEqual(summary.data["resources"]["ENERGY_KWH"]["total"], 0.0)
        summary = self.client.get(f"/api/v1/resources/summary/?home={self.home.id}")
        self.assertEqual(summary.data["resources"]["ENERGY_KWH"]["total"], 3.0)

    def test_device_cannot_use_room_of_foreign_home(self):
        self.as_user(self.owner)
        response = self.client.patch(f"/api/v1/devices/{self.device.id}/", {"room": self.other_room.id}, format="json")
        self.assertEqual(response.status_code, 400)
        self.device.refresh_from_db()
        self.assertEqual(self.device.room_id, self.room.id)

    def test_cannot_create_device_in_foreign_home(self):
        self.as_user(self.owner)
        response = self.client.post("/api/v1/devices/", {"home": self.other_home.id, "external_id": "intruso", "name": "X", "device_type": "LIGHT"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Device.objects.filter(external_id="intruso").exists())

    def test_resource_limit_cannot_move_to_foreign_home(self):
        self.as_user(self.owner)
        response = self.client.patch(f"/api/v1/resources/limits/{self.limit.id}/", {"home": self.other_home.id}, format="json")
        self.assertEqual(response.status_code, 400)
        self.limit.refresh_from_db()
        self.assertEqual(self.limit.home_id, self.home.id)

    def test_automation_rule_cannot_move_to_foreign_home(self):
        self.as_user(self.owner)
        response = self.client.patch(f"/api/v1/automation/rules/{self.rule.id}/", {"home": self.other_home.id}, format="json")
        self.assertEqual(response.status_code, 400)
        self.rule.refresh_from_db()
        self.assertEqual(self.rule.home_id, self.home.id)

    def test_automation_rule_cannot_reference_foreign_device(self):
        self.as_user(self.owner)
        payload = {
            "home": self.home.id, "name": "Intruso", "trigger_type": "DEVICE_STATUS",
            "trigger_config": {"deviceId": self.other_device.id, "status": "ONLINE"},
            "action_type": "DEVICE_COMMAND", "action_config": {"deviceId": self.other_device.id, "command": {"action": "TURN_OFF"}},
        }
        response = self.client.post("/api/v1/automation/rules/", payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("trigger_config", response.data)

    def test_automation_threshold_must_be_numeric(self):
        self.as_user(self.owner)
        response = self.client.patch(f"/api/v1/automation/rules/{self.rule.id}/", {"trigger_config": {"metric": "ENERGY_KWH", "threshold": "mucho"}}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_telemetry_cannot_target_foreign_device(self):
        self.as_user(self.owner)
        response = self.client.post("/api/v1/telemetry/", {"device": self.other_device.id, "metric": "ENERGY_KWH", "value": "1", "unit": "kWh", "recorded_at": timezone.now().isoformat()}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Telemetry.objects.filter(device=self.other_device).exists())


class ForeignObjectAccessTests(HomeIsolationBase):
    """Identificadores manipulados de otro hogar se comportan como inexistentes."""

    def test_stranger_gets_404_on_foreign_objects(self):
        self.as_user(self.other_owner)
        for url in (
            f"/api/v1/homes/{self.home.id}/", f"/api/v1/rooms/{self.room.id}/", f"/api/v1/devices/{self.device.id}/",
            f"/api/v1/resources/limits/{self.limit.id}/", f"/api/v1/automation/rules/{self.rule.id}/",
            f"/api/v1/automation/alerts/{self.alert.id}/",
        ):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)
                self.assertIn(self.client.patch(url, {"name": "hack"}, format="json").status_code, {404, 405})
                self.assertIn(self.client.delete(url).status_code, {404, 405})

    def test_stranger_cannot_operate_foreign_alert_or_rule(self):
        self.as_user(self.other_owner)
        self.assertEqual(self.client.post(f"/api/v1/automation/alerts/{self.alert.id}/resolve/").status_code, 404)
        self.assertEqual(self.client.post(f"/api/v1/automation/rules/{self.rule.id}/execute/").status_code, 404)
        self.assertEqual(self.client.patch(f"/api/v1/security/states/{self.home.id}/", {"mode": "AWAY"}, format="json").status_code, 404)
        self.assertEqual(self.client.post(f"/api/v1/iot/devices/{self.device.id}/command/", {"action": "TURN_ON"}, format="json").status_code, 404)
        self.assertEqual(self.client.post("/api/v1/iot/ingest/a-plug/", {"metric": "ENERGY_KWH", "value": "1"}, format="json").status_code, 404)

    def test_resource_queries_ignore_foreign_home_filter(self):
        Telemetry.objects.create(device=self.device, metric=Telemetry.Metric.ENERGY_KWH, value=Decimal("3"), unit="kWh", recorded_at=timezone.now())
        self.as_user(self.other_owner)
        response = self.client.get(f"/api/v1/resources/summary/?home={self.home.id}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["resources"]["ENERGY_KWH"]["total"], 0.0)
        csv_body = self.client.get("/api/v1/reports/consumption.csv").content.decode()
        self.assertNotIn("Casa A", csv_body)

    def test_cannot_add_member_to_foreign_home(self):
        self.as_user(self.other_owner)
        response = self.client.post(f"/api/v1/homes/{self.home.id}/members/", {"user_id": self.other_owner.id, "role": "ADMIN"}, format="json")
        self.assertEqual(response.status_code, 404)


class RoleMatrixTests(HomeIsolationBase):
    """OWNER/ADMIN administran, MEMBER opera alertas y VIEWER solo consulta."""

    def test_viewer_and_member_cannot_modify_configuration(self):
        for user in (self.viewer, self.member):
            self.as_user(user)
            with self.subTest(user=user.username):
                self.assertEqual(self.client.patch(f"/api/v1/homes/{self.home.id}/", {"name": "X"}, format="json").status_code, 403)
                self.assertEqual(self.client.post("/api/v1/rooms/", {"home": self.home.id, "name": "Nueva"}, format="json").status_code, 403)
                self.assertEqual(self.client.patch(f"/api/v1/rooms/{self.room.id}/", {"name": "X"}, format="json").status_code, 403)
                self.assertEqual(self.client.delete(f"/api/v1/devices/{self.device.id}/").status_code, 403)
                self.assertEqual(self.client.patch(f"/api/v1/resources/limits/{self.limit.id}/", {"daily_limit": "1"}, format="json").status_code, 403)
                self.assertEqual(self.client.delete(f"/api/v1/automation/rules/{self.rule.id}/").status_code, 403)
                self.assertEqual(self.client.post(f"/api/v1/automation/rules/{self.rule.id}/execute/").status_code, 403)
                self.assertEqual(self.client.patch(f"/api/v1/security/states/{self.home.id}/", {"mode": "AWAY"}, format="json").status_code, 403)
                self.assertEqual(self.client.post(f"/api/v1/homes/{self.home.id}/members/", {"user_id": user.id, "role": "ADMIN"}, format="json").status_code, 403)
        self.assertEqual(HomeMembership.objects.get(home=self.home, user=self.viewer).role, HomeMembership.Role.VIEWER)

    def test_viewer_cannot_acknowledge_or_resolve_alerts(self):
        self.as_user(self.viewer)
        self.assertEqual(self.client.post(f"/api/v1/automation/alerts/{self.alert.id}/acknowledge/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/v1/automation/alerts/{self.alert.id}/resolve/").status_code, 403)
        self.alert.refresh_from_db()
        self.assertEqual(self.alert.status, Alert.Status.OPEN)

    def test_member_can_resolve_alerts(self):
        self.as_user(self.member)
        response = self.client.post(f"/api/v1/automation/alerts/{self.alert.id}/resolve/")
        self.assertEqual(response.status_code, 200)

    def test_viewer_refresh_does_not_generate_recommendations(self):
        self.as_user(self.viewer)
        response = self.client.post("/api/v1/recommendations/refresh/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])
        self.assertFalse(Recommendation.objects.filter(home=self.home).exists())

    def test_admin_cannot_delete_home_or_touch_owner(self):
        self.as_user(self.admin)
        self.assertEqual(self.client.delete(f"/api/v1/homes/{self.home.id}/").status_code, 403)
        self.assertEqual(self.client.delete(f"/api/v1/homes/{self.home.id}/members/{self.owner.id}/").status_code, 404)
        self.assertTrue(Home.objects.filter(id=self.home.id).exists())

    def test_admin_manages_configuration(self):
        self.as_user(self.admin)
        self.assertEqual(self.client.post("/api/v1/rooms/", {"home": self.home.id, "name": "Patio"}, format="json").status_code, 201)
        self.assertEqual(self.client.patch(f"/api/v1/devices/{self.device.id}/", {"name": "Enchufe sala"}, format="json").status_code, 200)

    def test_home_payload_exposes_effective_role_and_permissions(self):
        expected = {
            self.owner: ("OWNER", True, True, True),
            self.admin: ("ADMIN", True, True, False),
            self.member: ("MEMBER", False, True, False),
            self.viewer: ("VIEWER", False, False, False),
        }
        for user, (role, manage, operate, delete) in expected.items():
            self.as_user(user)
            data = self.client.get(f"/api/v1/homes/{self.home.id}/").data
            with self.subTest(user=user.username):
                self.assertEqual(data["my_role"], role)
                self.assertEqual(data["permissions"], {"manage": manage, "operate": operate, "delete": delete})
