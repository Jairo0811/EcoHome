<p align="center">
  <img src="docs/images/EcoHome-logo.png" alt="Logo de EcoHome" width="720" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/UNAPEC-ISO--500-003B70?style=for-the-badge" alt="UNAPEC ISO-500">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Versi%C3%B3n-1.2.0-2EA44F?style=for-the-badge" alt="Versión 1.2.0">
  <img src="https://img.shields.io/badge/Estado-Proyecto%20estable-2EA44F?style=for-the-badge" alt="Estado: proyecto estable">
  <img src="https://img.shields.io/badge/Tipo-Portafolio-6F42C1?style=for-the-badge" alt="Proyecto de portafolio">
</p>

<p align="center">
  <a href="https://github.com/Jairo0811/EcoHome/actions/workflows/ci.yml">
    <img src="https://github.com/Jairo0811/EcoHome/actions/workflows/ci.yml/badge.svg" alt="CI">
  </a>
</p>

<p align="center">
  <strong>Plataforma inteligente para monitoreo de recursos, automatización, IoT y seguridad del hogar.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/MQTT-Eclipse%20Mosquitto-660066?style=flat-square&logo=eclipsemosquitto&logoColor=white" alt="MQTT">
  <img src="https://img.shields.io/badge/API-Django%20REST%20Framework-A30000?style=flat-square&logo=django&logoColor=white" alt="Django REST Framework">
  <img src="https://img.shields.io/badge/Auth-JWT-000000?style=flat-square&logo=jsonwebtokens&logoColor=white" alt="JWT">
</p>

> 🎓 **Origen académico:** EcoHome nació como proyecto final de **Ingeniería de Requisitos (ISO-500)** en la **Universidad APEC (UNAPEC)** durante el período **Septiembre - Diciembre 2024**. La versión `1.2.0` conserva ese origen y lo evoluciona a un proyecto full-stack funcional, reproducible y mantenible.

---

## ✨ Qué es EcoHome

EcoHome centraliza la administración de un hogar inteligente: usuarios, habitaciones, dispositivos IoT, consumo de electricidad/agua/gas, seguridad, alertas, automatizaciones, analítica histórica, recomendaciones y simulación de telemetría.

La aplicación está diseñada con separación de responsabilidades y módulos independientes para facilitar mantenimiento, pruebas y evolución futura.

### 📌 Estado y alcance

EcoHome se mantiene deliberadamente como **proyecto académico evolucionado y proyecto de portafolio**. Su objetivo es demostrar arquitectura full-stack, integración IoT, seguridad, automatización, pruebas y prácticas DevOps; no se presenta como un servicio comercial ni como una plataforma pública con SLA.

La configuración incluida prioriza una experiencia local reproducible. Antes de exponer el sistema a Internet deben endurecerse secretos, hosts, TLS y especialmente la autenticación/ACL del broker MQTT, tal como se documenta en [`SECURITY.md`](SECURITY.md).

## ✅ Capacidades de la versión 1.2

- 🔐 Registro desde la interfaz, autenticación JWT con renovación automática y cierre de sesión con revocación.
- 🏠 Hogares multiusuario con roles (propietario, administrador, miembro y solo lectura) y aislamiento de datos verificado con pruebas negativas.
- 🧭 Asistente de configuración inicial y vista **Gestión** para hogares, habitaciones, dispositivos, límites y miembros.
- 🚪 Habitaciones y catálogo de dispositivos inteligentes con detección automática de desconexión.
- 📡 Comunicación MQTT, listener de telemetría y comandos remotos.
- ⚡ Monitoreo de energía, 💧 agua y 🔥 gas.
- 🎯 Límites de consumo, umbrales e históricos.
- 🚨 Alertas y reglas de automatización con cooldown e historial de ejecución.
- 🛡️ Modos de seguridad, cámaras, sensores de movimiento/puerta y eventos.
- 📊 Dashboard, KPIs, tendencias y exportación CSV.
- ✨ Recomendaciones inteligentes basadas en consumo, conectividad y seguridad.
- 🧪 Simulador IoT reproducible para probar el sistema sin hardware físico.
- 🎨 Interfaz responsive rediseñada con identidad visual EcoHome y Font Awesome.
- 🐳 Entorno completo con Docker Compose, PostgreSQL, Mosquitto, Gunicorn y Nginx.
- ✅ CI para Django (SQLite y PostgreSQL), React/TypeScript, E2E con Playwright, auditoría npm y validación de infraestructura.
- ♿ Navegación por teclado, foco gestionado y contraste AA.
- 🔄 Dependabot para mantenimiento periódico de dependencias.

### 🆕 Novedades incorporadas en `v1.2.0`

