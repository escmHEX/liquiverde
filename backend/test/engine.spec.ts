import { describe, expect, it } from 'vitest'
import type { OptimizationRequest, Product } from '@liquiverde/shared'
import { optimize, score } from '../src/optimization/engine'

type Priority = NonNullable<OptimizationRequest['priority']>
type Fraction = readonly [numerator: bigint, denominator: bigint]
type Candidate = {
  products: Product[]
  cost: number
  sustainability: number
  co2: number
  substitutions: number
}

const priorities: Priority[] = ['savings', 'balanced', 'sustainability']

function product(id: string, groupId: string, fields: Partial<Product> = {}): Product {
  const price = fields.price ?? 1_500
  return {
    id,
    groupId,
    barcode: '',
    name: id,
    brand: 'Marca de prueba',
    category: 'Despensa',
    size: '500 g',
    price,
    referencePrice: 2_000,
    weeklyPrices: [price, price, price, price],
    co2Grams: 400,
    packagingGrams: 15,
    recycledPercent: 20,
    localPercent: 50,
    fairTrade: false,
    ...fields,
  }
}

function scoreExactly(item: Product): number {
  const economicDenominator = 8n * BigInt(item.referencePrice)
  const economy = 13n * BigInt(item.referencePrice) - 10n * BigInt(item.price)
  const clampedEconomy = [0n, economy, economicDenominator].sort((left, right) =>
    Number(left - right),
  )[1]
  const components: Fraction[] = [
    [15n * clampedEconomy, economicDenominator],
    [30_000n, 1_000n + BigInt(item.co2Grams)],
    [300n, 30n + BigInt(item.packagingGrams)],
    [15n * BigInt(item.recycledPercent) + 20n * BigInt(item.localPercent), 100n],
    [item.fairTrade ? 10n : 0n, 1n],
  ]
  const [numerator, denominator] = components.reduce<Fraction>(
    ([n, d], [extraN, extraD]) => [n * extraD + extraN * d, d * extraD],
    [0n, 1n],
  )

  return Number((numerator * 2n + denominator) / (denominator * 2n))
}

// Enumerate every complete basket before considering the budget. This deliberately
// avoids the engine's Pareto pruning and uses independently computed scores.
function enumerate(products: Product[], request: OptimizationRequest): Candidate[] {
  const scores = new Map(products.map((item) => [item.id, scoreExactly(item)]))
  const alternatives = request.items.map(({ productId }) => {
    const original = products.find((item) => item.id === productId)!
    return products.filter((item) => item.groupId === original.groupId)
  })
  const combinations = alternatives.reduce<Product[][]>(
    (prefixes, options) =>
      prefixes.flatMap((prefix) => options.map((option) => [...prefix, option])),
    [[]],
  )

  return combinations.map((choices) => {
    let cost = 0
    let sustainability = 0
    let co2 = 0
    let substitutions = 0

    choices.forEach((choice, index) => {
      const { productId, quantity } = request.items[index]
      cost += choice.price * quantity
      sustainability += scores.get(choice.id)! * quantity
      co2 += choice.co2Grams * quantity
      substitutions += Number(choice.id !== productId)
    })

    return { products: choices, cost, sustainability, co2, substitutions }
  })
}

function winningBasket(candidates: Candidate[], budget: number, priority: Priority) {
  const costs = candidates.map((candidate) => candidate.cost)
  const scores = candidates.map((candidate) => candidate.sustainability)
  const minimumCost = Math.min(...costs)
  const eligible = candidates.filter((candidate) => candidate.cost <= budget)
  const feasible = eligible.length > 0
  const effectivePriority = feasible ? priority : 'savings'
  const costRange = BigInt(Math.max(...costs) - minimumCost)
  const scoreRange = BigInt(Math.max(...scores) - Math.min(...scores))
  const balancedValue = (candidate: Candidate) =>
    BigInt(candidate.sustainability) * costRange - BigInt(candidate.cost) * scoreRange

  function better(left: Candidate, right: Candidate): boolean {
    if (effectivePriority === 'balanced' && costRange > 0n && scoreRange > 0n) {
      const difference = balancedValue(left) - balancedValue(right)
      if (difference !== 0n) return difference > 0n
    }

    const byCost = left.cost - right.cost
    const byScore = right.sustainability - left.sustainability
    const ordering =
      (effectivePriority === 'sustainability' ? byScore || byCost : byCost || byScore) ||
      left.co2 - right.co2 ||
      left.substitutions - right.substitutions

    if (ordering !== 0) return ordering < 0

    for (let index = 0; index < left.products.length; index++) {
      const leftId = left.products[index].id
      const rightId = right.products[index].id
      if (leftId !== rightId) return leftId < rightId
    }
    return false
  }

  return {
    feasible,
    minimumCost,
    winner: (feasible ? eligible : candidates).reduce((best, candidate) =>
      better(candidate, best) ? candidate : best,
    ),
  }
}

