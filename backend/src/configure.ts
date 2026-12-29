import type { INestApplication } from '@nestjs/common'
import { UnsupportedMediaTypeException } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { Application } from 'express'
import { ApiExceptionFilter } from './common/api-exception.filter'
import { RequestTimeoutInterceptor } from './common/request-timeout.interceptor'
import { ApiErrorDto } from './contracts'

const apiPrefix = 'api/v1'
const maxJsonBytes = 16 * 1024

export function configureApp(app: INestApplication): void {
  const expressApp = app as NestExpressApplication
  const adapter = app.getHttpAdapter()
  const express: Application = adapter.getInstance()
  express.disable('x-powered-by')
  express.disable('trust proxy')
  express.post([`/${apiPrefix}/optimize`, `/${apiPrefix}/orders`], (request, _response, next) => {
    const mediaType = request.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
    next(mediaType === 'application/json' ? undefined : new UnsupportedMediaTypeException())
  })
  expressApp.useBodyParser('json', { limit: maxJsonBytes })

  app.setGlobalPrefix(apiPrefix)
  app.useGlobalFilters(new ApiExceptionFilter(adapter))
  app.useGlobalInterceptors(new RequestTimeoutInterceptor())

  const options = new DocumentBuilder()
    .setTitle('LiquiVerde API')
    .setDescription('Product sustainability analysis and shopping list optimization.')
    .setVersion('1.1')
    .addGlobalResponse(
      {
        status: 429,
        type: ApiErrorDto,
        description: 'Rate limit reached. Wait at least the number of seconds in Retry-After.',
        headers: { 'Retry-After': { schema: { type: 'integer', minimum: 1 } } },
      },
      { status: 500, type: ApiErrorDto, description: 'Unexpected service failure.' },
      { status: 502, type: ApiErrorDto, description: 'Upstream unavailable or invalid response.' },
      { status: 503, type: ApiErrorDto, description: 'Service temporarily unavailable.' },
      { status: 504, type: ApiErrorDto, description: 'Request deadline exceeded.' },
    )
    .build()

  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, options))
}
