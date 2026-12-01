# Changelog

Todos los cambios relevantes de EcoHome se documentan en este archivo.

## [1.2.0] - 2026-12-01

### Seguridad
- **Aislamiento entre hogares en actualizaciones.** Antes, un ADMIN podía mover habitaciones, dispositivos, límites o reglas a cualquier hogar con `PATCH {"home": <id>}`. Ahora las relaciones escribibles solo aceptan objetos de hogares accesibles (un id ajeno responde 400) y se comprueban permisos sobre el hogar original y el de destino. Room, ResourceLimit y AutomationRule tienen el hogar inmutable. Un Device puede trasladarse entre hogares administrados y pierde la habitación del hogar anterior.
- Las reglas de automatización solo aceptan `deviceId` del mismo hogar y validan `threshold`, `operator`, `cooldownMinutes` y `severity`.
- Matriz de roles efectiva:
  - OWNER y ADMIN administran.
  - MEMBER opera alertas.
  - VIEWER solo consulta y ya no puede resolver alertas ni regenerar recomendaciones.
- La API de hogares expone `my_role` y `permissions`.
- Sesión JWT:
  - Logout con revocación (`/auth/logout/` + `token_blacklist`).
  - El refresh no rota, para evitar cierres de sesión por recargas o pestañas simultáneas.
  - Validadores de contraseña en el registro.
  - Throttling dedicado para login y registro.
- Mosquitto de desarrollo publicado solo en `127.0.0.1`.
- CSV con protección contra inyección de fórmulas.

### IoT y confiabilidad
- Validación compartida de lecturas:
  - Métrica, valor finito y en rango, y unidad normalizada.
  - Fecha ISO 8601, sin lecturas futuras ni de más de 90 días.
- Deduplicación de lecturas idénticas.
- El hogar del tópico MQTT debe coincidir con el del dispositivo.
- Semántica documentada: energía, agua y gas son **incrementos**, no contadores acumulados.
- `POST /telemetry/` usa la misma tubería de ingesta y evalúa límites y reglas.
- Detección de inactividad: un dispositivo pasa a OFFLINE tras `DEVICE_OFFLINE_AFTER_SECONDS` (300 s) y genera la alerta `DEVICE_OFFLINE`, que se resuelve sola al reconectar. Comando `mark_stale_devices`.
- `publish_command` espera la confirmación del broker (QoS 1) y la API responde 503 si no llega.
- Listener MQTT:
  - Reintenta la conexión inicial y recicla conexiones a la base de datos.
  - Descarta y registra los mensajes inválidos.
  - Tiene `restart: unless-stopped` en Compose.
- `status` y `last_seen_at` de los dispositivos son de solo lectura en la API. `external_id` se restringe a caracteres seguros para tópicos.

### Frontend
- Vista **Gestión** (`#/gestion`) para hogares, habitaciones, dispositivos, límites diarios y miembros, con confirmación de operaciones destructivas.
- Selector de hogar activo. Todos los módulos se filtran por hogar.
- Registro de cuenta y **onboarding** para usuarios sin hogares. El simulador puede registrar medidores de demostración (`createDemoDevices`).
- Renovación automática del access token:
  - Una sola renovación compartida entre solicitudes y pestañas.
  - Un solo reintento.
  - Aviso de sesión expirada.
- Los controles que el rol no permite no se muestran.
- Estados de carga, vacío y error con reintento.
- Consumo por periodo (24 h / 7 / 30 días).
- Analítica de energía, agua y gas.
- Descarga CSV autenticada.
- Accesibilidad:
  - Enlace para saltar al contenido, foco gestionado, pestañas navegables con flechas y diálogo modal accesible.
  - Contraste AA en textos atenuados.
- Navegación móvil de 8 destinos, verificada a 390×844 y 360×800.

### Calidad y mantenimiento
- Pruebas:
  - Backend: de 19 a 69. Incluye 23 pruebas negativas de autorización y 21 de IoT.
  - Frontend: de 14 a 33.
  - 8 recorridos E2E con Playwright.
- CI:
  - Integración con PostgreSQL 16.
  - Job E2E (Playwright + PostgreSQL).
  - `npm ci` con `package-lock.json`, también en Docker.
- Dependencias revisadas sobre el código de v1.2 (detalle en [`docs/DEPENDENCIAS.md`](docs/DEPENDENCIAS.md)). Django se mantiene en 5.2 LTS.
- `/health/` informa la versión real (antes respondía `1.0.0`).

### Compatibilidad
- Migraciones nuevas solo de `token_blacklist` (tablas nuevas). No se modifican datos existentes.
- `POST /iot/ingest/` responde 400 con `errors` ante lecturas inválidas. Un latido sin `metric` sigue siendo válido.

## [1.1.0] - 2026-09-04

### Calidad
- Se incorpora Vitest con Testing Library para pruebas automatizadas del frontend.
- Se añaden pruebas del flujo de autenticación y de las etiquetas de estado de dispositivos IoT.
- El CI ahora ejecuta typecheck, pruebas frontend, auditoría de dependencias de producción y build de Vite.
- Se añade Dependabot para dependencias Python, npm, GitHub Actions y Docker.

### Accesibilidad
- Se mejora la semántica de la pantalla de inicio de sesión con `aria-labelledby`, `aria-busy`, contenido decorativo oculto a lectores de pantalla y errores anunciados con `role="alert"`.

### Alcance
- EcoHome se mantiene como proyecto académico evolucionado y proyecto de portafolio; esta versión refuerza calidad y mantenibilidad sin convertirlo en un producto comercial.

## [1.0.0] - 2026-08-17

### Añadido
- Autenticación JWT, perfiles y aislamiento de datos por usuario.
- Gestión multiusuario de hogares, habitaciones y dispositivos con roles.
- Integración IoT mediante MQTT, listener de telemetría y comandos remotos.
- Monitoreo de electricidad, agua y gas con límites, históricos y comparativas.
- Alertas, automatizaciones y registro de ejecuciones.
- Seguridad inteligente con cámaras, sensores, modos de armado y eventos.
- Dashboard avanzado, analítica histórica y exportación CSV.
- Motor de recomendaciones basado en consumo, conectividad y seguridad.
- Simulador IoT integrado con la misma tubería de telemetría real.
- Contenedores Docker para frontend/backend, PostgreSQL, Mosquitto y listener MQTT.
- Health/readiness checks, throttling, cabeceras y cookies de seguridad, logging y CI.
- Documentación técnica de arquitectura, API y despliegue.
- Refinamiento final responsive y de accesibilidad de la interfaz.

### Producción
- Versión estable inicial: `1.0.0`.
- Backend servido con Gunicorn y frontend con Nginx.
- Validación CI de backend, frontend y Docker Compose.
