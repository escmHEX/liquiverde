import 'reflect-metadata'

import type { OrderRequest } from '@liquiverde/shared'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppModule } from '../src/app.module'
import { PrismaService } from '../src/catalog/prisma.service'
import { configureApp } from '../src/configure'

const route = '/api/v1/orders'
const header = 'Idempotency-Key'
const key = '83ee3691-51bc-4051-8f09-bf08a9a0b79c'
const otherKey = '839f539d-24ff-42ea-a30b-8bf676a17284'
const prices = [
  { id: 'test-apple', price: 2000 },
  { id: 'test-rice', price: 1500 },
]
const findMany = vi.fn()
const order: OrderRequest = {
  items: [
    { productId: 'test-apple', quantity: 2 },
    { productId: 'test-rice', quantity: 1 },
  ],
  expectedTotal: 5500,
  paymentMethod: 'cash-on-delivery',
}

describe('Orders HTTP API', () => {
  let app: INestApplication

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ product: { findMany } })
      .compile()

    app = module.createNestApplication({ logger: false })
    configureApp(app)
    await app.init()
  })

  afterAll(async () => {
    await app?.close()
  })

  beforeEach(() => {
    findMany.mockReset().mockResolvedValue(prices)
  })

  function place(body: unknown, idempotencyKey = key) {
    return request(app.getHttpServer())
      .post(route)
      .set(header, idempotencyKey)
      .type('application/json')
      .send(JSON.stringify(body))
  }

  it('returns a receipt based on a single authoritative price read', async () => {
    const { body } = await place(order).expect(201).expect('Cache-Control', 'no-store')

    expect(body).toEqual({
      orderNumber: expect.stringMatching(/^LV-[0-9A-F]{24}$/),
      total: 5500,
      paymentMethod: 'cash-on-delivery',
    })
    expect(findMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: { in: ['test-apple', 'test-rice'] } },
      select: { id: true, price: true },
    })
  })

  it('reproduces the receipt for the same key and basket independently of line order', async () => {
    const [first, retry, newKey, newBasket] = await Promise.all([
      place(order).expect(201),
      place({ ...order, items: [...order.items].reverse() }, key.toUpperCase()).expect(201),
      place(order, otherKey).expect(201),
      place({
        ...order,
        items: [{ productId: 'test-rice', quantity: 2 }],
        expectedTotal: 3000,
      }).expect(201),
    ])

    expect(retry.body).toEqual(first.body)
    expect(newKey.body.orderNumber).not.toBe(first.body.orderNumber)
    expect(newBasket.body.orderNumber).not.toBe(first.body.orderNumber)
    expect(findMany).toHaveBeenCalledTimes(4)
  })

  it('rechecks current totals when the client retries and reports a conflict if prices changed', async () => {
    await place(order).expect(201)
    findMany.mockResolvedValue([{ id: 'test-apple', price: 2100 }, prices[1]])

    const { body } = await place(order).expect(409)
    expect(body).toMatchObject({ statusCode: 409, code: 'PRICE_CHANGED' })
    expect(body).not.toHaveProperty('orderNumber')
    expect(findMany).toHaveBeenCalledTimes(2)
  })

  it('returns UNKNOWN_PRODUCT when a valid identifier is absent from the catalog', async () => {
    findMany.mockResolvedValue([prices[0]])
    const { body } = await place(order).expect(400)

    expect(body).toEqual({ statusCode: 400, code: 'UNKNOWN_PRODUCT', message: 'Unknown product.' })
  })

  it('accepts exactly 400 units and calculates the largest possible total in integer CLP', async () => {
    findMany.mockResolvedValue([{ id: 'test-rice', price: 2_147_483_647 }])
    const { body } = await place({
      ...order,
      items: [{ productId: 'test-rice', quantity: 400 }],
      expectedTotal: 858_993_458_800,
    }).expect(201)

    expect(body.total).toBe(858_993_458_800)
  })

  it.each([
    ['empty basket', { items: [] }],
    ['duplicate items', { items: [order.items[0], { ...order.items[0], quantity: 3 }] }],
    [
      'too many products',
      {
        items: Array.from({ length: 21 }, (_, index) => ({
          productId: `test-item-${index}`,
          quantity: 1,
        })),
      },
    ],
    [
      'too many units',
      {
        items: [
          { ...order.items[0], quantity: 400 },
          { ...order.items[1], quantity: 1 },
        ],
      },
    ],
    ['oversized quantity', { items: [{ ...order.items[0], quantity: 401 }] }],
    ['fractional quantity', { items: [{ ...order.items[0], quantity: 1.5 }] }],
    ['zero quantity', { items: [{ ...order.items[0], quantity: 0 }] }],
    ['string quantity', { items: [{ ...order.items[0], quantity: '1' }] }],
    ['invalid product identifier', { items: [{ ...order.items[0], productId: 'test rice' }] }],
    ['nested extra fields', { items: [{ ...order.items[0], unitPrice: 1 }] }],
    ['fractional total', { expectedTotal: 5500.25 }],
    ['string total', { expectedTotal: '5500' }],
    ['oversized total', { expectedTotal: 858_993_458_801 }],
    ['extra fields', { customerDetails: 'never-expose' }],
    ['unsupported payment method', { paymentMethod: 'card' }],
  ])('rejects %s before reading prices', async (_description, fields) => {
    const { body, text } = await place({ ...order, ...fields }).expect(400)

    expect(body).toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' })
    expect(text).not.toContain('never-expose')
    expect(findMany).not.toHaveBeenCalled()
  })

  it('requires one valid UUID header', async () => {
    const responses = await Promise.all([
      request(app.getHttpServer()).post(route).send(order).expect(400),
      place(order, 'invalid').expect(400),
      request(app.getHttpServer())
        .post(route)
        .set({ [header]: [key, otherKey] })
        .send(order)
        .expect(400),
    ])

    for (const { body } of responses) {
      expect(body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: ['Invalid field: Idempotency-Key'],
      })
    }
    expect(findMany).not.toHaveBeenCalled()
  })

  it('enforces the existing JSON media type and body size limits', async () => {
    await request(app.getHttpServer())
      .post(route)
      .set(header, key)
      .type('text/plain')
      .send(JSON.stringify(order))
      .expect(415)
    await place({ ...order, extra: 'a'.repeat(16 * 1024) }).expect(413)
    expect(findMany).not.toHaveBeenCalled()
  })

  it('documents the UUID header, order request and receipt in OpenAPI', async () => {
    const { body: document } = await request(app.getHttpServer()).get('/api/docs-json').expect(200)
    const operation = document.paths[route].post

    expect(operation.parameters).toContainEqual(
      expect.objectContaining({
        name: header,
        in: 'header',
        required: true,
        schema: { type: 'string', format: 'uuid' },
      }),
    )
    expect(operation.requestBody).toMatchObject({
      required: true,
      content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderRequestDto' } } },
    })
    expect(operation.responses['201'].content['application/json'].schema).toMatchObject({
      $ref: '#/components/schemas/OrderReceiptDto',
    })
    expect(operation.responses['409'].content['application/json'].schema).toMatchObject({
      $ref: '#/components/schemas/ApiErrorDto',
    })
    expect(document.components.schemas.OrderReceiptDto.required).toEqual([
      'orderNumber',
      'total',
      'paymentMethod',
    ])
  })
})
