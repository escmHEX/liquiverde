export interface Product {
  id: string
  barcode: string
  name: string
  brand: string
  category: string
  groupId: string
  size: string
  price: number
  referencePrice: number
  co2Grams: number
  packagingGrams: number
  recycledPercent: number
  localPercent: number
  fairTrade: boolean
}

export type CatalogItem = Pick<
  Product,
  'id' | 'name' | 'brand' | 'category' | 'groupId' | 'size' | 'price' | 'co2Grams' | 'barcode'
> & { score: number }

export interface CatalogGroup {
  representativeId: string
  products: CatalogItem[]
}

export type CatalogSort =
  'relevance' | 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'environmental-care'

export interface CatalogFacets {
  brands: string[]
  formats: string[]
  types: string[]
  sizes: string[]
  minPrice: number
  maxPrice: number
}

export interface CatalogPage {
  groups: CatalogGroup[]
  categories: string[]
  total: number
  page: number
  pageSize: number
  facets?: CatalogFacets
}

export interface ApiError {
  statusCode: number
  code: string
  message: string | string[]
}

export interface BasketItem {
  productId: string
  quantity: number
}

export interface OrderRequest {
  items: BasketItem[]
  expectedTotal: number
  paymentMethod: 'cash-on-delivery'
}

export interface OrderReceipt {
  orderNumber: string
  total: number
  paymentMethod: OrderRequest['paymentMethod']
}

export interface OptimizationRequest {
  items: BasketItem[]
  budget: number
  priority?: 'savings' | 'balanced' | 'sustainability'
}
export interface Selection {
  originalId: string
  productId: string
  quantity: number
  score: number
}
export interface OptimizationResult {
  feasible: boolean
  minimumCost: number
  originalCost: number
  totalCost: number
  savings: number
  originalCo2Grams: number
  totalCo2Grams: number
  items: Selection[]
}
