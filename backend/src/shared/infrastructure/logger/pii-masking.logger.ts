import type { LoggerService } from '@nestjs/common';

const MASKED = '[REDACTED]';
const SENSITIVE_KEYS = new Set([
  'email',
  'phone',
  'addressline',
  'cardtoken',
  'cardnumber',
  'pan',
  'cvc',
  'token',
]);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const maskSensitive = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(maskSensitive);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      SENSITIVE_KEYS.has(key.toLowerCase()) ? MASKED : maskSensitive(entry),
    ]),
  );
};

export class PiiMaskingLogger implements LoggerService {
  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }

  error(message: unknown, _trace?: string, context?: string): void {
    this.write('error', message, context);
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.write('verbose', message, context);
  }

  private write(level: string, message: unknown, context?: string): void {
    const entry = {
      level,
      timestamp: new Date().toISOString(),
      context: context ?? 'application',
      message: maskSensitive(message),
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  }
}
