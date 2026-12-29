import 'reflect-metadata'

import type { CatalogFacets, OptimizationRequest, Product } from '@liquiverde/shared'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppModule } from '../src/app.module'
import { CatalogService } from '../src/catalog/catalog.service'
import { PrismaService } from '../src/catalog/prisma.service'
import { configureApp } from '../src/configure'

const original: Product = {
  id: 'test-coffee-original',
  barcode: '9520000000004',
  name: 'Café molido',
  brand: 'Marca Uno',
  category: 'Café e infusiones',
  groupId: 'test-ground-coffee-250g',
  size: '250 g',
  price: 2000,
  referencePrice: 2000,
  co2Grams: 450,
  packagingGrams: 20,
  recycledPercent: 0,
  localPercent: 0,
  fairTrade: false,
}

const alternative: Product = {
  ...original,
  id: 'test-coffee-alternative',
  barcode: '9520000000011',
  brand: 'Marca Dos',
  price: 1500,
  co2Grams: 300,
  recycledPercent: 50,
}

const products = [original, alternative]
const basket: OptimizationRequest = {
  items: [{ productId: original.id, quantity: 2 }],
  budget: 3000,
}

const catalog = {
  forBasket: vi.fn<CatalogService['forBasket']>(),
  page: vi.fn<CatalogService['page']>(),
  find: vi.fn<CatalogService['find']>(),
  search: vi.fn<CatalogService['search']>(),
} satisfies Pick<CatalogService, 'forBasket' | 'page' | 'find' | 'search'>

