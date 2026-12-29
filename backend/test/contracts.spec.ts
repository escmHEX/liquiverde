import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { Test } from '@nestjs/testing'
import { describe, expect, it } from 'vitest'
import { ApiErrorDto, CatalogPageDto, productQueryOptions } from '../src/contracts'
import {
  MAX_BASKET_ITEMS,
  MAX_BUDGET,
  MAX_CATEGORY_LENGTH,
  MAX_PRODUCT_ID_LENGTH,
  MAX_QUANTITY,
  MAX_SEARCH_LENGTH,
  catalogPageSchema,
  optimizationRequestSchema,
  productIdParamsSchema,
  productSearchSchema,
} from '../src/contracts/schemas'

const items = [{ productId: 'rice-grano-puente', quantity: 2 }]

describe('optimization request contract', () => {
  it('accepts integer CLP budgets, including zero and the maximum', () => {
    const zeroBudget = { items, budget: 0 }
    const maximumBudget = { items, budget: MAX_BUDGET, priority: 'balanced' }

    expect(optimizationRequestSchema.parse(zeroBudget)).toEqual(zeroBudget)
    expect(optimizationRequestSchema.parse(maximumBudget)).toEqual(maximumBudget)
  })

  it.each([-1, MAX_BUDGET + 1, 0.5, '9000', null, Infinity])(
    'rejects invalid budget %s',
    (budget) => {
      expect(optimizationRequestSchema.safeParse({ items, budget }).success).toBe(false)
    },
  )

  it.each([0, MAX_QUANTITY + 1, 1.5, '2', null])('rejects invalid quantity %s', (quantity) => {
    const request = { items: [{ productId: 'rice-grano-puente', quantity }], budget: 9000 }

    expect(optimizationRequestSchema.safeParse(request).success).toBe(false)
  })

  it('rejects repeated IDs even if the quantities differ', () => {
    const request = { items: [...items, { ...items[0], quantity: 3 }], budget: 9000 }
    const result = optimizationRequestSchema.safeParse(request)

    expect(result.success).toBe(false)
    expect(result.error?.issues).toMatchObject([{ code: 'custom', path: ['items'] }])
  })

  it('enforces basket size at both boundaries', () => {
    const fullBasket = Array.from({ length: MAX_BASKET_ITEMS }, (_, index) => ({
      productId: `rice-${index}`,
      quantity: MAX_QUANTITY,
    }))

    expect(optimizationRequestSchema.safeParse({ items: fullBasket, budget: 9000 }).success).toBe(
      true,
    )
    expect(optimizationRequestSchema.safeParse({ items: [], budget: 9000 }).success).toBe(false)
    expect(
      optimizationRequestSchema.safeParse({
        items: [...fullBasket, { productId: 'rice-extra', quantity: 1 }],
        budget: 9000,
      }).success,
    ).toBe(false)
  })

  it.each([
    { items, budget: 9000, unexpected: true },
    { items: [{ ...items[0], price: 1 }], budget: 9000 },
    { items, budget: 9000, priority: 'fastest' },
  ])('rejects unknown properties and priorities', (request) => {
    expect(optimizationRequestSchema.safeParse(request).success).toBe(false)
  })
})

describe('product request contracts', () => {
  it('preserves leading zeroes and trims search terms and categories', () => {
    expect(productSearchSchema.parse({ search: ' 00001234 ', category: ' Despensa ' })).toEqual({
      search: '00001234',
      category: 'Despensa',
    })
    expect(productSearchSchema.parse({ search: '', category: '  ' })).toEqual({
      search: undefined,
      category: undefined,
    })
  })

  it.each([
    { search: ['arroz', 'harina'] },
    { search: { term: 'arroz' } },
    { search: 'a'.repeat(MAX_SEARCH_LENGTH + 1) },
    { category: 'a'.repeat(MAX_CATEGORY_LENGTH + 1) },
    { unknown: '1' },
  ])('rejects malformed filters', (query) => {
    expect(productSearchSchema.safeParse(query).success).toBe(false)
  })

  it('accepts the product identifier format', () => {
    expect(productIdParamsSchema.parse({ id: 'rice-grano-puente' })).toEqual({
      id: 'rice-grano-puente',
    })
  })

  it.each(['Rice', 'rice--large', '../rice', '', 'a'.repeat(MAX_PRODUCT_ID_LENGTH + 1)])(
    'rejects malformed product ID %s',
    (id) => {
      expect(productIdParamsSchema.safeParse({ id }).success).toBe(false)
    },
  )
})

