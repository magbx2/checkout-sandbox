import type { AppConfig } from '../../../config/env.config';
import type { TransactionStatus } from '../../transactions/domain/transaction.entity';
import type {
  AcceptanceTerms,
  ChargeRequest,
  GatewayTransactionResult,
  PaymentGatewayPort,
} from '../domain/payment-gateway.port';

interface GatewayTransactionPayload {
  id: string;
  status: string;
  status_message?: string | null;
  payment_method?: {
    extra?: {
      brand?: string;
      last_four?: string;
    };
  };
}

interface GatewayResponse<T> {
  data: T;
}

interface GatewayMerchant {
  presigned_acceptance?: {
    acceptance_token: string;
    permalink: string;
  };
}

const STATUSES: readonly TransactionStatus[] = ['PENDING', 'APPROVED', 'DECLINED', 'ERROR', 'VOIDED'];

const toStatus = (value: string): TransactionStatus => {
  const match = STATUSES.find((status) => status === value);
  if (!match) throw new Error(`Unknown gateway status: ${value}`);
  return match;
};

const toGatewayResult = (transaction: GatewayTransactionPayload): GatewayTransactionResult => ({
  gatewayTransactionId: transaction.id,
  status: toStatus(transaction.status),
  statusMessage: transaction.status_message ?? null,
  cardBrand: transaction.payment_method?.extra?.brand ?? null,
  cardLast4: transaction.payment_method?.extra?.last_four ?? null,
});

export class HttpPaymentGatewayAdapter implements PaymentGatewayPort {
  constructor(
    private readonly config: AppConfig,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async getMerchantAcceptanceToken(): Promise<AcceptanceTerms> {
    const response = await this.fetcher(
      `${this.config.gatewayBaseUrl}/merchants/${encodeURIComponent(this.config.gatewayPublicKey)}`,
      { headers: { Authorization: `Bearer ${this.config.gatewayPublicKey}` } },
    );
    if (!response.ok) throw new Error(`Gateway merchant request failed with ${response.status}`);
    const body = (await response.json()) as GatewayResponse<GatewayMerchant>;
    const acceptance = body.data.presigned_acceptance;
    if (!acceptance) throw new Error('Gateway response is missing presigned acceptance terms');
    return {
      acceptanceToken: acceptance.acceptance_token,
      acceptancePermalink: acceptance.permalink,
    };
  }

  async createCharge(request: ChargeRequest): Promise<GatewayTransactionResult> {
    const response = await this.fetcher(`${this.config.gatewayBaseUrl}/transactions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.gatewayPrivateKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount_in_cents: request.amountInCents,
        currency: request.currency,
        customer_email: request.customerEmail,
        reference: request.reference,
        acceptance_token: request.acceptanceToken,
        signature: { integrity: request.integritySignature },
        payment_method: {
          type: 'CARD',
          token: request.cardToken,
          installments: request.installments,
        },
      }),
    });
    if (!response.ok) throw new Error(`Gateway charge request failed with ${response.status}`);
    const body = (await response.json()) as GatewayResponse<GatewayTransactionPayload>;
    return toGatewayResult(body.data);
  }

  async getTransactionStatus(gatewayTransactionId: string): Promise<GatewayTransactionResult> {
    const response = await this.fetcher(
      `${this.config.gatewayBaseUrl}/transactions/${encodeURIComponent(gatewayTransactionId)}`,
      { headers: { Authorization: `Bearer ${this.config.gatewayPublicKey}` } },
    );
    if (!response.ok) throw new Error(`Gateway status request failed with ${response.status}`);
    const body = (await response.json()) as GatewayResponse<GatewayTransactionPayload>;
    return toGatewayResult(body.data);
  }

  async voidTransaction(gatewayTransactionId: string): Promise<void> {
    await this.fetcher(
      `${this.config.gatewayBaseUrl}/transactions/${encodeURIComponent(gatewayTransactionId)}/void`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.config.gatewayPrivateKey}` },
      },
    );
  }
}
