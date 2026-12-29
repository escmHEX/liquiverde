import 'reflect-metadata'

import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BarcodesModule } from '../src/barcodes/barcodes.module'
import { BarcodesService } from '../src/barcodes/barcodes.service'
import { openFoodFacts } from '../src/barcodes/open-food-facts.config'
import { configureApp } from '../src/configure'

const code = '3017620422003'
const route = `/api/v1/barcodes/${code}`

describe('Open Food Facts barcode lookup', () => {
  let app: INestApplication
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(async () => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    const module = await Test.createTestingModule({ imports: [BarcodesModule] }).compile()
    app = module.createNestApplication({ logger: false })
    configureApp(app)
    await app.init()
  })

  afterEach(async () => {
    await app?.close()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('looks up a padded barcode and returns only the identification fields', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        status: 1,
        code,
        product: {
          product_name_es: ' Crema de avellanas ',
          product_name: 'Hazelnut spread',
          brands: ' Marca Uno ',
          quantity: ' 400 g ',
          price: 2990,
          co2Grams: 123,
        },
      }),
    )

    await request(app.getHttpServer())
      .get('/api/v1/barcodes/03017620422003')
      .expect('Cache-Control', 'no-store')
      .expect(200, {
        barcode: '03017620422003',
        name: 'Crema de avellanas',
        brand: 'Marca Uno',
        size: '400 g',
        sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
      })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, options] = fetchMock.mock.calls[0]
    const providerUrl = new URL(String(url))
    expect(providerUrl.origin).toBe('https://world.openfoodfacts.org')
    expect(providerUrl.pathname).toBe('/api/v2/product/03017620422003.json')
    expect(providerUrl.searchParams.get('fields')).toBe(
      'product_name_es,product_name,brands,quantity',
    )
    expect(options).toMatchObject({
      headers: { Accept: 'application/json', 'User-Agent': openFoodFacts.userAgent },
      redirect: 'error',
      signal: expect.any(AbortSignal),
    })
  })

  it('falls back to the default name and omits missing optional fields', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        status: 1,
        code,
        product: { product_name_es: ' ', product_name: 'Hazelnut spread', quantity: null },
      }),
    )

    await request(app.getHttpServer())
      .get(route)
      .expect(200, {
        barcode: code,
        name: 'Hazelnut spread',
        sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
      })
  })

  it.each(['1234567', '123456789012345', '30176204x2003', '30176204%2F22003'])(
    'rejects invalid barcode %s before calling the provider',
    async (invalid) => {
      await request(app.getHttpServer()).get(`/api/v1/barcodes/${invalid}`).expect(400)
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it('returns 404 when Open Food Facts has no usable identification', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ status: 0, code }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ status: 1, code, product: { product_name: ' ' } }))

    for (const message of [
      'Product not found.',
      'Product not found.',
      'Product name unavailable.',
    ]) {
      await request(app.getHttpServer()).get(route).expect(404, {
        statusCode: 404,
        code: 'NOT_FOUND',
        message,
      })
    }
  })

  it('returns 502 for invalid JSON, invalid payloads and network failures', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('Invalid provider body'))
      .mockResolvedValueOnce(Response.json({ status: 1, code: 'https://example.org', product: {} }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockRejectedValueOnce(new TypeError('Private provider error'))

    for (let attempt = 0; attempt < 4; attempt++) {
      const response = await request(app.getHttpServer()).get(route).expect(502)
      expect(response.body).toEqual({
        statusCode: 502,
        code: 'BAD_GATEWAY',
        message: 'Bad Gateway',
      })
    }
  })

  it.each([429, 503])('returns 503 for provider status %s without retrying', async (status) => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status }))

    await request(app.getHttpServer()).get(route).expect(503, {
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service Unavailable',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('uses the provider deadline and returns 504 on timeout', async () => {
    const signal = AbortSignal.abort(new DOMException('Timed out', 'TimeoutError'))
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(signal)
    fetchMock.mockRejectedValueOnce(signal.reason)

    await request(app.getHttpServer()).get(route).expect(504, {
      statusCode: 504,
      code: 'GATEWAY_TIMEOUT',
      message: 'Gateway Timeout',
    })
    expect(timeout).toHaveBeenCalledWith(openFoodFacts.timeoutMs)
  })

  it('limits outbound calls in a rolling window and recovers when a slot expires', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
    fetchMock.mockImplementation(async () => Response.json({ status: 0 }))

    for (let attempt = 0; attempt < openFoodFacts.requestsPerWindow; attempt++) {
      await request(app.getHttpServer()).get(route).expect(404)
    }
    clock.mockReturnValue(openFoodFacts.windowMs - 1_500)
    await request(app.getHttpServer())
      .get(route)
      .expect(429, { statusCode: 429, code: 'RATE_LIMITED', message: 'Too Many Requests' })
      .expect('Retry-After', '2')
    clock.mockReturnValue(openFoodFacts.windowMs - 1)
    await request(app.getHttpServer()).get(route).expect(429).expect('Retry-After', '1')
    expect(fetchMock).toHaveBeenCalledTimes(openFoodFacts.requestsPerWindow)

    clock.mockReturnValue(openFoodFacts.windowMs)
    await request(app.getHttpServer()).get(route).expect(404)
    expect(fetchMock).toHaveBeenCalledTimes(openFoodFacts.requestsPerWindow + 1)
  })

  it.each([200, 503])(
    'shares a concurrent %s response and releases it on completion',
    async (status) => {
      const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
      const lookup = vi.spyOn(app.get(BarcodesService), 'lookup')
      const client = request(app.getHttpServer())
      const otherCode = '3274080005003'
      const otherRoute = `/api/v1/barcodes/${otherCode}`
      const reservedSlots = openFoodFacts.requestsPerWindow - 2
      fetchMock.mockImplementation(async () => Response.json({ status: 0 }))
      for (let attempt = 0; attempt < reservedSlots; attempt++) {
        await client.get(otherRoute).expect(404)
      }
      lookup.mockClear()

      let complete!: (response: Response) => void
      const pending = new Promise<Response>((resolve) => {
        complete = resolve
      })
      fetchMock.mockImplementation(async (url) => {
        if (String(url).includes(`/${otherCode}.json`)) return Response.json({ status: 0 })
        return pending
      })

      const responses = Promise.all([client.get(route), client.get(route), client.get(otherRoute)])
      try {
        await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(3))
        expect(fetchMock).toHaveBeenCalledTimes(openFoodFacts.requestsPerWindow)
      } finally {
        complete(
          status === 200
            ? Response.json({ status: 1, code, product: { product_name: 'First lookup' } })
            : new Response(null, { status }),
        )
      }
      const [first, follower, other] = await responses
      expect(first.status).toBe(status)
      expect(follower.status).toBe(status)
      expect(follower.body).toEqual(first.body)
      expect(other.status).toBe(404)

      // The result has been released, so a new request requires a new quota slot.
      await client.get(route).expect(429).expect('Retry-After', '60')
      clock.mockReturnValue(openFoodFacts.windowMs)
      fetchMock.mockResolvedValueOnce(
        Response.json({ status: 1, code, product: { product_name: 'Fresh lookup' } }),
      )
      const next = await client.get(route).expect(200)
      expect(next.body.name).toBe('Fresh lookup')
      expect(fetchMock).toHaveBeenCalledTimes(openFoodFacts.requestsPerWindow + 1)
    },
  )
})
