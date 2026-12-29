import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { configureApp } from './configure'

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    abortOnError: false,
    bufferLogs: true,
    autoFlushLogs: false,
  })
  try {
    configureApp(app)
    app.enableShutdownHooks()
    await app.listen(Number(process.env.PORT || 3000), '0.0.0.0')
    app.flushLogs()
  } catch (error) {
    await app.close().catch(() => undefined)
    throw error
  }
}

void bootstrap().catch(() => {
  // Startup failures can contain connection settings in their original messages.
  Logger.detachBuffer()
  Logger.error('Failed to start the API.', 'Bootstrap')
  process.exitCode = 1
})
