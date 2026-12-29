import {
  ApiProperty,
  ApiPropertyOptional,
  ApiSchema,
  type ApiParamOptions,
  type ApiQueryOptions,
} from '@nestjs/swagger'
import type {
  BasketItem,
  OptimizationRequest,
  OptimizationResult,
  Product,
  Selection,
} from '@liquiverde/shared'
import {
  BARCODE_PATTERN,
  MAX_BASKET_ITEMS,
  MAX_BUDGET,
  MAX_CATEGORY_LENGTH,
  MAX_PRODUCT_ID_LENGTH,
  MAX_QUANTITY,
  MAX_SEARCH_LENGTH,
  PLAN_WEEKS,
  PRODUCT_ID_PATTERN,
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
} satisfies Record<'search' | 'category', ApiQueryOptions>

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

export class ApiErrorDto {
  @ApiProperty({ type: 'integer', example: 400 })
  statusCode!: number

  @ApiProperty({
    type: Object,
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
  })
  message!: string | string[]

  @ApiPropertyOptional({ type: 'string', example: 'Bad Request' })
  error?: string
}
