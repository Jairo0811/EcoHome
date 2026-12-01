import { defineConfig, devices } from '@playwright/test';

/**
 * Recorridos E2E contra la aplicación real: Django (API) + Vite (frontend con proxy /api).
 *
 * - Local: con ambos servidores ya en marcha se reutilizan; si no, se inician.
 * - CI: el job e2e levanta PostgreSQL y define E2E_PYTHON.
 * Variables: E2E_BASE_URL, E2E_PYTHON (python del backend), E2E_SKIP_WEBSERVER=1.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173';
const python = process.env.E2E_PYTHON ?? 'python';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'es-DO',
    timezoneId: 'America/Santo_Domingo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: '**/mobile.e2e.ts' },
    { name: 'movil-390', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true }, testMatch: '**/mobile.e2e.ts' },
    { name: 'movil-360', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 800 }, hasTouch: true }, testMatch: '**/mobile.e2e.ts' },
  ],
  webServer: process.env.E2E_SKIP_WEBSERVER ? undefined : [
    {
      command: `${python} manage.py migrate --noinput && ${python} manage.py runserver 127.0.0.1:8000 --noreload`,
      cwd: '../backend',
      url: 'http://127.0.0.1:8000/api/v1/health/',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { DJANGO_DEBUG: 'true', AUTH_THROTTLE_RATE: '1000/min' },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort',
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
