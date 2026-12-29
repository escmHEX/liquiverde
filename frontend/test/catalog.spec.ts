import { test, expect } from '@playwright/test'
import type { CatalogPage, Product } from '@liquiverde/shared'

test('catalog pages, individual products and literal search agree in PostgreSQL', async ({
  request,
}) => {
  const get = async (path: string) => {
    const response = await request.get('/api/v1/' + path)
    expect(response.ok(), path).toBe(true)
    return response.json()
  }
  const first: Product[] = await get('products')
  expect(first).toHaveLength(100)
  const products: Product[] = [...first, ...(await get('products?page=2'))]
  const ids = new Set(products.map((p) => p.id))
  expect(ids.size).toBe(180)
  const seen = new Set<string>()
  for (let number = 1; number <= 6; number++) {
    const page: CatalogPage = await get('catalog?page=' + number)
    expect(page).toMatchObject({ page: number, total: 45, pageSize: 10 })
    expect(page.groups).toHaveLength([10, 10, 10, 10, 5, 0][number - 1])
    for (const group of page.groups) {
      expect(group.products).toHaveLength(4)
      expect(group.products.some((p) => p.id === group.representativeId)).toBe(true)
      expect(new Set(group.products.map((p) => p.groupId)).size).toBe(1)
      for (const product of group.products) {
        expect(seen.has(product.id)).toBe(false)
        seen.add(product.id)
      }
    }
  }
  expect(seen).toEqual(ids)
  expect(await get('products?search=CAFE%20raiz&category=despensa')).toMatchObject([
    { brand: 'Raíz Cordillera' },
  ])
  expect(await get('products?search=%25')).toEqual([])
  expect(await get('products?search=_')).toEqual([])
  expect(await get('products?search=952000000001')).toEqual([])
  expect(await get('products?search=9520000000011')).toMatchObject([{ brand: 'Grano Puente' }])
})
