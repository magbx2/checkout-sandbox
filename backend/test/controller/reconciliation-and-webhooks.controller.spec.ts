import { WebhooksController } from '../../src/modules/webhooks/interface/webhooks.controller';
import { DomainErrorException } from '../../src/shared/interface/domain-error.exception';
import { err, ok } from '../../src/shared/rop/result';
import type { WebhookPayload } from '../../src/modules/webhooks/domain/webhook-signature-verifier.service';

const payload = {
  event: 'transaction.updated',
  data: {
    transaction: {
      id: 'gateway-1',
      reference: 'TX-20261210-ABC123',
      status: 'APPROVED',
      amount_in_cents: 3100000,
      currency: 'COP',
    },
  },
  timestamp: 1700000000,
  signature: { properties: ['transaction.id'], checksum: 'abc' },
} as WebhookPayload;

describe('WebhooksController', () => {
  it('acknowledges valid webhooks', async () => {
    const controller = new WebhooksController({
      execute: async () => ok({ received: true }),
    } as never);
    await expect(controller.payments(payload, 'abc')).resolves.toEqual({ received: true });
  });

  it('maps invalid signatures to problem details', async () => {
    const controller = new WebhooksController({
      execute: async () => err({ kind: 'InvalidWebhookSignature', detail: 'bad' }),
    } as never);
    await expect(controller.payments(payload, 'abc')).rejects.toBeInstanceOf(DomainErrorException);
  });
});
