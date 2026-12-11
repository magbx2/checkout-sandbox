import type { DomainError } from '../domain/domain-error';

export interface ProblemDetailsFieldError {
  field: string;
  message: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  code: string;
  errors?: ProblemDetailsFieldError[];
}

const mapping: Record<DomainError['kind'], { status: number; title: string }> = {
  ProductNotFound: { status: 404, title: 'Product not found' },
  InsufficientStock: { status: 409, title: 'Insufficient stock' },
  InvalidQuantity: { status: 422, title: 'Invalid quantity' },
  ValidationFailed: { status: 400, title: 'Validation failed' },
  TransactionNotFound: { status: 404, title: 'Transaction not found' },
  TransactionNotPending: { status: 409, title: 'Transaction is not pending' },
  InvalidCardToken: { status: 400, title: 'Invalid card token' },
  GatewayDeclined: { status: 502, title: 'Payment declined' },
  GatewayUnavailable: { status: 503, title: 'Payment gateway unavailable' },
  GatewayInvalidResponse: { status: 502, title: 'Invalid gateway response' },
  InvalidWebhookSignature: { status: 400, title: 'Invalid webhook signature' },
  InsufficientStockAtApproval: { status: 409, title: 'Stock unavailable at approval' },
};

const toKebabCase = (value: string): string =>
  value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/^-/, '');

const toUpperSnakeCase = (value: string): string =>
  value.replace(/[A-Z]/g, (letter) => `_${letter}`).replace(/^_/, '').toUpperCase();

export const mapDomainError = (error: DomainError, instance?: string): ProblemDetails => {
  const definition = mapping[error.kind];
  return {
    type: `https://api.checkout.local/errors/${toKebabCase(error.kind)}`,
    title: definition.title,
    status: definition.status,
    detail: error.detail,
    ...(instance ? { instance } : {}),
    code: toUpperSnakeCase(error.kind),
  };
};
