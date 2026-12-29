import type { BasketItem, OrderReceipt, OrderRequest } from '@liquiverde/shared'
import { ApiProperty } from '@nestjs/swagger'
import { z } from 'zod'
import {
  MAX_BASKET_ITEMS,
  MAX_CATALOG_PRICE,
  MAX_PRODUCT_ID_LENGTH,
  PRODUCT_ID_PATTERN,
  productIdParamsSchema,
} from '../contracts/schemas'

const MAX_ORDER_UNITS = 400
const MAX_ORDER_TOTAL = MAX_ORDER_UNITS * MAX_CATALOG_PRICE
const PAYMENT_METHOD = 'cash-on-delivery'
export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key'

const orderItemSchema = z.strictObject({
  productId: productIdParamsSchema.shape.id,
  quantity: z.int().min(1).max(MAX_ORDER_UNITS),
})

export const orderRequestSchema = z.strictObject({
  items: z
    .array(orderItemSchema)
    .min(1)
    .max(MAX_BASKET_ITEMS)
    .refine((items) => new Set(items.map(({ productId }) => productId)).size === items.length)
    .refine((items) => items.reduce((sum, { quantity }) => sum + quantity, 0) <= MAX_ORDER_UNITS),
  expectedTotal: z.int().min(1).max(MAX_ORDER_TOTAL),
  paymentMethod: z.literal(PAYMENT_METHOD),
}) satisfies z.ZodType<OrderRequest>

export const orderHeadersSchema = z.strictObject({
  [IDEMPOTENCY_KEY_HEADER]: z.uuid().transform((uuid) => uuid.toLowerCase()),
})

class OrderItemDto implements BasketItem {
  @ApiProperty({
    type: 'string',
    maxLength: MAX_PRODUCT_ID_LENGTH,
    pattern: PRODUCT_ID_PATTERN.source,
  })
  productId!: string

  @ApiProperty({ type: 'integer', minimum: 1, maximum: MAX_ORDER_UNITS })
  quantity!: number
}

const paymentMethod = { type: 'string' as const, enum: [PAYMENT_METHOD] }
const total = { type: 'integer', minimum: 1, maximum: MAX_ORDER_TOTAL } as const

export class OrderRequestDto implements OrderRequest {
  @ApiProperty({
    type: [OrderItemDto],
    minItems: 1,
    maxItems: MAX_BASKET_ITEMS,
    description: `Group quantities by product ID. The order accepts up to ${MAX_ORDER_UNITS} units in total.`,
  })
  items!: OrderItemDto[]

  @ApiProperty({ ...total, description: 'Expected order total in whole CLP.' })
  expectedTotal!: number

  @ApiProperty(paymentMethod)
  paymentMethod!: OrderRequest['paymentMethod']
}

export class OrderReceiptDto implements OrderReceipt {
  @ApiProperty({ type: 'string', example: 'LV-6FE02E8C42AF25A4F21F2399' })
  orderNumber!: string

  @ApiProperty({ ...total, description: 'Current order total in whole CLP.' })
  total!: number

  @ApiProperty(paymentMethod)
  paymentMethod!: OrderReceipt['paymentMethod']
}
