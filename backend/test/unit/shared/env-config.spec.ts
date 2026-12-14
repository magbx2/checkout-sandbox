import { loadConfig } from '../../../src/config/env.config';

describe('loadConfig', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('provides documented defaults', () => {
    delete process.env.PORT;
    delete process.env.BASE_FEE_IN_CENTS;
    const config = loadConfig();
    expect(config.port).toBe(3000);
    expect(config.baseFeeInCents).toBe(300000);
    expect(config.deliveryFeeInCents).toBe(800000);
    expect(config.paymentGatewayDriver).toBe('fake');
    expect(config.gatewayPollMaxAttempts).toBe(4);
  });

  it('parses configured values', () => {
    process.env.PORT = '4000';
    process.env.BASE_FEE_IN_CENTS = '100';
    process.env.DATABASE_MIGRATE = 'true';
    process.env.DATABASE_LOGGING = 'false';
    process.env.PAYMENT_GATEWAY_DRIVER = 'http';
    process.env.GATEWAY_PUBLIC_KEY = 'pub';
    process.env.GATEWAY_PRIVATE_KEY = 'prv';
    process.env.GATEWAY_INTEGRITY_SECRET = 'integrity';
    process.env.GATEWAY_EVENTS_SECRET = 'events';
    const config = loadConfig();
    expect(config.port).toBe(4000);
    expect(config.baseFeeInCents).toBe(100);
    expect(config.databaseMigrate).toBe(true);
    expect(config.databaseLogging).toBe(false);
    expect(config.paymentGatewayDriver).toBe('http');
  });

  it('requires gateway credentials in http mode', () => {
    process.env.PAYMENT_GATEWAY_DRIVER = 'http';
    process.env.GATEWAY_PUBLIC_KEY = 'pub';
    delete process.env.GATEWAY_PRIVATE_KEY;
    delete process.env.GATEWAY_INTEGRITY_SECRET;
    delete process.env.GATEWAY_EVENTS_SECRET;
    expect(() => loadConfig()).toThrow('GATEWAY_PRIVATE_KEY');
  });

  it('rejects invalid values', () => {
    process.env.PORT = 'not-a-number';
    expect(() => loadConfig()).toThrow('PORT');
    process.env.PORT = '3000';
    process.env.DATABASE_MIGRATE = 'maybe';
    expect(() => loadConfig()).toThrow('DATABASE_MIGRATE');
    process.env.DATABASE_MIGRATE = 'false';
    process.env.PAYMENT_GATEWAY_DRIVER = 'other';
    expect(() => loadConfig()).toThrow('PAYMENT_GATEWAY_DRIVER');
  });
});
