import { useEffect, useMemo, useRef, useState } from 'react'
import type { CatalogPage } from '@liquiverde/shared'
import { fetchApi } from '../api'
import type { CatalogFacets, CatalogFilters, CatalogSort } from '../store'
import {
  isCatalogItem,
  readOfflineCatalog,
  rememberCatalog,
  type OfflineCatalog,
} from './offlineCatalog'

interface Query {
  search: string
  category: string
  filters: CatalogFilters
  sort: CatalogSort
  page: number
  delay: number
}

interface Outcome {
  query: Query
  categories: string[]
  data?: CatalogPage
  error: string
  offline: boolean
  offlineSince: number | null
}

const pageSize = 12
const emptyFilters: CatalogFilters = { brand: [], format: [], type: [], size: [] }
const labels = ['brand', 'format', 'type', 'size'] as const
const priceLimits = ['minPrice', 'maxPrice'] as const
const inputDelay = 250
const emptyGroups: CatalogPage['groups'] = []
const emptyCategories: string[] = []
const loadError = 'No pudimos cargar los productos.'
const serviceWorker = import.meta.env.PROD ? navigator.serviceWorker : undefined

function isCatalogFacets(value: unknown): value is CatalogFacets {
  if (typeof value !== 'object' || !value) return false
  const facets = value as Partial<CatalogFacets>
  return (
    (['brands', 'formats', 'types', 'sizes'] as const).every((name) => {
      const values = facets[name]
      return Array.isArray(values) && values.every((label) => typeof label === 'string')
    }) &&
    typeof facets.minPrice === 'number' &&
    Number.isSafeInteger(facets.minPrice) &&
    typeof facets.maxPrice === 'number' &&
    Number.isSafeInteger(facets.maxPrice) &&
    facets.minPrice >= 0 &&
    facets.maxPrice >= facets.minPrice
  )
}

function isCatalogPage(value: unknown, page: number): value is CatalogPage {
  if (typeof value !== 'object' || !value) return false
  const data = value as Partial<CatalogPage>
  return (
    data.page === page &&
    data.pageSize === pageSize &&
    typeof data.total === 'number' &&
    Number.isSafeInteger(data.total) &&
    data.total >= 0 &&
    Array.isArray(data.categories) &&
    data.categories.every((category) => typeof category === 'string') &&
    (data.facets === undefined || isCatalogFacets(data.facets)) &&
    Array.isArray(data.groups) &&
    data.groups.length <= pageSize &&
    data.groups.every(
      (group) =>
        group &&
        Array.isArray(group.products) &&
        group.products.every(isCatalogItem) &&
        group.products.some((product) => product.id === group.representativeId),
    )
  )
}

function networkError(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof DOMException &&
      (error.name === 'TimeoutError' || error.name === 'AbortError'))
  )
}

