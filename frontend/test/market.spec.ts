import { test, expect } from '@playwright/test'
import type { OptimizationRequest } from '@liquiverde/shared'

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
  await expect(page.getByRole('button', { name: 'Sugerencia' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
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
  await expect(dialog.getByRole('button', { name: 'Sugerencia' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Explorar productos' }).click()
  await expect(openList).toBeFocused()
  expect(requests).toBe(0)
})

test('opening the list requests one balanced suggestion and shows the milk savings in pesos', async ({
  page,
}) => {
  const requests: OptimizationRequest[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/optimize')) requests.push(request.postDataJSON())
  })

  await page.goto('/')
  await page.getByRole('searchbox').fill('leche entera grano puente')
  const addMilk = page.getByRole('button', { name: /^Agregar Leche entera UHT de Grano Puente/ })
  await addMilk.click()
  await addMilk.click()
  expect(requests).toHaveLength(0)

  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Mi lista' })
  const list = dialog.getByRole('list', { name: 'Lista de compras' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('2 × Leche entera UHT')
  await expect(list).toContainText('Valle Lumbre')
  const saving = dialog
    .locator('dl > div')
    .filter({ has: page.getByText('Ahorras', { exact: true }) })
  await expect(saving.locator('dd')).toHaveText('$340')
  await expect(
    dialog.locator('dl > div').filter({ hasText: 'Total de la compra' }).locator('dd'),
  ).toHaveText('$1.980')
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
  const edit = dialog.getByRole('button', { name: 'Editar mi lista', exact: true })
  await expect(edit.locator('svg')).toHaveAttribute('aria-hidden', 'true')

  await dialog.getByText('Preferencias', { exact: true }).click()
  const budget = dialog.getByRole('spinbutton', { name: 'Presupuesto en pesos (opcional)' })
  await expect(budget).toHaveValue('')
  await expect(dialog.getByRole('combobox', { name: '¿Qué quieres priorizar?' })).toHaveValue(
    'balanced',
  )
  await budget.fill('5000')
  expect(requests).toHaveLength(1)

  const cappedRequest = page.waitForRequest('**/api/v1/optimize')
  await dialog.getByRole('button', { name: 'Aplicar preferencias' }).click()
  expect((await cappedRequest).postDataJSON()).toEqual(requests[0])
  await expect(list).toContainText('2 × Leche entera UHT')
  await expect(saving.locator('dd')).toHaveText('$340')
  expect(requests).toHaveLength(2)

  await edit.click()
  const original = dialog.getByRole('list', { name: 'Productos de mi lista' })
  await expect(original).toContainText('Grano Puente')
  await expect(original.getByLabel(/^Cantidad de Leche entera UHT/)).toHaveText('2')
  await expect(original).toContainText('$2.320')
  expect(requests).toHaveLength(2)
})

test('an already cheapest milk keeps its quantity and shows zero savings', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('leche entera valle lumbre')
  await page.getByRole('button', { name: /^Agregar Leche entera UHT de Valle Lumbre/ }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()

  const dialog = page.getByRole('dialog', { name: 'Mi lista' })
  const saving = dialog
    .locator('dl > div')
    .filter({ has: page.getByText('Ahorro', { exact: true }) })
  await expect(saving.locator('dd')).toHaveText('$0')
  await expect(dialog.getByText('Ahorras', { exact: true })).toHaveCount(0)
  const list = dialog.getByRole('list', { name: 'Lista de compras' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('1 × Leche entera UHT')
  await expect(list).toContainText('Valle Lumbre')
  await expect(list).toContainText('$990')
})

test('a smaller budget retains all units and the suggestion shows its total footprint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('searchbox').fill('arroz valle')
  await page.getByRole('button', { name: /^Agregar Arroz/ }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()

  const dialog = page.getByRole('dialog', { name: 'Mi lista' })
  const editList = dialog.getByRole('button', { name: 'Editar mi lista' })
  await editList.click()
  await expect(editList).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: /Agregar una unidad/ }).click()
  await expect(dialog.getByRole('list', { name: 'Productos de mi lista' })).toContainText('$3.180')
  await dialog.getByRole('button', { name: 'Ver lista sugerida' }).click()
  await expect(dialog.getByRole('button', { name: 'Sugerencia' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const list = dialog.getByRole('list', { name: 'Lista de compras' })
  await expect(list).toContainText('2 × Arroz')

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
  await expect(list).toContainText('$2.580')
  await expect(list).toContainText('2 × Arroz')

  await preferences.click()
  await expect(budget).toHaveValue('2579')
  await budget.fill('2580')
  await apply.click()
  await expect(list).toContainText('Grano Puente')
  await expect(list).toContainText('2 × Arroz')
  await expect(warning).toHaveCount(0)
  await expect(dialog.getByText('9 kg CO₂e', { exact: true })).toBeVisible()

  await dialog.getByRole('button', { name: 'Qué significa CO2e' }).press('Enter')
  await expect(dialog.getByRole('tooltip')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog.getByRole('tooltip')).toBeHidden()
  await dialog.getByText('Plan de compra por semana', { exact: true }).click()
  await expect(dialog).toContainText('$2.380')
  await expect(dialog).toContainText('Semana 3')
  await expect(dialog).toBeInViewport()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})

test('applying a priority with no extra budget groups two substitutions into one quantity', async ({
  page,
}) => {
  await page.goto('/')
  for (const brand of ['valle', 'raíz']) {
    await page.getByRole('searchbox').fill('arroz ' + brand)
    await page.getByRole('button', { name: /^Agregar Arroz/ }).click()
  }
  await page.getByRole('button', { name: /^Mi lista,/ }).click()

  const dialog = page.getByRole('dialog', { name: 'Mi lista' })
  await dialog.getByText('Preferencias', { exact: true }).click()
  await expect(
    dialog.getByRole('spinbutton', { name: 'Presupuesto en pesos (opcional)' }),
  ).toHaveValue('')
  await dialog.getByRole('combobox', { name: '¿Qué quieres priorizar?' }).selectOption('savings')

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

  const list = dialog.getByRole('list', { name: 'Lista de compras' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText('2 × Arroz')
  await expect(list).toContainText('$2.580')
  await dialog.getByText('Plan de compra por semana', { exact: true }).click()
  await expect(dialog.locator('details li')).toHaveCount(1)
  await expect(dialog.locator('details li')).toContainText('2 × Arroz')
})

test('the automatic suggestion can be retried with the same items after failure', async ({
  page,
}) => {
  const requests: OptimizationRequest[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/v1/optimize')) requests.push(request.postDataJSON())
  })
  await page.route('**/api/v1/optimize', (route) => route.fulfill({ status: 503 }), { times: 1 })

  await page.goto('/')
  await page.getByRole('searchbox').fill('avena valle')
  await page.getByRole('button', { name: /^Agregar Avena/ }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Mi lista' })
  await expect(dialog.getByRole('alert')).toContainText('Tus productos siguen en la lista.')
  const request = {
    items: [{ productId: 'oats-valle-lumbre', quantity: 1 }],
    priority: 'balanced',
    budget: 1390,
  }
  expect(requests).toEqual([request])

  await dialog.getByRole('button', { name: 'Volver a intentar' }).click()
  await expect(dialog.getByRole('list', { name: 'Lista de compras' })).toContainText('1 × Avena')
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  expect(requests).toEqual([request, request])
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
  await expect(help.getByText(/En Mi lista, abre Preferencias/)).toBeVisible()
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
