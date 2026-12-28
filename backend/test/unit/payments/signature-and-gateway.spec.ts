import { createHash } from 'node:crypto';
import { FakePaymentGatewayAdapter } from '../../../src/modules/payments/infrastructure/fake-payment-gateway.adapter';
import { IntegritySignatureService } from '../../../src/modules/payments/domain/integrity-signature.service';
import { HttpPaymentGatewayAdapter } from '../../../src/modules/payments/infrastructure/gateway-http.adapter';
import { config } from '../../helpers';

describe('IntegritySignatureService', () => {
  it('computes the SHA-256 integrity signature', () => {
    const service = new IntegritySignatureService('secret');
    const expected = createHash('sha256')
      .update('TX-20261210-ABC1233100000COPsecret')
      .digest('hex');
    expect(service.sign('TX-20261210-ABC123', 3100000, 'COP')).toBe(expected);
  });
});

describe('FakePaymentGatewayAdapter', () => {
  const charge = {
    reference: 'TX-1',
    amountInCents: 1000,
    currency: 'COP' as const,
    customerEmail: 'juan@example.com',
    acceptanceToken: 'token',
    cardToken: 'tok_approved_4242',
    installments: 1,
    integritySignature: 'sig',
  };

  it('returns acceptance terms', async () => {
    await expect(new FakePaymentGatewayAdapter().getMerchantAcceptanceToken()).resolves.toMatchObject({
      acceptanceToken: 'fake_acceptance_token',
    });
  });

  it('maps card tokens to deterministic statuses', async () => {
    const gateway = new FakePaymentGatewayAdapter();
    await expect(gateway.createCharge(charge)).resolves.toMatchObject({ status: 'APPROVED', cardLast4: '4242' });
    await expect(
      gateway.createCharge({ ...charge, cardToken: 'tok_declined_0002' }),
    ).resolves.toMatchObject({ status: 'DECLINED' });
    await expect(
      gateway.createCharge({ ...charge, cardToken: 'tok_error_1' }),
    ).resolves.toMatchObject({ status: 'ERROR' });
    await expect(
      gateway.createCharge({ ...charge, cardToken: 'tok_voided_1' }),
    ).resolves.toMatchObject({ status: 'VOIDED' });
    await expect(
      gateway.createCharge({ ...charge, cardToken: 'tok_pending_1' }),
    ).resolves.toMatchObject({ status: 'PENDING' });
    await expect(
      gateway.createCharge({ ...charge, cardToken: 'tok_mastercard_5555' }),
    ).resolves.toMatchObject({ cardBrand: 'MASTERCARD' });
  });

  it('queries, voids and falls back to approved status', async () => {
    const gateway = new FakePaymentGatewayAdapter();
    const created = await gateway.createCharge(charge);
    await gateway.voidTransaction(created.gatewayTransactionId);
    await expect(gateway.getTransactionStatus(created.gatewayTransactionId)).resolves.toMatchObject({
      status: 'VOIDED',
    });
    await expect(gateway.getTransactionStatus('unknown')).resolves.toMatchObject({ status: 'APPROVED' });
  });
});

