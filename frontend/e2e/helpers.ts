import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const PASSWORD = 'EcoHome-E2E-2026!';

export function uniqueName(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

/** Crea un usuario por API y devuelve un cliente autenticado mínimo. */
export async function createUser(request: APIRequestContext, prefix = 'e2e') {
  const username = uniqueName(prefix);
  const register = await request.post('/api/v1/auth/register/', { data: { username, email: `${username}@example.com`, password: PASSWORD } });
  expect(register.status(), await register.text()).toBe(201);
  const token = await request.post('/api/v1/auth/token/', { data: { username, password: PASSWORD } });
  const { access } = await token.json() as { access: string };
  const headers = { Authorization: `Bearer ${access}` };
  return {
    username,
    headers,
    async post<T>(path: string, data: unknown): Promise<T> {
      const response = await request.post(`/api/v1${path}`, { data, headers });
      expect(response.ok(), `${path}: ${await response.text()}`).toBeTruthy();
      return response.json() as Promise<T>;
    },
  };
}

export async function login(page: Page, username: string, password = PASSWORD) {
  await page.goto('/');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

export async function openManagement(page: Page) {
  await page.getByTitle('Gestión del hogar').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Configuración del hogar' })).toBeVisible();
}

/** Registra errores de consola y fallos de página para comprobarlos al final. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Los 401/403/404 esperados en pruebas negativas aparecen como errores de red.
    if (message.type() === 'error' && !/status of (401|403|404)/.test(message.text())) errors.push(message.text());
  });
  return errors;
}
