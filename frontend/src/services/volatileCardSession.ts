export interface VolatileCardTokenPayload {
  cardToken: string;
  cardBrand: 'VISA' | 'MASTERCARD';
  cardLast4: string;
  installments: number;
}

let session: VolatileCardTokenPayload | null = null;

export const volatileCardSession = {
  set(payload: VolatileCardTokenPayload): void {
    session = payload;
  },
  get(): VolatileCardTokenPayload | null {
    return session;
  },
  clear(): void {
    session = null;
  },
  hasToken(): boolean {
    return session !== null;
  },
};
