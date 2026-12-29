import 'reflect-metadata'

import type { INestApplication } from '@nestjs/common'
import {
  BadGatewayException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Ip,
  Logger,
  Param,
  Post,
} from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { Prisma } from '@prisma/client'
import { NEVER } from 'rxjs'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ApiClientException } from '../src/common/api-exception.filter'
import { configureApp } from '../src/configure'

const privateMarker = 'private-data-marker'

@Controller()
class ErrorFixtureController {
  @Post('optimize')
  @HttpCode(200)
  optimize(): { accepted: boolean } {
    return { accepted: true }
  }

  @Get('slow')
  slow() {
    return NEVER
  }

  @Get('client-ip')
  clientIp(@Ip() ip: string): { ip: string } {
    return { ip }
  }

  @Get('fail/:scenario')
  fail(@Param('scenario') scenario: string): never {
    switch (scenario) {
      case 'validation':
        throw new ApiClientException(HttpStatus.BAD_REQUEST, ['Quantity must be positive.'])
      case 'custom':
        throw new ApiClientException(
          HttpStatus.NOT_FOUND,
          'Product unavailable.',
          'PRODUCT_MISSING',
        )
      case 'upstream':
        throw new BadGatewayException(privateMarker)
      case 'pool':
        throw new Prisma.PrismaClientKnownRequestError(privateMarker, {
          code: 'P2024',
          clientVersion: '6.19.0',
        })
      case 'connection':
        throw new Prisma.PrismaClientInitializationError(privateMarker, '6.19.0', 'P1001')
      case 'limited':
        throw Object.assign(new HttpException(privateMarker, HttpStatus.TOO_MANY_REQUESTS), {
          retryAfterSeconds: 17,
        })
      case 'limited-default':
        throw new HttpException(privateMarker, HttpStatus.TOO_MANY_REQUESTS)
      default:
        throw new Error(privateMarker)
    }
  }
}

describe('HTTP error handling', () => {
  let app: INestApplication

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ErrorFixtureController],
    }).compile()
    app = module.createNestApplication({ logger: false })
    configureApp(app)
    await app.init()
  })

  afterAll(async () => {
    await app?.close()
  })

  it('preserves safe validation messages and a custom code', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/fail/validation')
      .expect(400, {
        statusCode: 400,
        code: 'BAD_REQUEST',
        message: ['Quantity must be positive.'],
      })
    await request(app.getHttpServer()).get('/api/v1/fail/custom').expect(404, {
      statusCode: 404,
      code: 'PRODUCT_MISSING',
      message: 'Product unavailable.',
    })
  })

  it('sanitizes malformed JSON and unknown routes', async () => {
    const api = request(app.getHttpServer())
    await api
      .post('/api/v1/optimize')
      .type('json')
      .send(`{"quantity": ${privateMarker}}`)
      .expect(400, { statusCode: 400, code: 'BAD_REQUEST', message: 'Bad Request' })
    await api
      .get(`/api/v1/${privateMarker}?search=${privateMarker}`)
      .expect(404, { statusCode: 404, code: 'NOT_FOUND', message: 'Not Found' })
  })

  it('accepts exactly 16 KiB of JSON and rejects a larger body', async () => {
    const api = request(app.getHttpServer())
    const body = JSON.stringify({ value: 'á'.repeat((16 * 1024 - 12) / 2) })
    expect(Buffer.byteLength(body)).toBe(16 * 1024)
    await api.post('/api/v1/optimize').type('json').send(body).expect(200, { accepted: true })
    const { body: error } = await api
      .post('/api/v1/optimize')
      .type('json')
      .send(`${body} `)
      .expect(413)
    expect(error).toEqual({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: expect.any(String),
    })
  })

  it('requires JSON for optimization and accepts charset parameters', async () => {
    const api = request(app.getHttpServer())
    await api.post('/api/v1/optimize').type('form').send('quantity=1').expect(415, {
      statusCode: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Unsupported Media Type',
    })
    await api.post('/api/v1/optimize').expect(415)
    await api
      .post('/api/v1/optimize')
      .set('Content-Type', 'application/json; charset=utf-8')
      .send('{}')
      .expect(200, { accepted: true })
  })

  it.each([
    ['upstream', 502, 'BAD_GATEWAY', 'Bad Gateway'],
    ['pool', 503, 'SERVICE_UNAVAILABLE', 'Service Unavailable'],
    ['connection', 503, 'SERVICE_UNAVAILABLE', 'Service Unavailable'],
    ['unexpected', 500, 'INTERNAL_SERVER_ERROR', 'Internal Server Error'],
  ])('sanitizes %s errors in responses and logs', async (scenario, statusCode, code, message) => {
    const log = vi.spyOn(Logger.prototype, 'error')
    try {
      await request(app.getHttpServer())
        .get(`/api/v1/fail/${scenario}`)
        .expect(statusCode, { statusCode, code, message })
      expect(log.mock.calls).toEqual([[{ statusCode, code }]])
    } finally {
      log.mockRestore()
    }
  })

  it.each([
    ['limited', '17'],
    ['limited-default', '1'],
  ])('returns Retry-After for %s requests', async (scenario, seconds) => {
    await request(app.getHttpServer())
      .get(`/api/v1/fail/${scenario}`)
      .expect('Retry-After', seconds)
      .expect(429, { statusCode: 429, code: 'RATE_LIMITED', message: 'Too Many Requests' })
  })

  it('returns a 504 when a handler exceeds six seconds', async () => {
    await request(app.getHttpServer()).get('/api/v1/slow').expect(504, {
      statusCode: 504,
      code: 'GATEWAY_TIMEOUT',
      message: 'Gateway Timeout',
    })
  }, 10_000)

  it('ignores a forwarded address and omits the Express identity header', async () => {
    const forwardedAddress = '203.0.113.7'
    const response = await request(app.getHttpServer())
      .get('/api/v1/client-ip')
      .set('X-Forwarded-For', forwardedAddress)
      .expect(200)
    expect(response.body.ip).toEqual(expect.any(String))
    expect(response.body.ip).not.toBe(forwardedAddress)
    expect(response.headers).not.toHaveProperty('x-powered-by')
  })
})
