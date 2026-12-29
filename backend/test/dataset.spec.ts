import type { Product } from '@liquiverde/shared'
import { describe, expect, it } from 'vitest'
import seedProducts from '../prisma/products.json'
import { optimize, score } from '../src/optimization/engine'
import { productSchema } from '../src/contracts/schemas'

const products: Product[] = seedProducts

const addedFormats = [
  ['skim-milk', 'Lácteos', '1 L'],
  ['cream', 'Lácteos', '200 ml'],
  ['cream-cheese', 'Lácteos', '200 g'],
  ['condensed-milk', 'Lácteos', '397 g'],
  ['chocolate-milk', 'Lácteos', '1 L'],
  ['sponge', 'Aseo del hogar', '3 unidades'],
  ['softener', 'Aseo del hogar', '1 L'],
  ['toilet-paper', 'Aseo del hogar', '4 rollos de 30 m'],
  ['adult-diapers-m', 'Cuidado personal', '16 unidades'],
  ['adult-diapers-l', 'Cuidado personal', '16 unidades'],
  ['wipes', 'Cuidado personal', '80 unidades'],
  ['liquid-soap', 'Cuidado personal', '250 ml'],
  ['toothbrush', 'Cuidado personal', '2 unidades'],
  ['sparkling-water', 'Bebidas', '1,5 L'],
  ['cola', 'Bebidas', '1,5 L'],
  ['orange-soda', 'Bebidas', '1,5 L'],
  ['apple-juice', 'Bebidas', '1 L'],
  ['iced-tea', 'Bebidas', '500 ml'],
  ['sports-drink', 'Bebidas', '500 ml'],
  ['tonic', 'Bebidas', '350 ml'],
] as const

describe('demo product dataset', () => {
  it('contains unique products accepted by the production schema', () => {
    expect(products).toHaveLength(180)
    expect(new Set(products.map((product) => product.category)).size).toBe(5)
    expect(new Set(products.map((product) => product.groupId)).size).toBe(45)
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length)

    for (const product of products) {
      const result = productSchema.safeParse(product)
      expect(result.success, `${product.id}: ${result.error?.message ?? ''}`).toBe(true)
    }
  })

  it.each(addedFormats)(
    'gives %s the requested category, size and brand IDs',
    (groupId, category, size) => {
      const brandGroup = category === 'Lácteos' || category === 'Bebidas' ? 'rice' : 'detergent'
      const expectedIds = products
        .filter((product) => product.groupId === brandGroup)
        .map((product) => groupId + product.id.slice(brandGroup.length))
      const group = products.filter((product) => product.groupId === groupId)

      expect(group.map((product) => product.id).sort()).toEqual(expectedIds.sort())
      for (const product of group) {
        expect(product).toMatchObject({ category, size })
      }
    },
  )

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
      expect(group, groupId).toHaveLength(4)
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
