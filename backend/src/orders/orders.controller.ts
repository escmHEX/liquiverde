import { Body, Controller, Header, Headers, Inject, Post } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger'
import { validate } from '../common/validation'
import { ApiErrorDto } from '../contracts'
import {
  IDEMPOTENCY_KEY_HEADER,
  OrderReceiptDto,
  OrderRequestDto,
  orderHeadersSchema,
  orderRequestSchema,
} from './order.contracts'
import { OrdersService } from './orders.service'

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Create a cash-on-delivery order receipt',
    description:
      'Reuse the same UUID and request to reproduce the receipt number while the current total matches.',
  })
  @ApiHeader({
    name: IDEMPOTENCY_KEY_HEADER,
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiBody({ type: OrderRequestDto })
  @ApiCreatedResponse({ type: OrderReceiptDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid request or unknown product.' })
  @ApiConflictResponse({
    type: ApiErrorDto,
    description: 'PRICE_CHANGED. Review the current prices.',
  })
  @ApiResponse({ status: 413, type: ApiErrorDto, description: 'Payload exceeds 16 KiB.' })
  @ApiResponse({ status: 415, type: ApiErrorDto, description: 'Expected application/json.' })
  create(@Body() body: unknown, @Headers(IDEMPOTENCY_KEY_HEADER) idempotencyKey: unknown) {
    const { [IDEMPOTENCY_KEY_HEADER]: key } = validate(orderHeadersSchema, {
      [IDEMPOTENCY_KEY_HEADER]: idempotencyKey,
    })
    return this.orders.place(validate(orderRequestSchema, body), key)
  }
}