export function useCatalog() {
  const [search, setInput] = useState('')
  const [query, setQuery] = useState<Query>({
    search: '',
    category: '',
    filters: emptyFilters,
    sort: 'relevance',
    page: 1,
    delay: 0,
  })
  const [outcome, setOutcome] = useState<Outcome>()
  const disconnected = useRef(false)
  const workerReady = useRef(false)
  const offlineCatalog = useRef<OfflineCatalog | null | undefined>(undefined)
  const warmup = useRef<AbortController | null>(null)

  // The current query is visible immediately. Old responses never supply the
  // items or totals for a newer query, even while the input is being debounced.
  const current = outcome?.query === query ? outcome : undefined
  const groups = current?.data?.groups ?? emptyGroups
  const facets =
    outcome?.query.search === query.search && outcome.query.category === query.category
      ? outcome.data?.facets
      : undefined
  const products = useMemo(
    () =>
      groups.flatMap(({ representativeId, products }) => {
        const product = products.find((item) => item.id === representativeId)
        return product ? [product] : []
      }),
    [groups],
  )

  useEffect(() => {
    if (!serviceWorker) return
    const worker = serviceWorker
    let active = true
    void worker.ready.then(
      () => {
        if (active) workerReady.current = true
      },
      () => {},
    )

    function connectionChanged(event: Event) {
      if (!workerReady.current && !worker.controller) return
      disconnected.current = event.type === 'offline'
      offlineCatalog.current = undefined
      setQuery((last) => ({ ...last, delay: 0 }))
    }

    window.addEventListener('online', connectionChanged)
    window.addEventListener('offline', connectionChanged)
    return () => {
      active = false
      warmup.current?.abort()
      warmup.current = null
      window.removeEventListener('online', connectionChanged)
      window.removeEventListener('offline', connectionChanged)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      view: 'products',
      sort: query.sort,
      page: String(query.page),
      pageSize: String(pageSize),
      search: query.search,
      category: query.category,
    })

    for (const label of labels) {
      if (query.filters[label].length) params.set(label, query.filters[label].join('|'))
    }
    for (const price of priceLimits) {
      if (query.filters[price] !== undefined) params.set(price, String(query.filters[price]))
    }

    function availableOffline() {
      return Boolean(serviceWorker && (workerReady.current || serviceWorker.controller))
    }

    function fail(offline = false) {
      setOutcome((last) => ({
        query,
        categories: last?.categories ?? emptyCategories,
        error: loadError,
        offline,
        offlineSince: null,
      }))
    }

    function useSnapshot() {
      warmup.current?.abort()
      warmup.current = null
      disconnected.current = true
      if (offlineCatalog.current === undefined)
        offlineCatalog.current = readOfflineCatalog() ?? null
      const snapshot = offlineCatalog.current
      if (!snapshot) {
        fail(true)
        return
      }
      const data = snapshot.page({ ...query, pageSize })
      setOutcome({
        query,
        categories: data.categories,
        data,
        error: '',
        offline: true,
        offlineSince: snapshot.readAt,
      })
    }

    function warmAfterSuccess() {
      if (!serviceWorker || warmup.current) return
      const download = new AbortController()
      warmup.current = download
      // The first successful page can arrive before the worker finishes installing.
      void serviceWorker.ready.then(
        () => {
          if (download.signal.aborted) return
          if (navigator.onLine) return rememberCatalog(download.signal)
          warmup.current = null
        },
        () => {},
      )
    }

    async function load() {
      if (availableOffline() && (disconnected.current || !navigator.onLine)) {
        useSnapshot()
        return
      }

      let response: Response
      try {
        response = await fetchApi('/api/v1/catalog?' + params, {
          cache: serviceWorker ? 'no-store' : undefined,
          signal: controller.signal,
        })
      } catch (error) {
        if (controller.signal.aborted) return
        if (availableOffline() && networkError(error)) useSnapshot()
        else fail()
        return
      }

      if (controller.signal.aborted) return
      disconnected.current = false
      offlineCatalog.current = undefined
      // HTTP errors are authoritative, including 429 and 503.
      if (!response.ok) {
        fail()
        return
      }
      try {
        const data: unknown = await response.json()
        if (controller.signal.aborted) return
        if (!isCatalogPage(data, query.page)) {
          fail()
          return
        }
        setOutcome({
          query,
          categories: data.categories,
          data,
          error: '',
          offline: false,
          offlineSince: null,
        })
        warmAfterSuccess()
      } catch (error) {
        if (controller.signal.aborted) return
        if (availableOffline() && networkError(error)) useSnapshot()
        else fail()
      }
    }

    const timer =
      query.delay && !disconnected.current && !(availableOffline() && !navigator.onLine)
        ? window.setTimeout(load, query.delay)
        : undefined
    if (timer === undefined) void load()

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  function setSearch(value: string) {
    setInput(value)
    const search = value.trim()
    setQuery((last) =>
      last.search === search
        ? last
        : { ...last, search, filters: emptyFilters, page: 1, delay: search ? inputDelay : 0 },
    )
  }

  function setCategory(category: string) {
    setQuery((last) =>
      last.category === category
        ? last
        : { ...last, category, filters: emptyFilters, page: 1, delay: 0 },
    )
  }

  function setFilters(filters: CatalogFilters) {
    setQuery((last) => (last.filters === filters ? last : { ...last, filters, page: 1, delay: 0 }))
  }

  function setSort(sort: CatalogSort) {
    setQuery((last) => (last.sort === sort ? last : { ...last, sort, page: 1, delay: 0 }))
  }

  function setPage(page: number) {
    setQuery((last) =>
      !Number.isInteger(page) || page < 1 || last.page === page
        ? last
        : { ...last, page, delay: 0 },
    )
  }

  function retry() {
    disconnected.current = false
    offlineCatalog.current = undefined
    setQuery((last) => ({ ...last, delay: 0 }))
  }

  return {
    groups,
    products,
    search,
    setSearch,
    category: query.category,
    setCategory,
    filters: query.filters,
    setFilters,
    sort: query.sort,
    setSort,
    facets,
    categories: outcome?.categories ?? emptyCategories,
    page: current?.data?.page ?? query.page,
    pageSize: current?.data?.pageSize ?? pageSize,
    totalProducts: current?.data?.total ?? 0,
    setPage,
    loading: current === undefined,
    loadError: current?.error ?? '',
    offline: outcome?.offline ?? false,
    offlineSince: outcome?.offlineSince ?? null,
    retry,
  }
}
