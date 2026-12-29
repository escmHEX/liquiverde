import { test, expect } from '@playwright/test'

test('stores load on demand, match unaccented names and keep the selected pin and route together', async ({
  page,
  context,
}) => {
  let tiles = 0
  await page.route('https://tile.openstreetmap.org/**', (route) => {
    tiles++
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
    })
  })
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: -36.82, longitude: -73.05 })
  await page.goto('/')
  const trigger = page.getByRole('button', { name: 'Tiendas', exact: true })
  await expect(trigger).toBeVisible()
  expect(tiles).toBe(0)
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Tiendas' })
  await expect(dialog.locator('.place')).toHaveCount(27)
  await expect.poll(() => tiles).toBeGreaterThan(0)
  const selected = dialog.locator('.place[aria-pressed=true]')
  await dialog.locator('.shop-pin[title="Recoleta"]').click()
  await expect(selected).toContainText('Recoleta')
  await dialog.getByRole('textbox').fill('nunoa')
  await expect(selected).toContainText('Ñuñoa')
  await expect(dialog.locator('.shop-pin.active')).toHaveAttribute('title', 'Ñuñoa')
  await dialog.getByRole('textbox').fill('xyz')
  await dialog.getByText('Ver todas las tiendas').click()
  await dialog.getByText('Cerca de mí').click()
  await expect(selected).toContainText('Concepción')
  await expect(dialog.getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute(
    'href',
    'https://www.google.com/maps/dir/?api=1&destination=-36.827,-73.051',
  )
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})

test('the store directory is usable offline on a small screen', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 600 })
  await page.goto('/')
  await page.waitForFunction(
    () => navigator.serviceWorker.controller && localStorage.getItem('liquiverde:offline-catalog'),
  )
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Tiendas', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Tiendas' })
  await expect(dialog).toContainText('El mapa necesita conexión')
  await dialog.getByRole('textbox').fill('puna')
  await expect(dialog).toContainText('No encontramos tiendas')
  await dialog.getByRole('textbox').fill('punta arenas')
  await expect(dialog.locator('.place')).toHaveText(/Punta Arenas/)
  await expect(dialog.getByRole('link', { name: 'Cómo llegar' })).toHaveCount(0)
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
})
