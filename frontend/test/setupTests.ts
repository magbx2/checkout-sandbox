import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';
import { volatileCardSession } from '../src/services/volatileCardSession';
import { resetMockState } from './msw/handlers';
import { server } from './msw/server';

(globalThis as unknown as { __APP_ENV__: unknown }).__APP_ENV__ = {
  apiBaseUrl: 'http://localhost:3000/api/v1',
  gatewayPublicUrl: 'https://sandbox.payments.example/v1',
  gatewayPublicKey: 'pub_test',
  gatewayMock: true,
  pollIntervalMs: 0,
  pollMaxAttempts: 3,
};

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockState();
  localStorage.clear();
  volatileCardSession.clear();
});
afterAll(() => server.close());