function verifyAgainstEnumeration(
  products: Product[],
  request: OptimizationRequest,
  candidates: Candidate[],
) {
  const { budget, priority } = request
  const { feasible, minimumCost, winner } = winningBasket(candidates, budget, priority ?? 'savings')
  const originalCost = request.items.reduce(
    (total, { productId, quantity }) =>
      total + products.find((item) => item.id === productId)!.price * quantity,
    0,
  )
  const originalCo2Grams = request.items.reduce(
    (total, { productId, quantity }) =>
      total + products.find((item) => item.id === productId)!.co2Grams * quantity,
    0,
  )

  expect(optimize(request, products)).toEqual({
    feasible,
    minimumCost,
    originalCost,
    totalCost: winner.cost,
    savings: originalCost - winner.cost,
    originalCo2Grams,
    totalCo2Grams: winner.co2,
    items: winner.products.map((item, index) => ({
      originalId: request.items[index].productId,
      productId: item.id,
      quantity: request.items[index].quantity,
      score: scoreExactly(item),
    })),
    plan: winner.products.map((item, index) => {
      const weeklyPrice = Math.min(...item.weeklyPrices)
      const { quantity } = request.items[index]
      return {
        productId: item.id,
        quantity,
        week: item.weeklyPrices.indexOf(weeklyPrice) + 1,
        cost: quantity * weeklyPrice,
      }
    }),
  })
}

function randomIntegers(initialState: number) {
  let state = initialState
  return (upperInclusive: number) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return Math.floor((state * (upperInclusive + 1)) / 2 ** 32)
  }
}

describe('sustainability scoring', () => {
  it('rounds halves upward and stays within the scale at extreme inputs', () => {
    const halves = (price: number) =>
      product('boundary', 'group', {
        price,
        referencePrice: 150,
        co2Grams: 0,
        packagingGrams: 0,
        recycledPercent: 0,
        localPercent: 0,
        fairTrade: false,
      })

    expect([190, 191, 192].map((price) => score(halves(price)))).toEqual([41, 41, 40])
    expect(
      score(
        product('best', 'group', {
          price: 1,
          referencePrice: 2,
          co2Grams: 0,
          packagingGrams: 0,
          recycledPercent: 100,
          localPercent: 100,
          fairTrade: true,
        }),
      ),
    ).toBe(100)
    expect(
      score(
        product('worst', 'group', {
          price: 2_147_483_647,
          referencePrice: 1,
          co2Grams: 2_147_483_647,
          packagingGrams: 2_147_483_647,
          recycledPercent: 0,
          localPercent: 0,
          fairTrade: false,
        }),
      ),
    ).toBe(0)
  })
})

