import { Module } from '@nestjs/common';
import type { AppConfig } from '../../config/env.config';
import { APP_CONFIG, TRANSACTION_FINALIZER, TRANSACTION_REPOSITORY } from '../../shared/tokens';
import type { TransactionRepositoryPort } from '../transactions/domain/transaction.repository.port';
import type { TransactionFinalizerPort } from '../transactions/domain/transaction-finalizer.port';
import { ReconcilePaymentWebhookUseCase } from './application/reconcile-payment-webhook.use-case';
import { WebhookSignatureVerifierService } from './domain/webhook-signature-verifier.service';
import { WebhooksController } from './interface/webhooks.controller';

@Module({
  controllers: [WebhooksController],
  providers: [
    {
      provide: WebhookSignatureVerifierService,
      useFactory: (config: AppConfig): WebhookSignatureVerifierService =>
        new WebhookSignatureVerifierService(config.gatewayEventsSecret),
      inject: [APP_CONFIG],
    },
    {
      provide: ReconcilePaymentWebhookUseCase,
      useFactory: (
        verifier: WebhookSignatureVerifierService,
        transactions: TransactionRepositoryPort,
        finalizer: TransactionFinalizerPort,
      ): ReconcilePaymentWebhookUseCase =>
        new ReconcilePaymentWebhookUseCase(verifier, transactions, finalizer),
      inject: [WebhookSignatureVerifierService, TRANSACTION_REPOSITORY, TRANSACTION_FINALIZER],
    },
  ],
})
export class WebhooksModule {}
