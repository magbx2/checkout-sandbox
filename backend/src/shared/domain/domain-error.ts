export type DomainError =
  | { kind: 'ProductNotFound'; detail: string }
  | { kind: 'InsufficientStock'; detail: string }
  | { kind: 'InvalidQuantity'; detail: string }
  | { kind: 'ValidationFailed'; detail: string }
  | { kind: 'TransactionNotFound'; detail: string }
  | { kind: 'TransactionNotPending'; detail: string }
  | { kind: 'InvalidCardToken'; detail: string }
  | { kind: 'GatewayDeclined'; detail: string }
  | { kind: 'GatewayUnavailable'; detail: string }
  | { kind: 'GatewayInvalidResponse'; detail: string }
  | { kind: 'InvalidWebhookSignature'; detail: string }
  | { kind: 'InsufficientStockAtApproval'; detail: string };
