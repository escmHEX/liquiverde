import type { CatalogItem, CatalogPage } from '@liquiverde/shared'
import { environmentalRanks } from '@liquiverde/shared/src/environment'
import { fetchApi } from '../api'
import type { CatalogFacets, CatalogFilters, CatalogSort } from '../store'

const key = 'liquiverde:offline-catalog'
const version = 2
const productPageSize = 100
const maxItems = 2 * productPageSize
const maxBytes = 256 * 1024
const encoder = new TextEncoder()
const barcodePattern = /^[0-9]{8,14}$/
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const clothingSize = / talla ([ML])$/i

interface OfflineQuery {
  search: string
  category: string
  filters: CatalogFilters
  sort: CatalogSort
  page: number
  pageSize: number
}

export interface OfflineCatalog {
  readAt: number
  page(query: OfflineQuery): CatalogPage
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && Boolean(value.trim())
}

function isInteger(
  value: unknown,
  minimum: number,
  maximum = Number.MAX_SAFE_INTEGER,
): value is number {
  return (
    typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum
  )
}

export function isCatalogItem(value: unknown): value is CatalogItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<CatalogItem>
  return (
    isText(item.id) &&
    item.id.length <= 80 &&
    idPattern.test(item.id) &&
    isText(item.groupId) &&
    item.groupId.length <= 80 &&
    idPattern.test(item.groupId) &&
    isText(item.barcode) &&
    barcodePattern.test(item.barcode) &&
    isText(item.name) &&
    isText(item.brand) &&
    isText(item.size) &&
    isText(item.category) &&
    item.category.length <= 80 &&
    isInteger(item.price, 1, 2_147_483_647) &&
    isInteger(item.co2Grams, 0, 2_147_483_647) &&
    isInteger(item.score, 0, 100)
  )
}

function selectCatalogItems(value: unknown, limit: number): CatalogItem[] | undefined {
  if (!Array.isArray(value) || value.length > limit) return
  const items: CatalogItem[] = []
  const ids = new Set<string>()
  for (const item of value) {
    if (!isCatalogItem(item) || ids.has(item.id)) return
    const { id, barcode, name, brand, category, groupId, size, price, co2Grams, score } = item
    items.push({ id, barcode, name, brand, category, groupId, size, price, co2Grams, score })
    ids.add(id)
  }
  return items
}

function fits(value: string) {
  return value.length * 2 <= maxBytes && encoder.encode(value).byteLength <= maxBytes
}

async function readProductPage(page: number, signal: AbortSignal) {
  const response = await fetchApi(
    '/api/v1/products?page=' + page + '&pageSize=' + productPageSize,
    {
      cache: 'no-store',
      signal,
    },
  )
  if (!response.ok) throw new Error('Catalog snapshot page failed')
  return selectCatalogItems(await response.json(), productPageSize)
}

export async function rememberCatalog(signal: AbortSignal) {
  try {
    // Check storage access before making the optional background requests.
    const storage = window.localStorage
    const [first, second] = await Promise.all([
      readProductPage(1, signal),
      readProductPage(2, signal),
    ])
    if (!first || !second || signal.aborted || (first.length < productPageSize && second.length))
      return
    const items = [...first, ...second]
    if (new Set(items.map((item) => item.id)).size !== items.length) return

    const snapshot = JSON.stringify({ version, readAt: Date.now(), items })
    // Write once after both pages are valid so a failed download preserves the prior version.
    if (fits(snapshot)) storage.setItem(key, snapshot)
  } catch {
    // Storage and this background request are optional for the online shop.
  }
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
}

function orderText(first: string, second: string) {
  return first < second ? -1 : first > second ? 1 : 0
}

function uniqueLabels(values: string[]) {
  return [...new Set(values.filter((value) => value.trim()))].sort(orderText)
}

function catalogEntry(item: CatalogItem, position: number) {
  return {
    item,
    position,
    categoryKey: normalize(item.category),
    nameKey: normalize(item.name),
    brandKey: normalize(item.brand),
    primaryKey: normalize(item.name + ' ' + item.brand),
    keywords: normalize([item.name, item.brand, item.size, item.category].join(' ')),
    type: item.name.replace(clothingSize, ''),
    size: item.name.match(clothingSize)?.[1].toUpperCase() ?? '',
  }
}

type Entry = ReturnType<typeof catalogEntry>

function catalogFacets(entries: Entry[]): CatalogFacets {
  const prices = entries.map(({ item }) => item.price)
  return {
    brands: uniqueLabels(entries.map(({ item }) => item.brand)),
    formats: uniqueLabels(entries.map(({ item }) => item.size)),
    types: uniqueLabels(entries.map(({ type }) => type)),
    sizes: uniqueLabels(entries.map(({ size }) => size)),
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
  }
}