- 🛡️ **Aislamiento entre hogares reforzado:** ya no es posible mover habitaciones, dispositivos, límites o reglas a un hogar ajeno, y las reglas solo aceptan dispositivos del mismo hogar. Todo está cubierto por pruebas negativas.
- 👥 **Roles reales en la interfaz:** cada usuario ve su rol y solo los controles que puede usar. Un usuario de solo lectura no ve botones que fallarían.
- 🧭 **Primer uso sin comandos:** registro, asistente de configuración y gestión completa desde la interfaz.
- 🔑 **Sesión JWT confiable:** renovación automática compartida entre solicitudes y pestañas, aviso de sesión expirada y logout que revoca el token.
- 📡 **Ingesta IoT validada:** unidades, rangos, fechas y duplicados. Dispositivos `OFFLINE` tras 5 minutos sin datos, con alerta automática.
- 📊 **Dashboard por hogar:** selector de hogar activo, consumo por periodo, analítica de energía, agua y gas, descarga CSV y estados de carga, vacío y error.
- 📱 **Móvil verificado** a 390×844 y 360×800 px sin desbordamiento.
- 🧪 **Calidad:**
  - 69 pruebas backend (antes 19), también ejecutadas sobre PostgreSQL 16 en CI.
  - 33 pruebas frontend (antes 14).
  - 8 recorridos E2E con Playwright.
  - Instalación reproducible con `package-lock.json` y `npm ci`.

Detalle completo en [`CHANGELOG.md`](CHANGELOG.md).

---

## 🧱 Arquitectura

```text
React 19 + TypeScript + Vite
             │
             │ HTTPS / JSON
             ▼
Django 5 + DRF + SimpleJWT
             │
      ┌──────┴───────┐
      ▼              ▼
 PostgreSQL       MQTT / Mosquitto
                     │
                     ▼
               Dispositivos IoT
```

El backend está organizado en aplicaciones Django modulares: `accounts`, `homes`, `devices`, `iot`, `resources`, `automation`, `security`, `reports`, `recommendations`, `simulator`, `dashboard` y `core`.

Documentación ampliada: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## 🧱 Stack tecnológico

### ⚙️ Backend

<p>
  <img src="https://skillicons.dev/icons?i=python,django" alt="Python y Django" />
</p>

- Python 3.13
- Django 5.2
- Django REST Framework 3.17
- SimpleJWT
- Gunicorn
- Paho MQTT

### 🎨 Frontend

<p>
  <img src="https://skillicons.dev/icons?i=react,ts,vite" alt="React, TypeScript y Vite" />
</p>

- React 19
- TypeScript 7
- Vite 8
- Font Awesome
- Vitest
- Testing Library
- Nginx para producción/demo contenedorizada

### 🗄️ Datos e IoT

<p>
  <img src="https://skillicons.dev/icons?i=postgres" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/MQTT-Eclipse%20Mosquitto-660066?style=flat-square&logo=eclipsemosquitto&logoColor=white" alt="MQTT y Eclipse Mosquitto" />
</p>

- PostgreSQL 16
- Eclipse Mosquitto 2
- MQTT

### 🧰 DevOps

<p>
  <img src="https://skillicons.dev/icons?i=docker,nginx,github,githubactions" alt="Docker, Nginx, GitHub y GitHub Actions" />
</p>

- Docker / Docker Compose
- GitHub Actions
- Dependabot
- Health/readiness checks

---

## 🚀 Ejecutar con Docker

```bash
git clone https://github.com/Jairo0811/EcoHome.git
cd EcoHome
cp .env.example .env
docker compose up --build -d
```

Abre `http://localhost:8080`, elige **Crear una cuenta** y sigue el asistente para configurar tu primer hogar.

Verifica los servicios:

```bash
docker compose ps
curl http://localhost:8080/api/v1/health/
curl http://localhost:8080/api/v1/health/ready/
```

Para apagar:

```bash
docker compose down
```

Consulta [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) antes de cualquier despliegue externo.

---

## 🧪 Desarrollo y pruebas

### ⚙️ Backend

<p>
  <img src="https://skillicons.dev/icons?i=python,django" alt="Python y Django" />
