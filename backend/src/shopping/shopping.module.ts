import { Module } from '@nestjs/common'
import { CatalogModule } from '../catalog/catalog.module'
import { ShoppingController } from './shopping.controller'
import { ShoppingService } from './shopping.service'

@Module({
  providers: [ShoppingService],
  imports: [CatalogModule],
  controllers: [ShoppingController],
})
export class ShoppingModule {}
