export type PaymentGatewayDriver = 'fake' | 'http';

export type GatewayEnvironment = 'sandbox' | 'uat_sandbox' | 'production';

export interface AppConfig {
  port: number;
  databaseUrl: string;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  gatewayBaseUrl: string;
  gatewayPublicKey: string;
  gatewayPrivateKey: string;
  gatewayIntegritySecret: string;
  gatewayEventsSecret: string;
  frontendOrigin: string;
  paymentGatewayDriver: PaymentGatewayDriver;
  gatewayPollMaxAttempts: number;
  gatewayPollIntervalMs: number;
  databaseMigrate: boolean;
  databaseLogging: boolean;
}

const integerEnv = (name: string, fallback: number): number => {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }
  return parsed;
};

const booleanEnv = (name: string, fallback: boolean): boolean => {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') return fallback;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${name} must be "true" or "false"`);
};

const driverEnv = (name: string, fallback: PaymentGatewayDriver): PaymentGatewayDriver => {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') return fallback;
  if (value === 'fake' || value === 'http') return value;
  throw new Error(`${name} must be "fake" or "http"`);
};

const firstNonEmpty = (...values: Array<string | undefined>): string =>
  values.map((value) => value?.trim()).find((value): value is string => Boolean(value)) ?? '';

const keyEnvironment = (value: string): GatewayEnvironment | undefined => {
  if (/^(pub_prod_|prv_prod_|prod_)/.test(value)) return 'production';
  if (/^(pub_stagtest_|prv_stagtest_|stagtest_)/.test(value)) return 'uat_sandbox';
  if (/^(pub_test_|prv_test_|test_)/.test(value)) return 'sandbox';
  return undefined;
};

const readConfig = (): AppConfig => {
  const paymentGatewayDriver = driverEnv('PAYMENT_GATEWAY_DRIVER', 'fake');
  const gatewayBaseUrl = firstNonEmpty(process.env.PAYMENT_GATEWAY_BASE_URL);
  const gatewayPublicKey = firstNonEmpty(process.env.PAYMENT_GATEWAY_PUBLIC_KEY);
  const gatewayPrivateKey = firstNonEmpty(process.env.PAYMENT_GATEWAY_PRIVATE_KEY);
  const gatewayIntegritySecret = firstNonEmpty(process.env.PAYMENT_GATEWAY_INTEGRITY_SECRET);
  const gatewayEventsSecret = firstNonEmpty(process.env.PAYMENT_GATEWAY_EVENTS_SECRET);

  return {
    port: integerEnv('PORT', 3000),
    databaseUrl: process.env.DATABASE_URL ?? 'postgres://checkout:checkout@localhost:5432/checkout',
    baseFeeInCents: integerEnv('BASE_FEE_IN_CENTS', 300000),
    deliveryFeeInCents: integerEnv('DELIVERY_FEE_IN_CENTS', 800000),
    gatewayBaseUrl,
    gatewayPublicKey,
    gatewayPrivateKey,
    gatewayIntegritySecret,
    gatewayEventsSecret,
    frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
    paymentGatewayDriver,
    gatewayPollMaxAttempts: integerEnv('GATEWAY_POLL_MAX_ATTEMPTS', 4),
    gatewayPollIntervalMs: integerEnv('GATEWAY_POLL_INTERVAL_MS', 750),
    databaseMigrate: booleanEnv('DATABASE_MIGRATE', false),
    databaseLogging: booleanEnv('DATABASE_LOGGING', false),
  };
};

const isPlaceholderCredential = (value: string): boolean =>
  !value || value === 'mock' || value.includes('replace_me') || value.includes('your_');

export const loadConfig = (): AppConfig => {
  const config = readConfig();
  if (config.paymentGatewayDriver === 'http') {
    const required: Array<[string, string]> = [
      ['PAYMENT_GATEWAY_BASE_URL', config.gatewayBaseUrl],
      ['PAYMENT_GATEWAY_PUBLIC_KEY', config.gatewayPublicKey],
      ['PAYMENT_GATEWAY_PRIVATE_KEY', config.gatewayPrivateKey],
      ['PAYMENT_GATEWAY_INTEGRITY_SECRET', config.gatewayIntegritySecret],
      ['PAYMENT_GATEWAY_EVENTS_SECRET', config.gatewayEventsSecret],
    ];
    const missing = required
      .filter(([, value]) => isPlaceholderCredential(value))
      .map(([name]) => name);
    if (missing.length > 0) {
      throw new Error(
        `Missing or placeholder environment variables for PAYMENT_GATEWAY_DRIVER=http: ${missing.join(', ')}`,
      );
    }

    const keys = [
      config.gatewayPublicKey,
      config.gatewayPrivateKey,
      config.gatewayIntegritySecret,
      config.gatewayEventsSecret,
    ];
    const environments = new Set(
      keys
        .map(keyEnvironment)
        .filter((value): value is GatewayEnvironment => value !== undefined),
    );
    if (environments.size > 1) {
      throw new Error('Gateway credentials must not mix test, UAT and production keys');
    }
  }
  return config;
};