describe('catalog pagination contracts', () => {
  it('converts canonical decimal parameters and leaves omitted parameters unset', () => {
    const query = { search: '  arroz ', category: ' Despensa ', page: '1', pageSize: '10' }
    const parsed = { search: 'arroz', category: 'Despensa', page: 1, pageSize: 10 }

    expect(productSearchSchema.parse(query)).toEqual(parsed)
    expect(catalogPageSchema.parse(query)).toEqual(parsed)
    expect(productSearchSchema.parse({})).toStrictEqual({})
    expect(catalogPageSchema.parse({})).toStrictEqual({})
  })

  it('supports distinct page size limits for products and catalog groups', () => {
    expect(productSearchSchema.parse({ page: '10000', pageSize: '100' })).toEqual({
      page: 10_000,
      pageSize: 100,
    })
    expect(catalogPageSchema.parse({ page: '10000', pageSize: '20' })).toEqual({
      page: 10_000,
      pageSize: 20,
    })
    expect(productSearchSchema.safeParse({ pageSize: '101' }).success).toBe(false)
    expect(catalogPageSchema.safeParse({ pageSize: '21' }).success).toBe(false)
  })

  it.each([
    '',
    '0',
    '01',
    '-1',
    '+1',
    ' 1',
    '1\n',
    '1.0',
    '1e1',
    '0x10',
    '10001',
    ['1', '2'],
    { value: '1' },
    1,
    null,
  ])('rejects noncanonical or out-of-bounds pagination input %o', (value) => {
    expect(productSearchSchema.safeParse({ page: value }).success).toBe(false)
    expect(catalogPageSchema.safeParse({ page: value }).success).toBe(false)
    expect(productSearchSchema.safeParse({ pageSize: value }).success).toBe(false)
    expect(catalogPageSchema.safeParse({ pageSize: value }).success).toBe(false)
  })

  it('documents optional query defaults separately for each endpoint', () => {
    expect(productQueryOptions.page).toMatchObject({
      name: 'page',
      required: false,
      schema: { type: 'integer', minimum: 1, maximum: 10_000, default: 1 },
    })
    expect(productQueryOptions.pageSize).toMatchObject({
      name: 'pageSize',
      required: false,
      schema: { type: 'integer', minimum: 1, maximum: 100, default: 100 },
    })
    expect(productQueryOptions.catalogPageSize).toMatchObject({
      name: 'pageSize',
      required: false,
      schema: { type: 'integer', minimum: 1, maximum: 20, default: 10 },
    })
  })
})

describe('catalog product view contract', () => {
  it('parses pipe-separated labels, keeps their accents and converts integer prices', () => {
    expect(
      catalogPageSchema.parse({
        view: 'products',
        brand: ' Sen\u0303a | Señal | Seña ',
        format: '500 g|1 kg',
        type: 'Ropa',
        size: 'M|L',
        minPrice: '0',
        maxPrice: '2147483647',
        sort: 'price-asc',
        pageSize: '20',
      }),
    ).toEqual({
      view: 'products',
      brand: ['Seña', 'Señal'],
      format: ['500 g', '1 kg'],
      type: ['Ropa'],
      size: ['M', 'L'],
      minPrice: 0,
      maxPrice: 2_147_483_647,
      sort: 'price-asc',
      pageSize: 20,
    })
  })

  it.each([
    { view: 'groups' },
    { brand: 'Marca' },
    { format: '500 g' },
    { type: 'Ropa' },
    { size: 'M' },
    { minPrice: '0' },
    { maxPrice: '9000' },
    { sort: 'relevance' },
  ])('requires the product view to enable refinements: %o', (query) => {
    expect(catalogPageSchema.safeParse(query).success).toBe(false)
  })

  it.each([
    { brand: ['Marca', 'Otra'] },
    { format: '500 g||1 kg' },
    { type: 'Contiene\u0000control' },
    { size: 'a'.repeat(81) },
    { brand: Array.from({ length: 21 }, () => 'Marca').join('|') },
    { brand: Array.from({ length: 16 }, () => 'a'.repeat(80)).join('|') },
    { sort: 'unknown' },
    { minPrice: '+1' },
    { minPrice: '-1' },
    { minPrice: '1.0' },
    { minPrice: '1e3' },
    { maxPrice: '2147483648' },
    { minPrice: '1000', maxPrice: '999' },
    { pageSize: '21' },
  ])('rejects malformed or out of bounds product view refinements: %o', (query) => {
    expect(catalogPageSchema.safeParse({ view: 'products', ...query }).success).toBe(false)
  })
})

it('generates Swagger models for catalog pages and coded errors', async () => {
  const module = await Test.createTestingModule({}).compile()
  const app = module.createNestApplication({ logger: false })
  try {
    await app.init()
    const { components } = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Contracts').setVersion('1').build(),
      { extraModels: [CatalogPageDto, ApiErrorDto] },
    )
    expect(components?.schemas?.CatalogPageDto).toMatchObject({
      required: ['groups', 'categories', 'total', 'page', 'pageSize'],
      properties: {
        groups: { type: 'array', items: { $ref: '#/components/schemas/CatalogGroupDto' } },
        categories: { type: 'array', items: { type: 'string' } },
        total: { type: 'integer', minimum: 0 },
        page: { type: 'integer', minimum: 1, maximum: 10_000 },
        pageSize: { type: 'integer', minimum: 1, maximum: 20 },
        facets: { allOf: [{ $ref: '#/components/schemas/CatalogFacetsDto' }] },
      },
    })
    expect(components?.schemas?.CatalogFacetsDto).toMatchObject({
      required: ['brands', 'formats', 'types', 'sizes', 'minPrice', 'maxPrice'],
      properties: {
        brands: { type: 'array', items: { type: 'string' } },
        formats: { type: 'array', items: { type: 'string' } },
        types: { type: 'array', items: { type: 'string' } },
        sizes: { type: 'array', items: { type: 'string' } },
        minPrice: { type: 'integer', minimum: 0 },
        maxPrice: { type: 'integer', minimum: 0 },
      },
    })
    expect(components?.schemas?.CatalogGroupDto).toMatchObject({
      required: ['representativeId', 'products'],
      properties: {
        products: { type: 'array', items: { $ref: '#/components/schemas/CatalogItemDto' } },
      },
    })
    expect(components?.schemas?.CatalogItemDto).toMatchObject({
      required: [
        'id',
        'barcode',
        'name',
        'brand',
        'category',
        'groupId',
        'size',
        'price',
        'co2Grams',
        'score',
      ],
    })
    expect(components?.schemas?.ApiErrorDto).toEqual({
      type: 'object',
      required: ['statusCode', 'code', 'message'],
      properties: {
        statusCode: { type: 'integer', example: 400 },
        code: { type: 'string', example: 'BAD_REQUEST' },
        message: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
      },
    })
  } finally {
    await app.close()
  }
})
