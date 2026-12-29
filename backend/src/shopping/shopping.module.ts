import { Module } from '@nestjs/common'
import { CatalogModule } from '../catalog/catalog.module'
import { ShoppingController } from './shopping.controller'

@Module({
  imports: [CatalogModule],
  controllers: [ShoppingController],
})
export class ShoppingModule {}
