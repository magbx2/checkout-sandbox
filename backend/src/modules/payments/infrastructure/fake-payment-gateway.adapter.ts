import type { TransactionStatus } from '../../transactions/domain/transaction.entity';
import type {
  AcceptanceTerms,
  ChargeRequest,
  GatewayTransactionResult,
  PaymentGatewayPort,
} from '../domain/payment-gateway.port';

const statusFromToken = (cardToken: string): TransactionStatus => {
  const token = cardToken.toLowerCase();
  if (token.includes('declined')) return 'DECLINED';
  if (token.includes('voided')) return 'VOIDED';
  if (token.includes('error')) return 'ERROR';
  if (token.includes('pending')) return 'PENDING';
  return 'APPROVED';
};

const brandFromToken = (cardToken: string): string =>
  cardToken.toLowerCase().includes('mastercard') ? 'MASTERCARD' : 'VISA';

const last4FromToken = (cardToken: string): string => {
  const digits = cardToken.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '4242';
};

export class FakePaymentGatewayAdapter implements PaymentGatewayPort {
  private counter = 0;
  private readonly statuses = new Map<string, GatewayTransactionResult>();

  async getMerchantAcceptanceToken(): Promise<AcceptanceTerms> {
    return {
      acceptanceToken: 'fake_acceptance_token',
      acceptancePermalink: 'https://sandbox.payments.example/terminos-y-condiciones',
    };
  }

  async createCharge(request: ChargeRequest): Promise<GatewayTransactionResult> {
    this.counter += 1;
    const gatewayTransactionId = `fake-gateway-${this.counter}`;
    const status = statusFromToken(request.cardToken);
    const result: GatewayTransactionResult = {
      gatewayTransactionId,
      status,
      statusMessage: status === 'APPROVED' ? 'Payment approved' : `Payment ${status.toLowerCase()}`,
      cardBrand: brandFromToken(request.cardToken),
      cardLast4: last4FromToken(request.cardToken),
    };
    this.statuses.set(gatewayTransactionId, result);
    return result;
  }

  async getTransactionStatus(gatewayTransactionId: string): Promise<GatewayTransactionResult> {
    return (
      this.statuses.get(gatewayTransactionId) ?? {
        gatewayTransactionId,
        status: 'APPROVED',
        statusMessage: 'Payment approved',
        cardBrand: 'VISA',
        cardLast4: '4242',
      }
    );
  }

  async voidTransaction(gatewayTransactionId: string): Promise<void> {
    const current = await this.getTransactionStatus(gatewayTransactionId);
    this.statuses.set(gatewayTransactionId, {
      ...current,
      status: 'VOIDED',
      statusMessage: 'Payment voided',
    });
  }
}
