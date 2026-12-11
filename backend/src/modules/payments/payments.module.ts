import { Module } from '@nestjs/common';
import type { AppConfig } from '../../config/env.config';
import { APP_CONFIG, PAYMENT_GATEWAY } from '../../shared/tokens';
import { GetFeeConfigurationUseCase } from './application/get-fee-configuration.use-case';
import type { PaymentGatewayPort } from './domain/payment-gateway.port';
import { IntegritySignatureService } from './domain/integrity-signature.service';
import { FakePaymentGatewayAdapter } from './infrastructure/fake-payment-gateway.adapter';
import { HttpPaymentGatewayAdapter } from './infrastructure/gateway-http.adapter';
import { ConfigController } from './interface/config.controller';

@Module({
  controllers: [ConfigController],
  providers: [
    {
      provide: PAYMENT_GATEWAY,
      useFactory: (config: AppConfig): PaymentGatewayPort =>
        config.paymentGatewayDriver === 'http'
          ? new HttpPaymentGatewayAdapter(config)
          : new FakePaymentGatewayAdapter(),
      inject: [APP_CONFIG],
    },
    {
      provide: IntegritySignatureService,
      useFactory: (config: AppConfig): IntegritySignatureService =>
        new IntegritySignatureService(config.gatewayIntegritySecret),
      inject: [APP_CONFIG],
    },
    {
      provide: GetFeeConfigurationUseCase,
      useFactory: (config: AppConfig, gateway: PaymentGatewayPort): GetFeeConfigurationUseCase =>
        new GetFeeConfigurationUseCase(config, gateway),
      inject: [APP_CONFIG, PAYMENT_GATEWAY],
    },
  ],
  exports: [PAYMENT_GATEWAY, IntegritySignatureService],
})
export class PaymentsModule {}
