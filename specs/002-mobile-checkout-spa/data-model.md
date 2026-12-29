# Phase 1 Data Model: Mobile-First Single-Product Credit Card Checkout SPA (`002-mobile-checkout-spa`)

## Unidirectional Redux State Model

### 1. `ProductsState` (`store/slices/productsSlice.ts`) — *Not persisted in `localStorage`*

```ts
export interface ProductView {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  imageUrl: string;
}

export interface ProductsState {
  items: ProductView[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}
```

**Invariant**: On Screen 1 and Screen 5 (`"Volver a la tienda"`), `fetchProductsThunk` always loads fresh server data from `GET /api/v1/products`; stock is never updated via client-side subtraction.

---

### 2. `CheckoutState` (`store/slices/checkoutSlice.ts`) — *Persisted via `redux-persist` (`localStorage`)*

```ts
export type CheckoutStep = 'PRODUCT' | 'DETAILS' | 'SUMMARY' | 'STATUS';

export interface CustomerFormData {
  fullName: string;
  email: string;
  phone: string;
}

export interface DeliveryFormData {
  addressLine: string;
  city: string;
  department: string;
  postalCode: string;
  contactPhone: string;
}

export interface FeeConfigView {
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  currency: 'COP';
  acceptanceToken: string;
  acceptancePermalink: string;
}

export interface SafeCardMetadata {
  cardBrand: 'VISA' | 'MASTERCARD';
  cardLast4: string;
  installments: number;
}

export interface CheckoutState {
  currentStep: CheckoutStep;
  selectedProductId: string | null;
  quantity: number;
  customer: CustomerFormData;
  delivery: DeliveryFormData;
  cardMeta: SafeCardMetadata | null;
  fees: FeeConfigView | null;
  termsAccepted: boolean;
}
```

**Security Invariant**: `CheckoutState` never contains raw card numbers (PAN), CVC values, cardholder name, expiration date, or the payment token (`cardToken`).

---

### 3. `VolatileCardSession` (`services/volatileCardSession.ts`) — *In-Memory Only (Never Redux, Never Storage)*

```ts
export interface VolatileCardTokenPayload {
  cardToken: string;
  cardBrand: 'VISA' | 'MASTERCARD';
  cardLast4: string;
  installments: number;
}
```

- Held in an in-memory closure inside `volatileCardSession.ts`.
- Populated when Screen 2 (Card and Delivery modal) completes direct tokenization with the payment gateway public key.
- Read once by `submitCheckoutPaymentThunk` on Screen 3 (`"Pagar"`), then cleared when the transaction reaches a terminal status or the user leaves checkout.
- Intentionally cleared on full browser reload; if a reload occurs on Screen 3 *before* a `transactionId` is created, the route guard transitions the user back to Screen 2 (`'DETAILS'`) with `customer` and `delivery` fields preserved so they can re-tokenize their card.

---

### 4. `PaymentState` (`store/slices/paymentSlice.ts`) — *Persisted via `redux-persist` (`localStorage`)*

```ts
export type TransactionStatus =
  | 'IDLE'
  | 'CREATING_TRANSACTION'
  | 'PROCESSING_PAYMENT'
  | 'PENDING'
  | 'APPROVED'
  | 'DECLINED'
  | 'ERROR'
  | 'VOIDED';

export interface DeliverySummaryView {
  id: string;
  addressLine: string;
  city: string;
  department: string;
  postalCode: string;
  contactPhone: string;
  status: 'PENDING_SHIPMENT';
}

export interface PaymentState {
  idempotencyKey: string | null;
  transactionId: string | null;
  reference: string | null;
  status: TransactionStatus;
  productAmountInCents: number | null;
  baseFeeInCents: number | null;
  deliveryFeeInCents: number | null;
  totalInCents: number | null;
  cardBrand: 'VISA' | 'MASTERCARD' | null;
  cardLast4: string | null;
  gatewayStatusMessage: string | null;
  delivery: DeliverySummaryView | null;
  errorMessage: string | null;
  isPolling: boolean;
  pollAttempts: number;
}
```

---

### 5. `UiState` (`store/slices/uiSlice.ts`) — *Not persisted*

```ts
export interface UiState {
  isDetailsModalOpen: boolean;
  isSummaryBackdropOpen: boolean;
  globalBannerError: string | null;
}
```

---

## Validation Rules (Screen 2: Card and Delivery Modal)

| Field | Rule | Error Condition |
|-------|------|-----------------|
| `cardNumber` | Strip spaces; detect brand (`VISA`: `^4`, lengths 13/16/19; `MASTERCARD`: `^5[1-5]` or `2221-2720`, length 16); format in 4-digit groups; validate Luhn check digit | Unsupported brand, wrong digit length for brand, or failed Luhn checksum |
| `cardHolder` | Trimmed string, 3..100 alphabetic/space characters | Empty or fewer than 3 characters |
| `expiry` | Format `MM/AA`; `01 <= MM <= 12`; `20AA > currentYear` or (`20AA === currentYear && MM >= currentMonth`) | Malformed `MM/AA` or expired month/year |
| `cvc` | Numeric digits only, 3 digits for VISA/MasterCard (3-4 digits supported by validator) | Non-numeric or invalid length |
| `fullName` | Trimmed string, 2..150 characters | Empty or out of length bounds |
| `email` | Standard RFC 5322 / HTML5 email format, max 254 characters | Invalid email format |
| `phone` / `contactPhone` | Plausible Colombian phone (`^(\+?57)?3\d{9}$` or 10 digits) | Invalid phone format |
| `addressLine` | Trimmed string, 5..200 characters | Empty or out of length bounds |
| `city` | Trimmed string, 2..100 characters | Empty or out of length bounds |
| `department` | Trimmed string, 2..100 characters | Empty or out of length bounds |
| `postalCode` | Alphanumeric/numeric string, 4..20 characters | Empty or out of length bounds |

---

## 5-Screen State Machine & Route Guard Transitions

| Screen | Route | Active Step | Entry Guard Condition | Reload Behavior |
|--------|-------|-------------|-----------------------|-----------------|
| 1. Product | `/` | `PRODUCT` | Always accessible | Fetches `GET /api/v1/products` |
| 2. Card & Delivery Modal | `/checkout/details` | `DETAILS` | Requires `selectedProductId !== null` and `quantity >= 1`; otherwise redirects to `/` | Restores `selectedProductId`, `quantity`, `customer`, and `delivery` from `localStorage`; card inputs start empty |
| 3. Payment Summary Backdrop | `/checkout/summary` | `SUMMARY` | Requires valid `customer`, `delivery`, `cardMeta`, and either in-memory `cardToken` OR an active `transactionId` | If `transactionId` is null (reload before clicking `"Pagar"`), redirects to `/checkout/details` with customer/delivery fields preserved. If `transactionId` exists, reconciles via `GET /api/v1/transactions/:id` |
| 4. Final Status | `/checkout/status` | `STATUS` | Requires `transactionId !== null`; otherwise redirects to `/` | Reconciles `PENDING` transactions via `GET /api/v1/transactions/:id` or renders final `APPROVED`/`DECLINED`/`ERROR`/`PENDING` outcome |
| 5. Product with Updated Stock | `/` (on `"Volver a la tienda"`) | `PRODUCT` | Triggered from Screen 4 `"Volver a la tienda"` | Clears `checkout` draft, `payment` state, and `volatileCardSession`, then calls `GET /api/v1/products` |
