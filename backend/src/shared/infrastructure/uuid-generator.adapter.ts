import { randomUUID } from 'node:crypto';
import type { IdGeneratorPort } from '../domain/id-generator.port';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const randomToken = (length: number): string => {
  let token = '';
  for (let index = 0; index < length; index += 1) {
    token += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return token;
};

const pad = (value: number): string => value.toString().padStart(2, '0');

export class UuidGeneratorAdapter implements IdGeneratorPort {
  newId(): string {
    return randomUUID();
  }

  newReference(now: Date): string {
    const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    return `TX-${date}-${randomToken(6)}`;
  }
}
