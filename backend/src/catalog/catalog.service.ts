import { Inject, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import type { CatalogFacets, Product } from '@liquiverde/shared'
import {
  BARCODE_PATTERN,
  DEFAULT_CATALOG_SORT,
  DEFAULT_PAGE,
  DEFAULT_PRODUCT_PAGE_SIZE,
  MAX_CATALOG_PAGE_SIZE,
  MAX_PRODUCT_PAGE_SIZE,
  type CatalogPageOptions,
} from '../contracts/schemas'
import { PrismaService } from './prisma.service'

interface CatalogPage {
  groups: { representativeId: string; products: Product[] }[]
  categories: string[]
  total: number
  facets?: CatalogFacets
}

const PRODUCT_KEYWORDS = Prisma.sql`
  catalog_search_key(p.name || ' ' || p.brand || ' ' || p.size || ' ' || p.category)
`

function normalizeSearch(search = ''): string {
  return search.normalize('NFD').replace(/\p{M}/gu, '').trim()
}

function containsSearchTerms(text: Prisma.Sql, query: string): Prisma.Sql {
  return Prisma.join(
    query.split(/\s+/).map(
      (term) => Prisma.sql`${text} LIKE '%' ||
        replace(replace(replace(catalog_search_key(${term}), '!', '!!'), '%', '!%'), '_', '!_')
        || '%' ESCAPE '!'`,
    ),
    ' AND ',
  )
}

function where(filters: Prisma.Sql[]): Prisma.Sql {
  return filters.length ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}` : Prisma.empty
}

function productFilter(query: string, category = ''): Prisma.Sql {
  const categoryFilter = category.trim()
  const filters: Prisma.Sql[] = []
  if (categoryFilter) {
    filters.push(Prisma.sql`catalog_search_key(p.category) = catalog_search_key(${categoryFilter})`)
  }

  if (query) {
    const textMatch = containsSearchTerms(PRODUCT_KEYWORDS, query)
    filters.push(
      BARCODE_PATTERN.test(query)
        ? Prisma.sql`(p.barcode = ${query} OR (${textMatch}))`
        : textMatch,
    )
  }

  return where(filters)
}

function facetFilter(options: CatalogPageOptions): Prisma.Sql {
  const selections = [
    [Prisma.sql`brand`, options.brand],
    [Prisma.sql`format`, options.format],
    [Prisma.sql`type`, options.type],
    [Prisma.sql`size`, options.size],
  ] as const
  const filters = selections.flatMap(([field, values]) =>
    values?.length ? [Prisma.sql`${field} IN (${Prisma.join(values)})`] : [],
  )

  if (options.minPrice !== undefined) filters.push(Prisma.sql`price >= ${options.minPrice}`)
  if (options.maxPrice !== undefined) filters.push(Prisma.sql`price <= ${options.maxPrice}`)
  return where(filters)
}

function facetValues(field: Prisma.Sql): Prisma.Sql {
  const orderedField = Prisma.sql`${field} COLLATE "C"`
  return Prisma.sql`COALESCE(
    array_agg(DISTINCT ${orderedField} ORDER BY ${orderedField}) FILTER (WHERE btrim(${field}) <> ''),
    ARRAY[]::text[]
  )`
}

function matchPriority(query: string): Prisma.Sql {
  if (!query) return Prisma.sql`0`

  const nameAndBrand = Prisma.sql`catalog_search_key(f.name || ' ' || f.brand)`
  return Prisma.sql`CASE
    WHEN f.barcode = ${query} THEN 0
    WHEN catalog_search_key(${query}) IN (catalog_search_key(f.name), catalog_search_key(f.brand)) THEN 1
    WHEN ${containsSearchTerms(nameAndBrand, query)} THEN 2
    ELSE 3
  END`
}

function paginate(page: number, pageSize: number, maxPageSize: number): Prisma.Sql {
  const limit = Math.min(pageSize, maxPageSize)
  return Prisma.sql`LIMIT ${limit} OFFSET ${(page - 1) * limit}`
}

const SKU_ORDERS = {
  relevance: Prisma.sql`item.priority, item.round, item.name, item."groupId" COLLATE "C", item.brand, item.id`,
  'name-asc': Prisma.sql`item.name, item.brand, item.id`,
  'name-desc': Prisma.sql`item.name DESC, item.brand, item.id`,
  'price-asc': Prisma.sql`item.price, item.name, item.brand, item.id`,
  'environmental-care': Prisma.sql`item."environmentRank", item.name, item.brand, item.id`,
  'price-desc': Prisma.sql`item.price DESC, item.name, item.brand, item.id`,
} satisfies Record<NonNullable<CatalogPageOptions['sort']>, Prisma.Sql>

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

  pricesForOrder(ids: string[]): Promise<Pick<Product, 'id' | 'price'>[]> {
    return this.prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, price: true },
    })
  }

  search(
    search?: string,
    category?: string,
    page = DEFAULT_PAGE,
    pageSize = DEFAULT_PRODUCT_PAGE_SIZE,
  ): Promise<Product[]> {
    return this.prisma.$queryRaw<Product[]>`
      SELECT p.* FROM products p
      ${productFilter(normalizeSearch(search), category)}
      ORDER BY p.name, p.brand, p.id
      ${paginate(page, pageSize, MAX_PRODUCT_PAGE_SIZE)}
    `
  }

  async page(
    search: string | undefined,
    category: string | undefined,
    page: number,
    pageSize: number,
    options?: CatalogPageOptions,
  ): Promise<CatalogPage> {
    const query = normalizeSearch(search)
    if (options?.view === 'products')
      return this.pageProducts(query, category, page, pageSize, options)

    // Rank the matching products first so a query can select a different representative.
    // The page still includes all equivalents, and the total uses the same snapshot.
    const [result] = await this.prisma.$queryRaw<CatalogPage[]>`
      WITH ranked_matches AS (
        SELECT p."groupId", p.name, p.id,
          row_number() OVER group_prices AS rank,
          count(*) OVER group_prices AS match_count
        FROM products p
        ${productFilter(query, category)}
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

  private async pageProducts(
    query: string,
    category: string | undefined,
    page: number,
    pageSize: number,
    options: CatalogPageOptions,
  ): Promise<CatalogPage> {
    const sort = options.sort ?? DEFAULT_CATALOG_SORT
    const order = SKU_ORDERS[sort]
    const candidates = sort === 'relevance' ? Prisma.sql`ranked` : Prisma.sql`filtered`
    // Within each search priority, give each group a turn before taking its next SKU.
    // Move the lower median to the first round and keep the other prices in ascending order.
    const ranking =
      sort === 'relevance'
        ? Prisma.sql`, priced AS (
            SELECT variant.*,
              row_number() OVER tier_prices AS price_position,
              (count(*) OVER tier_prices + 1) / 2 AS median_position
            FROM (SELECT f.*, ${matchPriority(query)} AS priority FROM filtered f) variant
            WINDOW tier_prices AS (
              PARTITION BY variant."groupId", variant.priority ORDER BY variant.price, variant.id
              ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
            )
          ), ranked AS (
            SELECT priced.*, CASE
              WHEN price_position = median_position THEN 0
              WHEN price_position > median_position THEN price_position - 1
              ELSE price_position
            END AS round
            FROM priced
          )`
        : Prisma.empty

    const [result] = await this.prisma.$queryRaw<CatalogPage[]>`
      WITH matching AS (
        SELECT p.id, p."groupId", p.name, p.brand, p.barcode, p.price, p."environmentRank",
          p.size AS format,
          regexp_replace(p.name, ' talla [ML]$', '', 'i') AS type,
          upper(substring(p.name FROM '(?i) talla ([ML])$')) AS size
        FROM products p
        ${productFilter(query, category)}
      ), filtered AS (
        SELECT * FROM matching
        ${facetFilter(options)}
      ) ${ranking}, selected AS (
        SELECT item.* FROM ${candidates} item
        ORDER BY ${order}
        ${paginate(page, pageSize, MAX_CATALOG_PAGE_SIZE)}
      ), group_options AS (
        SELECT p."groupId", jsonb_agg(to_jsonb(p) ORDER BY p.name, p.brand, p.id) AS products
        FROM products p
        JOIN (SELECT DISTINCT "groupId" FROM selected) chosen USING ("groupId")
        GROUP BY p."groupId"
      )
      SELECT
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('representativeId', item.id, 'products', group_options.products)
            ORDER BY ${order}
          )
          FROM selected item JOIN group_options USING ("groupId")
        ), '[]'::jsonb) AS groups,
        ARRAY(SELECT DISTINCT p.category FROM products p ORDER BY p.category) AS categories,
        (SELECT count(*)::integer FROM filtered) AS total,
        (SELECT jsonb_build_object(
          'brands', ${facetValues(Prisma.sql`brand`)},
          'formats', ${facetValues(Prisma.sql`format`)},
          'types', ${facetValues(Prisma.sql`type`)},
          'sizes', ${facetValues(Prisma.sql`size`)},
          'minPrice', COALESCE(min(price), 0),
          'maxPrice', COALESCE(max(price), 0)
        ) FROM matching) AS facets
    `

    return result
  }
}
