import type { AppConfig } from '../../../config/env.config';
import type { DomainError } from '../../../shared/domain/domain-error';
import { err, ok, type Result } from '../../../shared/rop/result';
import type { PaymentGatewayPort } from '../domain/payment-gateway.port';

export interface FeeConfigurationView {
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  currency: 'COP';
  acceptanceToken: string;
  acceptancePermalink: string;
}

export class GetFeeConfigurationUseCase {
  constructor(
    private readonly config: AppConfig,
    private readonly gateway: PaymentGatewayPort,
  ) {}

  async execute(): Promise<Result<FeeConfigurationView, DomainError>> {
    try {
      const terms = await this.gateway.getMerchantAcceptanceToken();
      return ok({
        baseFeeInCents: this.config.baseFeeInCents,
        deliveryFeeInCents: this.config.deliveryFeeInCents,
        currency: 'COP',
        acceptanceToken: terms.acceptanceToken,
        acceptancePermalink: terms.acceptancePermalink,
      });
    } catch {
      return err({
        kind: 'GatewayUnavailable',
        detail: 'The payment gateway acceptance terms are unavailable.',
      });
    }
  }
}
