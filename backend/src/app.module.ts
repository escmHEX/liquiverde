import { BarcodesModule } from './barcodes/barcodes.module'
import { Module } from '@nestjs/common'
import { HealthController } from './health/health.controller'
import { ShoppingModule } from './shopping/shopping.module'

@Module({
  imports: [ShoppingModule, BarcodesModule],
  controllers: [HealthController],
})
export class AppModule {}
