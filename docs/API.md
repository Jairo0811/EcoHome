# API de EcoHome 1.2

Base URL: `/api/v1`

Salvo health/readiness y autenticación inicial, los endpoints requieren `Authorization: Bearer <access-token>`.

## Identidad

- `POST /auth/register/` — crear usuario.
- `POST /auth/token/` — obtener access/refresh JWT.
- `POST /auth/token/refresh/` — renovar el access token. El refresh no rota: vale 7 días o hasta el logout.
- `POST /auth/logout/` — revoca el refresh (`{"refresh": "..."}`). Es idempotente y responde 205.
- `GET/PATCH /auth/me/` — perfil actual.

Login y registro tienen un límite propio (`AUTH_THROTTLE_RATE`, 10/min por defecto) y responden 429 si se supera.

## Hogares y dispositivos

- `/homes/` — CRUD de hogares accesibles. Cada hogar incluye `my_role` (`OWNER|ADMIN|MEMBER|VIEWER`) y `permissions` (`{"manage", "operate", "delete"}`).
- `/rooms/?home=<id>` — CRUD de habitaciones. El campo `home` no puede cambiarse después de crearla.
- `/devices/?home=<id>` — CRUD de dispositivos:
  - `status` y `last_seen_at` son de solo lectura.
  - `external_id` admite `[A-Za-z0-9_.-]`.
  - `home` es inmutable después de registrar el dispositivo para preservar el aislamiento de telemetría, alertas y eventos. La habitación sí puede cambiar dentro del mismo hogar.
- `/telemetry/` — lectura de telemetría y alta manual (OWNER/ADMIN) por la misma tubería de ingesta. Responde 200 con `duplicate: true` si la lectura ya existía.
- `GET /homes/{id}/members/`, `POST /homes/{id}/members/` (`{"username"|"user_id", "role"}`) y `DELETE /homes/{id}/members/{user_id}/`.

### Permisos

| Rol | Consultar | Operar (`operate`) | Administrar (`manage`) | Eliminar hogar |
|---|:-:|:-:|:-:|:-:|
| OWNER | ✅ | ✅ | ✅ | ✅ |
| ADMIN | ✅ | ✅ | ✅ | ❌ |
| MEMBER | ✅ | ✅ | ❌ | ❌ |
| VIEWER | ✅ | ❌ | ❌ | ❌ |

- *Operar*: reconocer o resolver alertas y regenerar recomendaciones.
- *Administrar*: configuración, miembros, modo de seguridad, comandos, simulador e ingesta HTTP.
- Un identificador de otro hogar responde 404 en las rutas de detalle y 400 en los campos de relación.

## IoT

- `GET /iot/config/` — configuración pública no sensible del broker.
- `GET /iot/topics/` — tópicos disponibles para dispositivos accesibles.
- `POST /iot/ingest/{external_id}/` — ingesta HTTP compatible con la tubería MQTT. Responde 202 con `{deviceId, telemetryId, status, duplicate}`, o 400 con `errors` por campo.
- `POST /iot/devices/{id}/command/` — publica un comando (`{"action": "...", ...}`, máximo 2 KB) con QoS 1. Responde 202 si el broker lo confirma y 503 si no.

### Formato de lectura

```json
{ "metric": "ENERGY_KWH", "value": 0.42, "unit": "kWh", "recorded_at": "2026-12-01T10:00:00Z", "status": "ONLINE" }
```

| Métrica | Unidad (alias aceptados) | Rango por lectura |
|---|---|---|
| `ENERGY_KWH` | `kWh` (`kwh`) | 0 – 1000 |
| `WATER_L` | `L` (`l`, `litros`) | 0 – 100000 |
| `GAS_M3` | `m³` (`m3`) | 0 – 1000 |
| `TEMPERATURE_C` | `°C` (`c`) | −50 – 100 |
| `HUMIDITY_PCT` | `%` | 0 – 100 |

- **Energía, agua y gas son incrementos:** cada lectura representa el consumo desde la anterior, no el valor del contador. Los totales se calculan sumando lecturas.
- `unit` y `recorded_at` son opcionales. Si faltan, se usan la unidad canónica y la hora de recepción.
- `recorded_at` no puede estar más de 5 minutos en el futuro ni tener más de 90 días.
- Un mensaje sin `metric` ni `value` es un latido: solo actualiza el estado.
- Una lectura idéntica (dispositivo, métrica, instante y valor) se ignora.
- Un dispositivo pasa a `OFFLINE` tras `DEVICE_OFFLINE_AFTER_SECONDS` (300 s) sin mensajes y genera la alerta `DEVICE_OFFLINE`.

Tópicos principales:

```text
ecohome/{home_id}/devices/{external_id}
ecohome/{home_id}/devices/{external_id}/commands
```

## Recursos

- `GET /resources/summary/?range=day|week|month&home=<id>` — total del periodo, comparación con el periodo anterior y límite (`daily_limit × días`).
- `GET /resources/history/?metric=ENERGY_KWH&days=30&home=<id>`
- `/resources/limits/?home=<id>` — un límite diario por hogar y recurso (energía, agua o gas). El hogar no puede cambiarse.

## Automatización y seguridad

- `/automation/alerts/?status=OPEN&home=<id>`. `POST .../acknowledge/` y `.../resolve/` requieren rol MEMBER o superior.
- `/automation/rules/?home=<id>` — el hogar no puede cambiarse y los `deviceId` de `trigger_config`/`action_config` deben pertenecer al mismo hogar.
- `POST /automation/rules/{id}/execute/`
- `/security/events/`
- `/security/states/`
- `PATCH /security/states/{home_id}/`

## Analítica y recomendaciones

- `GET /reports/overview/?days=30&home=<id>`
- `GET /reports/consumption.csv?days=90&home=<id>` — UTF-8 con BOM, máximo 5000 filas y celdas protegidas contra fórmulas. Requiere JWT: el frontend lo descarga con `fetch`.
- `/recommendations/`
- `POST /recommendations/refresh/`
- `POST /recommendations/{id}/apply/`
- `POST /recommendations/{id}/dismiss/`

## Simulador

- `POST /simulator/run/`

Ejemplo:

```json
{
  "home": 1,
  "steps": 10,
  "seed": 42,
  "createDemoDevices": true
}
```

- Si no se proporciona `home`, el backend selecciona el primer hogar que el usuario pueda administrar.
- `createDemoDevices: true` registra medidores de energía, agua y gas de demostración si el hogar aún no los tiene.
- El simulador genera lecturas para medidores y termostatos existentes.

## Operación

- `GET /health/` — liveness y versión (`APP_VERSION` o el archivo `VERSION`).
- `GET /health/ready/` — readiness con comprobación de base de datos.
