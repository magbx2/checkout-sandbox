import { createHash } from 'node:crypto';

export class IntegritySignatureService {
  constructor(private readonly integritySecret: string) {}

  sign(reference: string, amountInCents: number, currency: string): string {
    return createHash('sha256')
      .update(`${reference}${amountInCents}${currency}${this.integritySecret}`)
      .digest('hex');
  }
}
