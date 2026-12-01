from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from apps.devices.models import Device,Telemetry
from apps.homes.models import Home
User=get_user_model()
class SimulatorTests(APITestCase):
 def test_run_creates_deterministic_telemetry(self):
  u=User.objects.create_user('owner',password='StrongPass123!');h=Home.objects.create(owner=u,name='Casa');Device.objects.create(home=h,external_id='energy-sim',name='Medidor',device_type=Device.DeviceType.ENERGY_METER);self.client.force_authenticate(u);r=self.client.post('/api/v1/simulator/run/',{'home':h.id,'steps':3,'seed':7},format='json');self.assertEqual(r.status_code,201);self.assertEqual(r.data['telemetryCreated'],3);self.assertEqual(Telemetry.objects.count(),3)

 def test_demo_devices_are_created_only_on_request_and_once(self):
  u=User.objects.create_user('demo',password='StrongPass123!');h=Home.objects.create(owner=u,name='Casa');self.client.force_authenticate(u)
  plain=self.client.post('/api/v1/simulator/run/',{'home':h.id,'steps':1},format='json');self.assertEqual(plain.data['telemetryCreated'],0);self.assertEqual(Device.objects.count(),0)
  first=self.client.post('/api/v1/simulator/run/',{'home':h.id,'steps':2,'createDemoDevices':True},format='json');self.assertEqual(first.data['demoDevicesCreated'],3);self.assertEqual(first.data['telemetryCreated'],6)
  again=self.client.post('/api/v1/simulator/run/',{'home':h.id,'steps':1,'createDemoDevices':True},format='json');self.assertEqual(again.data['demoDevicesCreated'],0);self.assertEqual(Device.objects.filter(home=h).count(),3)
 def test_viewer_cannot_run_simulation(self):
  from apps.homes.models import HomeMembership
  o=User.objects.create_user('o2',password='StrongPass123!');v=User.objects.create_user('v2',password='StrongPass123!');h=Home.objects.create(owner=o,name='Casa');HomeMembership.objects.create(home=h,user=v,role=HomeMembership.Role.VIEWER);self.client.force_authenticate(v)
  r=self.client.post('/api/v1/simulator/run/',{'home':h.id,'createDemoDevices':True},format='json');self.assertEqual(r.status_code,403);self.assertEqual(Device.objects.count(),0)
 def test_without_home_uses_first_manageable_home(self):
  from apps.homes.models import HomeMembership
  other=User.objects.create_user('ajeno',password='StrongPass123!');me=User.objects.create_user('yo',password='StrongPass123!')
  foreign=Home.objects.create(owner=other,name='Ajena');HomeMembership.objects.create(home=foreign,user=me,role=HomeMembership.Role.VIEWER)
  mine=Home.objects.create(owner=me,name='Mía');self.client.force_authenticate(me)
  r=self.client.post('/api/v1/simulator/run/',{'steps':1,'createDemoDevices':True},format='json');self.assertEqual(r.status_code,201);self.assertEqual(r.data['home'],mine.id)
