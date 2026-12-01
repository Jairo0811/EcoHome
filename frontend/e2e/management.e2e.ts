import { expect, test } from '@playwright/test';

import { createUser, login, openManagement, trackErrors } from './helpers';

test('CRUD de habitaciones, dispositivos, límites y miembros desde la interfaz', async ({ page, request }) => {
  const errors = trackErrors(page);
  const owner = await createUser(request, 'owner');
  const guest = await createUser(request, 'guest');
  await owner.post('/homes/', { name: 'Casa Gestión', address: '', timezone: 'America/Santo_Domingo' });

  await login(page, owner.username);
  await openManagement(page);

  // Habitaciones: crear y renombrar.
  await page.getByRole('tab', { name: 'Habitaciones' }).click();
  await page.getByLabel('Nueva habitación').fill('Estudio');
  await page.getByRole('button', { name: 'Añadir' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Habitación «Estudio» creada.' })).toBeVisible();
  await page.getByRole('button', { name: 'Renombrar Estudio' }).click();
  await page.getByLabel('Nombre de la habitación').fill('Oficina');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Oficina', { exact: true })).toBeVisible();

  // Dispositivos: validación local, alta, edición y baja con confirmación.
  await page.getByRole('tab', { name: 'Dispositivos' }).click();
  await page.getByRole('button', { name: 'Registrar dispositivo' }).click();
  await page.getByLabel('Nombre *').fill('Enchufe escritorio');
  await page.getByLabel('Identificador MQTT *').fill('id con espacios');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Usa letras, números, «-», «_» o «.» (sin espacios).')).toBeVisible();
  const externalId = `e2e-${Date.now()}`;
  await page.getByLabel('Identificador MQTT *').fill(externalId);
  await page.getByLabel('Habitación').selectOption({ label: 'Oficina' });
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText(/Dispositivo «Enchufe escritorio» registrado/)).toBeVisible();
  await expect(page.getByText('Nunca ha enviado datos')).toBeVisible();
  await expect(page.getByText('Fuera de línea')).toBeVisible();

  await page.getByRole('button', { name: 'Editar Enchufe escritorio' }).click();
  await page.getByLabel('Nombre *').fill('Enchufe oficina');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Dispositivo actualizado.')).toBeVisible();

  await page.getByRole('button', { name: 'Eliminar Enchufe oficina' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('telemetría histórica');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('Enchufe oficina', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Eliminar Enchufe oficina' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Sin dispositivos')).toBeVisible();

  // Límites diarios.
  await page.getByRole('tab', { name: 'Límites' }).click();
  const energy = page.getByRole('form', { name: 'Límite de Energía' });
  await energy.getByLabel('Límite por día (kWh)').fill('12.5');
  await energy.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Límite de energía guardado.')).toBeVisible();
  await expect(energy.getByText('Activo', { exact: true })).toBeVisible();

  // Miembros: invitar como solo lectura.
  await page.getByRole('tab', { name: 'Miembros' }).click();
  await page.getByLabel('Usuario existente').fill(guest.username);
  await page.getByRole('combobox', { name: /^Rol(?! de)/ }).selectOption('VIEWER');
  await page.getByRole('button', { name: 'Añadir' }).click();
  await expect(page.getByText(`${guest.username} ahora es solo lectura.`)).toBeVisible();

  expect(errors).toEqual([]);
});
