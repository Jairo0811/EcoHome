# Política de seguridad de EcoHome

## Versiones soportadas

| Versión | Soporte |
|---|---|
| 1.2.x | ✅ Activo |
| 1.1.x | ⚠️ Solo correcciones críticas: actualiza a 1.2, que corrige el traslado de objetos entre hogares |
| < 1.1 | ❌ No soportado |

## Reporte responsable

No publiques credenciales, secretos, tokens JWT, datos personales, direcciones del hogar ni información de dispositivos IoT en issues públicos.

Ante una vulnerabilidad, documenta como mínimo el componente afectado, los pasos de reproducción, el impacto esperado y una prueba de concepto no destructiva. Evita explotar sistemas o dispositivos que no sean de tu propiedad o para los que no tengas autorización.

## Controles incluidos (1.2)

### Autorización por hogar

| Rol | Consultar | Operar alertas | Administrar configuración | Eliminar hogar |
|---|:-:|:-:|:-:|:-:|
| OWNER | ✅ | ✅ | ✅ | ✅ |
| ADMIN | ✅ | ✅ | ✅ | ❌ |
| MEMBER | ✅ | ✅ | ❌ | ❌ |
| VIEWER | ✅ | ❌ | ❌ | ❌ |

- *Administrar* incluye hogares, habitaciones, dispositivos, límites, reglas, miembros, modo de seguridad, comandos, simulador e ingesta HTTP.
- Las relaciones escribibles (`home`, `room`, `device`) solo aceptan objetos de hogares accesibles. Un identificador ajeno se trata como inexistente (400 o 404) y no revela si el objeto existe.
- En cada actualización se comprueban permisos sobre el hogar original **y** sobre el de destino.
- Las reglas de automatización solo pueden referenciar dispositivos del mismo hogar.
- Las pruebas negativas están en `backend/apps/homes/test_authorization.py`.

### Sesión JWT
- Access token de 30 minutos. El frontend lo renueva una sola vez aunque haya varias solicitudes o pestañas en curso, y cierra la sesión si la renovación es rechazada.
- Refresh token de 7 días, **sin rotación**: rotarlo con blacklist provocaba cierres de sesión si la página se recargaba durante una renovación. `POST /auth/logout/` lo revoca (`token_blacklist`).
- Login y registro con throttling dedicado (`AUTH_THROTTLE_RATE`, 10/min por defecto). El registro aplica los validadores de contraseña de Django.
- Los tokens se guardan en `localStorage`. Es una decisión de simplicidad propia de un proyecto académico; un despliegue real debería valorar cookies `HttpOnly` y una CSP estricta.

### IoT
- Las lecturas se validan antes de persistirlas: métrica, rango, unidad y fecha. Los duplicados se ignoran y el hogar del tópico debe coincidir con el del dispositivo.
- `external_id` solo admite `[A-Za-z0-9_.-]`, de modo que no puede alterar la jerarquía de tópicos MQTT.
- Los dispositivos sin mensajes pasan a OFFLINE automáticamente.

### Plataforma
Throttling de API, cookies seguras según el entorno, HSTS configurable, `X-Frame-Options`, `nosniff`, política de referer, secretos en variables de entorno, ejecución no-root del backend en Docker y CSV protegido contra inyección de fórmulas.

## Limitaciones conocidas (entorno de desarrollo)

- **Mosquitto acepta clientes anónimos.** Docker Compose publica el puerto solo en `127.0.0.1:1883` y los servicios internos usan la red de Compose. Cualquier proceso local puede publicar telemetría de un dispositivo si conoce su `external_id` y su hogar.
- No hay autenticación por dispositivo. Para un despliegue real hacen falta credenciales y una ACL por dispositivo que limite cada cliente a `ecohome/<hogar>/devices/<su id>`.

## Producción

Para despliegues reales:
- Habilita TLS.
- Usa contraseñas únicas para PostgreSQL y MQTT, y reemplaza todos los secretos de ejemplo.
- Desactiva `DEBUG` y limita `ALLOWED_HOSTS`.
- Configura Mosquitto con `allow_anonymous false`, `password_file`, `acl_file` y TLS.
- No expongas PostgreSQL ni MQTT a Internet.