function matchesFilters(entry: Entry, filters: CatalogFilters) {
  const { item } = entry
  return (
    (!filters.brand.length || filters.brand.includes(item.brand)) &&
    (!filters.format.length || filters.format.includes(item.size)) &&
    (!filters.type.length || filters.type.includes(entry.type)) &&
    (!filters.size.length || filters.size.includes(entry.size)) &&
    (filters.minPrice === undefined || item.price >= filters.minPrice) &&
    (filters.maxPrice === undefined || item.price <= filters.maxPrice)
  )
}

function relevance(entry: Entry, search: string, terms: string[], barcode: string) {
  if (!search || entry.item.barcode === barcode) return 0
  if (entry.nameKey === search || entry.brandKey === search) return 1
  return terms.every((term) => entry.primaryKey.includes(term)) ? 2 : 3
}

function relevanceOrder(entries: Entry[], search: string, names: Map<string, number>) {
  const terms = search ? search.split(/\s+/) : []
  const barcode = barcodePattern.test(search) ? search : ''
  const groups = Array.from({ length: 4 }, () => new Map<string, Entry[]>())

  for (const entry of entries) {
    const tier = groups[relevance(entry, search, terms, barcode)]
    const group = tier.get(entry.item.groupId) ?? []
    group.push(entry)
    tier.set(entry.item.groupId, group)
  }

  // Within each relevance tier, the lower median of each filtered group opens its round.
  // Remaining SKUs follow by price, interleaved with the other groups.
  return groups.flatMap((tier) =>
    [...tier.values()]
      .flatMap((group) => {
        group.sort(
          (first, second) =>
            first.item.price - second.item.price || orderText(first.item.id, second.item.id),
        )
        const median = Math.floor((group.length - 1) / 2)
        return group.map((entry, index) => ({
          entry,
          round: index === median ? 0 : index < median ? index + 1 : index,
        }))
      })
      .sort(
        ({ entry: first, round }, { entry: second, round: otherRound }) =>
          round - otherRound ||
          names.get(first.item.name)! - names.get(second.item.name)! ||
          orderText(first.item.groupId, second.item.groupId) ||
          first.position - second.position,
      )
      .map(({ entry }) => entry),
  )
}

function index(readAt: number, items: CatalogItem[]): OfflineCatalog {
  const categories = uniqueLabels(items.map((item) => item.category))
  const names = new Map<string, number>()
  const groups = new Map<string, CatalogItem[]>()
  let lastBase:
    { search: string; category: string; entries: Entry[]; facets: CatalogFacets } | undefined

  // The public product list already uses the server ordering of names, brands and IDs.
  for (const item of items) {
    if (!names.has(item.name)) names.set(item.name, names.size)
    const products = groups.get(item.groupId) ?? []
    products.push(item)
    groups.set(item.groupId, products)
  }
  const entries = items.map(catalogEntry)
  let ranks: Map<string, number> | undefined

  return {
    readAt,
    page(query) {
      const search = normalize(query.search)
      const category = normalize(query.category)
      if (!lastBase || lastBase.search !== search || lastBase.category !== category) {
        const terms = search ? search.split(/\s+/) : []
        const barcode = barcodePattern.test(search) ? search : ''
        const base = entries.filter(
          (entry) =>
            (!category || category === entry.categoryKey) &&
            (entry.item.barcode === barcode ||
              terms.every((term) => entry.keywords.includes(term))),
        )
        lastBase = { search, category, entries: base, facets: catalogFacets(base) }
      }

      let matches = lastBase.entries.filter((entry) => matchesFilters(entry, query.filters))
      if (query.sort === 'relevance') {
        matches = relevanceOrder(matches, search, names)
      } else if (query.sort === 'environmental-care') {
        const order = (ranks ??= environmentalRanks(items))
        matches.sort(
          (a, b) => order.get(a.item.id)! - order.get(b.item.id)! || a.position - b.position,
        )
      } else {
        const direction = query.sort.endsWith('-desc') ? -1 : 1
        const sortByPrice = query.sort.startsWith('price-')
        matches.sort((first, second) => {
          const delta = sortByPrice
            ? first.item.price - second.item.price
            : names.get(first.item.name)! - names.get(second.item.name)!
          return delta * direction || first.position - second.position
        })
      }

      const start = (query.page - 1) * query.pageSize
      return {
        categories,
        facets: lastBase.facets,
        total: matches.length,
        page: query.page,
        pageSize: query.pageSize,
        groups: matches.slice(start, start + query.pageSize).map(({ item }) => ({
          representativeId: item.id,
          products: groups.get(item.groupId)!,
        })),
      }
    },
  }
}

export function readOfflineCatalog(): OfflineCatalog | undefined {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw || !fits(raw)) return
    const snapshot = JSON.parse(raw)
    if (
      (snapshot?.version !== 1 && snapshot?.version !== version) ||
      !isInteger(snapshot.readAt, 1, 8.64e15)
    )
      return
    // Version 1 records contain the fields needed for the new filters and sort.
    const items = selectCatalogItems(
      snapshot.items,
      snapshot.version === 1 ? productPageSize : maxItems,
    )
    if (items) return index(snapshot.readAt, items)
  } catch {
    // Reject invalid data or unavailable storage without interrupting browsing.
  }
}
