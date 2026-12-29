import { test, expect } from '@playwright/test'

test('catalog search respects accents, category, brand and exact barcodes', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('searchbox')
  await expect(page.getByRole('article')).toHaveCount(10)
  await page.getByRole('button', { name: 'Lácteos' }).click()
  await expect(page.getByRole('article')).toHaveCount(4)
  await search.fill('cafe')
  await expect(page.getByRole('heading', { name: 'No encontramos productos' })).toBeVisible()
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await search.fill('CAFE raiz')
  await expect(page.getByRole('article')).toContainText('Raíz Cordillera')
  await search.fill('9520000000011')
  await expect(page.getByRole('article')).toContainText('Grano Puente')
  await page.getByRole('button', { name: /Comparar marcas de Arroz/ }).click()
  const panel = page.getByRole('dialog')
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('Sur Albor')
  await expect(panel).toContainText('Grano Puente')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Comparar marcas de Arroz/ })).toBeFocused()
})

test('numbered pages preserve basket quantities, brand alternatives and filters', async ({
  page,
}) => {
  await page.goto('/')
  const list = page.getByRole('article')
  await expect(list).toHaveCount(10)
  await list
    .first()
    .getByRole('button', { name: /^Agregar/ })
    .click()
  await page.getByRole('button', { name: 'Página 3' }).click()
  await expect(list).toHaveCount(5)
  await expect(page.getByRole('button', { name: 'Página 3' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  await page.getByRole('button', { name: 'Optimizar mi lista' }).click()
  await expect(page.getByRole('button', { name: 'Editar mi lista' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Bebidas' }).click()
  await expect(list).toHaveCount(2)
  await expect(page.getByRole('navigation', { name: 'Páginas de productos' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Todos' }).click()
  await expect(page.getByRole('button', { name: 'Página 1' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('external identification requires a click and cannot insert an unpriced product', async ({
  page,
}) => {
  let requests = 0
  await page.route('**/api/v1/barcodes/*', (route) => {
    requests++
    return route.fulfill({
      json: {
        name: 'Aceite de oliva',
        sourceUrl: 'https://world.openfoodfacts.org/product/3017620422003',
      },
    })
  })
  await page.goto('/')
  await page.getByRole('searchbox').fill('3017620422003')
  const lookup = page.getByRole('button', { name: 'Buscar por código de barras' })
  await expect(lookup).toBeVisible()
  expect(requests).toBe(0)
  await lookup.click()
  await expect(page.getByRole('link', { name: /Open Food Facts/ })).toHaveAttribute(
    'href',
    'https://world.openfoodfacts.org/product/3017620422003',
  )
  await expect(page.getByRole('button', { name: /^Agregar/ })).toHaveCount(0)
  expect(requests).toBe(1)
})

test('failed catalog request can be retried', async ({ page }) => {
  await page.route('**/api/v1/catalog?*', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('No pudimos cargar')
  await page.getByRole('button', { name: 'Volver a intentar' }).click()
  await expect(page.getByRole('article')).toHaveCount(10)
})
test('a smaller budget retains all units and the final basket shows its total footprint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('searchbox').fill('arroz valle')
  await page.getByRole('button', { name: /^Agregar Arroz/ }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Agregar una unidad/ }).click()
  await expect(dialog).toContainText('$3.180')
  const budget = dialog.getByRole('spinbutton')
  await budget.fill('2500.5')
  await dialog.getByRole('button', { name: 'Optimizar mi lista' }).click()
  await expect(dialog.getByRole('alert')).toContainText('sin decimales')
  await budget.fill('2579')
  await dialog.getByRole('button', { name: 'Optimizar mi lista' }).click()
  await expect(dialog).toContainText('$2.580')
  await expect(dialog).toContainText(/no alcanza|necesitas|insuficiente|faltan/i)
  await dialog.getByRole('button', { name: 'Editar mi lista' }).click()
  await budget.fill('2580')
  await dialog.getByRole('button', { name: 'Optimizar mi lista' }).click()
  await expect(dialog).toContainText('Grano Puente')
  await expect(dialog).toContainText('2 × Arroz')
  await expect(dialog).toContainText('9.000 g')
  await expect(dialog).not.toContainText(
    /diferencia|garantizado|ahorraste|algoritmo|simulación|fuente de datos/i,
  )
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('tooltip')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog.getByRole('tooltip')).toBeHidden()
  await dialog.locator('summary').click()
  await expect(dialog).toContainText('$2.380')
  await expect(dialog).toContainText('Semana 3')
  await expect(page.getByRole('dialog')).toBeInViewport()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})

test('two brands that lead to the same product appear once with their combined quantity', async ({
  page,
}) => {
  await page.goto('/')
  for (const brand of ['valle', 'raíz']) {
    await page.getByRole('searchbox').fill('arroz ' + brand)
    await page.getByRole('button', { name: /^Agregar Arroz/ }).click()
  }
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Optimizar mi lista' }).click()
  const list = dialog.getByRole('list', { name: 'Lista de compras' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('2 × Arroz')
  await expect(list).toContainText('$2.580')
  await dialog.locator('summary').click()
  await expect(dialog.locator('details li')).toHaveCount(1)
  await expect(dialog.locator('details li')).toContainText('2 × Arroz')
})

test('cart survives a failed calculation and retries using the same items', async ({ page }) => {
  await page.route('**/api/v1/optimize', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/')
  await page.getByRole('searchbox').fill('avena')
  await page.getByRole('button', { name: /^Agregar Avena/ }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox').selectOption('balanced')
  const calculate = dialog.getByRole('button', { name: 'Optimizar mi lista' })
  await calculate.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  const request = page.waitForRequest('**/api/v1/optimize')
  await calculate.click()
  expect((await request).postDataJSON()).toEqual({
    items: [{ productId: 'oats-valle-lumbre', quantity: 1 }],
    priority: 'balanced',
    budget: 1390,
  })
  await expect(dialog.getByRole('button', { name: 'Editar mi lista' })).toBeVisible()
})

test('footer actions preserve the list, return focus and keep search accessible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 690 })
  await page.goto('/#store-footer')
  const footer = page.getByRole('contentinfo')
  await expect(footer).toBeInViewport({ ratio: 0.95 })
  const openHelp = footer.getByRole('button', { name: 'Ayuda' })
  await openHelp.click()
  const help = page.getByRole('dialog', { name: 'Ayuda con tu compra' })
  await help.getByText('¿Cómo fijo un presupuesto?').click()
  await expect(help.getByText(/escribe cuánto quieres gastar/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(openHelp).toBeFocused()
  await footer.getByRole('button', { name: 'Buscar productos' }).click()
  const search = page.getByRole('searchbox')
  await expect(search).toBeFocused()
  await expect(search).toBeInViewport()
  await search.fill('arroz')
  await page.getByRole('button', { name: /^Agregar Arroz/ }).click()
  await footer.getByRole('button', { name: 'Mi lista', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Arroz')
})
