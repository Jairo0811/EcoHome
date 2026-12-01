# Dependencias y evaluación de Dependabot (v1.2.0)

Revisión del 1 de diciembre de 2026. El CI de cada PR de Dependabot se había ejecutado sobre el código de **v1.1**. Por eso todas las actualizaciones se volvieron a probar sobre el código de **v1.2**:
- Backend: 68 pruebas en SQLite y en PostgreSQL 16, y arranque de gunicorn con los flags del Dockerfile.
- Frontend: typecheck, 33 pruebas, build, `npm audit` y 8 recorridos E2E.

| PR | Actualización | Tipo | Resultado sobre v1.2 | Decisión |
|---|---|---|---|---|
| #35 | djangorestframework 3.17.1 → 3.18.3 | menor | ✅ 68/68 | Incluida |
| #36 | psycopg 3.3.4 → 3.3.8 | parche | ✅ 68/68 en PostgreSQL 16 | Incluida |
| #38 | paho-mqtt 2.1.0 → 2.2.0 | menor | ✅ pruebas de servicio y listener | Incluida |
| #20 | gunicorn 23.0.0 → 26.2.0 | **mayor** | ✅ arranca con los flags del Dockerfile y `/health/` responde 200 | Incluida |
| #37 | Django 5.2.17 → 6.1.3 | **mayor** | ❌ en v1.1 (DRF 3.17 importa `cc_delim_re`, eliminado en 6.1). ✅ 68/68 junto con DRF 3.18.3 | **No incluida**: se mantiene 5.2 LTS (soporte hasta abril de 2028). La migración a 6.x es una decisión aparte |
| #23 | vite 8.1.0 → 8.3.0 | menor | 8.3.0 sigue afectada por avisos altos de `npm audit` | **Sustituida** por vite 8.4.0 (0 vulnerabilidades) |
| #25 | @vitejs/plugin-react 6.0.4 → 6.1.1 | menor | ✅ | Incluida |
| #24 | @testing-library/react 16.3.0 → 16.3.3 | parche | ✅ | Incluida |
| #31 | @testing-library/user-event 14.6.1 → 14.6.7 | parche | ✅ | Incluida |
| #30 | vitest 4.1.11 → 5.0.0 | **mayor** | ✅ 33/33 en una prueba aislada | **No incluida**: se usa vitest 4.1.12, que corrige el aviso de `@vitest/mocker`. Vitest 5 puede adoptarse después |
| #16 | actions/checkout 6 → 7 | mayor | ✅ CI | Incluida en el workflow |
| #17 | actions/setup-python 6 → 7 | mayor | ✅ CI | Incluida en el workflow |
| #18 | actions/setup-node 6 → 7 | mayor | ✅ CI | Incluida en el workflow |

Los PR de Dependabot **no se fusionaron**. Los marcados como «Incluida» o «Sustituida» quedan cubiertos por el PR de v1.2 y pueden cerrarse tras revisarlo. #37 (Django 6.1) y #30 (vitest 5) quedan pendientes de decisión.

## Reproducibilidad del frontend

- `frontend/package-lock.json` está versionado.
- Docker (`frontend/Dockerfile`) y CI instalan con `npm ci`.
- Se fija npm 11.19.1: con npm 10.9 `npm install` falla en este proyecto con `Cannot read properties of null (reading 'edgesOut')`.

## Herramientas de prueba

| Herramienta | Uso |
|---|---|
| Django `TestCase` | API, permisos, IoT, sesión (`python manage.py test`) |
| Vitest + Testing Library | Componentes y cliente HTTP (`npm run test`) |
| Playwright 1.57 | Recorridos E2E en Chromium (`npm run test:e2e`) |
