import { loadConfig } from '../../../src/config/env.config';

describe('loadConfig', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  const setGatewayCredentials = (prefix: 'test' | 'stagtest' | 'prod'): void => {
    if (prefix === 'stagtest') {
      process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'pub_stagtest_abc';
      process.env.PAYMENT_GATEWAY_PRIVATE_KEY = 'prv_stagtest_abc';
      process.env.PAYMENT_GATEWAY_INTEGRITY_SECRET = 'stagtest_integrity_abc';
      process.env.PAYMENT_GATEWAY_EVENTS_SECRET = 'stagtest_events_abc';
      return;
    }
    if (prefix === 'prod') {
      process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'pub_prod_abc';
      process.env.PAYMENT_GATEWAY_PRIVATE_KEY = 'prv_prod_abc';
      process.env.PAYMENT_GATEWAY_INTEGRITY_SECRET = 'prod_integrity_abc';
      process.env.PAYMENT_GATEWAY_EVENTS_SECRET = 'prod_events_abc';
      return;
    }
    process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'pub_test_abc';
    process.env.PAYMENT_GATEWAY_PRIVATE_KEY = 'prv_test_abc';
    process.env.PAYMENT_GATEWAY_INTEGRITY_SECRET = 'test_integrity_abc';
    process.env.PAYMENT_GATEWAY_EVENTS_SECRET = 'test_events_abc';
  };

  it('provides documented defaults', () => {
    delete process.env.PORT;
    delete process.env.BASE_FEE_IN_CENTS;
    delete process.env.PAYMENT_GATEWAY_BASE_URL;
    const config = loadConfig();
    expect(config.port).toBe(3000);
    expect(config.baseFeeInCents).toBe(300000);
    expect(config.deliveryFeeInCents).toBe(800000);
    expect(config.paymentGatewayDriver).toBe('fake');
    expect(config.gatewayPollMaxAttempts).toBe(4);
    expect(config.gatewayBaseUrl).toBe('');
  });

  it('parses configured values', () => {
    process.env.PORT = '4000';
    process.env.BASE_FEE_IN_CENTS = '100';
    process.env.DATABASE_MIGRATE = 'true';
    process.env.DATABASE_LOGGING = 'false';
    process.env.PAYMENT_GATEWAY_DRIVER = 'http';
    setGatewayCredentials('test');
    process.env.PAYMENT_GATEWAY_BASE_URL = 'https://api.example.test/v1';
    const config = loadConfig();
    expect(config.port).toBe(4000);
    expect(config.baseFeeInCents).toBe(100);
    expect(config.databaseMigrate).toBe(true);
    expect(config.databaseLogging).toBe(false);
    expect(config.paymentGatewayDriver).toBe('http');
    expect(config.gatewayBaseUrl).toBe('https://api.example.test/v1');
    expect(config.gatewayPublicKey).toBe('pub_test_abc');
    expect(config.gatewayPrivateKey).toBe('prv_test_abc');
    expect(config.gatewayIntegritySecret).toBe('test_integrity_abc');
    expect(config.gatewayEventsSecret).toBe('test_events_abc');
  });

  it('requires gateway credentials and base URL in http mode', () => {
    process.env.PAYMENT_GATEWAY_DRIVER = 'http';
    process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'pub_test_abc';
    delete process.env.PAYMENT_GATEWAY_BASE_URL;
    delete process.env.PAYMENT_GATEWAY_PRIVATE_KEY;
    delete process.env.PAYMENT_GATEWAY_INTEGRITY_SECRET;
    delete process.env.PAYMENT_GATEWAY_EVENTS_SECRET;
    expect(() => loadConfig()).toThrow('PAYMENT_GATEWAY_BASE_URL');
    process.env.PAYMENT_GATEWAY_BASE_URL = 'https://api.example.test/v1';
    expect(() => loadConfig()).toThrow('PAYMENT_GATEWAY_PRIVATE_KEY');
  });

  it('honours an explicit gateway base URL', () => {
    process.env.PAYMENT_GATEWAY_DRIVER = 'http';
    setGatewayCredentials('stagtest');
    process.env.PAYMENT_GATEWAY_BASE_URL = 'https://api.co.uat.gateway.test/v1';
    expect(loadConfig().gatewayBaseUrl).toBe('https://api.co.uat.gateway.test/v1');
  });

  it('rejects placeholder, mock or mixed gateway credentials in http mode', () => {
    process.env.PAYMENT_GATEWAY_DRIVER = 'http';
    process.env.PAYMENT_GATEWAY_BASE_URL = 'https://api.example.test/v1';
    setGatewayCredentials('test');
    process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'pub_test_replace_me';
    expect(() => loadConfig()).toThrow('PAYMENT_GATEWAY_PUBLIC_KEY');

    process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'mock';
    expect(() => loadConfig()).toThrow('PAYMENT_GATEWAY_PUBLIC_KEY');

    process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'pub_prod_abc';
    expect(() => loadConfig()).toThrow('must not mix test, UAT and production keys');

    process.env.PAYMENT_GATEWAY_PUBLIC_KEY = 'pub_stagtest_abc';
    expect(() => loadConfig()).toThrow('must not mix test, UAT and production keys');
  });

  it('rejects invalid values', () => {
    process.env.PORT = 'not-a-number';
    expect(() => loadConfig()).toThrow('PORT');
    process.env.PORT = '3000';
    process.env.DATABASE_MIGRATE = 'maybe';
    expect(() => loadConfig()).toThrow('DATABASE_MIGRATE');
    process.env.DATABASE_MIGRATE = 'false';
    process.env.PAYMENT_GATEWAY_DRIVER = 'invalid';
    expect(() => loadConfig()).toThrow('PAYMENT_GATEWAY_DRIVER');
  });
});
