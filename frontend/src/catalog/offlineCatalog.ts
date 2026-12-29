import type { CatalogItem, CatalogPage } from '@liquiverde/shared'
import { fetchApi } from '../api'

const key = 'liquiverde:offline-catalog'
const version = 1
const maxItems = 100
const maxBytes = 256 * 1024
const encoder = new TextEncoder()
const barcodePattern = /^[0-9]{8,14}$/
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface OfflineCatalog {
  readAt: number
  page(search: string, category: string, page: number, pageSize: number): CatalogPage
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

function selectCatalogItems(value: unknown): CatalogItem[] | undefined {
  if (!Array.isArray(value) || value.length > maxItems) return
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

export async function rememberCatalog(signal: AbortSignal) {
  try {
    // Check storage access before making the optional background request.
    const storage = window.localStorage
    const response = await fetchApi('/api/v1/products?page=1&pageSize=' + maxItems, {
      cache: 'no-store',
      signal,
    })
    if (!response.ok) return
    const items = selectCatalogItems(await response.json())
    if (!items || signal.aborted) return
    const snapshot = JSON.stringify({ version, readAt: Date.now(), items })
    // A single setItem keeps the old snapshot if the replacement fails.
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

function index(readAt: number, items: CatalogItem[]): OfflineCatalog {
  const categories = [...new Set(items.map((item) => item.category))].sort(orderText)
  const names = new Map<string, number>()
  const groups = new Map<string, CatalogItem[]>()

  // The public product list already uses the server ordering of names, brands and IDs.
  for (const item of items) {
    if (!names.has(item.name)) names.set(item.name, names.size)
    const products = groups.get(item.groupId) ?? []
    products.push(item)
    groups.set(item.groupId, products)
  }

  const entries = [...groups.values()].map((products) => ({
    products,
    candidates: products
      .map((item) => ({
        item,
        category: normalize(item.category),
        keywords: normalize([item.name, item.brand, item.size, item.category].join(' ')),
      }))
      .sort(
        (first, second) =>
          first.item.price - second.item.price || orderText(first.item.id, second.item.id),
      ),
  }))

  return {
    readAt,
    page(search, category, page, pageSize) {
      const query = normalize(search)
      const terms = query ? query.split(/\s+/) : []
      const barcode = barcodePattern.test(query) ? query : ''
      const categoryKey = normalize(category)
      const results = entries
        .flatMap(({ products, candidates }) => {
          const matches = candidates.filter(
            (candidate) =>
              (!categoryKey || categoryKey === candidate.category) &&
              (candidate.item.barcode === barcode ||
                terms.every((term) => candidate.keywords.includes(term))),
          )
          if (!matches.length) return []
          const representative = matches[Math.floor((matches.length - 1) / 2)].item
          return [{ representative, products }]
        })
        .sort(
          ({ representative: first }, { representative: second }) =>
            names.get(first.name)! - names.get(second.name)! ||
            orderText(first.groupId, second.groupId),
        )
      const start = (page - 1) * pageSize

      return {
        categories,
        total: results.length,
        page,
        pageSize,
        groups: results.slice(start, start + pageSize).map(({ representative, products }) => ({
          representativeId: representative.id,
          products,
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
    if (snapshot?.version !== version || !isInteger(snapshot.readAt, 1, 8.64e15)) return
    const items = selectCatalogItems(snapshot.items)
    if (items) return index(snapshot.readAt, items)
  } catch {
    // Reject invalid data or unavailable storage without interrupting browsing.
  }
}
