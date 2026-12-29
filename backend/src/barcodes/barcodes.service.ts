import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common'
import { z } from 'zod'
import { ApiClientException } from '../common/api-exception.filter'
import { BARCODE_PATTERN } from '../contracts/schemas'
import { openFoodFacts } from './open-food-facts.config'

export interface BarcodeIdentification {
  barcode: string
  name: string
  brand?: string
  size?: string
  sourceUrl: string
}

const providerResponse = z.discriminatedUnion('status', [
  z.object({ status: z.literal(0) }),
  z.object({
    status: z.literal(1),
    code: z.string().regex(BARCODE_PATTERN),
    product: z.object({
      product_name_es: z.string().nullish(),
      product_name: z.string().nullish(),
      brands: z.string().nullish(),
      quantity: z.string().nullish(),
    }),
  }),
])

function optionalText(value: string | null | undefined): string | undefined {
  return value?.trim() || undefined
}

class BarcodeRateLimitException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super('Barcode lookup rate limit reached.', HttpStatus.TOO_MANY_REQUESTS)
  }
}

@Injectable()
export class BarcodesService {
  private readonly requestTimes: number[] = []
  private readonly pending = new Map<string, Promise<BarcodeIdentification>>()

  async lookup(barcode: string): Promise<BarcodeIdentification> {
    if (!BARCODE_PATTERN.test(barcode)) {
      throw new ApiClientException(HttpStatus.BAD_REQUEST, 'Expected a barcode of 8 to 14 digits.')
    }

    const ongoing = this.pending.get(barcode)
    if (ongoing) return ongoing

    this.reserveRequest()
    // A shared lookup consumes one quota slot and keeps its original deadline.
    const lookup = this.identify(barcode).finally(() => {
      this.pending.delete(barcode)
    })
    this.pending.set(barcode, lookup)
    return lookup
  }

  private async identify(barcode: string): Promise<BarcodeIdentification> {
    const url = new URL(`/api/v2/product/${barcode}.json`, openFoodFacts.origin)
    url.searchParams.set('fields', 'product_name_es,product_name,brands,quantity')
    const productResponse = await this.fetchProduct(url)
    if (productResponse?.status !== 1) {
      throw new ApiClientException(HttpStatus.NOT_FOUND, 'Product not found.')
    }

    const { code, product } = productResponse
    const name = optionalText(product.product_name_es) ?? optionalText(product.product_name)
    if (!name) {
      throw new ApiClientException(HttpStatus.NOT_FOUND, 'Product name unavailable.')
    }

    return {
      barcode,
      name,
      brand: optionalText(product.brands),
      size: optionalText(product.quantity),
      sourceUrl: new URL(`/product/${code}`, openFoodFacts.origin).href,
    }
  }

  private reserveRequest(): void {
    const now = performance.now()
    const cutoff = now - openFoodFacts.windowMs
    while (this.requestTimes.length && this.requestTimes[0] <= cutoff) {
      this.requestTimes.shift()
    }
    if (this.requestTimes.length >= openFoodFacts.requestsPerWindow) {
      throw new BarcodeRateLimitException(Math.ceil((this.requestTimes[0] - cutoff) / 1_000))
    }
    this.requestTimes.push(now)
  }

  private async fetchProduct(url: URL): Promise<z.infer<typeof providerResponse> | undefined> {
    const signal = AbortSignal.timeout(openFoodFacts.timeoutMs)
    let response: Response
    let body: unknown
    try {
      response = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': openFoodFacts.userAgent },
        redirect: 'error',
        signal,
      })
      if (response.ok) body = await response.json()
      else void response.body?.cancel().catch(() => undefined)
    } catch {
      if (signal.aborted) throw new GatewayTimeoutException()
      throw new BadGatewayException()
    }

    if (response.status === HttpStatus.NOT_FOUND) return undefined
    if (
      response.status === HttpStatus.TOO_MANY_REQUESTS ||
      response.status === HttpStatus.SERVICE_UNAVAILABLE
    ) {
      throw new ServiceUnavailableException()
    }
    if (!response.ok) throw new BadGatewayException()

    const parsed = providerResponse.safeParse(body)
    if (!parsed.success) throw new BadGatewayException()
    return parsed.data
  }
}