describe('LiquiVerde HTTP API', () => {
  let app: INestApplication

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CatalogService)
      .useValue(catalog)
      .overrideProvider(PrismaService)
      .useValue({})
      .compile()

    app = testingModule.createNestApplication({ logger: false })
    configureApp(app)
    await app.init()
  })

  afterAll(async () => {
    await app?.close()
  })

  beforeEach(() => {
    vi.resetAllMocks()
    catalog.forBasket.mockResolvedValue(products)
    catalog.search.mockResolvedValue(products)
    catalog.find.mockImplementation(async (id) => products.find((product) => product.id === id))
  })

  it('returns paginated groups with only the fields needed by clients', async () => {
    catalog.page.mockResolvedValue({
      categories: [original.category],
      total: 1,
      groups: [{ representativeId: alternative.id, products }],
    })
    const { body } = await request(app.getHttpServer())
      .get('/api/v1/catalog?search=dos&page=1&pageSize=5')
      .expect(200)
    expect(catalog.page).toHaveBeenCalledExactlyOnceWith('dos', undefined, 1, 5, undefined)
    expect(body).toMatchObject({
      page: 1,
      pageSize: 5,
      total: 1,
      groups: [{ representativeId: alternative.id }],
    })
    expect(body.groups[0].products).toHaveLength(2)
    expect(body).not.toHaveProperty('facets')
    expect(Object.keys(body.groups[0].products[0]).sort()).toEqual([
      'barcode',
      'brand',
      'category',
      'co2Grams',
      'groupId',
      'id',
      'name',
      'price',
      'score',
      'size',
    ])
  })

  it('returns a product view with facets and equivalents using validated refinements', async () => {
    const facets: CatalogFacets = {
      brands: [original.brand, alternative.brand],
      formats: ['250 g'],
      types: ['Café molido'],
      sizes: [],
      minPrice: 1500,
      maxPrice: 2000,
    }
    catalog.page.mockResolvedValue({
      categories: [original.category],
      total: 2,
      groups: [
        { representativeId: alternative.id, products },
        { representativeId: original.id, products },
      ],
      facets,
    })
    const { body } = await request(app.getHttpServer())
      .get('/api/v1/catalog')
      .query({
        view: 'products',
        search: 'cafe',
        brand: 'Marca Dos | Marca Uno',
        minPrice: '1000',
        maxPrice: '2500',
        sort: 'price-asc',
      })
      .expect(200)
    expect(catalog.page).toHaveBeenCalledExactlyOnceWith('cafe', undefined, 1, 10, {
      view: 'products',
      brand: ['Marca Dos', 'Marca Uno'],
      minPrice: 1000,
      maxPrice: 2500,
      sort: 'price-asc',
    })
    expect(body).toMatchObject({
      total: 2,
      page: 1,
      pageSize: 10,
      facets,
      groups: [
        {
          representativeId: alternative.id,
          products: [{ id: original.id }, { id: alternative.id }],
        },
        { representativeId: original.id, products: [{ id: original.id }, { id: alternative.id }] },
      ],
    })
  })

  it.each([
    'catalog?page=0',
    'catalog?pageSize=21',
    'catalog?brand=Marca',
    'catalog?view=products&brand=Marca&brand=Otra',
    'catalog?view=products&minPrice=2&maxPrice=1',
    'catalog?view=products&pageSize=21',
    'products?view=products',
    'products?pageSize=101',
    'products?page=3&page=2',
  ])('rejects invalid query parameters before database access for %s', async (path) => {
    const { body } = await request(app.getHttpServer())
      .get('/api/v1/' + path)
      .expect(400)
    expect(body).toEqual({
      statusCode: 400,
      code: 'VALIDATION_FAILED',
      message: [expect.any(String)],
    })
    expect(catalog.page).not.toHaveBeenCalled()
    expect(catalog.search).not.toHaveBeenCalled()
  })

  it('is repeatable for concurrent requests against one catalog without sharing basket state', async () => {
    const call = (quantity: number) =>
      request(app.getHttpServer())
        .post('/api/v1/optimize')
        .send({ ...basket, items: [{ productId: original.id, quantity }] })
        .expect(200)
    const [first, second, same] = await Promise.all([call(2), call(1), call(2)])
    expect(first.body).toEqual(same.body)
    expect(second.body.totalCost).toBe(1500)
    expect(first.body.totalCost).toBe(3000)
    expect(catalog.forBasket).toHaveBeenCalledWith([original.id])
  })

  it('returns the health status', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect(200, { status: 'ok' })
  })

  it('returns all matching products with scores and forwards search and category', async () => {
    catalog.search.mockResolvedValueOnce([alternative])
    const response = await request(app.getHttpServer())
      .get('/api/v1/products')
      .query({ search: 'cafe', category: alternative.category })
      .expect(200)

    expect(catalog.search).toHaveBeenCalledExactlyOnceWith('cafe', alternative.category, 1, 100)
    expect(response.body).toEqual([{ ...alternative, score: expect.any(Number) }])
    expect(Number.isInteger(response.body[0].score)).toBe(true)
    expect(response.body[0].score).toBeGreaterThanOrEqual(0)
    expect(response.body[0].score).toBeLessThanOrEqual(100)
  })

  it('returns the catalog as an array without filters', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/products').expect(200)

    expect(response.body).toEqual(
      products.map((product) => ({
        ...product,
        score: expect.any(Number),
      })),
    )
  })

  it('returns an empty array when no products match', async () => {
    catalog.search.mockResolvedValueOnce([])
    await request(app.getHttpServer())
      .get('/api/v1/products')
      .query({ search: 'missing' })
      .expect(200, [])
  })

  it('returns the requested product with the same score as its list entry', async () => {
    const list = await request(app.getHttpServer()).get('/api/v1/products').expect(200)
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/products/${original.id}`)
      .expect(200)

    expect(catalog.find).toHaveBeenCalledExactlyOnceWith(original.id)
    expect(detail.body).toEqual(list.body.find((product: Product) => product.id === original.id))
  })

  it('returns 404 when a valid product ID is missing', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/products/missing').expect(404)

    expect(response.body).toMatchObject({ statusCode: 404, message: expect.any(String) })
  })

  it.each(['/api/v1/products/invalid_id', '/api/v1/products?search=one&search=two'])(
    'returns 400 for invalid path or query input at %s',
    async (path) => {
      const response = await request(app.getHttpServer()).get(path).expect(400)

      expect(response.body).toMatchObject({ statusCode: 400, message: [expect.any(String)] })
      expect(catalog.find).not.toHaveBeenCalled()
      expect(catalog.search).not.toHaveBeenCalled()
    },
  )

  it('returns a feasible substitution with totals for the same quantity', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/optimize')
      .send(basket)
      .expect(200)

    expect(response.body).toEqual({
      feasible: true,
      minimumCost: 3000,
      originalCost: 4000,
      totalCost: 3000,
      savings: 1000,
      originalCo2Grams: 900,
      totalCo2Grams: 600,
      items: [
        {
          originalId: original.id,
          productId: alternative.id,
          quantity: 2,
          score: expect.any(Number),
        },
      ],
    })
  })

  it('returns the minimum cost and preserves the requested quantity when budget is infeasible', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/optimize')
      .send({ ...basket, budget: 2999 })
      .expect(200)

    expect(response.body).toMatchObject({
      feasible: false,
      minimumCost: 3000,
      originalCost: 4000,
      totalCost: 3000,
      items: [{ originalId: original.id, productId: alternative.id, quantity: 2 }],
    })
  })

  it.each([
    ['empty basket', { ...basket, items: [] }],
    ['duplicate product', { ...basket, items: [...basket.items, ...basket.items] }],
    [
      'too many products',
      {
        ...basket,
        items: Array.from({ length: 21 }, (_, index) => ({
          productId: `test-product-${index}`,
          quantity: 1,
        })),
      },
    ],
    ['quantity below range', { ...basket, items: [{ productId: original.id, quantity: 0 }] }],
    ['quantity above range', { ...basket, items: [{ productId: original.id, quantity: 21 }] }],
    ['non-numeric quantity', { ...basket, items: [{ productId: original.id, quantity: '2' }] }],
    ['fractional budget', { ...basket, budget: 100.5 }],
    ['unsupported priority', { ...basket, priority: 'quality' }],
  ])('returns 400 for %s before loading products', async (_description, body) => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/optimize')
      .send(body)
      .expect(400)

    expect(response.body.statusCode).toBe(400)
    expect(Array.isArray(response.body.message)).toBe(true)
    expect(response.body.message[0]).toEqual(expect.any(String))
    expect(catalog.forBasket).not.toHaveBeenCalled()
  })

  it('returns 400 for a basket with an unknown product', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/optimize')
      .send({ ...basket, items: [{ productId: 'missing', quantity: 1 }] })
      .expect(400)

    expect(response.body).toEqual({
      statusCode: 400,
      code: 'UNKNOWN_PRODUCT',
      message: 'Unknown product.',
    })
    expect(response.text).not.toContain('missing')
  })

  it('returns a safe 400 response for malformed JSON', async () => {
    const unparsedContent = '{"internal-marker":'
    const response = await request(app.getHttpServer())
      .post('/api/v1/optimize')
      .type('json')
      .send(unparsedContent)
      .expect(400)

    expect(response.body).toMatchObject({ statusCode: 400, message: expect.any(String) })
    expect(response.text).not.toContain('internal-marker')
  })

  it('returns a safe 500 response for an unexpected catalog error', async () => {
    catalog.search.mockRejectedValueOnce(new Error('internal-marker'))
    const response = await request(app.getHttpServer()).get('/api/v1/products').expect(500)

    expect(response.body).toMatchObject({ statusCode: 500, message: expect.any(String) })
    expect(response.text).not.toContain('internal-marker')
  })

  it('documents the API paths, filters, request body, and status codes', async () => {
    await request(app.getHttpServer()).get('/api/docs').expect(200).expect('Content-Type', /html/)
    const { body: document } = await request(app.getHttpServer()).get('/api/docs-json').expect(200)
    const page = document.paths['/api/v1/catalog'].get
    expect(page.parameters.map((parameter: { name: string }) => parameter.name).sort()).toEqual([
      'brand',
      'category',
      'format',
      'maxPrice',
      'minPrice',
      'page',
      'pageSize',
      'search',
      'size',
      'sort',
      'type',
      'view',
    ])
    expect(page.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'view',
          required: false,
          schema: { type: 'string', enum: ['products'] },
        }),
        expect.objectContaining({
          name: 'sort',
          required: false,
          schema: {
            type: 'string',
            default: 'relevance',
            enum: [
              'relevance',
              'name-asc',
              'name-desc',
              'price-asc',
              'price-desc',
              'environmental-care',
            ],
          },
        }),
      ]),
    )
    for (const path of Object.values(document.paths) as Record<
      string,
      { responses: Record<string, unknown> }
    >[]) {
      for (const operation of Object.values(path)) {
        expect(operation.responses).toHaveProperty('500')
        expect(operation.responses).toHaveProperty('504')
      }
    }
    const list = document.paths['/api/v1/products'].get
    const detail = document.paths['/api/v1/products/{id}'].get
    const optimize = document.paths['/api/v1/optimize'].post

    expect(document.paths['/api/v1/health'].get.responses).toHaveProperty('200')
    expect(list.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'search', in: 'query', required: false }),
        expect.objectContaining({ name: 'category', in: 'query', required: false }),
      ]),
    )
    expect(detail.parameters).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'id', in: 'path', required: true })]),
    )
    expect(list.responses['200'].content['application/json'].schema).toMatchObject({
      type: 'array',
      items: { $ref: '#/components/schemas/ProductDto' },
    })
    expect(detail.responses['200'].content['application/json'].schema).toMatchObject({
      $ref: '#/components/schemas/ProductDto',
    })
    expect(optimize.requestBody).toMatchObject({
      required: true,
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/OptimizationRequestDto' } },
      },
    })
    expect(optimize.responses['200'].content['application/json'].schema).toMatchObject({
      $ref: '#/components/schemas/OptimizationResultDto',
    })
    const documentedErrors = [
      list.responses['400'],
      detail.responses['400'],
      detail.responses['404'],
      optimize.responses['400'],
    ]
    for (const error of documentedErrors) {
      expect(error.content['application/json'].schema).toMatchObject({
        $ref: '#/components/schemas/ApiErrorDto',
      })
    }
    expect(document.components.schemas.ApiErrorDto.properties.message).toMatchObject({
      oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    })
    expect(document.components.schemas.ProductDto.required).toContain('score')
    expect(document.components.schemas.OptimizationRequestDto.required).toEqual(
      expect.arrayContaining(['items', 'budget']),
    )
    expect([...document.components.schemas.OptimizationResultDto.required].sort()).toEqual([
      'feasible',
      'items',
      'minimumCost',
      'originalCo2Grams',
      'originalCost',
      'savings',
      'totalCo2Grams',
      'totalCost',
    ])
  })
})
