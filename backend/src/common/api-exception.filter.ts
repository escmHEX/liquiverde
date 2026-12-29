import { STATUS_CODES } from 'node:http'
import type { ArgumentsHost, ExceptionFilter, HttpServer } from '@nestjs/common'
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { Prisma } from '@prisma/client'

const errorCodes: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'UNSUPPORTED_MEDIA_TYPE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_SERVER_ERROR',
  [HttpStatus.BAD_GATEWAY]: 'BAD_GATEWAY',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
  [HttpStatus.GATEWAY_TIMEOUT]: 'GATEWAY_TIMEOUT',
}

const databaseUnavailableCodes = new Set([
  'P1000',
  'P1001',
  'P1002',
  'P1011',
  'P1017',
  'P2024',
  'P2037',
])

function errorCode(status: number): string {
  return errorCodes[status] ?? `HTTP_${status}`
}

export class ApiClientException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly publicMessage: string | string[],
    readonly code: string = errorCode(status),
  ) {
    super({ statusCode: status, code, message: publicMessage }, status)
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter<unknown> {
  private readonly logger = new Logger(ApiExceptionFilter.name)

  constructor(private readonly adapter: HttpServer) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<unknown>()
    if (this.adapter.isHeadersSent(response)) {
      this.adapter.end(response)
      return
    }

    const statusCode = getErrorStatus(exception)
    const code = errorCode(statusCode)
    if (statusCode === HttpStatus.TOO_MANY_REQUESTS) {
      this.adapter.setHeader(response, 'Retry-After', String(getRetryAfterSeconds(exception)))
    }
    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error({ statusCode, code })
    }

    // Framework and provider errors can include request snippets or connection details.
    const body =
      statusCode < HttpStatus.INTERNAL_SERVER_ERROR && exception instanceof ApiClientException
        ? { statusCode, code: exception.code, message: exception.publicMessage }
        : { statusCode, code, message: STATUS_CODES[statusCode] ?? 'Request failed' }
    this.adapter.reply(response, body, statusCode)
  }
}

function getErrorStatus(exception: unknown): number {
  const databaseCode =
    exception instanceof Prisma.PrismaClientKnownRequestError
      ? exception.code
      : exception instanceof Prisma.PrismaClientInitializationError
        ? exception.errorCode
        : undefined
  if (databaseCode && databaseUnavailableCodes.has(databaseCode)) {
    return HttpStatus.SERVICE_UNAVAILABLE
  }

  const status =
    exception instanceof HttpException
      ? exception.getStatus()
      : exception instanceof Error && 'statusCode' in exception
        ? exception.statusCode
        : undefined
  if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 600) {
    return status
  }

  return HttpStatus.INTERNAL_SERVER_ERROR
}

function getRetryAfterSeconds(exception: unknown): number {
  const seconds =
    exception instanceof Error && 'retryAfterSeconds' in exception
      ? exception.retryAfterSeconds
      : undefined
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds)
    : 1
}
