import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger'
import type { OptimizationResult, Product } from '@liquiverde/shared'
import type { ZodType } from 'zod'
import { CatalogService } from '../catalog/catalog.service'
import { ApiClientException } from '../common/api-exception.filter'
import {
  ApiErrorDto,
  OptimizationRequestDto,
  OptimizationResultDto,
  ProductDto,
  optimizationRequestSchema,
  productIdParamOptions,
  productIdParamsSchema,
  productQueryOptions,
  productSearchSchema,
} from '../contracts'
import { optimize, score, UnknownProductError } from '../optimization/engine'

type ScoredProduct = Product & { score: number }

function withScore(product: Product): ScoredProduct {
  return { ...product, score: score(product) }
}

function validate<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (result.success) return result.data

  const messages = result.error.issues.map((issue) => {
    const message = issue.code === 'unrecognized_keys' ? 'Unrecognized field.' : issue.message
    return issue.path.length ? `${issue.path.join('.')}: ${message}` : message
  })
  throw new ApiClientException(HttpStatus.BAD_REQUEST, messages)
}

@ApiTags('Shopping')
@Controller()
export class ShoppingController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get('products')
  @ApiOperation({ summary: 'Search products by text or exact barcode' })
  @ApiQuery(productQueryOptions.search)
  @ApiQuery(productQueryOptions.category)
  @ApiOkResponse({ type: ProductDto, isArray: true })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid search filters.' })
  async listProducts(@Query() query: unknown): Promise<ScoredProduct[]> {
    const { search, category } = validate(productSearchSchema, query)
    const products = await this.catalog.search(search, category)
    return products.map(withScore)
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Read a product and its sustainability score' })
  @ApiParam(productIdParamOptions)
  @ApiOkResponse({ type: ProductDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid product identifier.' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'Product not found.' })
  async getProduct(@Param() params: unknown): Promise<ScoredProduct> {
    const { id } = validate(productIdParamsSchema, params)
    const product = await this.catalog.find(id)
    if (!product) throw new ApiClientException(HttpStatus.NOT_FOUND, 'Product not found.')
    return withScore(product)
  }

  @Post('optimize')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Optimize a shopping list under the requested budget and priority' })
  @ApiBody({ type: OptimizationRequestDto })
  @ApiOkResponse({
    type: OptimizationResultDto,
    description: 'Optimization result, including the minimum cost when the budget is insufficient.',
  })
  @ApiBadRequestResponse({
    type: ApiErrorDto,
    description: 'Invalid shopping list or unknown product.',
  })
  async optimizeBasket(@Body() body: unknown): Promise<OptimizationResult> {
    const request = validate(optimizationRequestSchema, body)
    const products = await this.catalog.all()

    try {
      return optimize(request, products)
    } catch (error) {
      if (error instanceof UnknownProductError) {
        throw new ApiClientException(HttpStatus.BAD_REQUEST, `Unknown product: ${error.message}`)
      }
      throw error
    }
  }
}