</p>

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py test
python manage.py runserver
```

### 🎨 Frontend

<p>
  <img src="https://skillicons.dev/icons?i=react,ts,vite" alt="React, TypeScript y Vite" />
</p>

```bash
cd frontend
npm ci            # instala exactamente lo indicado en package-lock.json (npm 11)
npm run typecheck
npm run test
npm run build
npm run dev
```

Pruebas E2E con Playwright. Arrancan Django y Vite si no están en marcha:

```bash
cd frontend
npx playwright install chromium
E2E_PYTHON=../backend/.venv/bin/python npm run test:e2e
```

Para ejecutar el backend contra PostgreSQL, define `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER` y `POSTGRES_PASSWORD`. Sin ellas se usa SQLite.

También puedes ejecutar el quality gate local completo:

```bash
npm run check
```

El CI ejecuta:
- Backend: system checks de Django, verificación de migraciones y tests en SQLite y en **PostgreSQL 16**.
- Frontend: typecheck, tests, auditoría de dependencias npm de producción y build de Vite.
- **Recorridos E2E con Playwright** contra PostgreSQL.
- Validación de Docker Compose.

---

## 📡 IoT y simulador

Tópicos MQTT principales:

```text
ecohome/{home_id}/devices/{external_id}
ecohome/{home_id}/devices/{external_id}/commands
```

Listener:

```bash
cd backend
python manage.py run_mqtt_listener
```

Simulador:

```bash
python manage.py simulate_iot --home 1 --steps 10 --seed 42
```

El simulador utiliza el mismo pipeline de ingesta que los dispositivos reales, por lo que alimenta dashboards, límites, alertas y automatizaciones. Desde la interfaz, el asistente inicial puede registrar medidores de demostración.

Formato de mensaje (el hogar del tópico debe ser el del dispositivo):

```json
{ "metric": "ENERGY_KWH", "value": 0.42, "unit": "kWh", "recorded_at": "2026-12-01T10:00:00Z" }
```

- Las lecturas de **energía, agua y gas son incrementos** (consumo desde la lectura anterior), no el valor acumulado del contador.
- Las lecturas inválidas o duplicadas se descartan.
- Un dispositivo sin mensajes durante `DEVICE_OFFLINE_AFTER_SECONDS` (300 s) pasa a `OFFLINE`. También puedes forzar el barrido con `python manage.py mark_stale_devices`.

---

## 🔌 API

La API vive bajo `/api/v1`. Sus áreas principales son:

```text
/auth/
/homes/
/rooms/
/devices/
/telemetry/
/iot/
/resources/
/automation/
/security/
/reports/
/recommendations/
/simulator/
/dashboard/
/health/
```

Referencia ampliada: [`docs/API.md`](docs/API.md).

---

## 🔒 Seguridad

EcoHome aplica autorización por hogar con roles (OWNER, ADMIN, MEMBER y VIEWER) validada tanto sobre el objeto como sobre el hogar de destino, JWT con revocación al cerrar sesión, throttling de API y de login, configuración segura por variables de entorno, cookies seguras según entorno, HSTS configurable, protección contra framing/sniffing y ejecución no-root del backend en contenedores.

El broker MQTT incluido en Compose permite conexiones anónimas para facilitar el desarrollo local y solo se publica en `127.0.0.1`. **Debe configurarse con autenticación, ACL y TLS antes de exponerlo en producción**. Consulta [`SECURITY.md`](SECURITY.md).

---

## 🎓 Información académica

| Información | Detalle |
|---|---|
| 🏢 Empresa académica | **Soluciones Tech** |
| 📖 Asignatura | **Ingeniería de Requisitos (ISO-500)** |
| 👨‍🏫 Profesor | **Ing. Eddy G. Alcantara Solano** |
| 🏫 Institución | **Universidad APEC (UNAPEC)** |
| 📅 Período académico | **Septiembre - Diciembre 2024** |
| 📁 Tipo de entrega | **Proyecto Final** |

### 👥 Equipo académico original

| 👤 Integrante | 🆔 Matrícula |
|---|---|
| 👨🏻‍💻 Andrés Beltré | A00113462 |
| 👨🏻‍💻 Rafael Antonio De Leon Dominguez | A00113515 |
| 👨🏻‍💻 Francis Jairo Matías Rosario | A00115261 |

## 🧭 Continuidad académica

La continuidad se documenta únicamente cuando existe una coincidencia verificable por estudiante o profesor. Dentro de los proyectos actualmente documentados no se ha verificado una segunda coincidencia inequívoca de Andrés Beltré o Rafael Antonio De Leon Dominguez con Francis Jairo Matías Rosario, ni una segunda asignatura con **Ing. Eddy G. Alcantara Solano**.

---

## 🗺️ Evolución completada

| Fase | Resultado |
|---|---|
| 0 | Recuperación, análisis y planificación |
| 1 | Base full-stack y dashboard inicial |
| 2 | Autenticación e identidad |
| 3 | Hogares, habitaciones, miembros y dispositivos |
| 4 | MQTT, IoT y telemetría |
| 5 | Recursos: electricidad, agua y gas |
| 6 | Alertas y automatizaciones |
| 7 | Seguridad inteligente |
| 8 | Analítica, históricos y reportes |
| 9 | Recomendaciones inteligentes |
| 10 | Simulador IoT |
| 11 | Hardening, CI y despliegue reproducible |
| 12 | UI/UX final, documentación y `v1.0.0` |
| 13 | Quality hardening: tests frontend, accesibilidad, auditoría y mantenimiento · `v1.1.0` |
| 14 | Auditoría de seguridad, administración desde la UI, onboarding, sesión JWT, E2E y PostgreSQL en CI · `v1.2.0` |

**EcoHome 1.2 está funcionalmente completo dentro del alcance definido como proyecto académico evolucionado y de portafolio.**

---

## 📚 Documentación

- [Arquitectura](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Despliegue](docs/DEPLOYMENT.md)
- [Dependencias y evaluación de Dependabot](docs/DEPENDENCIAS.md)
- [Seguridad](SECURITY.md)
- [Historial de cambios](CHANGELOG.md)

---

<p align="center">
  <strong>EcoHome v1.2.0 · Universidad APEC (UNAPEC) · Proyecto académico evolucionado y proyecto de portafolio</strong>
</p>
