import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import { GatewayTimeoutException } from '@nestjs/common'
import type { Observable } from 'rxjs'
import { throwError, timeout } from 'rxjs'

const requestTimeoutMs = 6_000

export class RequestTimeoutInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      timeout({
        first: requestTimeoutMs,
        with: () => throwError(() => new GatewayTimeoutException()),
      }),
    )
  }
}
