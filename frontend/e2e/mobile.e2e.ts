import { expect, test, type Page } from '@playwright/test';

import { createUser, login, openManagement, trackErrors } from './helpers';

async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test('dashboard y gestión utilizables en móvil sin desbordamiento', async ({ page, request }) => {
  const errors = trackErrors(page);
  const owner = await createUser(request, 'mobile');
  const home = await owner.post<{ id: number }>('/homes/', { name: 'Casa Móvil con nombre largo', address: '', timezone: 'America/Santo_Domingo' });
  await owner.post('/homes/', { name: 'Segunda casa', address: '', timezone: 'America/Santo_Domingo' });
  await owner.post('/simulator/run/', { home: home.id, steps: 2, createDemoDevices: true });

  await login(page, owner.username);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Hogar activo').selectOption({ label: 'Casa Móvil con nombre largo' });
  await expect(page.getByText('3/3')).toBeVisible();
  expect(await horizontalOverflow(page)).toBe(0);

  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  await expect(nav).toBeInViewport();
  await expect(nav.getByRole('button')).toHaveCount(8);

  await openManagement(page);
  for (const tab of ['Dispositivos', 'Límites', 'Miembros']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByRole('tabpanel')).toBeVisible();
    expect(await horizontalOverflow(page), `pestaña ${tab}`).toBe(0);
  }
  expect(errors).toEqual([]);
});
