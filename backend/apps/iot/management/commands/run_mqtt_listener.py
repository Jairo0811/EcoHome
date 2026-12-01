import logging
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from apps.devices.validation import TelemetryValidationError
from apps.iot.presence import mark_stale_devices
from apps.iot.services import (
    DeviceNotFound,
    TopicMismatch,
    build_client,
    ingest_message,
    mqtt_configuration,
    parse_payload,
    parse_telemetry_topic,
)

logger = logging.getLogger(__name__)

SUBSCRIPTION = "ecohome/+/devices/+"
SWEEP_INTERVAL_SECONDS = 60


def handle_message(topic: str, raw_payload: bytes):
    """Procesa un mensaje MQTT. Devuelve el resultado o ``None`` si se descarta."""
    close_old_connections()
    try:
        home_id, external_id = parse_telemetry_topic(topic)
        return ingest_message(external_id, parse_payload(raw_payload), home_id=home_id)
    except (UnicodeDecodeError, ValueError) as exc:
        # Incluye JSON inválido, TelemetryValidationError y TopicMismatch.
        kind = "validación" if isinstance(exc, (TelemetryValidationError, TopicMismatch)) else "formato"
        logger.warning("Mensaje MQTT descartado (%s) en %s: %s", kind, topic, exc)
    except DeviceNotFound:
        logger.warning("Mensaje MQTT de dispositivo desconocido en %s", topic)
    except Exception:
        logger.exception("Error inesperado procesando el mensaje MQTT %s", topic)
    return None


class Command(BaseCommand):
    help = "Escucha telemetría MQTT de dispositivos EcoHome y detecta dispositivos inactivos."

    def add_arguments(self, parser):
        parser.add_argument("--retry-seconds", type=int, default=5)

    def handle(self, *args, **options):
        config = mqtt_configuration()
        client = build_client("ecohome-listener")
        client.reconnect_delay_set(min_delay=1, max_delay=30)

        def on_connect(mqtt_client, userdata, flags, reason_code, properties):
            if reason_code == 0:
                self.stdout.write(self.style.SUCCESS("Conectado al broker MQTT"))
                mqtt_client.subscribe(SUBSCRIPTION, qos=1)
            else:
                logger.error("Conexión MQTT rechazada: %s", reason_code)

        def on_message(mqtt_client, userdata, message):
            handle_message(message.topic, message.payload)

        client.on_connect = on_connect
        client.on_message = on_message

        while True:
            try:
                client.connect(config["host"], config["port"], keepalive=60)
                break
            except OSError as exc:
                logger.warning("Broker MQTT no disponible (%s); reintentando en %ss", exc, options["retry_seconds"])
                time.sleep(options["retry_seconds"])

        client.loop_start()
        try:
            while True:
                time.sleep(SWEEP_INTERVAL_SECONDS)
                close_old_connections()
                try:
                    marked = mark_stale_devices()
                    if marked:
                        logger.info("Dispositivos marcados como OFFLINE: %s", marked)
                except Exception:
                    logger.exception("Fallo en el barrido de dispositivos inactivos")
        except KeyboardInterrupt:
            pass
        finally:
            client.loop_stop()
            client.disconnect()
