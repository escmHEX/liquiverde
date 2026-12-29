import type { Product } from '@liquiverde/shared'
import { describe, expect, it } from 'vitest'
import seedProducts from '../prisma/products.json'
import { productSchema } from '../src/contracts/schemas'

const products: Product[] = seedProducts

describe('demo product dataset', () => {
  it('contains unique products accepted by the production schema', () => {
    expect(products.length).toBeGreaterThan(0)
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length)

    for (const product of products) {
      const result = productSchema.safeParse(product)
      expect(result.success, `${product.id}: ${result.error?.message ?? ''}`).toBe(true)
    }
  })

  it('uses unique demonstration GTIN-13 barcodes with valid check digits', () => {
    expect(new Set(products.map((product) => product.barcode)).size).toBe(products.length)

    for (const { barcode } of products) {
      expect(barcode).toMatch(/^952[0-9]{10}$/)
      const weightedSum = Array.from(
        barcode,
        (digit, index) => Number(digit) * (index % 2 === 0 ? 1 : 3),
      ).reduce((total, digit) => total + digit, 0)
      expect(weightedSum % 10, barcode).toBe(0)
    }
  })

  it('offers equivalent alternatives with price, emissions, and weekly price variation', () => {
    const groups = new Map<string, Product[]>()
    for (const product of products) {
      const group = groups.get(product.groupId)
      if (group) group.push(product)
      else groups.set(product.groupId, [product])
    }

    for (const [groupId, group] of groups) {
      expect(group.length, groupId).toBeGreaterThanOrEqual(4)
      const [{ category, name, referencePrice, size }] = group
      for (const product of group) {
        expect(product, product.id).toMatchObject({ category, name, referencePrice, size })
      }

      const priceEmissionsTradeoff = group.some((product) =>
        group.some(
          (substitute) =>
            product.price < substitute.price && product.co2Grams > substitute.co2Grams,
        ),
      )
      expect(priceEmissionsTradeoff, groupId).toBe(true)

      const hasChangingPrices = group.some((product) =>
        product.weeklyPrices.some((price) => price !== product.price),
      )
      expect(hasChangingPrices, groupId).toBe(true)
    }
  })
})
