import type { BasketItem, CatalogFacets, CatalogItem, CatalogSort } from '@liquiverde/shared'

export type { CatalogFacets, CatalogSort } from '@liquiverde/shared'

export type Item = CatalogItem

export interface CatalogFilters {
  brand: string[]
  format: string[]
  type: string[]
  size: string[]
  minPrice?: number
  maxPrice?: number
}

export interface Store {
  products: Item[]
  catalog: Item[]
  search: string
  setSearch: (value: string) => void
  categories: string[]
  category: string
  setCategory: (value: string) => void
  filters: CatalogFilters
  setFilters: (value: CatalogFilters) => void
  sort: CatalogSort
  setSort: (value: CatalogSort) => void
  facets: CatalogFacets | undefined
  page: number
  pageSize: number
  totalProducts: number
  setPage: (page: number) => void
  loading: boolean
  loadError: string
  offline: boolean
  offlineSince: number | null
  retry: () => void
  show: (product: Item) => void
  cart: BasketItem[]
  optimizeCart: () => void
  applyProposal: (items: BasketItem[]) => void
  completeOrder: () => void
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

export const photo = (product: Item) => assets['./assets/products/' + product.id + '.webp']
