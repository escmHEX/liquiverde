import assert from 'node:assert/strict'
import { env } from 'node:process'
import { URL } from 'node:url'

const origin = 'http://127.0.0.1:' + (env.WEB_PORT ?? '8180')
const optimizePath = '/api/v1/optimize'
const invalidBasket = {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ items: [], budget: 0 }),
}

function request(path, options = {}) {
  return globalThis.fetch(new URL(path, origin), {
    ...options,
    signal: globalThis.AbortSignal.timeout(10_000),
  })
}

async function assertGatewayError(response, statusCode, code) {
  assert.equal(response.status, statusCode)
  assert.match(response.headers.get('content-type') ?? '', /^application\/json\b/)
  const body = await response.json()
  assert.deepEqual(Object.keys(body).sort(), ['code', 'message', 'statusCode'])
  assert.equal(body.statusCode, statusCode)
  assert.equal(body.code, code)
  assert.ok(typeof body.message === 'string' && body.message.length > 0)
}

async function assertRateLimit(path, count, options = {}) {
  // Use reserved documentation addresses to check that client-supplied IPs do not split the quota.
  const burst = Array.from({ length: count }, async (_, index) => {
    const ip = '198.51.100.' + (index + 1)
    const response = await request(path, {
      ...options,
      headers: { ...options.headers, 'X-Forwarded-For': ip, 'X-Real-IP': ip },
    })

    if (response.status === 429) {
      assert.match(response.headers.get('retry-after') ?? '', /^[1-9]\d*$/)
      await assertGatewayError(response, 429, 'RATE_LIMITED')
    } else {
      assert.equal(response.status, 400)
      await response.json()
    }
    return response.status
  })

  const statuses = await Promise.all(burst)
  assert.ok(statuses.includes(400), 'Some requests in the burst should reach the API')
  assert.ok(statuses.includes(429), 'The gateway should reject requests beyond the burst')
}

const validation = await request(optimizePath, invalidBasket)
assert.equal(validation.status, 400)
const validationBody = await validation.json()
assert.equal(validationBody.code, 'VALIDATION_FAILED')
assert.ok(validationBody.message.some((message) => message.includes('items')))

const oversized = await request(optimizePath, {
  ...invalidBasket,
  body: JSON.stringify({ padding: 'x'.repeat(32 * 1024) }),
})
await assertGatewayError(oversized, 413, 'PAYLOAD_TOO_LARGE')

await assertRateLimit(optimizePath, 48, invalidBasket)
await assertRateLimit('/api/v1/products?unexpected=true', 80)

const health = await request('/api/v1/health')
assert.equal(health.status, 200)
assert.deepEqual(await health.json(), { status: 'ok' })

const swagger = await request('/api/docs')
assert.equal(swagger.status, 200)
assert.match(await swagger.text(), /Swagger UI|LiquiVerde API/)

globalThis.console.log(
  'Gateway verified: body size, request rates, upstream validation, health and Swagger.',
)
