import { createHash } from 'node:crypto'
import type { OrderReceipt, OrderRequest } from '@liquiverde/shared'
import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import { CatalogService } from '../catalog/catalog.service'
import { ApiClientException } from '../common/api-exception.filter'

function orderNumber(key: string, { items, expectedTotal, paymentMethod }: OrderRequest): string {
  // Product identifiers contain no colons. Sorting line keys makes equivalent baskets replayable.
  const lines = items.map(({ productId, quantity }) => `${productId}:${quantity}`).sort()
  const receipt = JSON.stringify([key, lines, expectedTotal, paymentMethod])
  const digest = createHash('sha256').update(receipt).digest('hex')
  return 'LV-' + digest.slice(0, 24).toUpperCase()
}

@Injectable()
export class OrdersService {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  async place(order: OrderRequest, key: string): Promise<OrderReceipt> {
    const quotes = await this.catalog.pricesForOrder(order.items.map(({ productId }) => productId))
    const prices = new Map(quotes.map(({ id, price }) => [id, price]))
    let total = 0
    for (const { productId, quantity } of order.items) {
      const price = prices.get(productId)
      if (price === undefined) {
        throw new ApiClientException(HttpStatus.BAD_REQUEST, 'Unknown product.', 'UNKNOWN_PRODUCT')
      }
      total += price * quantity
    }

    if (total !== order.expectedTotal) {
      throw new ApiClientException(HttpStatus.CONFLICT, 'Review current prices.', 'PRICE_CHANGED')
    }

    return { orderNumber: orderNumber(key, order), total, paymentMethod: order.paymentMethod }
  }
}
