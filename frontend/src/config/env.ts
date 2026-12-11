export interface AppEnvironment {
  apiBaseUrl: string;
  gatewayPublicUrl: string;
  gatewayPublicKey: string;
  gatewayMock: boolean;
  pollIntervalMs: number;
  pollMaxAttempts: number;
}

const defaults: AppEnvironment = {
  apiBaseUrl: 'http://localhost:3000/api/v1',
  gatewayPublicUrl: 'https://sandbox.payments.example/v1',
  gatewayPublicKey: '',
  gatewayMock: true,
  pollIntervalMs: 1500,
  pollMaxAttempts: 8,
};

export const env: AppEnvironment =
  typeof __APP_ENV__ !== 'undefined' ? __APP_ENV__ : defaults;
