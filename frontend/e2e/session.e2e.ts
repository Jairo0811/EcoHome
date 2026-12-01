import { expect, test } from '@playwright/test';

import { createUser, login } from './helpers';

const EXPIRED_ACCESS = [
  btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  btoa(JSON.stringify({ exp: 1_000_000_000, token_type: 'access' })),
  'firma-invalida',
].join('.');

test('renueva el access token vencido y reintenta sin cerrar la sesión', async ({ page, request }) => {
  const user = await createUser(request, 'session');
  await user.post('/homes/', { name: 'Casa Sesión', address: '', timezone: 'America/Santo_Domingo' });
  await login(page, user.username);
  await expect(page.getByText('Resumen de Casa Sesión.')).toBeVisible();

  // Se sale de la app (recurso estático del mismo origen) para que su polling no
  // renueve antes de tiempo; después se vence el access y se vuelve a cargar.
  await page.goto('/favicon.png');
  await page.evaluate((token) => localStorage.setItem('ecohome.access', token), EXPIRED_ACCESS);
  const refreshCalls: string[] = [];
  page.on('request', (req) => { if (req.url().includes('/auth/token/refresh/')) refreshCalls.push(req.url()); });

  // Varias solicitudes concurrentes (dashboard completo) comparten una sola renovación.
  await page.goto('/');
  await expect(page.getByText('Resumen de Casa Sesión.')).toBeVisible();
  await expect.poll(() => refreshCalls.length).toBe(1);
  const access = await page.evaluate(() => localStorage.getItem('ecohome.access'));
  expect(access).not.toBe(EXPIRED_ACCESS);
});

test('vuelve al login con aviso cuando el refresh ya no es válido', async ({ page, request }) => {
  const user = await createUser(request, 'expired');
  await user.post('/homes/', { name: 'Casa Expirada', address: '', timezone: 'America/Santo_Domingo' });
  await login(page, user.username);
  await expect(page.getByText('Resumen de Casa Expirada.')).toBeVisible();

  await page.evaluate((token) => {
    localStorage.setItem('ecohome.access', token);
    localStorage.setItem('ecohome.refresh', 'refresh-revocado');
  }, EXPIRED_ACCESS);
  // La siguiente solicitud autenticada recibe 401 y la renovación es rechazada.
  await page.reload();

  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('Tu sesión expiró. Inicia sesión de nuevo.');
  expect(await page.evaluate(() => localStorage.getItem('ecohome.refresh'))).toBeNull();
});

test('cerrar sesión revoca el refresh token en el servidor', async ({ page, request }) => {
  const user = await createUser(request, 'logout');
  await user.post('/homes/', { name: 'Casa Logout', address: '', timezone: 'America/Santo_Domingo' });
  await login(page, user.username);
  await expect(page.getByText('Resumen de Casa Logout.')).toBeVisible();
  const refresh = await page.evaluate(() => localStorage.getItem('ecohome.refresh'));

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();

  const reuse = await request.post('/api/v1/auth/token/refresh/', { data: { refresh } });
  expect(reuse.status()).toBe(401);
});
