import { HttpResponse, http } from 'msw';
import { ApiError, apiClient } from '../../src/services/apiClient';
import { tokenizeCard } from '../../src/services/gatewayTokenizer';
import { env } from '../../src/config/env';
import { resolveGatewayBuildConfig } from '../../src/config/gatewayEnv';
import { server } from '../msw/server';
import { products } from '../msw/handlers';

const API = 'http://localhost:3000/api/v1';
const GATEWAY = 'https://gateway.test/v1';

describe('apiClient', () => {
  it('reads products, product detail and fees', async () => {
    await expect(apiClient.listProducts()).resolves.toHaveLength(2);
    await expect(apiClient.getProductById(products[0]!.id)).resolves.toMatchObject({
      id: products[0]!.id,
    });
    await expect(apiClient.getFeeConfig()).resolves.toMatchObject({
      baseFeeInCents: 300000,
    });
  });

  it('retries read-only requests on transient failures', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/products`, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { type: 'about:blank', title: 'Down', status: 503, detail: 'retry' },
              { status: 503 },
            )
          : HttpResponse.json({ data: products });
      }),
    );
    await expect(apiClient.listProducts()).resolves.toHaveLength(2);
    expect(calls).toBe(2);
  });

  it('parses non-JSON error bodies into fallback problem details', async () => {
    server.use(
      http.get(`${API}/products`, () => new HttpResponse('upstream failure', { status: 503 })),
    );
    const error = await apiClient.listProducts().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problem).toMatchObject({ status: 503, title: 'Request failed' });
  });

  it('surfaces network errors as TypeErrors', async () => {
    server.use(http.get(`${API}/products`, () => HttpResponse.error()));
    await expect(apiClient.listProducts()).rejects.toBeInstanceOf(TypeError);
  });

  it('sends idempotency keys on transaction creation and payment', async () => {
    const created = await apiClient.createTransaction(
      {
        productId: products[0]!.id,
        quantity: 1,
        customer: { fullName: 'Juan Pérez', email: 'juan@example.com', phone: '3001234567' },
        delivery: {
          addressLine: 'Calle 123 #45-67',
          city: 'Bogotá',
          department: 'Cundinamarca',
          postalCode: '110111',
          contactPhone: '3001234567',
        },
      },
      'idempotency-key-001',
    );
    expect(created.location).toContain('/transactions/');
    const paid = await apiClient.payTransaction(created.transaction.id, {
      cardToken: 'tok_test_approved_4242',
      acceptanceToken: 'token',
      installments: 1,
    });
    expect(paid.status).toBe('APPROVED');
    const pending = await apiClient.createTransaction(
      {
        productId: products[0]!.id,
        quantity: 1,
        customer: { fullName: 'Juan Pérez', email: 'juan@example.com', phone: '3001234567' },
        delivery: {
          addressLine: 'Calle 123 #45-67',
          city: 'Bogotá',
          department: 'Cundinamarca',
          postalCode: '110111',
          contactPhone: '3001234567',
        },
      },
      'idempotency-key-002',
    );
    await expect(
      apiClient.payTransaction(
        pending.transaction.id,
        { cardToken: 'tok_test_approved_4242', acceptanceToken: 'token', installments: 1 },
        'idempotency-key-002',
      ),
    ).resolves.toMatchObject({ status: 'APPROVED' });
  });
});

describe('gateway tokenization', () => {
  const card = {
    number: '4242 4242 4242 4242',
    holder: 'Juan Pérez',
    expiry: '12/30',
    cvc: '123',
  };
  const originalMock = env.gatewayMock;
  const originalKey = env.gatewayPublicKey;
  const originalUrl = env.gatewayPublicUrl;

  afterEach(() => {
    env.gatewayMock = originalMock;
    env.gatewayPublicKey = originalKey;
    env.gatewayPublicUrl = originalUrl;
  });

  it('maps local mock test cards to deterministic tokens', async () => {
    await expect(tokenizeCard(card, 1)).resolves.toMatchObject({
      cardToken: 'tok_test_approved_4242',
    });
    await expect(
      tokenizeCard({ ...card, number: '4000 0000 0000 0002' }, 1),
    ).resolves.toMatchObject({ cardToken: 'tok_test_declined_0002' });
    await expect(
      tokenizeCard({ ...card, number: '4111 1111 1111 1111' }, 1),
    ).resolves.toMatchObject({ cardToken: 'tok_test_declined_0002' });
    await expect(
      tokenizeCard({ ...card, number: '4000 0000 0000 0001' }, 1),
    ).resolves.toMatchObject({ cardToken: 'tok_test_error_0001' });
    await expect(
      tokenizeCard({ ...card, number: '9999 9999 9999 9995' }, 1),
    ).resolves.toMatchObject({ cardBrand: 'VISA' });
  });

  it('tokenizes against the real gateway when mock mode is disabled', async () => {
    env.gatewayMock = false;
    server.use(
      http.post(`${GATEWAY}/tokens/cards`, () =>
        HttpResponse.json({
          status: 'CREATED',
          data: { id: 'tok_real_1', brand: 'MASTERCARD', last_four: '4444' },
        }),
      ),
    );
    await expect(tokenizeCard({ ...card, number: '5555 5555 5555 4444' }, 2)).resolves.toEqual({
      cardToken: 'tok_real_1',
      cardBrand: 'MASTERCARD',
      cardLast4: '4444',
      installments: 2,
    });
  });

  it('requires a public key and base URL when mock mode is disabled', async () => {
    env.gatewayMock = false;
    env.gatewayPublicKey = '';
    await expect(tokenizeCard(card, 1)).rejects.toThrow('VITE_GATEWAY_PUBLIC_KEY');

    env.gatewayPublicKey = 'pub_test_real';
    env.gatewayPublicUrl = '';
    await expect(tokenizeCard(card, 1)).rejects.toThrow('VITE_GATEWAY_BASE_URL');
  });

  it('rejects failed real gateway tokenization', async () => {
    env.gatewayMock = false;
    server.use(
      http.post(`${GATEWAY}/tokens/cards`, () =>
        HttpResponse.json({ error: 'invalid card' }, { status: 422 }),
      ),
    );
    await expect(tokenizeCard(card, 1)).rejects.toThrow('No fue posible tokenizar');
  });
});

describe('gateway build environment resolution', () => {
  it('keeps mock tokenization when the public key is a placeholder', () => {
    expect(
      resolveGatewayBuildConfig({
        VITE_GATEWAY_PUBLIC_KEY: 'pub_stagtest_replace_me',
        VITE_GATEWAY_BASE_URL: 'https://uat.gateway.test/v1',
      }),
    ).toEqual({
      gatewayPublicUrl: 'https://uat.gateway.test/v1',
      gatewayPublicKey: 'pub_stagtest_replace_me',
      gatewayMock: true,
    });
  });

  it('keeps mock tokenization for the placeholder mock API key', () => {
    expect(
      resolveGatewayBuildConfig({
        VITE_GATEWAY_PUBLIC_KEY: 'mock',
        VITE_GATEWAY_BASE_URL: 'https://sandbox.gateway.test/v1',
      }),
    ).toEqual({
      gatewayPublicUrl: 'https://sandbox.gateway.test/v1',
      gatewayPublicKey: 'mock',
      gatewayMock: true,
    });
  });

  it('enables real tokenization when a real key and base URL are configured', () => {
    expect(
      resolveGatewayBuildConfig({
        VITE_GATEWAY_PUBLIC_KEY: 'pub_test_real_key',
        VITE_GATEWAY_BASE_URL: 'https://sandbox.gateway.test/v1',
      }),
    ).toEqual({
      gatewayPublicUrl: 'https://sandbox.gateway.test/v1',
      gatewayPublicKey: 'pub_test_real_key',
      gatewayMock: false,
    });
  });

  it('leaves the base URL empty when it is not configured', () => {
    expect(
      resolveGatewayBuildConfig({
        VITE_GATEWAY_PUBLIC_KEY: 'pub_test_real_key',
      }),
    ).toEqual({
      gatewayPublicUrl: '',
      gatewayPublicKey: 'pub_test_real_key',
      gatewayMock: false,
    });
  });
});
