import { expect, test } from '@playwright/test'

test('installed shop can reload offline, edit the list and calculate when reconnected', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await expect(page.getByRole('article')).toHaveCount(12)
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/manifest.webmanifest')
  const manifest = await page.request.get('/manifest.webmanifest')
  const theme = await page.locator('.market-header').evaluate((header) => {
    const styles = getComputedStyle(header)
    return {
      theme_color: styles.getPropertyValue('--market-primary').trim(),
      background_color: styles.getPropertyValue('--market-canvas').trim(),
    }
  })
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', theme.theme_color)
  expect(await manifest.json()).toMatchObject({
    display: 'standalone',
    start_url: '/',
    scope: '/',
    ...theme,
  })
  await page.waitForFunction(() => {
    const snapshot = JSON.parse(localStorage.getItem('liquiverde:offline-catalog') || 'null')
    return (
      navigator.serviceWorker.controller && snapshot?.version === 2 && snapshot.items.length === 180
    )
  })
  const paths = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith('liquiverde:app:'))
    if (names.length !== 1) throw new Error('Expected one installed version')
    const cache = await caches.open(names[0])
    return (await cache.keys()).map((req) => new URL(req.url).pathname)
  })
  expect(paths).toEqual(
    expect.arrayContaining(['/index.html', '/icons/icon-192.png', '/icons/icon-512.png']),
  )
  expect(paths.some((path) => path.startsWith('/api/') || path.endsWith('.map'))).toBe(false)

  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.offline-info time')).toHaveAttribute('datetime', /^\d{4}-/)
  const lastPage = page.getByRole('button', { name: 'Página 15', exact: true })
  await lastPage.click()
  await expect(lastPage).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('article')).toHaveCount(12)
  await page
    .getByRole('searchbox', {
      name: 'Escribe el nombre de un producto, código o categoría',
      exact: true,
    })
    .fill('cafe raiz')
  await page
    .getByRole('button', {
      name: 'Elegir Café instantáneo en polvo de Raíz Cordillera',
      exact: true,
    })
    .click()
  await page.getByRole('button', { name: 'Agregar a mi lista' }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Agregar una unidad/ }).click()
  await expect(dialog.locator('output')).toHaveText('2')
  await expect(dialog).toContainText('cuando recuperes la conexión')
  await expect(dialog.getByRole('button', { name: 'Optimizar compra' })).toHaveCount(0)
  await context.setOffline(false)
  await expect(
    dialog.getByRole('button', { name: /^(Optimizar compra|Ir a pagar)$/ }),
  ).toBeVisible()
  await expect(dialog.locator('output')).toHaveText('2')
  await expect(page.locator('.offline-info')).toHaveCount(0)
})

test('invalid local data cannot turn into a catalog or an invented update date', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.waitForFunction(
    () => navigator.serviceWorker.controller && localStorage.getItem('liquiverde:offline-catalog'),
  )
  await page.evaluate(() => localStorage.setItem('liquiverde:offline-catalog', '{'))
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('descargar el catálogo')
  await expect(page.locator('.offline-info time')).toHaveCount(0)
  await expect(page.getByRole('article')).toHaveCount(0)
})
