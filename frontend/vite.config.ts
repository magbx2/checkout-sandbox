import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { resolveGatewayBuildConfig } from './src/config/gatewayEnv';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const gateway = resolveGatewayBuildConfig(env);

  return {
    plugins: [react()],
    define: {
      __APP_ENV__: JSON.stringify({
        apiBaseUrl: env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1',
        gatewayPublicUrl: gateway.gatewayPublicUrl,
        gatewayPublicKey: gateway.gatewayPublicKey,
        gatewayMock: gateway.gatewayMock,
        pollIntervalMs: Number(env.VITE_POLL_INTERVAL_MS ?? 1500),
        pollMaxAttempts: Number(env.VITE_POLL_MAX_ATTEMPTS ?? 8),
      }),
    },
    server: { port: 5173, host: true },
    preview: { port: 5173, host: true },
  };
});
