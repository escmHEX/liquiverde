import { describe, expect, it } from 'vitest'
import {
  MAX_BASKET_ITEMS,
  MAX_BUDGET,
  MAX_CATEGORY_LENGTH,
  MAX_PRODUCT_ID_LENGTH,
  MAX_QUANTITY,
  MAX_SEARCH_LENGTH,
  optimizationRequestSchema,
  productIdParamsSchema,
  productSearchSchema,
} from '../src/contracts/schemas'

const items = [{ productId: 'rice-grano-puente', quantity: 2 }]

describe('optimization request contract', () => {
  it('accepts integer CLP budgets, including zero and the maximum', () => {
    const zeroBudget = { items, budget: 0 }
    const maximumBudget = { items, budget: MAX_BUDGET, priority: 'balanced' }

    expect(optimizationRequestSchema.parse(zeroBudget)).toEqual(zeroBudget)
    expect(optimizationRequestSchema.parse(maximumBudget)).toEqual(maximumBudget)
  })

  it.each([-1, MAX_BUDGET + 1, 0.5, '9000', null, Infinity])(
    'rejects invalid budget %s',
    (budget) => {
      expect(optimizationRequestSchema.safeParse({ items, budget }).success).toBe(false)
    },
  )

  it.each([0, MAX_QUANTITY + 1, 1.5, '2', null])('rejects invalid quantity %s', (quantity) => {
    const request = { items: [{ productId: 'rice-grano-puente', quantity }], budget: 9000 }

    expect(optimizationRequestSchema.safeParse(request).success).toBe(false)
  })

  it('rejects repeated IDs even if the quantities differ', () => {
    const request = { items: [...items, { ...items[0], quantity: 3 }], budget: 9000 }
    const result = optimizationRequestSchema.safeParse(request)

    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([{ code: 'custom', path: ['items'] }])
  })

  it('enforces basket size at both boundaries', () => {
    const fullBasket = Array.from({ length: MAX_BASKET_ITEMS }, (_, index) => ({
      productId: `rice-${index}`,
      quantity: MAX_QUANTITY,
    }))

    expect(optimizationRequestSchema.safeParse({ items: fullBasket, budget: 9000 }).success).toBe(
      true,
    )
    expect(optimizationRequestSchema.safeParse({ items: [], budget: 9000 }).success).toBe(false)
    expect(
      optimizationRequestSchema.safeParse({
        items: [...fullBasket, { productId: 'rice-extra', quantity: 1 }],
        budget: 9000,
      }).success,
    ).toBe(false)
  })

  it.each([
    { items, budget: 9000, unexpected: true },
    { items: [{ ...items[0], price: 1 }], budget: 9000 },
    { items, budget: 9000, priority: 'fastest' },
  ])('rejects unknown properties and priorities', (request) => {
    expect(optimizationRequestSchema.safeParse(request).success).toBe(false)
  })
})

describe('product request contracts', () => {
  it('preserves leading zeroes and trims search terms and categories', () => {
    expect(productSearchSchema.parse({ search: ' 00001234 ', category: ' Despensa ' })).toEqual({
      search: '00001234',
      category: 'Despensa',
    })
    expect(productSearchSchema.parse({ search: '', category: '  ' })).toEqual({
      search: undefined,
      category: undefined,
    })
  })

  it.each([
    { search: ['arroz', 'harina'] },
    { search: { term: 'arroz' } },
    { search: 'a'.repeat(MAX_SEARCH_LENGTH + 1) },
    { category: 'a'.repeat(MAX_CATEGORY_LENGTH + 1) },
    { page: '1' },
  ])('rejects malformed filters', (query) => {
    expect(productSearchSchema.safeParse(query).success).toBe(false)
  })

  it('accepts the product identifier format', () => {
    expect(productIdParamsSchema.parse({ id: 'rice-grano-puente' })).toEqual({
      id: 'rice-grano-puente',
    })
  })

  it.each(['Rice', 'rice--large', '../rice', '', 'a'.repeat(MAX_PRODUCT_ID_LENGTH + 1)])(
    'rejects malformed product ID %s',
    (id) => {
      expect(productIdParamsSchema.safeParse({ id }).success).toBe(false)
    },
  )
})
