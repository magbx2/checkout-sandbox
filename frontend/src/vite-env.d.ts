/// <reference types="vite/client" />

interface AppEnvironment {
  apiBaseUrl: string;
  gatewayPublicUrl: string;
  gatewayPublicKey: string;
  gatewayMock: boolean;
  pollIntervalMs: number;
  pollMaxAttempts: number;
}

declare const __APP_ENV__: AppEnvironment;
