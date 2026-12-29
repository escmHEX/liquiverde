import 'reflect-metadata'

import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BarcodesModule } from '../src/barcodes/barcodes.module'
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

    for (let attempt = 0; attempt < 3; attempt++) {
      await request(app.getHttpServer()).get(route).expect(404)
    }
  })

  it('returns 502 for invalid JSON, invalid payloads and network failures', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('Invalid provider body'))
      .mockResolvedValueOnce(Response.json({ status: 1, code: 'https://example.org', product: {} }))
      .mockRejectedValueOnce(new TypeError('Private provider error'))

    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await request(app.getHttpServer()).get(route).expect(502)
      expect(response.body).toEqual({ statusCode: 502, message: 'Bad Gateway' })
    }
  })

  it.each([429, 503])('returns 503 for provider status %s without retrying', async (status) => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status }))

    await request(app.getHttpServer()).get(route).expect(503)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('uses the provider deadline and returns 504 on timeout', async () => {
    const signal = AbortSignal.abort(new DOMException('Timed out', 'TimeoutError'))
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(signal)
    fetchMock.mockRejectedValueOnce(signal.reason)

    await request(app.getHttpServer()).get(route).expect(504)
    expect(timeout).toHaveBeenCalledWith(openFoodFacts.timeoutMs)
  })

  it('limits outbound calls in a rolling window and recovers when a slot expires', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
    fetchMock.mockImplementation(async () => Response.json({ status: 0 }))

    for (let attempt = 0; attempt < openFoodFacts.requestsPerWindow; attempt++) {
      await request(app.getHttpServer()).get(route).expect(404)
    }
    clock.mockReturnValue(openFoodFacts.windowMs - 1)
    await request(app.getHttpServer()).get(route).expect(429)
    expect(fetchMock).toHaveBeenCalledTimes(openFoodFacts.requestsPerWindow)

    clock.mockReturnValue(openFoodFacts.windowMs)
    await request(app.getHttpServer()).get(route).expect(404)
    expect(fetchMock).toHaveBeenCalledTimes(openFoodFacts.requestsPerWindow + 1)
  })
})
