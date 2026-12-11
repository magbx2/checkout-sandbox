import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { unwrapOrThrow } from '../../../shared/interface/unwrap';
import { ReconcilePaymentWebhookUseCase, type WebhookAcknowledgement } from '../application/reconcile-payment-webhook.use-case';
import type { WebhookPayload } from '../domain/webhook-signature-verifier.service';

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly reconcilePaymentWebhook: ReconcilePaymentWebhookUseCase) {}

  @Post('payments')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Webhook verified and reconciled idempotently' })
  async payments(
    @Body() payload: WebhookPayload,
    @Headers('x-event-checksum') checksum?: string,
  ): Promise<WebhookAcknowledgement> {
    return unwrapOrThrow(await this.reconcilePaymentWebhook.execute(payload, checksum));
  }
}
