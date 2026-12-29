import { test, expect, type Page } from '@playwright/test'
import type { OptimizationRequest } from '@liquiverde/shared'

const searchLabel = 'Escribe el nombre de un producto, código o categoría'

async function addProduct(page: Page, name: string, brand: string) {
  const choose = page.getByRole('button', { name: 'Elegir ' + name + ' de ' + brand, exact: true })
  await choose.click()
  const dialog = page.getByRole('dialog', { name: 'Elegir producto' })
  await dialog.getByRole('button', { name: 'Agregar a mi lista', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.shop-notice')).toContainText('a tu lista.')
  await expect(choose).toBeFocused()
}

async function openOptimization(page: Page) {
  await page.getByRole('button', { name: 'Optimizar compra', exact: true }).click()
  return page.getByRole('dialog', { name: 'Optimizar compra' })
}

test('catalog search respects accents, category, brand and exact barcodes', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: searchLabel, exact: true })
  await expect(search).toHaveAttribute('placeholder', searchLabel)
  const cards = page.getByRole('article')
  await expect(cards).toHaveCount(12)
  await page.getByRole('button', { name: 'Lácteos', exact: true }).click()
  await expect(cards).toHaveCount(12)
  await search.fill('cafe instantaneo en polvo raiz cordillera')
  await expect(page.getByRole('heading', { name: 'No encontramos productos' })).toBeVisible()
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await search.fill('CAFE raiz')
  await expect(
    cards.getByRole('button', {
      name: 'Elegir Café instantáneo en polvo de Raíz Cordillera',
      exact: true,
    }),
  ).toBeVisible()

  await search.fill('9520000000011')
  await expect(cards).toHaveCount(1)
  const compare = cards.getByRole('button', {
    name: 'Ver alternativas de Arroz grado 1 grano largo de Grano Puente',
    exact: true,
  })
  await compare.click()
  const panel = page.getByRole('dialog', { name: 'Elegir producto' })
  await expect(panel.getByRole('radio')).toHaveCount(4)
  await expect(panel).toContainText('Sur Albor')
  await expect(panel).toContainText('Grano Puente')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(compare).toBeFocused()
})

test('numbered pages preserve basket quantities and reset when switching categories', async ({
  page,
}) => {
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: searchLabel, exact: true })
  const cards = page.getByRole('article')
  await expect(cards).toHaveCount(12)
  await search.fill('leche entera grano puente')
  await addProduct(page, 'Leche entera UHT', 'Grano Puente')
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()

  const pagination = page.getByRole('navigation', { name: 'Páginas de productos' })
  const firstPage = pagination.getByRole('button', { name: 'Página 1', exact: true })
  const thirdPage = pagination.getByRole('button', { name: 'Página 3', exact: true })
  await thirdPage.click()
  await expect(thirdPage).toHaveAttribute('aria-current', 'page')
  await expect(cards).toHaveCount(12)

  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Mi lista' })
  const original = dialog.getByRole('list', { name: 'Productos de mi lista' })
  await expect(original.getByLabel('Cantidad de Leche entera UHT de Grano Puente')).toHaveText('1')
  await expect(dialog.getByRole('button', { name: 'Optimizar compra', exact: true })).toBeEnabled()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Bebidas', exact: true }).click()
  await expect(firstPage).toHaveAttribute('aria-current', 'page')
  await expect(cards).toHaveCount(12)
  await expect(thirdPage).toBeVisible()
  await expect(pagination.getByRole('button', { name: 'Página 4', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Todos', exact: true }).click()
  await expect(firstPage).toHaveAttribute('aria-current', 'page')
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
  await page.getByRole('searchbox', { name: searchLabel, exact: true }).fill('3017620422003')
  const lookup = page.getByRole('button', { name: 'Buscar por código de barras' })
  await expect(lookup).toBeVisible()
  expect(requests).toBe(0)
  await lookup.click()
  await expect(page.getByRole('link', { name: /Open Food Facts/ })).toHaveAttribute(
    'href',
    'https://world.openfoodfacts.org/product/3017620422003',
  )
  await expect(page.getByRole('button', { name: /^Elegir / })).toHaveCount(0)
  expect(requests).toBe(1)
})

test('failed catalog request can be retried', async ({ page }) => {
  await page.route('**/api/v1/catalog?*', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('No pudimos cargar')
  await page.getByRole('button', { name: 'Volver a intentar' }).click()
  await expect(page.getByRole('article')).toHaveCount(12)
})
test('an empty list never requests a suggestion', async ({ page }) => {
  let requests = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/optimize')) requests++
  })

  await page.goto('/')
  const openList = page.getByRole('button', { name: /^Mi lista,/ })
  await openList.click()
  const dialog = page.getByRole('dialog', { name: 'Mi lista' })
  await expect(
    dialog.getByRole('heading', { name: 'Aún no tienes productos en tu lista' }),
  ).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Optimizar compra', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Explorar productos' }).click()
  await expect(openList).toBeFocused()
  expect(requests).toBe(0)
})

