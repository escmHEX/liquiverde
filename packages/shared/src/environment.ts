import type { CatalogItem } from './index'

type Candidate = Pick<CatalogItem, 'id' | 'groupId' | 'score' | 'co2Grams'>

// Rank the full snapshot once. Filters and pagination must never change the reference range.
export function environmentalRanks(items: readonly Candidate[]): Map<string, number> {
  const groups = new Map<string, { min: number; max: number }>()
  for (const { groupId, co2Grams } of items) {
    const range = groups.get(groupId)
    if (!range) groups.set(groupId, { min: co2Grams, max: co2Grams })
    else {
      range.min = Math.min(range.min, co2Grams)
      range.max = Math.max(range.max, co2Grams)
    }
  }

  // Compare the equal-weight sums as fractions so close ratings and exact ties stay distinct.
  const values = items.map(({ id, groupId, co2Grams, score }) => {
    const { min, max } = groups.get(groupId)!
    const span = BigInt(max - min)
    const denominator = span || 1n
    const emissions = span === 0n ? 50n : 100n * BigInt(max - co2Grams)
    return { id, numerator: BigInt(score) * denominator + emissions, denominator }
  })
  type Value = (typeof values)[number]
  const compare = (a: Value, b: Value) =>
    Number(b.numerator * a.denominator - a.numerator * b.denominator)
  values.sort(compare)
  const ranks = new Map<string, number>()
  let rank = 0
  values.forEach((value, index) => {
    if (index && compare(value, values[index - 1]) !== 0) rank = index
    ranks.set(value.id, rank)
  })
  return ranks
}
