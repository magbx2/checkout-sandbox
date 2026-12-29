# Phase 1 Interface & UI Contracts: Mobile-First Single-Product Credit Card Checkout SPA (`002-mobile-checkout-spa`)

## 1. Backend REST API Contract Consumption (`VITE_API_BASE_URL`)

The frontend typed HTTP client (`frontend/src/services/apiClient.ts`) consumes the OpenAPI 3.1 contract defined in `specs/001-checkout-payment-backend/contracts/openapi.yaml`:

| Operation | Method & Path | Request Headers / Body | Response / Error Contract |
|-----------|---------------|------------------------|---------------------------|
| List catalog | `GET /api/v1/products` | Automatic retry up to 2 times on transient network error (read-only) | `200 { data: Product[] }` |
| Get product | `GET /api/v1/products/:id` | Read-only | `200 Product` or `404 ProblemDetails` |
| Get fee config & terms | `GET /api/v1/config/fees` | Read-only | `200 FeeConfiguration` (`baseFeeInCents`, `deliveryFeeInCents`, `currency`, `acceptanceToken`, `acceptancePermalink`) |
| Create pending transaction | `POST /api/v1/transactions` | Header `Idempotency-Key: <uuid>`; Body `CreateTransactionRequest`; **NO automatic retry on timeout unless reusing identical `Idempotency-Key`** | `201 TransactionDetail` + `Location` header; `400`/`404`/`409`/`422` `ProblemDetails` |
| Execute payment | `POST /api/v1/transactions/:id/payments` | Header `Idempotency-Key: <uuid>`; Body `{ cardToken, acceptanceToken, installments, cardBrand, cardLast4 }` | `200 TransactionDetail`; `400`/`404`/`409`/`502`/`503` `ProblemDetails` |
| Poll / Reconcile transaction | `GET /api/v1/transactions/:id` | Bounded polling (`maxAttempts = 8`, `intervalMs = 1500`) while `status === 'PENDING'` | `200 TransactionDetail` (`status`, `reference`, `totalInCents`, `cardBrand`, `cardLast4`, `delivery`) |

---

## 2. Payment Gateway Direct Card Tokenization Contract (`VITE_GATEWAY_PUBLIC_URL` + `VITE_GATEWAY_PUBLIC_KEY`)

Card details are tokenized directly from the browser against the payment gateway's public endpoint and NEVER sent to `/api/v1`:

- **Endpoint**: `POST ${VITE_GATEWAY_PUBLIC_URL}/tokens/cards`
- **Headers**:
  - `Authorization: Bearer ${VITE_GATEWAY_PUBLIC_KEY}`
  - `Content-Type: application/json`
- **Request Body** (assembled strictly inside the tokenization call and discarded from memory immediately after):
  ```json
  {
    "number": "4242424242424242",
    "cvc": "123",
    "exp_month": "12",
    "exp_year": "28",
    "card_holder": "JUAN PEREZ"
  }
  ```
- **Success Response (`201`)**:
  ```json
  {
    "status": "CREATED",
    "data": {
      "id": "tok_test_12345_abcdef",
      "brand": "VISA",
      "last_four": "4242"
    }
  }
  ```
- **Post-Tokenization Boundary**:
  - `data.id` (`cardToken`) is stored exclusively in `volatileCardSession` (in-memory closure).
  - `{ cardBrand: 'VISA', cardLast4: '4242', installments }` is stored in `checkoutSlice`.

---

## 3. UI & Accessibility Screen Contracts

| Screen | Route | Required Spanish UI Copy & Accessibility Contract |
|--------|-------|---------------------------------------------------|
| Screen 1: Product | `/` | Product cards with WebP image (`width`, `height`, `loading="lazy"`), formatted COP price, available stock badge, quantity selector (`1..stock`), and CTA button `"Pagar con tarjeta de crédito"` (or disabled `"Agotado"` when `stock === 0`). Includes skeleton loader and retryable error state. |
| Screen 2: Card & Delivery Modal | `/checkout/details` | Modal dialog with `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, and `Escape` close handler. Card inputs format digits in groups, display live VISA/MasterCard logo, validate Luhn/length/expiry/CVC, and announce field errors via `aria-live="polite"`. |
| Screen 3: Payment Summary Backdrop | `/checkout/summary` | Material Design backdrop sheet showing product subtotal, base fee, delivery fee, total in COP, masked card (`VISA •••• 4242`), shipping address, terms acceptance checkbox with external link (`acceptancePermalink`), back/edit button, and `"Pagar"` button with disabled loading state. |
| Screen 4: Final Status | `/checkout/status` | Distinct status badge/card for `APPROVED`, `DECLINED`, `ERROR`, and `PENDING`, displaying transaction `reference`, formatted total, gateway message, `"Reintentar pago"` (on `DECLINED`/`ERROR`, returning to Screen 2 with customer/delivery fields preserved and a fresh `Idempotency-Key`), and `"Volver a la tienda"`. |
| Screen 5: Product with Updated Stock | `/` | Triggered on `"Volver a la tienda"`; clears checkout draft and volatile token, and re-fetches `GET /api/v1/products` so the UI displays authoritative server stock. |