test('the list keeps the original total until optimization is applied', async ({ page }) => {
  const requests: OptimizationRequest[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/optimize')) requests.push(request.postDataJSON())
  })

  await page.goto('/')
  await page
    .getByRole('searchbox', { name: searchLabel, exact: true })
    .fill('leche entera grano puente')
  await addProduct(page, 'Leche entera UHT', 'Grano Puente')
  await addProduct(page, 'Leche entera UHT', 'Grano Puente')
  expect(requests).toHaveLength(0)

  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const basket = page.getByRole('dialog', { name: 'Mi lista' })
  const original = basket.getByRole('list', { name: 'Productos de mi lista' })
  await expect(original).toContainText('Grano Puente')
  await expect(original.getByLabel(/^Cantidad de Leche entera UHT/)).toHaveText('2')
  await expect(original).toContainText('$2.320')
  await expect(basket.getByText('Preferencias', { exact: true })).toHaveCount(0)
  await expect(basket.getByRole('button', { name: 'Optimizar compra' })).toBeVisible()
  expect(requests).toHaveLength(1)
  await basket.getByRole('button', { name: 'Optimizar compra', exact: true }).click()

  const dialog = page.getByRole('dialog', { name: 'Optimizar compra' })
  await expect(dialog.getByRole('heading', { name: 'Propuesta de compra' })).toBeVisible()
  const list = dialog.getByRole('list', { name: 'Cambios de marca' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('2 × Leche entera UHT')
  await expect(list).toContainText('Valle Lumbre')
  await expect(list).toContainText('Grano Puente')
  await expect(list).toContainText('$1.980')
  const saving = dialog.locator('.purchase-saving')
  await expect(saving.locator('dt')).toContainText('Ahorras')
  await expect(saving.locator('dd')).toHaveText('$340')
  await expect(dialog.locator('.purchase-total dd')).toHaveText('$1.980')
  expect(requests).toEqual([
    {
      items: [{ productId: 'milk-grano-puente', quantity: 2 }],
      priority: 'balanced',
      budget: 2320,
    },
  ])

  await expect(saving.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  const sustainability = dialog.locator('dt').filter({ hasText: 'Sostenibilidad' })
  await expect(sustainability.locator('svg.green-leaf')).toHaveAttribute('aria-hidden', 'true')
  const footprint = dialog.locator('dt').filter({ hasText: 'Huella estimada' })
  await expect(footprint.locator('svg.co2-icon')).toHaveAttribute('aria-hidden', 'true')
  await dialog.getByText('Preferencias', { exact: true }).click()
  const budget = dialog.getByRole('spinbutton', { name: 'Presupuesto en pesos (opcional)' })
  await expect(budget).toHaveValue('')
  await expect(dialog.getByRole('combobox', { name: '¿Qué quieres priorizar?' })).toContainText(
    'Equilibrar precio y sostenibilidad',
  )
  await budget.fill('5000')
  expect(requests).toHaveLength(1)

  const cappedRequest = page.waitForRequest('**/api/v1/optimize')
  await dialog.getByRole('button', { name: 'Aplicar preferencias' }).click()
  expect((await cappedRequest).postDataJSON()).toEqual(requests[0])
  await expect(list).toContainText('2 × Leche entera UHT')
  await expect(saving.locator('dd')).toHaveText('$340')
  expect(requests).toHaveLength(2)

  await list.getByRole('button', { name: 'Mantener Grano Puente para Leche entera UHT' }).click()
  await expect(list).toHaveCount(0)
  await expect(dialog.locator('.purchase-total dd')).toHaveText('$2.320')
  await expect(dialog.getByRole('button', { name: 'Usar propuesta', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Restaurar propuesta', exact: true }).click()
  await expect(list).toContainText('Valle Lumbre')
  await expect(dialog.locator('.purchase-saving dd')).toHaveText('$340')

  await dialog.getByRole('button', { name: 'Usar propuesta', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Revisa tu pedido' })
  const order = review.getByRole('list', { name: 'Productos del pedido' })
  await expect(order).toContainText('2 × Leche entera UHT')
  await expect(order).toContainText('Valle Lumbre')
  await expect(order).toContainText('$1.980')
  expect(requests).toHaveLength(2)
})

test('an already cheapest milk keeps its quantity and shows zero savings', async ({ page }) => {
  await page.goto('/')
  await page
    .getByRole('searchbox', { name: searchLabel, exact: true })
    .fill('leche entera valle lumbre')
  await addProduct(page, 'Leche entera UHT', 'Valle Lumbre')
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const cart = page.getByRole('dialog', { name: 'Mi lista' })
  await cart.getByRole('button', { name: 'Ir a pagar' }).click()
  await expect(page.getByRole('dialog', { name: 'Revisa tu pedido' })).toContainText('Valle Lumbre')
  await page.keyboard.press('Escape')
  const dialog = await openOptimization(page)
  await expect(dialog.locator('.purchase-saving dt')).toContainText('Ahorro')
  await expect(dialog.locator('.purchase-saving dd')).toHaveText('$0')
  await expect(dialog.getByText('Ahorras', { exact: true })).toHaveCount(0)
  await expect(
    dialog.getByText('Tu lista ya coincide con la propuesta.', { exact: true }),
  ).toBeVisible()
  await expect(dialog.getByRole('list', { name: 'Cambios de marca' })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Usar propuesta', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Seguir con mi lista', exact: true }).click()

  const review = page.getByRole('dialog', { name: 'Revisa tu pedido' })
  const order = review.getByRole('list', { name: 'Productos del pedido' })
  await expect(order.getByRole('listitem')).toHaveCount(1)
  await expect(order).toContainText('1 × Leche entera UHT')
  await expect(order).toContainText('Valle Lumbre')
  await expect(order).toContainText('$990')
})

test('a smaller budget retains all units and the suggestion shows its total footprint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('searchbox', { name: searchLabel, exact: true }).fill('arroz valle')
  await addProduct(page, 'Arroz grado 1 grano largo', 'Valle Lumbre')
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const basket = page.getByRole('dialog', { name: 'Mi lista' })
  await basket.getByRole('button', { name: /Agregar una unidad/ }).click()
  await expect(basket.getByRole('list', { name: 'Productos de mi lista' })).toContainText('$3.180')
  await page.keyboard.press('Escape')

  const dialog = await openOptimization(page)
  const list = dialog.getByRole('list', { name: 'Cambios de marca' })

  const preferences = dialog.getByText('Preferencias', { exact: true })
  await preferences.click()
  const budget = dialog.getByRole('spinbutton', { name: 'Presupuesto en pesos (opcional)' })
  const apply = dialog.getByRole('button', { name: 'Aplicar preferencias' })
  await budget.fill('2500.5')
  await apply.click()
  await expect(dialog.getByRole('alert')).toContainText('sin decimales')
  await expect(budget).toBeFocused()

  await budget.fill('2579')
  await apply.click()
  const warning = dialog.getByText(
    'Tu presupuesto no alcanza para todos los productos de la lista.',
  )
  await expect(warning).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Usar propuesta', exact: true })).toBeDisabled()
  await expect(
    dialog.getByRole('button', { name: 'Seguir con mi lista', exact: true }),
  ).toBeEnabled()
  await expect(list).toContainText('$2.580')
  await expect(list).toContainText('2 × Arroz')

  await preferences.click()
  await expect(budget).toHaveValue('2579')
  await budget.fill('2580')
  await apply.click()
  await expect(list).toContainText('Grano Puente')
  await expect(list).toContainText('2 × Arroz')
  await expect(warning).toHaveCount(0)
  await expect(
    dialog.locator('.purchase-impact .impact-carbon').filter({ hasText: '9 kg CO₂e' }),
  ).toBeVisible()

  await dialog.getByRole('button', { name: 'Qué significa CO2e' }).press('Enter')
  await expect(dialog.getByRole('tooltip')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog.getByRole('tooltip')).toBeHidden()
  await expect(dialog).toBeInViewport()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})

test('applying a priority with no extra budget groups two substitutions into one quantity', async ({
  page,
}) => {
  await page.goto('/')
  for (const brand of ['Valle Lumbre', 'Raíz Cordillera']) {
    await page.getByRole('searchbox', { name: searchLabel, exact: true }).fill('arroz ' + brand)
    await addProduct(page, 'Arroz grado 1 grano largo', brand)
  }
  const dialog = await openOptimization(page)
  await dialog.getByText('Preferencias', { exact: true }).click()
  await expect(
    dialog.getByRole('spinbutton', { name: 'Presupuesto en pesos (opcional)' }),
  ).toHaveValue('')
  await dialog.getByRole('combobox', { name: '¿Qué quieres priorizar?' }).click()
  await dialog.getByRole('option', { name: 'Menor precio' }).click()

  const request = page.waitForRequest('**/api/v1/optimize')
  await dialog.getByRole('button', { name: 'Aplicar preferencias' }).click()
  expect((await request).postDataJSON()).toEqual({
    items: [
      { productId: 'rice-valle-lumbre', quantity: 1 },
      { productId: 'rice-raiz-cordillera', quantity: 1 },
    ],
    priority: 'savings',
    budget: 3380,
  })

  const changes = dialog.getByRole('list', { name: 'Cambios de marca' })
  await expect(changes.getByRole('button', { name: /^Mantener / })).toHaveCount(2)
  await dialog.getByRole('button', { name: 'Usar propuesta', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Revisa tu pedido' })
  const list = review.getByRole('list', { name: 'Productos del pedido' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('2 × Arroz')
  await expect(list).toContainText('Grano Puente')
  await expect(list).toContainText('$2.580')
})

test('optimization can be retried with the same items after failure', async ({ page }) => {
  const requests: OptimizationRequest[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/optimize')) requests.push(request.postDataJSON())
  })
  await page.route('**/api/v1/optimize', (route) => route.fulfill({ status: 503 }), { times: 3 })

  await page.goto('/')
  await page.getByRole('searchbox', { name: searchLabel, exact: true }).fill('avena valle')
  await addProduct(page, 'Avena instantánea', 'Valle Lumbre')
  const dialog = await openOptimization(page)
  await expect(dialog.getByRole('alert')).toContainText('Tus productos siguen en la lista.')
  const request = {
    items: [{ productId: 'oats-valle-lumbre', quantity: 1 }],
    priority: 'balanced',
    budget: 1390,
  }
  expect(requests).toEqual([request])

  await dialog.getByRole('button', { name: 'Seguir con mi lista', exact: true }).click()
  const review = page.getByRole('dialog', { name: 'Revisa tu pedido' })
  const order = review.getByRole('list', { name: 'Productos del pedido' })
  await expect(order).toContainText('1 × Avena')
  await expect(order).toContainText('Valle Lumbre')
  await expect(order).toContainText('$1.390')
  expect(requests).toEqual([request])

  await review.getByRole('button', { name: 'Volver a mi lista', exact: true }).click()
  const basket = page.getByRole('dialog', { name: 'Mi lista' })
  await basket.getByRole('button', { name: 'Ir a pagar' }).click()
  await expect(order).toContainText('Valle Lumbre')
  await page.keyboard.press('Escape')
  await openOptimization(page)
  await expect(dialog.getByRole('alert')).toContainText('Tus productos siguen en la lista.')
  await dialog.getByRole('button', { name: 'Volver a intentar' }).click()
  await expect(dialog.getByRole('heading', { name: 'Propuesta de compra' })).toBeVisible()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  expect(requests).toEqual([request, request, request, request])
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
  await expect(help.getByText(/abre Preferencias/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(openHelp).toBeFocused()
  await footer.getByRole('button', { name: 'Buscar productos' }).click()
  const search = page.getByRole('searchbox', { name: searchLabel, exact: true })
  await expect(search).toBeFocused()
  await expect(search).toBeInViewport()
  await search.fill('arroz valle lumbre')
  await addProduct(page, 'Arroz grado 1 grano largo', 'Valle Lumbre')
  await footer.getByRole('button', { name: 'Mi lista', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Arroz')
})
