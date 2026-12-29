import { Inject, Injectable } from '@nestjs/common'
import type { CatalogItem, CatalogPage, OptimizationRequest, Product } from '@liquiverde/shared'
import { CatalogService } from '../catalog/catalog.service'
import {
  DEFAULT_PAGE,
  DEFAULT_CATALOG_PAGE_SIZE,
  DEFAULT_PRODUCT_PAGE_SIZE,
  type CatalogPageOptions,
} from '../contracts'
import { optimize, score } from '../optimization/engine'

interface Search {
  search?: string
  category?: string
  page?: number
  pageSize?: number
}

// Explicit fields keep internal pricing and scoring inputs out of the catalog projection.
function card(product: Product): CatalogItem {
  const { id, barcode, name, brand, category, groupId, size, price, co2Grams } = product
  return {
    id,
    barcode,
    name,
    brand,
    category,
    groupId,
    size,
    price,
    co2Grams,
    score: score(product),
  }
}

function detail(product: Product) {
  const { referencePrice, weeklyPrices, packagingGrams, recycledPercent, localPercent, fairTrade } =
    product
  return {
    ...card(product),
    referencePrice,
    weeklyPrices,
    packagingGrams,
    recycledPercent,
    localPercent,
    fairTrade,
  }
}

@Injectable()
export class ShoppingService {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  async list({
    search,
    category,
    page = DEFAULT_PAGE,
    pageSize = DEFAULT_PRODUCT_PAGE_SIZE,
  }: Search) {
    const products = await this.catalog.search(search, category, page, pageSize)
    return products.map(detail)
  }

  async page(
    { search, category, page = DEFAULT_PAGE, pageSize = DEFAULT_CATALOG_PAGE_SIZE }: Search,
    options?: CatalogPageOptions,
  ): Promise<CatalogPage> {
    const result = await this.catalog.page(search, category, page, pageSize, options)
    return {
      page,
      pageSize,
      total: result.total,
      categories: result.categories,
      groups: result.groups.map(({ representativeId, products }) => ({
        representativeId,
        products: products.map(card),
      })),
      ...(result.facets && { facets: result.facets }),
    }
  }

  async find(id: string) {
    const product = await this.catalog.find(id)
    return product && detail(product)
  }

  async optimize(input: OptimizationRequest) {
    const products = await this.catalog.forBasket(input.items.map(({ productId }) => productId))
    return optimize(input, products)
  }
}
