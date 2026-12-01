# Arquitectura de EcoHome 1.2

## Visión general

EcoHome utiliza una arquitectura web modular cliente-servidor. React/TypeScript entrega la experiencia de usuario; Django REST Framework expone la API y concentra reglas de negocio; PostgreSQL persiste el estado; Mosquitto transporta mensajes MQTT entre EcoHome y dispositivos IoT.

```text
┌───────────────────────────────┐
│ React 19 + TypeScript + Vite │
└──────────────┬────────────────┘
               │ HTTPS / JSON
               ▼
┌───────────────────────────────┐
│ Django 5 + DRF + SimpleJWT   │
├───────────────────────────────┤
│ accounts        homes         │
│ devices         iot           │
│ resources       automation    │
│ security        reports       │
│ recommendations simulator     │
│ dashboard       core          │
└───────┬────────────────┬──────┘
        │                │ MQTT
        ▼                ▼
┌──────────────┐   ┌──────────────┐
│ PostgreSQL   │   │ Mosquitto    │
└──────────────┘   └──────┬───────┘
                          ▼
                    Dispositivos IoT
```

## Módulos

- `accounts`: registro, login JWT, refresh y perfil autenticado.
- `homes`: hogares, habitaciones, membresías y roles de acceso.
- `devices`: dispositivos y telemetría normalizada.
- `iot`: tópicos MQTT, listener, ingesta y comandos.
- `resources`: límites y analítica de electricidad, agua y gas.
- `automation`: alertas, reglas, acciones y ejecuciones.
- `security`: modos de seguridad y eventos de cámaras/sensores.
- `reports`: KPIs, históricos y exportaciones.
- `recommendations`: reglas de optimización y sugerencias accionables.
- `simulator`: generación determinística de telemetría sintética.
- `dashboard`: agregación de información operativa para la UI.
- `core`: health checks, readiness y utilidades transversales.

## Flujo de telemetría

1. Un dispositivo publica telemetría al broker MQTT en `ecohome/<hogar>/devices/<external_id>`.
2. `run_mqtt_listener` consume el tópico y descarta (con registro) los mensajes con JSON inválido, de tópicos desconocidos o de dispositivos inexistentes.
3. `iot.ingest_message`:
   - Comprueba que el hogar del tópico sea el del dispositivo.
   - Valida la lectura con `devices/validation.py` (métrica, rango, unidad y fecha).
   - Ignora duplicados.
   - Actualiza el estado y `last_seen_at`, y persiste la lectura.
4. La nueva lectura alimenta recursos, alertas y automatizaciones (`automation.evaluate_home`).
5. Dashboard, reportes y recomendaciones consultan los datos consolidados.

La ingesta HTTP (`/iot/ingest/`), el alta manual (`POST /telemetry/`) y el simulador usan exactamente el mismo servicio, así que no hay rutas de negocio paralelas.

**Semántica:** las lecturas de energía, agua y gas son incrementos (consumo desde la lectura anterior), no contadores acumulados.

## Presencia de dispositivos

`iot/presence.py` marca como `OFFLINE` los dispositivos sin mensajes durante `DEVICE_OFFLINE_AFTER_SECONDS` (300 s por defecto) y crea la alerta `DEVICE_OFFLINE`. La alerta se resuelve sola cuando el dispositivo vuelve a enviar datos. El barrido se ejecuta:
- Cada 60 s en el listener.
- Al consultar `/dashboard/summary/`, para que el estado sea correcto aunque el listener no esté en marcha.
- Bajo demanda con `python manage.py mark_stale_devices`.

## Autorización

Cada hogar tiene un propietario y puede tener miembros `ADMIN`, `MEMBER` o `VIEWER`. Las reglas están centralizadas en `homes/permissions.py`:

- `accessible_homes(user)` filtra todos los querysets.
- `HomeScopedSerializerMixin` limita los campos `home`, `room` y `device` a objetos de hogares accesibles y puede declarar el hogar inmutable.
- `HomeScopedViewSetMixin` exige permisos de gestión sobre el hogar original **y** sobre el de destino en cada creación, actualización o borrado.
- `ensure_can_manage` y `ensure_can_operate` protegen las acciones (`resolve`, `execute`, comandos, simulador…).

La matriz completa está en [`SECURITY.md`](../SECURITY.md). El frontend lee `permissions` de cada hogar para ocultar los controles no permitidos, pero el backend sigue siendo la única fuente de verdad.

## Frontend

```text
App
├── LoginScreen (login / registro)
└── HomeProvider (hogares, hogar activo, permisos)
    ├── Onboarding (usuarios sin hogares)
    └── DashboardApp
        ├── Sidebar (anclas del dashboard + Gestión)
        ├── Dashboard: recursos, seguridad, analítica, recomendaciones, alertas, simulador
        └── ManageHome: Hogar · Habitaciones · Dispositivos · Límites · Miembros
```

- `api/client.ts` concentra la sesión: renovación compartida del access token (una sola solicitud aunque haya varias en curso y Web Locks entre pestañas), un único reintento tras 401 y cierre de sesión si el refresh es rechazado.
- `usePolling` refresca los módulos del dashboard sin perder los últimos datos válidos y se pausa con la pestaña oculta.

## Escalabilidad

La separación por aplicaciones Django permite evolucionar módulos de forma independiente. PostgreSQL, el listener MQTT y el frontend se ejecutan como servicios separados en Docker Compose, permitiendo escalar procesos de aplicación o mensajería sin acoplarlos a la interfaz.
