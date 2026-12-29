import { useEffect, useMemo, useState } from 'react'
import type { CatalogPage } from '@liquiverde/shared'
import { fetchApi } from '../api'

interface Query {
  search: string
  category: string
  page: number
  delay: number
}

interface Outcome {
  query: Query
  categories: string[]
  data?: CatalogPage
  error: string
}

const pageSize = 10
const inputDelay = 250
const emptyGroups: CatalogPage['groups'] = []
const emptyCategories: string[] = []

export function useCatalog() {
  const [search, setInput] = useState('')
  const [query, setQuery] = useState<Query>({ search: '', category: '', page: 1, delay: 0 })
  const [outcome, setOutcome] = useState<Outcome>()

  // The current query is visible immediately. Old responses never supply the
  // items or totals for a newer query, even while the input is being debounced.
  const current = outcome?.query === query ? outcome : undefined
  const groups = current?.data?.groups ?? emptyGroups
  const products = useMemo(
    () =>
      groups.flatMap(({ representativeId, products }) => {
        const product = products.find((item) => item.id === representativeId)
        return product ? [product] : []
      }),
    [groups],
  )

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      page: String(query.page),
      pageSize: String(pageSize),
      search: query.search,
      category: query.category,
    })

    async function load() {
      try {
        const response = await fetchApi('/api/v1/catalog?' + params, { signal: controller.signal })
        if (!response.ok) throw new Error('Catalog request failed')
        const data: CatalogPage = await response.json()
        if (!controller.signal.aborted) {
          setOutcome({ query, categories: data.categories, data, error: '' })
        }
      } catch {
        if (!controller.signal.aborted) {
          setOutcome((last) => ({
            query,
            categories: last?.categories ?? emptyCategories,
            error: 'No pudimos cargar los productos.',
          }))
        }
      }
    }

    const timer = query.delay ? window.setTimeout(load, query.delay) : undefined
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
      last.search === search ? last : { ...last, search, page: 1, delay: search ? inputDelay : 0 },
    )
  }

  function setCategory(category: string) {
    setQuery((last) =>
      last.category === category ? last : { ...last, category, page: 1, delay: 0 },
    )
  }

  function setPage(page: number) {
    setQuery((last) =>
      !Number.isInteger(page) || page < 1 || last.page === page
        ? last
        : { ...last, page, delay: 0 },
    )
  }

  function retry() {
    setQuery((last) => ({ ...last, delay: 0 }))
  }

  return {
    groups,
    products,
    search,
    setSearch,
    category: query.category,
    setCategory,
    categories: outcome?.categories ?? emptyCategories,
    page: current?.data?.page ?? query.page,
    pageSize: current?.data?.pageSize ?? pageSize,
    totalProducts: current?.data?.total ?? 0,
    setPage,
    loading: current === undefined,
    loadError: current?.error ?? '',
    retry,
  }
}
