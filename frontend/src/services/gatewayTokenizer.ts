import { env } from '../config/env';
import { detectCardBrand } from '../features/checkout/validation/cardValidation';
import type { VolatileCardTokenPayload } from './volatileCardSession';

export interface CardInput {
  number: string;
  holder: string;
  expiry: string;
  cvc: string;
}

interface TokenizationResponse {
  status: string;
  data: {
    id: string;
    brand: 'VISA' | 'MASTERCARD';
    last_four: string;
  };
}

const mockToken = (digits: string): string => {
  if (digits === '4111111111111111' || digits.endsWith('0002')) return 'tok_test_declined_0002';
  if (digits.endsWith('0001') && digits.startsWith('40')) return 'tok_test_error_0001';
  return 'tok_test_approved_4242';
};

export const tokenizeCard = async (
  card: CardInput,
  installments: number,
): Promise<VolatileCardTokenPayload> => {
  const digits = card.number.replace(/\D/g, '');
  const brand = detectCardBrand(digits) ?? 'VISA';
  const last4 = digits.slice(-4) || '4242';

  if (env.gatewayMock) {
    return { cardToken: mockToken(digits), cardBrand: brand, cardLast4: last4, installments };
  }

  if (!env.gatewayPublicKey || !env.gatewayPublicUrl) {
    throw new Error(
      'Configura VITE_GATEWAY_PUBLIC_KEY y VITE_GATEWAY_BASE_URL para tokenizar la tarjeta.',
    );
  }

  const [month, year] = card.expiry.split('/');
  const response = await fetch(`${env.gatewayPublicUrl}/tokens/cards`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.gatewayPublicKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      number: digits,
      cvc: card.cvc,
      exp_month: month,
      exp_year: year,
      card_holder: card.holder,
    }),
  });

  if (!response.ok) {
    throw new Error('No fue posible tokenizar la tarjeta con la pasarela de pagos.');
  }

  const body = (await response.json()) as TokenizationResponse;
  return {
    cardToken: body.data.id,
    cardBrand: body.data.brand,
    cardLast4: body.data.last_four,
    installments,
  };
};
