import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import type { OptimizationRequest, Product } from '@liquiverde/shared'
import { optimize } from '../src/optimization/engine'

const catalog = JSON.parse(
  readFileSync(resolve(__dirname, '../prisma/products.json'), 'utf8'),
) as Product[]
const iterations = Number(process.argv[2] ?? 40)

if (!Number.isSafeInteger(iterations) || iterations < 1) {
  throw new RangeError('The number of iterations must be a positive integer.')
}

function representatives(products: Product[]): Product[] {
  const groups = new Map<string, Product[]>()
  for (const product of products) {
    const options = groups.get(product.groupId) ?? []
    options.push(product)
    groups.set(product.groupId, options)
  }
  const optionsByGroup = [...groups.values()]

  return [
    ...optionsByGroup.map(([first]) => first),
    ...optionsByGroup.flatMap((group) => group.slice(1)),
  ]
}

function buildRequest(
  products: Product[],
  lineCount: number,
  quantityAt: (index: number) => number,
) {
  const selected = representatives(products).slice(0, lineCount)
  if (selected.length !== lineCount)
    throw new Error('The catalog has too few products for this benchmark.')

  let minimumCost = 0
  let maximumCost = 0
  const items = selected.map((product, index) => {
    const quantity = quantityAt(index)
    const prices = products
      .filter((item) => item.groupId === product.groupId)
      .map((item) => item.price)
    minimumCost += Math.min(...prices) * quantity
    maximumCost += Math.max(...prices) * quantity
    return { productId: product.id, quantity }
  })
  const budget = minimumCost + Math.floor((2 * (maximumCost - minimumCost)) / 3)

  return { items, budget }
}

function tradeoffCatalog(): Product[] {
  return Array.from({ length: 20 }, (_, group) =>
    Array.from({ length: 4 }, (_, option) => {
      const base = catalog[option]
      const price = 800 + ((group * 319) % 2_100) + option * (225 + ((group * 197) % 520))
      return {
        ...base,
        id: `stress-${group}-${option}`,
        groupId: `stress-${group}`,
        price,
        referencePrice: price,
        weeklyPrices: [price, price - 50, price, price + 25],
        co2Grams: (3 - option) * 350 + ((group * 37) % 150),
        packagingGrams: 21 - option * 4,
        localPercent: 25 + option * 22,
        recycledPercent: 15 + option * 20,
        fairTrade: option === 3,
      }
    }),
  ).flat()
}

function durationPercentile(samples: number[], percentile: number): number {
  return Number(samples[Math.ceil(percentile * samples.length) - 1].toFixed(3))
}

const stress = tradeoffCatalog()
const scenarios = [
  {
    name: 'catalog-8',
    products: catalog,
    request: buildRequest(catalog, 8, (index) => 1 + (index % 3)),
  },
  {
    name: 'catalog-20',
    products: catalog,
    request: buildRequest(catalog, 20, (index) => 1 + (index % 5)),
  },
  {
    name: 'stress-20',
    products: stress,
    request: buildRequest(stress, 20, (index) => 1 + ((index * 17) % 20)),
  },
]
const priorities: NonNullable<OptimizationRequest['priority']>[] = [
  'savings',
  'balanced',
  'sustainability',
]
const results = scenarios.flatMap(({ name, products, request }) =>
  priorities.map((priority) => {
    const workload = { ...request, priority }
    for (let iteration = 0; iteration < 10; iteration++) optimize(workload, products)

    const timings = Array.from({ length: iterations }, () => {
      const start = performance.now()
      optimize(workload, products)
      return performance.now() - start
    }).sort((left, right) => left - right)

    return {
      scenario: name,
      priority,
      iterations,
      lines: request.items.length,
      units: request.items.reduce((sum, item) => sum + item.quantity, 0),
      budget: request.budget,
      medianMs: durationPercentile(timings, 0.5),
      p95Ms: durationPercentile(timings, 0.95),
      maxMs: durationPercentile(timings, 1),
    }
  }),
)

console.table(results)
