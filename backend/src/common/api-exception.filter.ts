import { STATUS_CODES } from 'node:http'
import type { ArgumentsHost } from '@nestjs/common'
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { BaseExceptionFilter } from '@nestjs/core'

export class ApiClientException extends HttpException {
  constructor(status: HttpStatus.BAD_REQUEST | HttpStatus.NOT_FOUND, message: string | string[]) {
    super({ statusCode: status, message, error: STATUS_CODES[status] }, status)
  }
}

@Catch()
export class ApiExceptionFilter extends BaseExceptionFilter<unknown> {
  private readonly logger = new Logger(ApiExceptionFilter.name)

  override catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof ApiClientException) {
      super.catch(exception, host)
      return
    }

    const status = getErrorStatus(exception)
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception)
    }

    // Parser errors can include snippets of the request body. Only application-defined client messages are public.
    const message =
      status === HttpStatus.INTERNAL_SERVER_ERROR
        ? 'Internal server error'
        : (STATUS_CODES[status] ?? 'Request failed')
    super.catch(new HttpException(message, status), host)
  }
}

function getErrorStatus(exception: unknown): number {
  if (exception instanceof HttpException) {
    return exception.getStatus()
  }

  // Express body parsing errors use http-errors and carry their HTTP status.
  const status =
    exception instanceof Error && 'statusCode' in exception ? exception.statusCode : undefined
  if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 600) {
    return status
  }

  return HttpStatus.INTERNAL_SERVER_ERROR
}
