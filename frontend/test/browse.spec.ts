import { expect, test } from '@playwright/test'

test('category filters combine alternatives, validate prices, change presentation and reset', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Cuidado personal', exact: true }).click()
  const aside = page.getByRole('complementary', { name: 'Filtros de productos' })
  const count = page.locator('.catalog-count')
  await expect(count).toHaveText('1 a 12 de 36 productos')
  await aside.getByText('Talla', { exact: true }).click()
  await aside.getByLabel('M', { exact: true }).check()
  await expect(count).toHaveText('1 a 4 de 4 productos')
  await aside.getByLabel('L', { exact: true }).check()
  await expect(count).toHaveText('1 a 8 de 8 productos')
  await aside.getByLabel('Casa Trigal').check()
  await expect(page.getByRole('article')).toHaveCount(2)
  await aside.getByText('Precio', { exact: true }).click()
  await aside.getByLabel('Desde').fill('900')
  await aside.getByLabel('Hasta').fill('500')
  await aside.getByRole('button', { name: 'Aplicar precio' }).click()
  await expect(aside.getByRole('alert')).toContainText('mínimo')
  await aside.getByLabel('Desde').fill('0')
  await aside.getByRole('button', { name: 'Aplicar precio' }).click()
  await expect(page.getByText('No encontramos productos')).toBeVisible()
  await aside.getByRole('button', { name: 'Borrar', exact: true }).click()
  await expect(count).toHaveText('1 a 12 de 36 productos')
  await page.getByRole('combobox', { name: 'Ordenar por' }).click()
  await page.getByRole('option', { name: 'Mayor a menor precio' }).click()
  await expect(page.locator('.market-card-price strong').first()).toHaveText('$11.990')
  const amounts = (await page.locator('.market-card-price strong').allTextContents()).map((text) =>
    Number(text.replace(/\D/g, '')),
  )
  expect(amounts).toEqual(amounts.slice().sort((a, b) => b - a))
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await expect(page.getByRole('article').first()).toHaveCSS('flex-direction', 'row')
  await page.getByRole('button', { name: 'Cuadrícula compacta', exact: true }).click()
  await expect(page.getByRole('article').first()).toHaveCSS('flex-direction', 'column')
  await page.getByRole('button', { name: 'Bebidas', exact: true }).click()
  await expect(aside.getByText('Contenido', { exact: true })).toBeVisible()
  await expect(aside.getByText('Talla', { exact: true })).toHaveCount(0)
  await expect(aside.getByText('Unidades', { exact: true })).toHaveCount(0)
})

test('mobile filters and price ordering work offline beyond the first hundred products', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 810 })
  await page.goto('/')
  await page.waitForFunction(
    () =>
      navigator.serviceWorker.controller &&
      JSON.parse(localStorage.getItem('liquiverde:offline-catalog') || 'null')?.items.length ===
        180,
  )
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Cuidado personal', exact: true }).click()
  await page.getByRole('button', { name: 'Filtrar', exact: true }).click()
  const filters = page.getByRole('dialog', { name: 'Filtros de productos' })
  await filters.getByText('Unidades', { exact: true }).click()
  await filters.getByLabel('16 unidades').check()
  await filters.getByRole('button', { name: 'Ver 8 productos' }).click()
  await expect(page.getByRole('article')).toHaveCount(8)
  await page.getByRole('combobox', { name: 'Ordenar por' }).press('ArrowDown')
  await page.getByRole('combobox', { name: 'Ordenar por' }).press('ArrowDown')
  await page.getByRole('combobox', { name: 'Ordenar por' }).press('ArrowDown')
  await page.getByRole('combobox', { name: 'Ordenar por' }).press('Enter')
  await expect(page.locator('.market-card h3')).toHaveCount(8)
  await expect(page.locator('.market-card h3').first()).toContainText('Pañales')
  await page.getByRole('button', { name: 'Quitar 16 unidades' }).click()
  await expect(page.locator('.catalog-count')).toHaveText('1 a 12 de 36 productos')
})

test('home slides wrap, the search keeps one focus border, and adding highlights the product', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'La huella de tu compra' })).toBeVisible()
  await page.getByRole('button', { name: 'Diapositiva siguiente' }).click()
  await expect(page.getByRole('heading', { name: 'Puntaje de sostenibilidad' })).toBeVisible()
  await page.getByRole('button', { name: 'Diapositiva siguiente' }).click()
  await expect(page.getByRole('heading', { name: '¿Cuánto puedes ahorrar?' })).toBeVisible()
  await page.getByRole('button', { name: 'Diapositiva siguiente' }).click()
  await expect(page.getByRole('heading', { name: 'La huella de tu compra' })).toBeVisible()
  const search = page.getByRole('searchbox')
  await search.click()
  await expect(search).toHaveCSS('outline-style', 'none')
  await expect(page.locator('.market-search')).toHaveCSS('box-shadow', /rgb\(255, 200, 61\)/)
  await search.fill('9520000000011')
  await page.getByRole('button', { name: /^Elegir Arroz/ }).click()
  await page.getByRole('button', { name: 'Agregar a mi lista' }).click()
  await expect(page.locator('.shop-notice strong')).toHaveText('arroz grado 1 grano largo')
  await expect(page.locator('.shop-notice strong')).toHaveCSS(
    'color',
    await page.locator('.shop-notice button').evaluate((el) => getComputedStyle(el).color),
  )
  await expect(page.locator('.market-footer-socials a')).toHaveCount(3)
})

test('environmental care is second and preserves the catalog order offline', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.waitForFunction(
    () =>
      navigator.serviceWorker.controller &&
      JSON.parse(localStorage.getItem('liquiverde:offline-catalog') || 'null')?.items.length ===
        180,
  )
  const choose = async () => {
    await page.getByRole('button', { name: 'Bebidas', exact: true }).click()
    await page.getByRole('combobox', { name: 'Ordenar por' }).click()
    const options = page.getByRole('option')
    await expect(options.nth(0)).toHaveText('Relevancia')
    await expect(options.nth(1)).toHaveText('Cuidado ambiental')
    await options.nth(1).click()
    const names = page.locator('.market-card h3')
    await expect(names.first()).toHaveText('Té helado de durazno')
    await expect(names.nth(1)).toHaveText('Agua mineral sin gas')
    await expect(names).toHaveCount(12)
    return page
      .locator('.market-product-photo')
      .evaluateAll((elements) => elements.map((el) => el.getAttribute('aria-label')))
  }
  const online = await choose()
  await context.setOffline(true)
  await page.reload()
  expect(await choose()).toEqual(online)
})
