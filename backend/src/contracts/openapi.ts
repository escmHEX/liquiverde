import {
  ApiProperty,
  ApiPropertyOptional,
  ApiSchema,
  PickType,
  type ApiParamOptions,
  type ApiQueryOptions,
} from '@nestjs/swagger'
import type {
  ApiError,
  BasketItem,
  CatalogFacets,
  CatalogGroup,
  CatalogItem,
  CatalogPage,
  OptimizationRequest,
  OptimizationResult,
  Product,
  Selection,
} from '@liquiverde/shared'
import {
  BARCODE_PATTERN,
  DEFAULT_CATALOG_PAGE_SIZE,
  DEFAULT_CATALOG_SORT,
  DEFAULT_PAGE,
  DEFAULT_PRODUCT_PAGE_SIZE,
  MAX_BASKET_ITEMS,
  MAX_BUDGET,
  MAX_CATALOG_FACET_LENGTH,
  MAX_CATALOG_FACET_VALUES,
  MAX_CATALOG_FACET_VALUE_LENGTH,
  MAX_CATALOG_PAGE_SIZE,
  MAX_CATALOG_PRICE,
  MAX_CATEGORY_LENGTH,
  MAX_PAGE,
  MAX_PRODUCT_ID_LENGTH,
  MAX_PRODUCT_PAGE_SIZE,
  MAX_QUANTITY,
  MAX_SEARCH_LENGTH,
  PLAN_WEEKS,
  PRODUCT_ID_PATTERN,
  catalogSorts,
  priorities,
} from './schemas'

const productId = {
  type: 'string',
  maxLength: MAX_PRODUCT_ID_LENGTH,
  pattern: PRODUCT_ID_PATTERN.source,
} as const
const exampleProductId = 'rice-grano-puente'
const money = { type: 'integer', minimum: 0 } as const
const positiveMoney = { ...money, minimum: 1 } as const
const percent = { type: 'integer', minimum: 0, maximum: 100 } as const
const quantity = { type: 'integer', minimum: 1, maximum: MAX_QUANTITY } as const
const weight = { type: 'integer', minimum: 0 } as const
const positiveInteger = { type: 'integer', minimum: 1 } as const
const pageNumber = { ...positiveInteger, maximum: MAX_PAGE }
const catalogPageSize = { ...positiveInteger, maximum: MAX_CATALOG_PAGE_SIZE }
const catalogPrice = { ...money, maximum: MAX_CATALOG_PRICE }

export const productQueryOptions = {
  search: {
    name: 'search',
    required: false,
    description:
      'Search by name, brand, size or category without regard to case or accents, or by exact barcode.',
    schema: { type: 'string', maxLength: MAX_SEARCH_LENGTH, example: 'arroz' },
  },
  category: {
    name: 'category',
    required: false,
    description: 'Filter by category name without regard to case or accents.',
    schema: { type: 'string', maxLength: MAX_CATEGORY_LENGTH, example: 'Despensa' },
  },
  page: {
    name: 'page',
    required: false,
    description: 'Page number, starting at 1.',
    schema: { ...pageNumber, default: DEFAULT_PAGE },
  },
  pageSize: {
    name: 'pageSize',
    required: false,
    description: 'Maximum number of products to return per page.',
    schema: {
      ...positiveInteger,
      maximum: MAX_PRODUCT_PAGE_SIZE,
      default: DEFAULT_PRODUCT_PAGE_SIZE,
    },
  },
  catalogPageSize: {
    name: 'pageSize',
    required: false,
    description: 'Maximum number of product groups to return per page.',
    schema: { ...catalogPageSize, default: DEFAULT_CATALOG_PAGE_SIZE },
  },
} satisfies Record<string, ApiQueryOptions>

function catalogFacetQuery(name: string, label: string): ApiQueryOptions {
  return {
    name,
    required: false,
    description: `Only with view=products. Select ${label} using exact labels separated by |. Up to ${MAX_CATALOG_FACET_VALUES} labels, each up to ${MAX_CATALOG_FACET_VALUE_LENGTH} characters.`,
    schema: { type: 'string', maxLength: MAX_CATALOG_FACET_LENGTH },
  }
}

