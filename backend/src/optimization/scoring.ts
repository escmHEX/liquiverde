import type { Product } from '@liquiverde/shared'

// Each term is worth at most its weight in points. See docs/algorithms.md.
const weights = {
  price: 15n,
  emissions: 30n,
  packaging: 10n,
  recycled: 15n,
  local: 20n,
  fairTrade: 10n,
}
const halfEmissions = 1000n
const halfPackaging = 30n
const minPriceTenths = 5n
const maxPriceTenths = 13n

/** The integer product rating is also the unit of the knapsack's score axis. */
export function score(product: Product): number {
  const reference = BigInt(product.referencePrice)
  const span = (maxPriceTenths - minPriceTenths) * reference
  const discount = maxPriceTenths * reference - 10n * BigInt(product.price)
  const priceCredit = discount < 0n ? 0n : discount > span ? span : discount

  const terms = [
    [weights.price * priceCredit, span],
    [weights.emissions * halfEmissions, halfEmissions + BigInt(product.co2Grams)],
    [weights.packaging * halfPackaging, halfPackaging + BigInt(product.packagingGrams)],
    [
      weights.recycled * BigInt(product.recycledPercent) +
        weights.local * BigInt(product.localPercent),
      100n,
    ],
  ]

  // Add rational contributions exactly, then round once, with half points up.
  let numerator = product.fairTrade ? weights.fairTrade : 0n
  let denominator = 1n
  for (const [value, divisor] of terms) {
    numerator = numerator * divisor + value * denominator
    denominator *= divisor
  }
  return Number((2n * numerator + denominator) / (2n * denominator))
}
