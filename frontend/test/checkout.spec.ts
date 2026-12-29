import { test, expect, type Page } from '@playwright/test'
import type { OrderRequest } from '@liquiverde/shared'

async function openMilk(page: Page) {
  await page.goto('/')
  await page.getByRole('searchbox').fill('leche entera grano puente')
  await page
    .getByRole('button', { name: 'Agregar Leche entera UHT de Grano Puente a la lista' })
    .click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('listitem')).toContainText('Valle Lumbre')
  return dialog
}

test('keeping a brand updates totals and survives editing, review and a lost receipt', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 690 })
  const orders: { body: OrderRequest; key: string }[] = []
  await page.route('**/api/v1/orders', async (route) => {
    const req = route.request()
    orders.push({ body: req.postDataJSON(), key: req.headers()['idempotency-key'] })
    if (orders.length === 1) {
      await route.fetch()
      return route.abort()
    }
    return route.continue()
  })
  const dialog = await openMilk(page)
  const keep = dialog.getByRole('checkbox', { name: /Mantener Grano Puente/ })
  const carbon = dialog.locator('.impact-carbon b')
  const suggested = await carbon.textContent()
  await expect(dialog.getByText('Marca sugerida')).toBeVisible()
  await keep.check()
  await expect(dialog.getByText('Marca sugerida')).toHaveCount(0)
  await expect(carbon).not.toHaveText(suggested!)
  await expect(dialog.locator('.purchase-saving dd')).toHaveText('$0')
  await expect(dialog.locator('.purchase-total dd')).toHaveText('$1.160')
  await keep.uncheck()
  await expect(dialog.locator('.purchase-total dd')).toHaveText('$990')
  await keep.check()
  await dialog.getByRole('button', { name: 'Editar mi lista' }).click()
  await dialog.getByRole('button', { name: /Agregar una unidad/ }).click()
  await dialog.getByRole('button', { name: 'Ver resumen' }).click()
  await expect(keep).toBeChecked()
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  await expect(keep).toBeChecked()
  const pay = dialog.getByRole('button', { name: 'Ir a pagar' })
  await pay.click()
  await expect(dialog.getByRole('listitem')).toContainText('Grano Puente')
  await expect(dialog.getByRole('listitem')).toContainText('$2.320')
  await dialog.getByRole('button', { name: 'Volver a mi lista' }).click()
  await expect(keep).toBeChecked()
  await pay.click()
  expect(orders).toHaveLength(0)
  const confirm = dialog.getByRole('button', { name: 'Confirmar pedido' })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toContainText('Tu lista sigue disponible')
  await confirm.click()
  await expect(dialog.getByRole('heading', { name: 'Pedido confirmado' })).toBeVisible()
  await expect(dialog.getByText(/^LV-[A-F0-9]{24}$/)).toBeVisible()
  await expect(dialog).toContainText('$2.320')
  expect(orders).toHaveLength(2)
  expect(orders[1]).toEqual(orders[0])
  expect(orders[0].body).toEqual({
    items: [{ productId: 'milk-grano-puente', quantity: 2 }],
    paymentMethod: 'cash-on-delivery',
    expectedTotal: 2320,
  })
  await dialog.getByRole('button', { name: 'Seguir comprando' }).click()
  await page.getByRole('button', { name: /^Mi lista,/ }).click()
  await expect(dialog).toContainText('Aún no tienes productos')
})

test('an over-budget brand cannot be confirmed and changed prices preserve the list', async ({
  page,
}) => {
  await page.route('**/api/v1/orders', (route) =>
    route.fulfill({ status: 409, json: { code: 'PRICE_CHANGED' } }),
  )
  const dialog = await openMilk(page)
  await dialog.getByText('Preferencias', { exact: true }).click()
  await dialog.getByRole('spinbutton').fill('1000')
  await dialog.getByRole('button', { name: 'Aplicar preferencias' }).click()
  const keep = dialog.getByRole('checkbox')
  await keep.check()
  const pay = dialog.getByRole('button', { name: 'Ir a pagar' })
  await expect(pay).toBeDisabled()
  await keep.uncheck()
  await pay.click()
  const confirm = dialog.getByRole('button', { name: 'Confirmar pedido' })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toContainText('catálogo cambió')
  await expect(confirm).toBeDisabled()
  await dialog.getByRole('button', { name: 'Volver a mi lista' }).click()
  await expect(dialog.getByRole('listitem')).toContainText('Leche entera UHT')
})