describe('basket optimization', () => {
  it('matches exhaustive enumeration across three priorities and budget thresholds', () => {
    const random = randomIntegers(103_979)

    for (let sample = 0; sample < 40; sample++) {
      const groupCount = 1 + random(3)
      const products = Array.from({ length: groupCount }, (_, group) =>
        Array.from({ length: 4 }, (_, option) => {
          const price = 1 + random(7_000)
          return product(`product-${group}-${option}`, `group-${group}`, {
            price,
            referencePrice: 1 + random(7_000),
            weeklyPrices: [price, 1 + random(7_000), price, 1 + random(7_000)],
            co2Grams: random(8_000),
            packagingGrams: random(120),
            recycledPercent: random(100),
            localPercent: random(100),
            fairTrade: random(1) === 1,
          })
        }),
      ).flat()
      const items = Array.from({ length: groupCount }, (_, group) => ({
        productId: products[group * 4 + random(3)].id,
        quantity: 1 + random(19),
      })).reverse()
      const candidates = enumerate(products, { items, budget: 0 })
      const costs = candidates.map((candidate) => candidate.cost).sort((a, b) => a - b)
      const upperMiddle = costs[Math.floor(costs.length / 2)]
      const budgets = new Set([costs[0] - 1, costs[0], upperMiddle - 1, upperMiddle, costs.at(-1)!])

      products.forEach((item) => expect(score(item)).toBe(scoreExactly(item)))
      for (const budget of budgets) {
        for (const priority of priorities) {
          verifyAgainstEnumeration(products, { items, budget, priority }, candidates)
        }
      }
    }
  })

  it('keeps equivalent original lines and quantities when the entire basket exceeds budget', () => {
    const products = [
      product('original-a', 'same-size', { price: 900, weeklyPrices: [900, 900, 500, 500] }),
      product('original-z', 'same-size', { price: 1_500 }),
      product('different-size', 'other-size', { price: 1 }),
    ]
    const items = [
      { productId: 'original-z', quantity: 2 },
      { productId: 'original-a', quantity: 3 },
    ]
    const result = optimize({ items, budget: 4_499, priority: 'sustainability' }, products)

    expect(result).toMatchObject({
      feasible: false,
      minimumCost: 4_500,
      originalCost: 5_700,
      totalCost: 4_500,
      savings: 1_200,
      originalCo2Grams: 2_000,
      totalCo2Grams: 2_000,
      items: [
        { originalId: 'original-z', productId: 'original-a', quantity: 2 },
        { originalId: 'original-a', productId: 'original-a', quantity: 3 },
      ],
      plan: [
        { productId: 'original-a', quantity: 2, week: 3, cost: 1_000 },
        { productId: 'original-a', quantity: 3, week: 3, cost: 1_500 },
      ],
    })
  })

  it('uses less CO2, then fewer replacements, then IDs to resolve exact ties', () => {
    const products = [
      product('d-original', 'first', { co2Grams: 601 }),
      product('b-option', 'first', { co2Grams: 600 }),
      product('a-option', 'first', { co2Grams: 600 }),
      product('z-original', 'second'),
      product('c-option', 'second'),
    ]
    const items = [
      { productId: 'd-original', quantity: 1 },
      { productId: 'z-original', quantity: 1 },
    ]
    const shuffledProducts = products.slice().reverse()
    const selectedIds = (catalog: Product[], priority?: Priority) =>
      optimize({ items, budget: 3_000, priority }, catalog).items.map((item) => item.productId)

    expect(score(products[0])).toBe(score(products[1]))
    expect(selectedIds(products)).toEqual(['a-option', 'z-original'])
    for (const priority of priorities) {
      expect(selectedIds(shuffledProducts, priority)).toEqual(['a-option', 'z-original'])
    }
  })

  it('can report a negative saving when sustainability favors a pricier substitute', () => {
    const products = [
      product('original', 'group', { price: 500, co2Grams: 2_000 }),
      product('low-impact', 'group', { price: 1_000, co2Grams: 1, fairTrade: true }),
    ]
    const result = optimize(
      {
        items: [{ productId: 'original', quantity: 2 }],
        budget: 2_000,
        priority: 'sustainability',
      },
      products,
    )

    expect(result).toMatchObject({
      feasible: true,
      savings: -1_000,
      totalCost: 2_000,
      totalCo2Grams: 2,
    })
  })

  it('balances against full catalog ranges even when the highest-scoring option is over budget', () => {
    const fields = {
      co2Grams: 0,
      packagingGrams: 0,
      recycledPercent: 0,
      localPercent: 0,
      fairTrade: false,
    }
    const products = [
      product('lowest-price', 'group', { ...fields, price: 1_000, referencePrice: 1_000 }),
      product('middle', 'group', {
        ...fields,
        price: 1_100,
        referencePrice: 1_100,
        localPercent: 100,
      }),
      product('highest-score', 'group', {
        ...fields,
        price: 2_000,
        referencePrice: 2_000,
        localPercent: 100,
        recycledPercent: 100,
        fairTrade: true,
      }),
    ]
    const items = [{ productId: 'lowest-price', quantity: 1 }]
    const selected = (priority: Priority, budget: number, catalog = products) =>
      optimize({ items, budget, priority }, catalog).items[0].productId

    expect(selected('savings', 2_000)).toBe('lowest-price')
    expect(selected('sustainability', 2_000)).toBe('highest-score')
    expect(selected('balanced', 2_000)).toBe('middle')
    expect(selected('balanced', 1_100)).toBe('middle')
    expect(selected('balanced', 2_000, [products[0], products[2]])).toBe('lowest-price')
  })

  it('preserves a one-unit balanced objective difference beyond Number integer precision', () => {
    const items: OptimizationRequest['items'] = []
    const products: Product[] = []
    for (let index = 0; index < 20; index++) {
      const groupId = `group-${index}`
      const wideRange = index < 18
      const fields = {
        co2Grams: 0,
        packagingGrams: 0,
        recycledPercent: 0,
        localPercent: 0,
        fairTrade: false,
      }
      const lowPrice = wideRange ? 300_000_000 : 1
      const highPrice = wideRange ? 2_100_000_000 : 40_000_001 + Number(index === 19)
      const lower = product(`${groupId}-lower`, groupId, {
        ...fields,
        price: lowPrice,
        referencePrice: lowPrice,
      })
      const higher = product(`${groupId}-higher`, groupId, {
        ...fields,
        price: highPrice,
        referencePrice: highPrice,
        recycledPercent: wideRange ? 100 : 0,
        localPercent: wideRange ? 100 : 5,
        fairTrade: wideRange,
      })
      products.push(lower, higher)
      items.push({ productId: lower.id, quantity: wideRange ? 20 : 1 })
    }

    // The last line adds one CLP to the full cost range. In line 19, the
    // higher-scoring option then improves the balanced objective by exactly 1.
    expect(648_080_000_001n - 16_202n * 40_000_000n).toBe(1n)
    const result = optimize({ items, budget: 800_000_000_000, priority: 'balanced' }, products)

    expect(result.feasible).toBe(true)
    expect(result.items.map((item) => item.productId)).toEqual(
      items.map(({ productId }, index) => (index === 19 ? productId : `group-${index}-higher`)),
    )
  })

  it('throws a RangeError for unknown IDs, even after valid lines', () => {
    expect(() =>
      optimize(
        {
          items: [
            { productId: 'known', quantity: 1 },
            { productId: 'missing', quantity: 1 },
          ],
          budget: 10_000,
        },
        [product('known', 'group')],
      ),
    ).toThrow(RangeError)
  })
})
