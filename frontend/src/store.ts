import type { Product, BasketItem } from '@liquiverde/shared'

export type Item = Product & { score: number }
export interface Store {
  products: Item[]
  catalog: Item[]
  search: string
  setSearch: (value: string) => void
  categories: string[]
  category: string
  setCategory: (value: string) => void
  show: (product: Item) => void
  cart: BasketItem[]
  add: (product: Item, delta?: number) => void
  count: number
  total: number
  openCart: () => void
  money: (value: number) => string
  photo: (product: Item) => string
}

const clp = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
})
export const money = (amount: number) => clp.format(amount)
const assets = import.meta.glob<string>('./assets/products/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
}

// Keep one representative per format in the grid. A targeted brand or barcode
// search takes precedence. The product panel always exposes every alternative.
export function indexCatalog(catalog: Item[]) {
  const byId = new Map(catalog.map((p) => [p.id, p]))
  const categories = Array.from(new Set(catalog.map((p) => p.category))).sort((a, b) =>
    a.localeCompare(b, 'es'),
  )
  const groups = new Map<string, Item[]>()
  const keywords = new Map<Item, string>()
  for (const p of catalog) {
    const options = groups.get(p.groupId) ?? []
    options.push(p)
    groups.set(p.groupId, options)
    keywords.set(p, normalize([p.name, p.brand, p.size, p.category].join(' ')))
  }
  // Use the lower median for each format so outliers do not set the displayed price.
  // Exact barcode searches always return the requested product.
  for (const options of groups.values()) options.sort((a, b) => a.price - b.price)
  function filter(query: string, category: string) {
    const clean = normalize(query)
    const terms = clean.split(/\s+/)
    const matches: Item[] = []
    for (const options of groups.values()) {
      if (category && options[0].category !== category) continue
      const found = clean
        ? options.filter(
            (p) => p.barcode === clean || terms.every((word) => keywords.get(p)!.includes(word)),
          )
        : options
      if (found.length) matches.push(found[Math.floor((found.length - 1) / 2)])
    }
    return matches
  }
  return {
    categories,
    byId,
    filter,
    photo: (p: Item) => assets['./assets/products/' + p.id + '.webp'],
  }
}
