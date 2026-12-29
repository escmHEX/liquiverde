import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { ApiExceptionFilter } from './common/api-exception.filter'

export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api/v1')
  app.useGlobalFilters(new ApiExceptionFilter(app.getHttpAdapter()))

  const options = new DocumentBuilder()
    .setTitle('LiquiVerde API')
    .setDescription('Product sustainability analysis and shopping list optimization.')
    .setVersion('1.0')
    .build()

  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, options))
}
