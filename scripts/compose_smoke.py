"""Smoke test del stack Docker completo. Ejecutar solo en una instancia de prueba aislada."""
import json
import os
import time
import uuid
from datetime import datetime, timezone
from threading import Event
from urllib.request import Request, urlopen

import paho.mqtt.client as mqtt

BASE = os.getenv("SMOKE_BASE_URL", "http://frontend/api/v1")
HOST = os.getenv("SMOKE_HOST_HEADER", "localhost")
RUN_ID = uuid.uuid4().hex[:12]
PASSWORD = "EcoHome-Smoke-" + uuid.uuid4().hex
access = None


def api(path, method="GET", data=None, token=None, expected=200):
    headers = {"Accept": "application/json", "Host": HOST}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = None
    if data is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(data).encode()
    with urlopen(Request(BASE + path, data=body, headers=headers, method=method), timeout=15) as response:
        assert response.status == expected, (path, response.status)
        return json.loads(response.read())


def poll(check, label, timeout=45):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if check():
            print("PASS:", label, flush=True)
            return
        time.sleep(2)
    raise AssertionError("Tiempo agotado: " + label)


health = api("/health/")
assert health["status"] == "ok" and health["version"] == "1.2.0", health
assert api("/health/ready/")["database"] == "ok"
print("PASS: Nginx, API y PostgreSQL readiness", flush=True)

username = "smoke_" + RUN_ID
api("/auth/register/", "POST", {"username": username, "email": username + "@example.invalid", "password": PASSWORD}, expected=201)
tokens = api("/auth/token/", "POST", {"username": username, "password": PASSWORD})
access = tokens["access"]
home = api("/homes/", "POST", {"name": "Smoke " + RUN_ID}, access, 201)
home_id = home["id"]
room = api("/rooms/", "POST", {"home": home_id, "name": "Laboratorio"}, access, 201)
external_id = "smoke-meter-" + RUN_ID
device = api("/devices/", "POST", {"home": home_id, "room": room["id"], "name": "Medidor de prueba", "external_id": external_id, "device_type": "ENERGY_METER"}, access, 201)
device_id = device["id"]
topic = f"ecohome/{home_id}/devices/{external_id}"
connected = Event()
subscribed = Event()
command_received = Event()
commands = []
client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="smoke-" + RUN_ID)

def on_connect(c, userdata, flags, reason, properties):
    if reason == 0:
        connected.set()
        c.subscribe(topic + "/commands", qos=1)

def on_subscribe(c, userdata, mid, reason_codes, properties):
    if reason_codes and all(not code.is_failure for code in reason_codes):
        subscribed.set()

def on_message(c, userdata, message):
    if message.topic == topic + "/commands":
        commands.append(json.loads(message.payload))
        command_received.set()

client.on_connect = on_connect
client.on_subscribe = on_subscribe
client.on_message = on_message
client.connect("mqtt", 1883, keepalive=30)
client.loop_start()
try:
    assert connected.wait(15), "Mosquitto no confirmó la conexión"
    assert subscribed.wait(15), "Mosquitto no confirmó la suscripción"
    reading = {"metric": "ENERGY_KWH", "value": "0.42", "unit": "kWh", "recorded_at": datetime.now(timezone.utc).isoformat()}
    def telemetry_arrived():
        # El timestamp permanece fijo: los reintentos no duplican la lectura.
        pub = client.publish(topic, json.dumps(reading), qos=1)
        pub.wait_for_publish(timeout=5)
        assert pub.is_published(), "El broker no confirmó la telemetría"
        data = api(f"/resources/summary/?home={home_id}", token=access)
        return abs(data["resources"]["ENERGY_KWH"]["total"] - 0.42) < 0.00001
    poll(telemetry_arrived, "Mosquitto → listener → PostgreSQL → API")
    result = api(f"/iot/devices/{device_id}/command/", "POST", {"action": "SMOKE_TEST"}, access, 202)
    assert result["status"] == "published", result
    assert command_received.wait(15), "El dispositivo simulado no recibió el comando"
    assert commands[-1]["action"] == "SMOKE_TEST", commands
    print("PASS: API → Mosquitto → suscriptor de comandos", flush=True)
    assert api(f"/devices/{device_id}/", token=access)["status"] == "ONLINE"
    new_access = api("/auth/token/refresh/", "POST", {"refresh": tokens["refresh"]})["access"]
    assert api(f"/homes/{home_id}/", token=new_access)["name"] == home["name"]
    print("PASS: persistencia de datos y renovación JWT", flush=True)
finally:
    client.disconnect()
    client.loop_stop()

print("PASS: smoke test EcoHome 1.2.0", flush=True)