export const catalogViewQueryOptions = {
  view: {
    name: 'view',
    required: false,
    description:
      'Omit to browse equivalents by group. Use products for individual product entries.',
    schema: { type: 'string', enum: ['products'] },
  },
  brand: catalogFacetQuery('brand', 'brands'),
  format: catalogFacetQuery('format', 'formats'),
  type: catalogFacetQuery('type', 'types'),
  size: catalogFacetQuery('size', 'sizes'),
  minPrice: {
    name: 'minPrice',
    required: false,
    description: 'Only with view=products. Inclusive minimum unit price in whole CLP.',
    schema: catalogPrice,
  },
  maxPrice: {
    name: 'maxPrice',
    required: false,
    description: 'Only with view=products. Inclusive maximum unit price in whole CLP.',
    schema: catalogPrice,
  },
  sort: {
    name: 'sort',
    required: false,
    description: 'Only with view=products. Sort matching individual entries before pagination.',
    schema: { type: 'string', enum: [...catalogSorts], default: DEFAULT_CATALOG_SORT },
  },
} satisfies Record<string, ApiQueryOptions>

export const productIdParamOptions = {
  name: 'id',
  description: 'The product identifier returned by the catalog.',
  required: true,
  schema: { ...productId, example: exampleProductId },
} satisfies ApiParamOptions

export class ProductDto implements Product {
  @ApiProperty({ ...productId, example: exampleProductId })
  id!: string

  @ApiProperty({ type: 'string', pattern: BARCODE_PATTERN.source, example: '9520000000011' })
  barcode!: string

  @ApiProperty({ type: 'string' })
  name!: string

  @ApiProperty({ type: 'string' })
  brand!: string

  @ApiProperty({ type: 'string', maxLength: MAX_CATEGORY_LENGTH })
  category!: string

  @ApiProperty({ ...productId, description: 'Identifier shared by equivalent substitutes.' })
  groupId!: string

  @ApiProperty({ type: 'string', example: '1 kg' })
  size!: string

  @ApiProperty({ ...positiveMoney, description: 'Current unit price in CLP.' })
  price!: number

  @ApiProperty({ ...positiveMoney, description: 'Reference unit price in CLP.' })
  referencePrice!: number

  @ApiProperty({
    type: 'array',
    minItems: PLAN_WEEKS,
    maxItems: PLAN_WEEKS,
    items: positiveMoney,
    description:
      'Unit prices in CLP for weeks 1 through 4. The first value is the current unit price.',
  })
  weeklyPrices!: number[]

  @ApiProperty(weight)
  co2Grams!: number

  @ApiProperty(weight)
  packagingGrams!: number

  @ApiProperty(percent)
  recycledPercent!: number

  @ApiProperty(percent)
  localPercent!: number

  @ApiProperty({ type: 'boolean' })
  fairTrade!: boolean

  @ApiProperty({ ...percent, description: 'Sustainability score on a scale from 0 to 100.' })
  score!: number
}

export class CatalogItemDto
  extends PickType(ProductDto, [
    'id',
    'name',
    'brand',
    'category',
    'groupId',
    'size',
    'price',
    'co2Grams',
    'barcode',
    'score',
  ] as const)
  implements CatalogItem {}

export class CatalogGroupDto implements CatalogGroup {
  @ApiProperty({ ...productId, description: 'The product used to represent the group.' })
  representativeId!: string

  @ApiProperty({ type: [CatalogItemDto], minItems: 1 })
  products!: CatalogItemDto[]
}

export class CatalogFacetsDto implements CatalogFacets {
  @ApiProperty({ type: [String] })
  brands!: string[]

  @ApiProperty({ type: [String] })
  formats!: string[]

  @ApiProperty({ type: [String] })
  types!: string[]

  @ApiProperty({ type: [String] })
  sizes!: string[]

