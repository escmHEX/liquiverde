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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger'
import { ApiClientException } from '../common/api-exception.filter'
import { validate } from '../common/validation'
import {
  ApiErrorDto,
  CatalogPageDto,
  OptimizationRequestDto,
  OptimizationResultDto,
  ProductDto,
  catalogPageSchema,
  catalogViewQueryOptions,
  optimizationRequestSchema,
  productIdParamOptions,
  productIdParamsSchema,
  productQueryOptions,
  productSearchSchema,
} from '../contracts'
import { UnknownProductError } from '../optimization/engine'
import { ShoppingService } from './shopping.service'

@ApiTags('Shopping')
@Controller()
export class ShoppingController {
  constructor(@Inject(ShoppingService) private readonly shopping: ShoppingService) {}

  @Get('catalog')
  @ApiOperation({
    summary: 'Browse the catalog by group or by product',
    description:
      'By default, pages count groups of equivalent products. With view=products, pages count individual products and include facets. In both views, each entry includes its representative ID and equivalent products for comparison.',
  })
  @ApiQuery(productQueryOptions.search)
  @ApiQuery(productQueryOptions.category)
  @ApiQuery(productQueryOptions.page)
  @ApiQuery(productQueryOptions.catalogPageSize)
  @ApiQuery(catalogViewQueryOptions.view)
  @ApiQuery(catalogViewQueryOptions.brand)
  @ApiQuery(catalogViewQueryOptions.format)
  @ApiQuery(catalogViewQueryOptions.type)
  @ApiQuery(catalogViewQueryOptions.size)
  @ApiQuery(catalogViewQueryOptions.minPrice)
  @ApiQuery(catalogViewQueryOptions.maxPrice)
  @ApiQuery(catalogViewQueryOptions.sort)
  @ApiOkResponse({ type: CatalogPageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid filters or pagination.' })
  catalog(@Query() query: unknown) {
    const { search, category, page, pageSize, ...options } = validate(catalogPageSchema, query)
    return this.shopping.page(
      { search, category, page, pageSize },
      options.view ? options : undefined,
    )
  }

  @Get('products')
  @ApiOperation({
    summary: 'Search individual products by text or exact barcode',
    description:
      'Returns a bounded array ordered by name, brand and ID. Advance page until fewer than pageSize products are returned.',
  })
  @ApiQuery(productQueryOptions.search)
  @ApiQuery(productQueryOptions.category)
  @ApiQuery(productQueryOptions.page)
  @ApiQuery(productQueryOptions.pageSize)
  @ApiOkResponse({ type: ProductDto, isArray: true })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid filters or pagination.' })
  listProducts(@Query() query: unknown) {
    return this.shopping.list(validate(productSearchSchema, query))
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Read a product and its sustainability score' })
  @ApiParam(productIdParamOptions)
  @ApiOkResponse({ type: ProductDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid product identifier.' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'Product not found.' })
  async getProduct(@Param() params: unknown) {
    const { id } = validate(productIdParamsSchema, params)
    const product = await this.shopping.find(id)
    if (!product)
      throw new ApiClientException(HttpStatus.NOT_FOUND, 'Product not found.', 'PRODUCT_NOT_FOUND')
    return product
  }

  @Post('optimize')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Optimize a shopping list under the requested budget and priority',
    description:
      'Read-only calculation. Repeating the same request against the same catalog produces the same result without persisting a purchase.',
  })
  @ApiBody({ type: OptimizationRequestDto })
  @ApiOkResponse({
    type: OptimizationResultDto,
    description: 'Complete basket and minimum cost, even if over budget.',
  })
  @ApiBadRequestResponse({
    type: ApiErrorDto,
    description: 'Invalid shopping list or unknown product.',
  })
  @ApiResponse({ status: 413, type: ApiErrorDto, description: 'Payload exceeds 16 KiB.' })
  @ApiResponse({ status: 415, type: ApiErrorDto, description: 'Expected application/json.' })
  async optimizeBasket(@Body() body: unknown) {
    try {
      return await this.shopping.optimize(validate(optimizationRequestSchema, body))
    } catch (error) {
      if (error instanceof UnknownProductError)
        throw new ApiClientException(HttpStatus.BAD_REQUEST, 'Unknown product.', 'UNKNOWN_PRODUCT')
      throw error
    }
  }
}
