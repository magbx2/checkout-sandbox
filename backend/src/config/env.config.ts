export type PaymentGatewayDriver = 'fake' | 'http';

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

const readConfig = (): AppConfig => ({
  port: integerEnv('PORT', 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://checkout:checkout@localhost:5432/checkout',
  baseFeeInCents: integerEnv('BASE_FEE_IN_CENTS', 300000),
  deliveryFeeInCents: integerEnv('DELIVERY_FEE_IN_CENTS', 800000),
  gatewayBaseUrl: process.env.GATEWAY_BASE_URL ?? 'https://sandbox.payments.example/v1',
  gatewayPublicKey: process.env.GATEWAY_PUBLIC_KEY ?? '',
  gatewayPrivateKey: process.env.GATEWAY_PRIVATE_KEY ?? '',
  gatewayIntegritySecret: process.env.GATEWAY_INTEGRITY_SECRET ?? '',
  gatewayEventsSecret: process.env.GATEWAY_EVENTS_SECRET ?? '',
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  paymentGatewayDriver: driverEnv('PAYMENT_GATEWAY_DRIVER', 'fake'),
  gatewayPollMaxAttempts: integerEnv('GATEWAY_POLL_MAX_ATTEMPTS', 4),
  gatewayPollIntervalMs: integerEnv('GATEWAY_POLL_INTERVAL_MS', 750),
  databaseMigrate: booleanEnv('DATABASE_MIGRATE', false),
  databaseLogging: booleanEnv('DATABASE_LOGGING', false),
});

export const loadConfig = (): AppConfig => {
  const config = readConfig();
  if (config.paymentGatewayDriver === 'http') {
    const required: Array<[string, string]> = [
      ['GATEWAY_PUBLIC_KEY', config.gatewayPublicKey],
      ['GATEWAY_PRIVATE_KEY', config.gatewayPrivateKey],
      ['GATEWAY_INTEGRITY_SECRET', config.gatewayIntegritySecret],
      ['GATEWAY_EVENTS_SECRET', config.gatewayEventsSecret],
    ];
    const missing = required.filter(([, value]) => !value).map(([name]) => name);
    if (missing.length > 0) {
      throw new Error(
        `Missing required environment variables for PAYMENT_GATEWAY_DRIVER=http: ${missing.join(', ')}`,
      );
    }
  }
  return config;
};
