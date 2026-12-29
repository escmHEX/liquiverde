import { Inject, Injectable } from '@nestjs/common'
import type { Product } from '@liquiverde/shared'
import { PrismaService } from './prisma.service'

function normalize(value = ''): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

@Injectable()
export class CatalogService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  all(): Promise<Product[]> {
    return this.prisma.product.findMany({
      orderBy: [{ name: 'asc' }, { brand: 'asc' }, { id: 'asc' }],
    })
  }

  async find(id: string): Promise<Product | undefined> {
    return (await this.prisma.product.findUnique({ where: { id } })) ?? undefined
  }

  async search(search?: string, category?: string): Promise<Product[]> {
    const query = normalize(search)
    const categoryFilter = normalize(category)
    const terms = query ? query.split(/\s+/) : []
    const products = await this.all()

    if (!query && !categoryFilter) {
      return products
    }

    // The demo catalog is finite, so text matching needs no database extension.
    return products.filter((product) => {
      if (categoryFilter && normalize(product.category) !== categoryFilter) {
        return false
      }

      if (!query || product.barcode === query) {
        return true
      }

      const text = normalize(`${product.name} ${product.brand} ${product.size} ${product.category}`)
      return terms.every((term) => text.includes(term))
    })
  }
}
