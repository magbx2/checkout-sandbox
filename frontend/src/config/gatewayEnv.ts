export interface GatewayEnvInput {
  VITE_GATEWAY_BASE_URL?: string;
  VITE_GATEWAY_PUBLIC_KEY?: string;
}

export interface GatewayBuildConfig {
  gatewayPublicUrl: string;
  gatewayPublicKey: string;
  gatewayMock: boolean;
}

const firstNonEmpty = (...values: Array<string | undefined>): string =>
  values.map((value) => value?.trim()).find((value): value is string => Boolean(value)) ?? '';

const isPlaceholderKey = (key: string): boolean =>
  !key || key === 'mock' || key.includes('replace_me') || key.includes('your_');

export const resolveGatewayBuildConfig = (input: GatewayEnvInput): GatewayBuildConfig => {
  const gatewayPublicKey = firstNonEmpty(input.VITE_GATEWAY_PUBLIC_KEY);
  const gatewayPublicUrl = firstNonEmpty(input.VITE_GATEWAY_BASE_URL);

  return {
    gatewayPublicUrl,
    gatewayPublicKey,
    gatewayMock: isPlaceholderKey(gatewayPublicKey),
  };
};
