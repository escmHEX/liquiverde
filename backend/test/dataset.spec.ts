import type { Product } from '@liquiverde/shared'
import { describe, expect, it } from 'vitest'
import seedProducts from '../prisma/products.json'
import { optimize, score } from '../src/optimization/engine'
import { productSchema } from '../src/contracts/schemas'

const products: Product[] = seedProducts

describe('demo product dataset', () => {
  it('contains unique products accepted by the production schema', () => {
    expect(products).toHaveLength(100)
    expect(new Set(products.map((product) => product.category)).size).toBe(5)
    expect(new Set(products.map((product) => product.groupId)).size).toBe(25)
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length)

    for (const product of products) {
      const result = productSchema.safeParse(product)
      expect(result.success, `${product.id}: ${result.error?.message ?? ''}`).toBe(true)
    }
  })

  it('preserves the unit, attributes the selected footprint and calculates exact savings for every brand', () => {
    for (const original of products) {
      const peers = products.filter((p) => p.groupId === original.groupId)
      const minimum = Math.min(...peers.map((p) => p.price))
      const result = optimize(
        {
          items: [{ productId: original.id, quantity: 3 }],
          budget: 3 * original.price,
          priority: 'savings',
        },
        products,
      )
      const replacement = peers.find((p) => p.id === result.items[0].productId)
      expect(replacement?.size).toBe(original.size)
      expect(result.totalCost).toBe(3 * minimum)
      expect(result.savings).toBe(3 * (original.price - minimum))
      expect(result.totalCo2Grams).toBe(3 * replacement!.co2Grams)
      expect(result.items[0].score).toBe(score(replacement!))
    }
  })

  it('includes both aligned and conflicting choices between cost and emissions', () => {
    const deltas = products.map((original) => {
      const result = optimize(
        { items: [{ productId: original.id, quantity: 1 }], budget: original.price },
        products,
      )
      return result.savings > 0 ? result.totalCo2Grams - original.co2Grams : 0
    })
    expect(deltas.some((change) => change < 0)).toBe(true)
    expect(deltas.some((change) => change > 0)).toBe(true)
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
      expect(new Set(group.map((p) => p.brand)).size, groupId).toBe(4)
      expect(new Set(group.map(score)).size, groupId).toBeGreaterThan(1)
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
