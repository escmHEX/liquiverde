import type { OptimizationRequest, Product } from '@liquiverde/shared'
import { z } from 'zod'

export const MAX_PRODUCT_ID_LENGTH = 80
export const PRODUCT_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const BARCODE_PATTERN = /^[0-9]{8,14}$/
export const MAX_SEARCH_LENGTH = 120
export const MAX_CATEGORY_LENGTH = 80
export const MAX_PAGE = 10_000
export const MAX_PRODUCT_PAGE_SIZE = 100
export const MAX_CATALOG_PAGE_SIZE = 20
export const DEFAULT_PAGE = 1
export const DEFAULT_PRODUCT_PAGE_SIZE = MAX_PRODUCT_PAGE_SIZE
export const DEFAULT_CATALOG_PAGE_SIZE = 10
export const MAX_BASKET_ITEMS = 20
export const MAX_QUANTITY = 20
export const MAX_BUDGET = 10_000_000
export const PLAN_WEEKS = 4
const POSTGRES_INT_MAX = 2_147_483_647

export const priorities = [
  'savings',
  'balanced',
  'sustainability',
] as const satisfies readonly NonNullable<OptimizationRequest['priority']>[]

const productIdSchema = z
  .string()
  .max(MAX_PRODUCT_ID_LENGTH)
  .regex(PRODUCT_ID_PATTERN, 'Expected a lowercase product identifier')

const productPriceSchema = z.int().min(1).max(POSTGRES_INT_MAX)
const productWeightSchema = z.int().min(0).max(POSTGRES_INT_MAX)
const percentSchema = z.int().min(0).max(100)
const requiredLabelSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0)

export const productSchema = z
  .strictObject({
    id: productIdSchema,
    barcode: z.string().regex(BARCODE_PATTERN),
    name: requiredLabelSchema,
    brand: requiredLabelSchema,
    category: requiredLabelSchema.max(MAX_CATEGORY_LENGTH),
    groupId: productIdSchema,
    size: requiredLabelSchema,
    price: productPriceSchema,
    referencePrice: productPriceSchema,
    weeklyPrices: z.array(productPriceSchema).length(PLAN_WEEKS),
    co2Grams: productWeightSchema,
    packagingGrams: productWeightSchema,
    recycledPercent: percentSchema,
    localPercent: percentSchema,
    fairTrade: z.boolean(),
  })
  .refine((product) => product.weeklyPrices[0] === product.price, {
    path: ['weeklyPrices', 0],
    error: 'The first weekly price must match the current price',
  }) satisfies z.ZodType<Product>

function optionalQueryText(maxLength: number) {
  return z
    .string()
    .max(maxLength)
    .transform((value) => value.trim() || undefined)
    .optional()
}

function optionalQueryInteger(maximum: number) {
  return z
    .string()
    .max(String(maximum).length)
    .regex(/^[1-9][0-9]*$/, 'Expected a positive decimal integer')
    .transform(Number)
    .pipe(z.int().max(maximum))
    .optional()
}

const catalogFilters = {
  search: optionalQueryText(MAX_SEARCH_LENGTH),
  category: optionalQueryText(MAX_CATEGORY_LENGTH),
  page: optionalQueryInteger(MAX_PAGE),
}

export const productSearchSchema = z.strictObject({
  ...catalogFilters,
  pageSize: optionalQueryInteger(MAX_PRODUCT_PAGE_SIZE),
})

export const catalogPageSchema = z.strictObject({
  ...catalogFilters,
  pageSize: optionalQueryInteger(MAX_CATALOG_PAGE_SIZE),
})

export const productIdParamsSchema = z.strictObject({ id: productIdSchema })

const basketItemSchema = z.strictObject({
  productId: productIdSchema,
  quantity: z.int().min(1).max(MAX_QUANTITY),
})

export const optimizationRequestSchema = z.strictObject({
  items: z
    .array(basketItemSchema)
    .min(1)
    .max(MAX_BASKET_ITEMS)
    .refine((items) => new Set(items.map((item) => item.productId)).size === items.length, {
      error: 'Each product must appear only once',
    }),
  budget: z.int().min(0).max(MAX_BUDGET),
  priority: z.enum(priorities).optional(),
}) satisfies z.ZodType<OptimizationRequest>
