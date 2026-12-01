from django.core.management.base import BaseCommand

from apps.iot.presence import mark_stale_devices


class Command(BaseCommand):
    help = "Marca como OFFLINE los dispositivos sin mensajes recientes y genera alertas."

    def handle(self, *args, **options):
        marked = mark_stale_devices()
        self.stdout.write(self.style.SUCCESS(f"Dispositivos marcados como OFFLINE: {len(marked)}"))
