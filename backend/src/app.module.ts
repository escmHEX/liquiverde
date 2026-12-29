import { BarcodesModule } from './barcodes/barcodes.module'
import { Module } from '@nestjs/common'
import { HealthController } from './health/health.controller'
import { OrdersModule } from './orders/orders.module'
import { ShoppingModule } from './shopping/shopping.module'

@Module({
  imports: [ShoppingModule, BarcodesModule, OrdersModule],
  controllers: [HealthController],
})
export class AppModule {}
