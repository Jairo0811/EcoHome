import { expect, test } from '@playwright/test';

import { PASSWORD, login, trackErrors, uniqueName } from './helpers';

test('registro → onboarding → dashboard, y los datos persisten tras cerrar sesión', async ({ page }) => {
  const errors = trackErrors(page);
  const username = uniqueName('nuevo');

  await page.goto('/');
  await page.getByRole('button', { name: 'Crear una cuenta' }).click();
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Correo electrónico').fill(`${username}@example.com`);
  await page.getByLabel(/^Contraseña/).fill(PASSWORD);
  await page.getByLabel('Confirmar contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();

  // Paso 1: el usuario sin hogares llega al onboarding.
  await expect(page.getByRole('heading', { name: 'Configura tu hogar' })).toBeVisible();
  await page.getByLabel(/Nombre del hogar/).fill('Casa E2E');
  await page.getByRole('button', { name: 'Crear hogar' }).click();

  // Paso 2: habitaciones sugeridas.
  await page.getByText('Dormitorio', { exact: true }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Paso 3: datos de demostración.
  await page.getByRole('button', { name: /Generar datos de demostración/ }).click();
  await expect(page.getByText(/3 medidores de demostración y 30 lecturas/)).toBeVisible();
  await page.getByRole('button', { name: 'Ir al dashboard' }).click();

  await expect(page.getByRole('heading', { level: 1, name: /Hola,/ })).toBeVisible();
  await expect(page.getByText('Resumen de Casa E2E.')).toBeVisible();
  await expect(page.getByText('3/3')).toBeVisible();
  await expect(page.getByText('Propietario', { exact: true })).toBeVisible();

  // Cerrar sesión e iniciar de nuevo: la configuración sigue ahí.
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
  await login(page, username);
  await expect(page.getByText('Resumen de Casa E2E.')).toBeVisible();
  await page.getByTitle('Gestión del hogar').click();
  await page.getByRole('tab', { name: 'Habitaciones' }).click();
  for (const room of ['Sala', 'Cocina', 'Dormitorio']) await expect(page.getByText(room, { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
