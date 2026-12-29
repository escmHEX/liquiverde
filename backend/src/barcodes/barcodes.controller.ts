import { Controller, Get, Header, Inject, Param } from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiGatewayTimeoutResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger'
import { ApiErrorDto } from '../contracts'
import { BARCODE_PATTERN } from '../contracts/schemas'
import type { BarcodeIdentification } from './barcodes.service'
import { BarcodesService } from './barcodes.service'

class BarcodeIdentificationDto implements BarcodeIdentification {
  @ApiProperty({ type: 'string', pattern: BARCODE_PATTERN.source, example: '3017620422003' })
  barcode!: string

  @ApiProperty({ type: 'string' })
  name!: string

  @ApiPropertyOptional({ type: 'string' })
  brand?: string

  @ApiPropertyOptional({ type: 'string' })
  size?: string

  @ApiProperty({
    type: 'string',
    format: 'uri',
    description: 'Source product page on Open Food Facts.',
  })
  sourceUrl!: string
}

@ApiTags('Barcodes')
@Controller('barcodes')
export class BarcodesController {
  constructor(@Inject(BarcodesService) private readonly barcodes: BarcodesService) {}

  @Get(':code')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Identify a product by barcode using Open Food Facts',
    description:
      'Product identification for display only. This lookup does not provide shopping optimization data.',
  })
  @ApiParam({
    name: 'code',
    required: true,
    schema: { type: 'string', pattern: BARCODE_PATTERN.source, example: '3017620422003' },
  })
  @ApiOkResponse({ type: BarcodeIdentificationDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Invalid barcode.' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'Product identification unavailable.' })
  @ApiTooManyRequestsResponse({
    type: ApiErrorDto,
    description: 'Lookup limit reached.',
    headers: {
      'Retry-After': {
        description: 'Minimum number of seconds before retrying.',
        schema: { type: 'integer', minimum: 1 },
      },
    },
  })
  @ApiBadGatewayResponse({
    type: ApiErrorDto,
    description: 'The upstream lookup failed.',
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorDto,
    description: 'Barcode lookup is temporarily unavailable.',
  })
  @ApiGatewayTimeoutResponse({
    type: ApiErrorDto,
    description: 'The upstream lookup did not respond in time.',
  })
  lookup(@Param('code') code: string): Promise<BarcodeIdentification> {
    return this.barcodes.lookup(code)
  }
}
