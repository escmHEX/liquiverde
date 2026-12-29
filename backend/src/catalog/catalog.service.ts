import { Inject, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import type { Product } from '@liquiverde/shared'
import {
  BARCODE_PATTERN,
  DEFAULT_PAGE,
  DEFAULT_PRODUCT_PAGE_SIZE,
  MAX_CATALOG_PAGE_SIZE,
  MAX_PRODUCT_PAGE_SIZE,
} from '../contracts/schemas'
import { PrismaService } from './prisma.service'

interface CatalogPage {
  groups: { representativeId: string; products: Product[] }[]
  categories: string[]
  total: number
}

const PRODUCT_KEYWORDS = Prisma.sql`
  catalog_search_key(p.name || ' ' || p.brand || ' ' || p.size || ' ' || p.category)
`

function productFilter(search = '', category = ''): Prisma.Sql {
  const query = search.normalize('NFD').replace(/\p{M}/gu, '').trim()
  const categoryFilter = category.trim()
  const filters: Prisma.Sql[] = []
  if (categoryFilter) {
    filters.push(Prisma.sql`catalog_search_key(p.category) = catalog_search_key(${categoryFilter})`)
  }

  if (query) {
    const terms = query.split(/\s+/).map(
      (term) => Prisma.sql`${PRODUCT_KEYWORDS} LIKE '%' ||
        replace(replace(replace(catalog_search_key(${term}), '!', '!!'), '%', '!%'), '_', '!_')
        || '%' ESCAPE '!'`,
    )
    const textMatch = Prisma.join(terms, ' AND ')
    filters.push(
      BARCODE_PATTERN.test(query)
        ? Prisma.sql`(p.barcode = ${query} OR (${textMatch}))`
        : textMatch,
    )
  }

  return filters.length ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}` : Prisma.empty
}

function paginate(page: number, pageSize: number, maxPageSize: number): Prisma.Sql {
  const limit = Math.min(pageSize, maxPageSize)
  return Prisma.sql`LIMIT ${limit} OFFSET ${(page - 1) * limit}`
}

@Injectable()
export class CatalogService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  forBasket(ids: string[]): Promise<Product[]> {
    if (!ids.length) return Promise.resolve([])

    return this.prisma.$queryRaw<Product[]>`
      SELECT p.*
      FROM products p
      WHERE p."groupId" IN (
        SELECT original."groupId" FROM products original WHERE original.id IN (${Prisma.join(ids)})
      )
      ORDER BY p.name, p.brand, p.id
    `
  }

  async find(id: string): Promise<Product | undefined> {
    return (await this.prisma.product.findUnique({ where: { id } })) ?? undefined
  }

  search(
    search?: string,
    category?: string,
    page = DEFAULT_PAGE,
    pageSize = DEFAULT_PRODUCT_PAGE_SIZE,
  ): Promise<Product[]> {
    return this.prisma.$queryRaw<Product[]>`
      SELECT p.* FROM products p
      ${productFilter(search, category)}
      ORDER BY p.name, p.brand, p.id
      ${paginate(page, pageSize, MAX_PRODUCT_PAGE_SIZE)}
    `
  }

  async page(
    search: string | undefined,
    category: string | undefined,
    page: number,
    pageSize: number,
  ): Promise<CatalogPage> {
    // Rank the matching products first so a query can select a different representative.
    // The page still includes all equivalents, and the total uses the same snapshot.
    const [result] = await this.prisma.$queryRaw<CatalogPage[]>`
      WITH ranked_matches AS (
        SELECT p."groupId", p.name, p.id,
          row_number() OVER group_prices AS rank,
          count(*) OVER group_prices AS match_count
        FROM products p
        ${productFilter(search, category)}
        WINDOW group_prices AS (
          PARTITION BY p."groupId" ORDER BY p.price, p.id
          ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
        )
      ), representatives AS (
        SELECT "groupId", name, id AS "representativeId"
        FROM ranked_matches
        WHERE rank = (match_count + 1) / 2
      ), selected_groups AS (
        SELECT * FROM representatives
        ORDER BY name, "groupId"
        ${paginate(page, pageSize, MAX_CATALOG_PAGE_SIZE)}
      )
      SELECT
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('representativeId', g."representativeId", 'products', options.products)
            ORDER BY g.name, g."groupId"
          )
          FROM selected_groups g
          CROSS JOIN LATERAL (
            SELECT jsonb_agg(to_jsonb(p) ORDER BY p.name, p.brand, p.id) AS products
            FROM products p
            WHERE p."groupId" = g."groupId"
          ) options
        ), '[]'::jsonb) AS groups,
        ARRAY(SELECT DISTINCT p.category FROM products p ORDER BY p.category) AS categories,
        (SELECT count(*)::integer FROM representatives) AS total
    `

    return result
  }
}
