import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.automation.models import Alert
from apps.devices.models import Device, Telemetry
from apps.devices.validation import TelemetryValidationError
from apps.homes.models import Home
from apps.resources.models import ResourceLimit
from .management.commands.run_mqtt_listener import handle_message
from .presence import mark_stale_devices
from .services import CommandError, DeviceNotFound, TopicMismatch, ingest_message, parse_telemetry_topic

User = get_user_model()


class IotTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("owner", password="StrongPass123!")
        self.home = Home.objects.create(owner=self.user, name="Casa")
        self.device = Device.objects.create(home=self.home, external_id="meter-1", name="Medidor", device_type=Device.DeviceType.ENERGY_METER)
        self.client.force_authenticate(self.user)

    def test_ingest_updates_device_and_creates_telemetry(self):
        response = self.client.post("/api/v1/iot/ingest/meter-1/", {"metric": "ENERGY_KWH", "value": "1.25", "unit": "kWh"}, format="json")
        self.assertEqual(response.status_code, 202)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, Device.Status.ONLINE)
        self.assertEqual(Telemetry.objects.count(), 1)

    def test_ingest_rejects_invalid_readings_without_side_effects(self):
        future = (timezone.now() + timedelta(hours=1)).isoformat()
        cases = [
            {"metric": "ENERGY_KWH", "value": "abc"},
            {"metric": "ENERGY_KWH", "value": "-1"},
            {"metric": "ENERGY_KWH", "value": "NaN"},
            {"metric": "ENERGY_KWH", "value": True},
            {"metric": "ENERGY_KWH", "value": "1", "unit": "L"},
            {"metric": "ENERGY_KWH", "value": "1", "recorded_at": "ayer"},
            {"metric": "ENERGY_KWH", "value": "1", "recorded_at": future},
            {"metric": "HUMIDITY_PCT", "value": "150"},
            {"metric": "PRESSURE", "value": "1"},
            {"value": "1"},
        ]
        for payload in cases:
            with self.subTest(payload=payload):
                response = self.client.post("/api/v1/iot/ingest/meter-1/", payload, format="json")
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn("errors", response.data)
        self.assertEqual(Telemetry.objects.count(), 0)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, Device.Status.OFFLINE)

    def test_unit_aliases_are_normalized(self):
        self.client.post("/api/v1/iot/ingest/meter-1/", {"metric": "GAS_M3", "value": "0.5", "unit": "m3"}, format="json")
        self.client.post("/api/v1/iot/ingest/meter-1/", {"metric": "ENERGY_KWH", "value": "0.5"}, format="json")
        self.assertEqual(sorted(Telemetry.objects.values_list("unit", flat=True)), ["kWh", "m³"])

    def test_duplicate_reading_is_ignored(self):
        recorded_at = (timezone.now() - timedelta(minutes=1)).replace(microsecond=0).isoformat()
        payload = {"metric": "ENERGY_KWH", "value": "1.5", "unit": "kWh", "recorded_at": recorded_at}
        first = self.client.post("/api/v1/iot/ingest/meter-1/", payload, format="json")
        second = self.client.post("/api/v1/iot/ingest/meter-1/", payload, format="json")
        self.assertFalse(first.data["duplicate"])
        self.assertTrue(second.data["duplicate"])
        self.assertIsNone(second.data["telemetryId"])
        self.assertEqual(Telemetry.objects.count(), 1)

    def test_heartbeat_without_metric_only_updates_status(self):
        response = self.client.post("/api/v1/iot/ingest/meter-1/", {"status": "WARNING"}, format="json")
        self.assertEqual(response.status_code, 202)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, Device.Status.WARNING)
        self.assertEqual(Telemetry.objects.count(), 0)

    def test_telemetry_endpoint_uses_ingest_pipeline_and_evaluates_limits(self):
        ResourceLimit.objects.create(home=self.home, metric=Telemetry.Metric.ENERGY_KWH, daily_limit=Decimal("1"))
        response = self.client.post("/api/v1/telemetry/", {"device": self.device.id, "metric": "ENERGY_KWH", "value": "2", "unit": "kwh"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["unit"], "kWh")
        self.assertTrue(Alert.objects.filter(home=self.home, alert_type=Alert.AlertType.RESOURCE_LIMIT).exists())
        invalid = self.client.post("/api/v1/telemetry/", {"device": self.device.id, "metric": "ENERGY_KWH", "value": "-3"}, format="json")
        self.assertEqual(invalid.status_code, 400)

    @patch("apps.iot.views.publish_command")
    def test_command_is_published_for_owner(self, publish):
        response = self.client.post(f"/api/v1/iot/devices/{self.device.id}/command/", {"action": "TURN_ON"}, format="json")
        self.assertEqual(response.status_code, 202)
        publish.assert_called_once()

    @patch("apps.iot.views.publish_command")
    def test_command_requires_action(self, publish):
        response = self.client.post(f"/api/v1/iot/devices/{self.device.id}/command/", {"foo": "bar"}, format="json")
        self.assertEqual(response.status_code, 400)
        publish.assert_not_called()

    @patch("apps.iot.views.publish_command", side_effect=CommandError("broker caído"))
    def test_command_reports_unavailable_broker(self, publish):
        response = self.client.post(f"/api/v1/iot/devices/{self.device.id}/command/", {"action": "TURN_ON"}, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertIn("broker caído", response.data["detail"])

    def test_device_status_is_read_only_through_api(self):
        response = self.client.patch(f"/api/v1/devices/{self.device.id}/", {"status": "ONLINE"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, Device.Status.OFFLINE)

    def test_external_id_must_be_topic_safe(self):
        for external_id in ("a/b", "a+b", "#", "con espacio"):
            with self.subTest(external_id=external_id):
                response = self.client.post("/api/v1/devices/", {"home": self.home.id, "external_id": external_id, "name": "X", "device_type": "LIGHT"}, format="json")
                self.assertEqual(response.status_code, 400)


class MqttListenerTests(TestCase):
    def setUp(self):
        # close_old_connections() es correcto en el proceso real del listener, pero dentro
        # de la transacción de TestCase cerraría la conexión (visible en PostgreSQL).
        patcher = patch("apps.iot.management.commands.run_mqtt_listener.close_old_connections")
        patcher.start()
        self.addCleanup(patcher.stop)
        user = User.objects.create_user("owner", password="StrongPass123!")
        self.home = Home.objects.create(owner=user, name="Casa")
        self.other_home = Home.objects.create(owner=user, name="Otra")
        self.device = Device.objects.create(home=self.home, external_id="water-1", name="Agua", device_type=Device.DeviceType.WATER_METER)

    def payload(self, **data):
        return json.dumps(data).encode()

    def test_valid_message_is_ingested(self):
        result = handle_message(f"ecohome/{self.home.id}/devices/water-1", self.payload(metric="WATER_L", value=12.5, unit="L"))
        self.assertIsNotNone(result.telemetry_id)

    def test_topic_home_must_match_device_home(self):
        self.assertIsNone(handle_message(f"ecohome/{self.other_home.id}/devices/water-1", self.payload(metric="WATER_L", value=1)))
        with self.assertRaises(TopicMismatch):
            ingest_message("water-1", {"metric": "WATER_L", "value": 1}, home_id=self.other_home.id)
        self.assertEqual(Telemetry.objects.count(), 0)

    def test_malformed_messages_are_discarded_without_crashing(self):
        for topic, raw in (
            (f"ecohome/{self.home.id}/devices/water-1", b"{no es json"),
            (f"ecohome/{self.home.id}/devices/water-1", b"\xff\xfe"),
            (f"ecohome/{self.home.id}/devices/water-1", b"[1, 2]"),
            (f"ecohome/{self.home.id}/devices/water-1", self.payload(metric="WATER_L", value="x")),
            (f"ecohome/{self.home.id}/devices/desconocido", self.payload(metric="WATER_L", value=1)),
            ("otro/1/devices/water-1", self.payload(metric="WATER_L", value=1)),
        ):
            with self.subTest(topic=topic, raw=raw):
                self.assertIsNone(handle_message(topic, raw))
        self.assertEqual(Telemetry.objects.count(), 0)

    def test_topic_parser(self):
        self.assertEqual(parse_telemetry_topic("ecohome/7/devices/abc"), ("7", "abc"))
        for bad in ("ecohome/x/devices/abc", "ecohome/7/devices/abc/commands", "ecohome/7/device/abc"):
            with self.subTest(topic=bad), self.assertRaises(TopicMismatch):
                parse_telemetry_topic(bad)

    def test_unknown_device_raises(self):
        with self.assertRaises(DeviceNotFound):
            ingest_message("nope", {"metric": "WATER_L", "value": 1})

    def test_validation_error_carries_field_messages(self):
        with self.assertRaises(TelemetryValidationError) as ctx:
            ingest_message("water-1", {"metric": "WATER_L", "value": "-5"})
        self.assertIn("value", ctx.exception.errors)


@override_settings(DEVICE_OFFLINE_AFTER_SECONDS=300)
class DevicePresenceTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("owner", password="StrongPass123!")
        self.home = Home.objects.create(owner=self.user, name="Casa")
        self.device = Device.objects.create(home=self.home, external_id="plug-1", name="Enchufe", device_type=Device.DeviceType.SMART_PLUG)

    def test_device_goes_offline_after_inactivity_and_recovers(self):
        ingest_message("plug-1", {"status": "ONLINE"})
        later = timezone.now() + timedelta(seconds=301)
        self.assertEqual(mark_stale_devices(now=later), [self.device.id])
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, Device.Status.OFFLINE)
        alert = Alert.objects.get(alert_type=Alert.AlertType.DEVICE_OFFLINE)
        self.assertEqual(alert.status, Alert.Status.OPEN)
        # Un segundo barrido no duplica alertas.
        self.assertEqual(mark_stale_devices(now=later), [])
        self.assertEqual(Alert.objects.filter(alert_type=Alert.AlertType.DEVICE_OFFLINE).count(), 1)

        ingest_message("plug-1", {"metric": "ENERGY_KWH", "value": "0.1"})
        self.device.refresh_from_db()
        alert.refresh_from_db()
        self.assertEqual(self.device.status, Device.Status.ONLINE)
        self.assertEqual(alert.status, Alert.Status.RESOLVED)

    def test_recent_device_stays_online(self):
        ingest_message("plug-1", {"status": "ONLINE"})
        self.assertEqual(mark_stale_devices(now=timezone.now() + timedelta(seconds=120)), [])

    def test_dashboard_summary_reports_stale_devices_as_offline(self):
        Device.objects.filter(pk=self.device.pk).update(status=Device.Status.ONLINE, last_seen_at=timezone.now() - timedelta(hours=2))
        self.client.force_authenticate(self.user)
        data = self.client.get("/api/v1/dashboard/summary/").json()
        self.assertEqual(data["devices"]["online"], 0)
        self.assertEqual(data["devices"]["offline"], 1)

    def test_management_command(self):
        Device.objects.filter(pk=self.device.pk).update(status=Device.Status.ONLINE, last_seen_at=None)
        call_command("mark_stale_devices", stdout=open("/dev/null", "w"))
        self.device.refresh_from_db()
        self.assertEqual(self.device.status, Device.Status.OFFLINE)
