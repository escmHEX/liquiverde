import { expect, test } from '@playwright/test'

test('photos highlight only strong scores and low relative emissions', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('agua mineral sin gas')
  const cards = page.getByRole('article')
  await expect(cards).toHaveCount(4)
  const examples = await cards.evaluateAll((nodes) =>
    nodes.map((card) => ({
      leaf: !!card.querySelector('.photo-indicators .green-leaf'),
      cloud: !!card.querySelector('.photo-indicators .co2-icon'),
      score: !!card.querySelector('.indicators > span:first-child .impact-green'),
      emissions: !!card.querySelector('.impact-carbon .impact-green'),
    })),
  )
  expect(examples.some((item) => item.leaf && item.cloud)).toBe(true)
  expect(examples.some((item) => !item.leaf && !item.cloud)).toBe(true)
  for (const { leaf, cloud, score, emissions } of examples) {
    expect(leaf).toBe(score)
    expect(cloud).toBe(emissions)
  }
  await cards.filter({ hasText: 'Sur Albor' }).locator('.photo-indicators .co2-icon').click()
  await expect(page.getByRole('dialog', { name: 'Compara alternativas' })).toBeVisible()
})
