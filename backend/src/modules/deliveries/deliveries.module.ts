import { Module } from '@nestjs/common';
import { DELIVERY_REPOSITORY } from '../../shared/tokens';
import { GetDeliveryByIdUseCase } from './application/get-delivery-by-id.use-case';
import type { DeliveryRepositoryPort } from './domain/delivery.repository.port';
import { DeliveriesController } from './interface/deliveries.controller';

@Module({
  controllers: [DeliveriesController],
  providers: [
    {
      provide: GetDeliveryByIdUseCase,
      useFactory: (deliveries: DeliveryRepositoryPort): GetDeliveryByIdUseCase =>
        new GetDeliveryByIdUseCase(deliveries),
      inject: [DELIVERY_REPOSITORY],
    },
  ],
})
export class DeliveriesModule {}
