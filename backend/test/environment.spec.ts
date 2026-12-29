import { expect, it } from 'vitest'
import { environmentalRanks } from '@liquiverde/shared/src/environment'

it('gives equal weight to score and inverted group emissions, with 50 for a flat range', () => {
  const ranks = environmentalRanks([
    { id: 'a', groupId: 'water', score: 30, co2Grams: 100 },
    { id: 'b', groupId: 'water', score: 80, co2Grams: 200 },
    { id: 'c', groupId: 'water', score: 100, co2Grams: 300 },
    { id: 'd', groupId: 'milk', score: 80, co2Grams: 2000 },
    { id: 'e', groupId: 'milk', score: 81, co2Grams: 2000 },
  ])
  expect(ranks.get('e')).toBe(0)
  expect(['a', 'b', 'd'].map((id) => ranks.get(id))).toEqual([1, 1, 1])
  expect(ranks.get('c')).toBe(4)
})

it('preserves tiny differences between fractional scores before sorting', () => {
  const ranks = environmentalRanks(
    [0, 1, 2, 2147483647].map((co2Grams) => ({
      id: String(co2Grams),
      groupId: 'x',
      score: 60,
      co2Grams,
    })),
  )
  expect([...ranks.values()]).toEqual([0, 1, 2, 3])
  expect([...ranks.keys()]).toEqual(['0', '1', '2', '2147483647'])
})
