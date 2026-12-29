# Quickstart & Validation Guide: Mobile-First Single-Product Credit Card Checkout SPA (`002-mobile-checkout-spa`)

## Prerequisites

- Node.js 20 LTS and npm 10+
- Backend API running at `VITE_API_BASE_URL` (default `http://localhost:3000/api/v1`) via `docker compose up --build`

## 1. Local Development & Build Verification

```bash
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run test:cov
npm --prefix frontend run build
```

Verify that Jest + React Testing Library + MSW suites pass with `>= 80%` coverage across lines, branches, functions, and statements.

## 2. End-to-End 5-Screen Validation Scenarios

See [contracts/ui-and-api-contracts.md](./contracts/ui-and-api-contracts.md) and [data-model.md](./data-model.md) for route guards, state slices, and validation rules.

### Scenario A: Mobile-First 5-Screen Approved Checkout (`SC-001`, `SC-005`)

1. Open `http://localhost:5173` in Chrome DevTools responsive mode set to `375x667` CSS px (iPhone SE 2020).
2. **Screen 1 (Product)**: Confirm zero horizontal scrollbar, WebP images with explicit dimensions, `"Agotado"` disabled button on the zero-stock product, and click `"Pagar con tarjeta de crédito"` on an available product.
3. **Screen 2 (Card & Delivery Modal)**: Confirm focus is trapped inside the modal. Type a Sandbox VISA or MasterCard number and confirm automatic 4-digit grouping, live brand logo display, Luhn validation, and `aria-live` error messages on invalid fields. Complete valid customer and delivery details and continue.
4. **Screen 3 (Summary Backdrop)**: Confirm product subtotal, base fee (`3.000 COP`), delivery fee (`8.000 COP`), total, masked card (`VISA •••• 4242`), and terms link. Accept terms and click `"Pagar"`.
5. **Screen 4 (Final Status)**: Confirm `APPROVED` status badge, transaction reference, and total amount. Click `"Volver a la tienda"`.
6. **Screen 5 (Product Updated)**: Confirm `GET /api/v1/products` is re-fetched and the product card displays the updated server stock.

### Scenario B: Declined Card & `"Reintentar pago"` (`SC-002`)

1. Complete Steps 1-3 using the Sandbox declined test card.
2. On Screen 4, confirm `DECLINED` status and unchanged product stock.
3. Click `"Reintentar pago"` and confirm the app returns to Screen 2 with customer and delivery fields pre-filled, generates a fresh `Idempotency-Key`, and allows re-tokenizing a valid card.

### Scenario C: Reload Resilience & Zero Sensitive Data Persistence (`SC-003`, `SC-004`)

1. Open `Application -> Local Storage` in DevTools during Steps 2, 3, and 4. Confirm full card numbers, CVCs, and `cardToken` values never appear in `localStorage` or console logs.
2. Reload the browser during a `PENDING` transaction and confirm the app queries `GET /api/v1/transactions/:id` and resumes without creating a duplicate charge.
