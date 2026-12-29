import type { BasketItem } from '@liquiverde/shared'

// Several original brands can converge on the same replacement.
export function groupSelections(items: BasketItem[]): BasketItem[] {
  const counts = new Map<string, number>()
  for (const { productId, quantity } of items) {
    counts.set(productId, (counts.get(productId) ?? 0) + quantity)
  }
  return Array.from(counts, ([productId, quantity]) => ({ productId, quantity }))
}
