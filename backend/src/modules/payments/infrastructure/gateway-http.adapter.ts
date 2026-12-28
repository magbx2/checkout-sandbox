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
    brand?: string;
    last_four?: string;
    extra?: {
      brand?: string;
      last_four?: string;
    };
  };
}

interface GatewayResponse<T> {
  data: T;
  error?: {
    type?: string;
    reason?: string;
    messages?: Record<string, string[]>;
  };
}

interface GatewayMerchant {
  presigned_acceptance?: {
    acceptance_token: string;
    permalink: string;
  };
}

const STATUSES: readonly TransactionStatus[] = ['PENDING', 'APPROVED', 'DECLINED', 'ERROR', 'VOIDED'];

const toStatus = (value: string): TransactionStatus => {
  const normalized = value.toUpperCase();
  const match = STATUSES.find((status) => status === normalized);
  if (!match) throw new Error(`Unknown gateway status: ${value}`);
  return match;
};

const toGatewayResult = (transaction: GatewayTransactionPayload): GatewayTransactionResult => ({
  gatewayTransactionId: transaction.id,
  status: toStatus(transaction.status),
  statusMessage: transaction.status_message ?? null,
  cardBrand:
    (transaction.payment_method?.extra?.brand ?? transaction.payment_method?.brand)?.toUpperCase() ??
    null,
  cardLast4:
    transaction.payment_method?.extra?.last_four ?? transaction.payment_method?.last_four ?? null,
});

const describeFailure = async (response: Response, fallback: string): Promise<string> => {
  try {
    const body = (await response.json()) as GatewayResponse<unknown>;
    const messages = body.error?.messages
      ? Object.values(body.error.messages).flat().join('; ')
      : '';
    if (messages) return `${fallback}: ${messages}`;
    if (body.error?.reason) return `${fallback}: ${body.error.reason}`;
  } catch {
    // Ignore non-JSON error bodies and fall back to the HTTP status.
  }
  return `${fallback} with ${response.status}`;
};

const isAcceptanceTokenRejection = async (response: Response): Promise<boolean> => {
  if (response.status !== 422) return false;
  try {
    const body = (await response.clone().json()) as GatewayResponse<unknown>;
    return Boolean(body.error?.messages?.acceptance_token?.length);
  } catch {
    return false;
  }
};

export class HttpPaymentGatewayAdapter implements PaymentGatewayPort {
  constructor(
    private readonly config: AppConfig,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async getMerchantAcceptanceToken(): Promise<AcceptanceTerms> {
    const response = await this.fetcher(
      `${this.config.gatewayBaseUrl}/merchants/${encodeURIComponent(this.config.gatewayPublicKey)}`,
      {
        headers: {
          Authorization: `Bearer ${this.config.gatewayPublicKey}`,
          Accept: 'application/json',
        },
      },
    );
    if (!response.ok) {
      throw new Error(await describeFailure(response, 'Gateway merchant request failed'));
    }
    const body = (await response.json()) as GatewayResponse<GatewayMerchant>;
    const acceptance = body.data.presigned_acceptance;
    if (!acceptance) throw new Error('Gateway response is missing presigned acceptance terms');
    return {
      acceptanceToken: acceptance.acceptance_token,
      acceptancePermalink: acceptance.permalink,
    };
  }

  private sendCharge(request: ChargeRequest, acceptanceToken: string): Promise<Response> {
    return this.fetcher(`${this.config.gatewayBaseUrl}/transactions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.gatewayPrivateKey}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount_in_cents: request.amountInCents,
        currency: request.currency,
        customer_email: request.customerEmail,
        reference: request.reference,
        acceptance_token: acceptanceToken,
        signature: request.integritySignature,
        payment_method: {
          type: 'CARD',
          token: request.cardToken,
          installments: request.installments,
        },
      }),
    });
  }

  async createCharge(request: ChargeRequest): Promise<GatewayTransactionResult> {
    let response = await this.sendCharge(request, request.acceptanceToken);
    if (!response.ok && (await isAcceptanceTokenRejection(response))) {
      // Acceptance tokens are single-use at the provider. Fetch a fresh one and
      // retry when a stale token from the client or a previous attempt is rejected.
      const terms = await this.getMerchantAcceptanceToken();
      response = await this.sendCharge(request, terms.acceptanceToken);
    }
    if (!response.ok) {
      throw new Error(await describeFailure(response, 'Gateway charge request failed'));
    }
    const body = (await response.json()) as GatewayResponse<GatewayTransactionPayload>;
    return toGatewayResult(body.data);
  }

  async getTransactionStatus(gatewayTransactionId: string): Promise<GatewayTransactionResult> {
    const response = await this.fetcher(
      `${this.config.gatewayBaseUrl}/transactions/${encodeURIComponent(gatewayTransactionId)}`,
      {
        headers: {
          Authorization: `Bearer ${this.config.gatewayPrivateKey}`,
          Accept: 'application/json',
        },
      },
    );
    if (!response.ok) {
      throw new Error(await describeFailure(response, 'Gateway status request failed'));
    }
    const body = (await response.json()) as GatewayResponse<GatewayTransactionPayload>;
    return toGatewayResult(body.data);
  }

  async voidTransaction(gatewayTransactionId: string): Promise<void> {
    const response = await this.fetcher(
      `${this.config.gatewayBaseUrl}/transactions/${encodeURIComponent(gatewayTransactionId)}/void`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.gatewayPrivateKey}`,
          Accept: 'application/json',
        },
      },
    );
    if (!response.ok) {
      throw new Error(await describeFailure(response, 'Gateway void request failed'));
    }
  }
}
