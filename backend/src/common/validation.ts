import { HttpStatus } from '@nestjs/common'
import type { ZodType } from 'zod'
import { ApiClientException } from './api-exception.filter'

export function validate<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (result.success) return result.data

  // Report a bounded number of schema paths, never values or unrecognized input keys.
  const messages = result.error.issues
    .slice(0, 4)
    .map(({ path }) => (path.length ? 'Invalid field: ' + path.join('.') : 'Invalid request.'))
  throw new ApiClientException(HttpStatus.BAD_REQUEST, messages, 'VALIDATION_FAILED')
}