describe('HttpPaymentGatewayAdapter', () => {
  const ok = (body: unknown): Response => ({ ok: true, status: 200, json: async () => body }) as Response;
  const fail = (status: number): Response => ({ ok: false, status, json: async () => ({}) }) as Response;

  it('fetches acceptance terms', async () => {
    const fetcher = jest.fn().mockResolvedValue(
      ok({ data: { presigned_acceptance: { acceptance_token: 'token', permalink: 'https://terms' } } }),
    );
    const adapter = new HttpPaymentGatewayAdapter(config, fetcher as unknown as typeof fetch);
    await expect(adapter.getMerchantAcceptanceToken()).resolves.toEqual({
      acceptanceToken: 'token',
      acceptancePermalink: 'https://terms',
    });
    expect(fetcher).toHaveBeenCalledWith(
      'https://gateway.test/v1/merchants/pub_test',
      expect.objectContaining({
        headers: { Authorization: 'Bearer pub_test', Accept: 'application/json' },
      }),
    );
  });

  it('throws when acceptance terms are missing or the request fails', async () => {
    const missing = new HttpPaymentGatewayAdapter(
      config,
      jest.fn().mockResolvedValue(ok({ data: {} })) as unknown as typeof fetch,
    );
    await expect(missing.getMerchantAcceptanceToken()).rejects.toThrow();
    const failing = new HttpPaymentGatewayAdapter(
      config,
      jest.fn().mockResolvedValue(fail(500)) as unknown as typeof fetch,
    );
    await expect(failing.getMerchantAcceptanceToken()).rejects.toThrow();
  });

  it('surfaces gateway error messages and rejects failed void requests', async () => {
    const errorResponse = {
      ok: false,
      status: 422,
      json: async () => ({
        error: {
          type: 'VALIDATION_ERROR',
          reason: 'invalid_parameter',
          messages: { token: ['is invalid'] },
        },
      }),
    } as Response;
    const failing = new HttpPaymentGatewayAdapter(
      config,
      jest.fn().mockResolvedValue(errorResponse) as unknown as typeof fetch,
    );
    await expect(failing.getMerchantAcceptanceToken()).rejects.toThrow('is invalid');
    await expect(failing.voidTransaction('g')).rejects.toThrow('Gateway void request failed');

    const reasonOnly = new HttpPaymentGatewayAdapter(
      config,
      jest
        .fn()
        .mockResolvedValue({
          ok: false,
          status: 401,
          json: async () => ({ error: { reason: 'unauthorized' } }),
        }) as unknown as typeof fetch,
    );
    await expect(reasonOnly.getTransactionStatus('g')).rejects.toThrow('unauthorized');
  });

  it('creates charges and parses gateway results', async () => {
    const fetcher = jest.fn().mockResolvedValue(
      ok({
        data: {
          id: 'gateway-1',
          status: 'APPROVED',
          status_message: 'ok',
          payment_method: { extra: { brand: 'VISA', last_four: '4242' } },
        },
      }),
    );
    const adapter = new HttpPaymentGatewayAdapter(config, fetcher as unknown as typeof fetch);
    const result = await adapter.createCharge({
      reference: 'TX-1',
      amountInCents: 1000,
      currency: 'COP',
      customerEmail: 'juan@example.com',
      acceptanceToken: 'token',
      cardToken: 'tok',
      installments: 1,
      integritySignature: 'sig',
    });
    expect(result).toMatchObject({ status: 'APPROVED', cardBrand: 'VISA', cardLast4: '4242' });
    expect(fetcher).toHaveBeenCalledWith(
      'https://gateway.test/v1/transactions',
      expect.objectContaining({ method: 'POST' }),
    );
    const init = fetcher.mock.calls[0]?.[1] as { body?: string } | undefined;
    const body = JSON.parse(init?.body ?? '{}') as { signature?: unknown };
    expect(body).toMatchObject({
      signature: 'sig',
      payment_method: { type: 'CARD', token: 'tok', installments: 1 },
    });
    expect(typeof body.signature).toBe('string');
    expect(result.cardBrand).toBe('VISA');
  });

  it('refreshes a rejected single-use acceptance token and retries the charge', async () => {
    const rejected = {
      ok: false,
      status: 422,
      clone: () => ({
        json: async () => ({
          error: {
            type: 'INPUT_VALIDATION_ERROR',
            messages: { acceptance_token: ['already used'] },
          },
        }),
      }),
    } as unknown as Response;
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce(rejected)
      .mockResolvedValueOnce(
        ok({
          data: {
            presigned_acceptance: {
              acceptance_token: 'fresh-token',
              permalink: 'https://terms',
            },
          },
        }),
      )
      .mockResolvedValueOnce(
        ok({
          data: { id: 'gateway-2', status: 'APPROVED', payment_method: { brand: 'VISA', last_four: '4242' } },
        }),
      );
    const adapter = new HttpPaymentGatewayAdapter(config, fetcher as unknown as typeof fetch);
    await expect(
      adapter.createCharge({
        reference: 'TX-1',
        amountInCents: 1000,
        currency: 'COP',
        customerEmail: 'juan@example.com',
        acceptanceToken: 'stale-token',
        cardToken: 'tok',
        installments: 1,
        integritySignature: 'sig',
      }),
    ).resolves.toMatchObject({ status: 'APPROVED', gatewayTransactionId: 'gateway-2' });

    expect(fetcher).toHaveBeenCalledTimes(3);
    const retryInit = fetcher.mock.calls[2]?.[1] as { body?: string } | undefined;
    expect(JSON.parse(retryInit?.body ?? '{}')).toMatchObject({
      acceptance_token: 'fresh-token',
    });
  });

  it('throws on failed charges and unknown statuses', async () => {
    const failing = new HttpPaymentGatewayAdapter(
      config,
      jest.fn().mockResolvedValue(fail(502)) as unknown as typeof fetch,
    );
    await expect(
      failing.createCharge({
        reference: 'TX-1',
        amountInCents: 1000,
        currency: 'COP',
        customerEmail: 'juan@example.com',
        acceptanceToken: 'token',
        cardToken: 'tok',
        installments: 1,
        integritySignature: 'sig',
      }),
    ).rejects.toThrow();

    const unknownStatus = new HttpPaymentGatewayAdapter(
      config,
      jest.fn().mockResolvedValue(ok({ data: { id: 'g', status: 'WEIRD' } })) as unknown as typeof fetch,
    );
    await expect(unknownStatus.getTransactionStatus('g')).rejects.toThrow();
  });

  it('queries status and voids transactions', async () => {
    const fetcher = jest.fn().mockResolvedValue(
      ok({ data: { id: 'gateway-1', status: 'DECLINED', status_message: 'no' } }),
    );
    const adapter = new HttpPaymentGatewayAdapter(config, fetcher as unknown as typeof fetch);
    await expect(adapter.getTransactionStatus('gateway-1')).resolves.toMatchObject({
      status: 'DECLINED',
    });
    expect(fetcher).toHaveBeenCalledWith(
      'https://gateway.test/v1/transactions/gateway-1',
      expect.objectContaining({
        headers: { Authorization: 'Bearer prv_test', Accept: 'application/json' },
      }),
    );
    await adapter.voidTransaction('gateway-1');
    expect(fetcher).toHaveBeenCalledWith(
      'https://gateway.test/v1/transactions/gateway-1/void',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
