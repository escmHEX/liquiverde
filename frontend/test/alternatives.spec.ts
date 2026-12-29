import { test, expect } from '@playwright/test'
import type { CatalogPage } from '@liquiverde/shared'

test('choosing a product shows the brands in price order and waits for confirmation', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('pasta dental ciclo estero')
  const card = page.getByRole('article')
  await expect(card).toHaveCount(1)
  await expect(card.getByText('Comparar marcas')).toHaveCount(0)
  await expect(card.getByRole('button', { name: /Agregar/ })).toHaveCount(0)
  const button = card.getByRole('button', { name: /^Elegir Pasta dental/ })
  await button.click()
  const dialog = page.getByRole('dialog', { name: 'Elegir producto' })
  const choices = dialog.locator('.basket-option')
  await expect(choices).toHaveCount(4)
  await expect(choices.locator('.basket-amount')).toHaveText(['$890', '$1.190', '$1.490', '$1.890'])
  await expect(choices.nth(0)).toContainText('Mayor ahorro')
  await expect(choices.nth(1)).toContainText('Mayor cuidado ambiental')
  await expect(choices.nth(1).getByRole('radio')).toBeChecked()
  const icons = dialog.locator('.choice-tags svg')
  await expect(icons).toHaveCount(2)
  for (const icon of await icons.all()) {
    await expect(icon).toHaveCSS('width', '18px')
    await expect(icon).toHaveCSS('height', '18px')
    await expect(icon).toHaveCSS('stroke', 'rgb(9, 99, 56)')
  }
  await choices.first().click()
  await expect(dialog.locator('.basket-product-summary')).toContainText('Claro Patio')
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await expect(button).toBeFocused()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Aún no tienes productos')
  await page.keyboard.press('Escape')
  await button.click()
  await choices.first().click()
  await dialog.getByRole('button', { name: 'Agregar a mi lista' }).click()
  await expect(dialog).toHaveCount(0)
  await page.locator('.shop-notice button').click()
  await expect(page.getByRole('dialog').getByRole('listitem')).toContainText('Claro Patio')
  await expect(page.getByRole('dialog').getByRole('listitem')).toContainText('$890')
})

test('a brand can earn both distinctions and ties share the best price', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route('**/api/v1/catalog?*', async (route) => {
    const response = await route.fetch()
    const body: CatalogPage = await response.json()
    for (const { products } of body.groups) {
      const sorted = products.slice().sort((a, b) => a.price - b.price)
      sorted[0].score = 100
      sorted[0].co2Grams = 0
      sorted[1].price = sorted[0].price
    }
    await route.fulfill({ response, json: body })
  })
  await page.goto('/')
  await page.locator('.market-product-photo').first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Mayor ahorro')).toHaveCount(2)
  const winner = dialog.locator('.basket-option').filter({ hasText: 'Mayor cuidado ambiental' })
  await expect(winner).toHaveCount(1)
  await expect(winner).toContainText('Mayor ahorro')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})