  @ApiProperty({
    ...catalogPrice,
    description: 'Lowest unit price in CLP, or zero without matches.',
  })
  minPrice!: number

  @ApiProperty({
    ...catalogPrice,
    description: 'Highest unit price in CLP, or zero without matches.',
  })
  maxPrice!: number
}

export class CatalogPageDto implements CatalogPage {
  @ApiProperty({ type: [CatalogGroupDto], maxItems: MAX_CATALOG_PAGE_SIZE })
  groups!: CatalogGroupDto[]

  @ApiProperty({ type: [String] })
  categories!: string[]

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description:
      'Total groups matching the filters, or total matching products with view=products.',
  })
  total!: number

  @ApiProperty(pageNumber)
  page!: number

  @ApiProperty(catalogPageSize)
  pageSize!: number

  @ApiPropertyOptional({
    type: CatalogFacetsDto,
    description:
      'Only with view=products. Calculated using search and category before other filters.',
  })
  facets?: CatalogFacetsDto
}

@ApiSchema({ description: 'A basket line. Additional fields are rejected.' })
export class BasketItemDto implements BasketItem {
  @ApiProperty({ ...productId, example: exampleProductId })
  productId!: string

  @ApiProperty({ ...quantity, example: 1 })
  quantity!: number
}

@ApiSchema({
  description:
    'A basket, budget and optional optimization priority. Additional fields are rejected.',
})
export class OptimizationRequestDto implements OptimizationRequest {
  @ApiProperty({
    type: [BasketItemDto],
    minItems: 1,
    maxItems: MAX_BASKET_ITEMS,
    uniqueItems: true,
    description: 'Each product identifier may appear only once.',
  })
  items!: BasketItemDto[]

  @ApiProperty({
    ...money,
    maximum: MAX_BUDGET,
    example: 10_000,
    description: 'Budget in whole CLP.',
  })
  budget!: number

  @ApiPropertyOptional({ type: 'string', enum: [...priorities], default: 'savings' })
  priority?: OptimizationRequest['priority']
}

export class SelectionDto implements Selection {
  @ApiProperty(productId)
  originalId!: string

  @ApiProperty(productId)
  productId!: string

  @ApiProperty(quantity)
  quantity!: number

  @ApiProperty(percent)
  score!: number
}

type PlannedPurchase = OptimizationResult['plan'][number]

export class PlannedPurchaseDto implements PlannedPurchase {
  @ApiProperty(productId)
  productId!: string

  @ApiProperty({ type: 'integer', minimum: 1 })
  quantity!: number

  @ApiProperty({ type: 'integer', minimum: 1, maximum: PLAN_WEEKS })
  week!: number

  @ApiProperty(positiveMoney)
  cost!: number
}

export class OptimizationResultDto implements OptimizationResult {
  @ApiProperty({
    type: 'boolean',
    description: 'Whether the complete basket fits the requested budget.',
  })
  feasible!: boolean

  @ApiProperty({ ...money, description: 'Minimum cost of the complete basket in CLP.' })
  minimumCost!: number

  @ApiProperty({ ...money, description: 'Cost of the original basket in CLP.' })
  originalCost!: number

  @ApiProperty({ ...money, description: 'Cost of the selected basket in CLP.' })
  totalCost!: number

  @ApiProperty({
    type: 'integer',
    description: 'Original basket cost minus selected basket cost, in CLP.',
  })
  savings!: number

  @ApiProperty(weight)
  originalCo2Grams!: number

  @ApiProperty(weight)
  totalCo2Grams!: number

  @ApiProperty({ type: [SelectionDto] })
  items!: SelectionDto[]

  @ApiProperty({ type: [PlannedPurchaseDto] })
  plan!: PlannedPurchaseDto[]
}

export class ApiErrorDto implements ApiError {
  @ApiProperty({ type: 'integer', example: 400 })
  statusCode!: number

  @ApiProperty({ type: 'string', example: 'BAD_REQUEST' })
  code!: string

  @ApiProperty({
    type: Object,
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
  })
  message!: string | string[]
}
