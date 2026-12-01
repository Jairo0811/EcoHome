import { expect, test } from '@playwright/test';

import { createUser, login, openManagement, trackErrors } from './helpers';

test('un VIEWER consulta sin ver controles que producirían 403', async ({ page, request }) => {
  const errors = trackErrors(page);
  const owner = await createUser(request, 'owner');
  const viewer = await createUser(request, 'viewer');
  const home = await owner.post<{ id: number }>('/homes/', { name: 'Casa Compartida', address: '', timezone: 'America/Santo_Domingo' });
  await owner.post(`/homes/${home.id}/members/`, { username: viewer.username, role: 'VIEWER' });
  await owner.post('/simulator/run/', { home: home.id, steps: 3, createDemoDevices: true });
  await owner.post('/resources/limits/', { home: home.id, metric: 'ENERGY_KWH', daily_limit: '0.01', warning_percent: 80, active: true });
  await owner.post('/simulator/run/', { home: home.id, steps: 1 });

  await login(page, viewer.username);
  await expect(page.getByText('Resumen de Casa Compartida.')).toBeVisible();
  await expect(page.getByText('Solo lectura', { exact: true })).toBeVisible();
  // Hay alertas abiertas (límite superado) pero el VIEWER no puede resolverlas.
  await expect(page.locator('#alertas .device-row').first()).toBeVisible();

  await expect(page.getByRole('button', { name: 'Resolver' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Fuera' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Simular 10 ciclos' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Marcar como aplicada' })).toHaveCount(0);
  await expect(page.getByText('Solo propietarios y administradores pueden cambiar el modo.')).toBeVisible();

  await openManagement(page);
  await expect(page.getByRole('note')).toContainText('solo lectura');
  await expect(page.getByLabel(/Nombre del hogar/)).toBeDisabled();
  await page.getByRole('tab', { name: 'Dispositivos' }).click();
  await expect(page.getByText('Medidor eléctrico (demo)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Registrar dispositivo' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Eliminar/ })).toHaveCount(0);

  expect(errors).toEqual([]);
});
