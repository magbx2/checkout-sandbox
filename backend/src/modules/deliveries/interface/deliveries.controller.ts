import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { unwrapOrThrow } from '../../../shared/interface/unwrap';
import { GetDeliveryByIdUseCase } from '../application/get-delivery-by-id.use-case';
import type { Delivery } from '../domain/delivery.entity';

@ApiTags('Deliveries')
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly getDeliveryById: GetDeliveryByIdUseCase) {}

  @Get(':id')
  @ApiOkResponse({ description: 'Delivery representation' })
  async detail(@Param('id', ParseUUIDPipe) id: string): Promise<Delivery> {
    return unwrapOrThrow(await this.getDeliveryById.execute(id));
  }
}
