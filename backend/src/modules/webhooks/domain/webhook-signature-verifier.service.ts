import { createHash, timingSafeEqual } from 'node:crypto';

export interface WebhookTransactionData {
  id: string;
  reference: string;
  status: string;
  status_message?: string;
  amount_in_cents: number;
  currency: string;
}

export interface WebhookPayload {
  event: string;
  data: { transaction: WebhookTransactionData };
  timestamp: number;
  signature: { properties: string[]; checksum: string };
}

const resolveProperty = (source: Record<string, unknown>, path: string): unknown =>
  path.split('.').reduce<unknown>((current, key) => {
    if (typeof current !== 'object' || current === null) return undefined;
    return (current as Record<string, unknown>)[key];
  }, source);

const digest = (value: string): string => createHash('sha256').update(value).digest('hex');

export class WebhookSignatureVerifierService {
  constructor(private readonly eventsSecret: string) {}

  verify(payload: WebhookPayload, headerChecksum?: string): boolean {
    const checksum = payload.signature?.checksum || headerChecksum;
    if (!checksum || !this.eventsSecret) return false;
    const properties = payload.signature?.properties ?? [];
    if (properties.length === 0) return false;

    const values = properties.map((property) => {
      const value = resolveProperty(payload.data as unknown as Record<string, unknown>, property);
      return value === undefined || value === null ? '' : String(value);
    });
    const expected = digest(`${values.join('')}${payload.timestamp}${this.eventsSecret}`);
    const expectedBuffer = Buffer.from(expected, 'utf8');
    const receivedBuffer = Buffer.from(checksum.toLowerCase(), 'utf8');
    if (expectedBuffer.length !== receivedBuffer.length) return false;
    return timingSafeEqual(expectedBuffer, receivedBuffer);
  }
}
