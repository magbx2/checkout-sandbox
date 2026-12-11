import { createHash } from 'node:crypto';
import { ReconcilePaymentWebhookUseCase } from '../../../src/modules/webhooks/application/reconcile-payment-webhook.use-case';
import {
  WebhookSignatureVerifierService,
  type WebhookPayload,
} from '../../../src/modules/webhooks/domain/webhook-signature-verifier.service';
import {
  FakeFinalizer,
  InMemoryTransactionRepository,
  transaction,
} from '../../helpers';

const secret = 'events-secret';

const payload = (overrides: Partial<WebhookPayload> = {}): WebhookPayload => ({
  event: 'transaction.updated',
  data: {
    transaction: {
      id: 'gateway-1',
      reference: transaction().reference,
      status: 'APPROVED',
      status_message: 'approved',
      amount_in_cents: 3100000,
      currency: 'COP',
    },
  },
  timestamp: 1700000000,
  signature: { properties: ['transaction.id', 'transaction.status'], checksum: '' },
  ...overrides,
});

const sign = (value: WebhookPayload): WebhookPayload => {
  const values = value.signature.properties.map((property) =>
    property === 'transaction.id'
      ? value.data.transaction.id
      : value.data.transaction.status,
  );
  const checksum = createHash('sha256')
    .update(`${values.join('')}${value.timestamp}${secret}`)
    .digest('hex');
  return { ...value, signature: { ...value.signature, checksum } };
};

const harness = (): {
  verifier: WebhookSignatureVerifierService;
  useCase: ReconcilePaymentWebhookUseCase;
  transactions: InMemoryTransactionRepository;
  finalizer: FakeFinalizer;
} => {
  const verifier = new WebhookSignatureVerifierService(secret);
  const transactions = new InMemoryTransactionRepository();
  const finalizer = new FakeFinalizer();
  return {
    verifier,
    transactions,
    finalizer,
    useCase: new ReconcilePaymentWebhookUseCase(verifier, transactions, finalizer),
  };
};

describe('WebhookSignatureVerifierService', () => {
  it('accepts valid checksums', () => {
    const { verifier } = harness();
    expect(verifier.verify(sign(payload()))).toBe(true);
  });

  it('rejects tampered checksums, missing secrets and empty properties', () => {
    const { verifier } = harness();
    expect(verifier.verify(payload({ signature: { properties: ['transaction.id'], checksum: 'abc' } }))).toBe(false);
    expect(new WebhookSignatureVerifierService('').verify(sign(payload()))).toBe(false);
    expect(
      verifier.verify(sign(payload({ signature: { properties: [], checksum: 'abc' } }))),
    ).toBe(false);
  });

  it('rejects checksums of different lengths and unresolved properties', () => {
    const { verifier } = harness();
    expect(verifier.verify(payload({ signature: { properties: ['transaction.id'], checksum: 'short' } }))).toBe(false);
    const base = payload({ signature: { properties: ['transaction.missing'], checksum: '' } });
    const signed = sign({ ...base, signature: { ...base.signature, properties: ['transaction.missing'] } });
    expect(verifier.verify(signed)).toBe(false);
  });

  it('supports header checksum fallbacks', () => {
    const { verifier } = harness();
    const signed = sign(payload());
    expect(verifier.verify({ ...signed, signature: { ...signed.signature, checksum: '' } }, signed.signature.checksum)).toBe(true);
  });
});

describe('ReconcilePaymentWebhookUseCase', () => {
  it('rejects invalid signatures', async () => {
    const { useCase } = harness();
    const result = await useCase.execute(payload());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('InvalidWebhookSignature');
  });

  it('rejects malformed payloads', async () => {
    const { useCase } = harness();
    const malformed = sign(payload());
    malformed.data.transaction.reference = '';
    const result = await useCase.execute(malformed);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ValidationFailed');
  });

  it('rejects unknown statuses', async () => {
    const { useCase } = harness();
    const base = payload();
    base.data.transaction.status = 'UNKNOWN';
    const unknown = sign(base);
    const result = await useCase.execute(unknown);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('ValidationFailed');
  });

  it('acknowledges unknown transactions idempotently', async () => {
    const { useCase } = harness();
    const result = await useCase.execute(sign(payload()));
    expect(result).toEqual({ ok: true, value: { received: true } });
  });

  it('finalizes matching transactions', async () => {
    const { useCase, transactions, finalizer } = harness();
    transactions.items.push(transaction());
    const result = await useCase.execute(sign(payload()));
    expect(result).toEqual({ ok: true, value: { received: true } });
    expect(finalizer.outcome).toMatchObject({
      status: 'APPROVED',
      gatewayTransactionId: 'gateway-1',
    });
  });
});
