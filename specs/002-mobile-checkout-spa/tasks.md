---
description: "Task list for Mobile-First Single-Product Credit Card Checkout SPA (002-mobile-checkout-spa)"
---

# Tasks: Mobile-First Single-Product Credit Card Checkout SPA

**Input**: Design documents from `/specs/002-mobile-checkout-spa/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/ui-and-api-contracts.md`, `quickstart.md`

**Tests**: Included as explicitly required by `SC-006` and Constitutional Principle IV (Jest + React Testing Library + MSW with `coverageThreshold >= 80%` across lines, branches, functions, and statements).

**Organization**: Tasks are grouped by user story (`US1` to `US4`) to enable independent implementation and testing of each increment.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`[US1]`, `[US2]`, `[US3]`, `[US4]`)
- Exact file paths and verbatim `data-model.md` constraints and Spanish UI labels are included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the `frontend/` React 18 + Vite + strict TypeScript package, mobile-first CSS tokens (`375x667` base), optimized WebP product images, and Jest + RTL + MSW test harness.

- [x] T001 Initialize `frontend/` React 18 + TypeScript 5 (`strict: true`, `noImplicitAny: true`) + Vite project configuration in `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, and `frontend/index.html`
- [x] T002 [P] Configure ESLint and Prettier rules for `frontend/` in `frontend/.eslintrc.cjs`
- [x] T003 [P] Configure Jest (`jest-environment-jsdom`), React Testing Library, and MSW test setup with enforced `coverageThreshold` (`lines: 80`, `branches: 80`, `functions: 80`, `statements: 80`) in `frontend/jest.config.ts`, `frontend/test/setupTests.ts`, `frontend/test/msw/handlers.ts`, and `frontend/test/msw/server.ts`
- [x] T004 [P] Create mobile-first design tokens (`375x667` CSS px base viewport, zero horizontal overflow `overflow-x: hidden`, `>= 44x44px` touch target variables, focus ring tokens, and `@media (prefers-reduced-motion: reduce)` rules) in `frontend/src/styles/tokens.css` and `frontend/src/styles/global.css`
- [x] T005 [P] Add optimized WebP sample product images and multi-stage Nginx/static Dockerfile in `frontend/public/images/products/` and `frontend/Dockerfile`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Environment config, integer COP currency formatter, client `Idempotency-Key` generator, typed `/api/v1` HTTP client with RFC 7807 Problem Details parsing, volatile in-memory card token session (`volatileCardSession.ts`), and Redux Toolkit store with safe `redux-persist` whitelist.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [x] T006 [P] Implement typed frontend environment configuration (`VITE_API_BASE_URL`, `VITE_GATEWAY_PUBLIC_URL`, `VITE_GATEWAY_PUBLIC_KEY`) in `frontend/src/config/env.ts`
- [x] T007 [P] Implement integer COP centavos formatter (`formatCopFromCents(cents: number): string`) and UUID v4 `Idempotency-Key` generator in `frontend/src/utils/currency.ts` and `frontend/src/utils/idempotency.ts`
- [x] T008 [P] Implement `volatileCardSession` in-memory closure holding `VolatileCardTokenPayload` (`cardToken: string`, `cardBrand: 'VISA' | 'MASTERCARD'`, `cardLast4: string`, `installments: number`) without ever touching Redux or `localStorage` in `frontend/src/services/volatileCardSession.ts`
- [x] T009 Implement typed `/api/v1` HTTP client (`listProducts`, `getProductById`, `getFeeConfig`, `createTransaction`, `payTransaction`, `getTransactionById`) with RFC 7807 Problem Details parser, request timeouts, and read-only GET retries in `frontend/src/services/apiClient.ts`
- [x] T010 Implement direct payment gateway card tokenizer (`POST ${VITE_GATEWAY_PUBLIC_URL}/tokens/cards` with `Bearer ${VITE_GATEWAY_PUBLIC_KEY}` returning `{ cardToken, cardBrand, cardLast4 }`) in `frontend/src/services/gatewayTokenizer.ts`
- [x] T011 Implement Redux Toolkit slices (`productsSlice.ts`, `checkoutSlice.ts`, `paymentSlice.ts`, `uiSlice.ts`), pure selectors, and `redux-persist` store whitelisting only safe non-sensitive fields (`currentStep`, `selectedProductId`, `quantity`, `customer`, `delivery`, `cardMeta`, `fees`, `termsAccepted`, `idempotencyKey`, `transactionId`, `reference`, `status`, `totalInCents`, `errorMessage`) in `frontend/src/store/slices/productsSlice.ts`, `frontend/src/store/slices/checkoutSlice.ts`, `frontend/src/store/slices/paymentSlice.ts`, `frontend/src/store/slices/uiSlice.ts`, `frontend/src/store/store.ts`, and `frontend/src/store/hooks.ts`
- [x] T012 [P] Write unit tests for `productsSlice`, `checkoutSlice`, `paymentSlice`, `uiSlice`, pure selectors, `currency.ts`, and `volatileCardSession.ts` in `frontend/test/store/slices-and-selectors.spec.ts`

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Complete 5-Screen Credit Card Checkout with Live Stock Refresh (Priority: P1) 🎯 MVP

**Goal**: Deliver the end-to-end 5-screen checkout flow: Screen 1 (Product catalog with `"Pagar con tarjeta de crédito"`), Screen 2 (Card and Delivery modal with direct card tokenization), Screen 3 (Material Design Payment Summary backdrop with terms acceptance and `"Pagar"` button), Screen 4 (Final Status with `"Volver a la tienda"`), and Screen 5 (Product catalog re-fetching authoritative stock from `GET /api/v1/products`).

**Independent Test**: Render `App` with MSW handlers, select an in-stock product, complete the Card and Delivery modal, confirm the Payment Summary backdrop, verify the `APPROVED` Final Status screen, click `"Volver a la tienda"`, and verify `GET /api/v1/products` is re-fetched and displays updated stock.

### Tests for User Story 1 ⚠️

- [x] T013 [P] [US1] Write async thunk tests for `fetchProductsThunk`, `fetchFeeConfigThunk`, `tokenizeCardThunk`, `submitCheckoutPaymentThunk`, and bounded `pollTransactionStatusThunk` (covering happy path and Problem Details error responses) in `frontend/test/store/checkout-thunks.spec.ts`
- [x] T014 [P] [US1] Write end-to-end RTL + MSW integration test covering the 5-screen approved checkout flow and live stock refresh on `"Volver a la tienda"` in `frontend/test/screens/checkout-happy-path.spec.tsx`

### Implementation for User Story 1

- [x] T015 [P] [US1] Implement Screen 1 `ProductCard` and `ProductCatalogScreen` displaying WebP product image, name, description, formatted COP price, available stock, quantity selector bounded `1..stock`, and `"Pagar con tarjeta de crédito"` button in `frontend/src/features/products/ProductCard.tsx`, `frontend/src/features/products/ProductCatalogScreen.tsx`, and `frontend/src/features/products/ProductCatalog.module.css`
- [x] T016 [P] [US1] Implement Screen 2 `CardAndDeliveryModal` (`role="dialog"`, `aria-modal="true"`, focus trap, `Escape` key handler) capturing card inputs in local component state, customer/delivery inputs, and invoking `gatewayTokenizer` + `volatileCardSession.set(...)` on continue in `frontend/src/features/checkout/CardAndDeliveryModal.tsx` and `frontend/src/features/checkout/CardAndDeliveryModal.module.css`
- [x] T017 [P] [US1] Implement Screen 3 `PaymentSummaryBackdrop` (Material Design backdrop sheet) displaying product subtotal, base fee, delivery fee, total in COP, masked card (`cardBrand` and `cardLast4`), delivery address, mandatory terms acceptance checkbox linking to `acceptancePermalink`, back/edit button, and `"Pagar"` button with disabled loading state in `frontend/src/features/summary/PaymentSummaryBackdrop.tsx` and `frontend/src/features/summary/PaymentSummaryBackdrop.module.css`
- [x] T018 [P] [US1] Implement Screen 4 `FinalStatusScreen` displaying visually distinct `APPROVED`, `DECLINED`, `ERROR`, and `PENDING` status views, transaction `reference`, total amount, status message, and `"Volver a la tienda"` (which clears checkout draft + `volatileCardSession` and triggers Screen 5 `GET /api/v1/products` refresh) in `frontend/src/features/status/FinalStatusScreen.tsx` and `frontend/src/features/status/FinalStatusScreen.module.css`
- [x] T019 [US1] Wire all 5 checkout screens and step routes (`/`, `/checkout/details`, `/checkout/summary`, `/checkout/status`) in `frontend/src/App.tsx` and `frontend/src/main.tsx`

**Checkpoint**: User Story 1 (5-screen approved checkout flow + live stock refresh) is complete and independently testable.

---

## Phase 4: User Story 2 - Real-Time Card & Delivery Validation and Declined Payment Recovery (Priority: P1)

**Goal**: Enforce real-time VISA/MasterCard brand detection with brand logo display, 4-digit card number grouping, Luhn checksum validation, `MM/AA` expiry validation, 3–4 digit CVC validation, customer/delivery format and length validation with `aria-live` error announcements, and `"Reintentar pago"` on Screen 4 (returning to Screen 2 with customer/delivery fields pre-filled and a fresh `Idempotency-Key`).

**Independent Test**: Test `cardValidation.ts` and `deliveryValidation.ts` across Luhn, brand prefix/length, expiry, CVC, email, and Colombian phone edge cases, verify blocked modal progression with `aria-live` errors, and test a declined card flow followed by `"Reintentar pago"`.

### Tests for User Story 2 ⚠️

- [x] T020 [P] [US2] Write unit tests for `cardValidation.ts` (VISA `^4` lengths 13/16/19, MasterCard `^5[1-5]` and `2221-2720` length 16, 4-digit group formatting, Luhn checksum pass/fail, `MM/AA` expired/valid dates, 3–4 digit CVC, `cardHolder` 3..100 chars) and `deliveryValidation.ts` (`fullName` 2..150 chars, RFC 5322 `email` <= 254 chars, Colombian `phone` `^(\+?57)?3\d{9}$`, `addressLine` 5..200 chars, `city` 2..100 chars, `department` 2..100 chars, `postalCode` 4..20 chars) in `frontend/test/validation/card-and-delivery-validation.spec.ts`
- [x] T021 [P] [US2] Write RTL + MSW integration tests for modal validation error blocking (`aria-live`), declined payment status rendering, and `"Reintentar pago"` returning to Screen 2 with pre-filled customer/delivery data and a new `Idempotency-Key` in `frontend/test/screens/declined-and-retry.spec.tsx`

### Implementation for User Story 2

- [x] T022 [P] [US2] Implement pure credit card validation, 4-digit formatter, Luhn algorithm, and VISA/MasterCard detector in `frontend/src/features/checkout/validation/cardValidation.ts` and brand SVG component in `frontend/src/features/checkout/CardBrandLogo.tsx`
- [x] T023 [P] [US2] Implement customer and delivery field validation (`fullName` 2..150 chars, `email` <= 254 chars, Colombian `phone`/`contactPhone` `^(\+?57)?3\d{9}$`, `addressLine` 5..200 chars, `city` 2..100 chars, `department` 2..100 chars, `postalCode` 4..20 chars) in `frontend/src/features/checkout/validation/deliveryValidation.ts`
- [x] T024 [US2] Integrate live brand logo, 4-digit formatting, per-field `aria-live="polite"` error messages, and submit blocking into `frontend/src/features/checkout/CardAndDeliveryModal.tsx`
- [x] T025 [US2] Implement `"Reintentar pago"` handler in `frontend/src/features/status/FinalStatusScreen.tsx` and `frontend/src/store/slices/paymentSlice.ts` that resets transaction state, generates a fresh `Idempotency-Key`, preserves `customer` and `delivery` form values, and navigates to `/checkout/details` (Screen 2)

**Checkpoint**: Real-time card/delivery validation and declined payment retry flow are complete and independently verified.

---

## Phase 5: User Story 3 - Page Reload Resilience and Route Guard Protection (Priority: P2)

**Goal**: Restore non-sensitive progress after browser reload at any step, reconcile `PENDING` transactions via `GET /api/v1/transactions/:id` without duplicate charges, return safely to Screen 2 if reloaded on Screen 3 before transaction creation (when volatile `cardToken` is cleared), and enforce route guards against step-jumping or corrupted storage.

**Independent Test**: Simulate browser reloads and rehydration at Steps 2, 3, and 4, verify zero PAN/CVC/`cardToken` bytes exist in `localStorage`, verify `GET /api/v1/transactions/:id` reconciliation for `PENDING` transactions, and verify route guard redirects when navigating directly to `/checkout/summary` or `/checkout/status` without prerequisite state.

### Tests for User Story 3 ⚠️

- [x] T026 [P] [US3] Write RTL + MSW tests for `redux-persist` rehydration, zero sensitive data in `localStorage`, reload reconciliation of `PENDING` transactions, reload on `/checkout/summary` without `transactionId` redirecting to `/checkout/details`, and route guard protection in `frontend/test/screens/reload-and-route-guards.spec.tsx`

### Implementation for User Story 3

- [x] T027 [US3] Implement `reconcileCheckoutSessionThunk` in `frontend/src/store/slices/paymentSlice.ts` to query `GET /api/v1/transactions/:id` on startup when `transactionId` exists and resume bounded polling if still `PENDING`
- [x] T028 [US3] Implement `CheckoutRouteGuard` enforcing step entry prerequisites (`DETAILS` requires `selectedProductId`; `SUMMARY` requires `customer`, `delivery`, `cardMeta`, and either in-memory `cardToken` or `transactionId`, redirecting to `/checkout/details` if reloaded before submitting payment; `STATUS` requires `transactionId`, resetting safely to `/` on corrupted state) in `frontend/src/routes/CheckoutRouteGuard.tsx`

**Checkpoint**: Reload resilience, `PENDING` transaction reconciliation, and route guards are complete and independently verified.

---

## Phase 6: User Story 4 - Mobile-First Responsive Catalog, Loading States, and Accessibility (Priority: P2)

**Goal**: Deliver skeleton loading placeholders, empty catalog state, retryable network error state, disabled `"Agotado"` button for `stock = 0` products, explicit WebP image dimensions/`aspect-ratio` with `loading="lazy"`, keyboard focus management, and `375x667` CSS px responsive layout compliance.

**Independent Test**: Render `ProductCatalogScreen` in loading, empty, error, and `stock = 0` states, verify retry button re-fetches products, verify `"Agotado"` button is disabled, and verify modal keyboard focus trapping and `Escape` dismissal.

### Tests for User Story 4 ⚠️

- [x] T029 [P] [US4] Write RTL + MSW tests for catalog loading skeletons, empty state, error state with retry, `"Agotado"` disabled state on `stock = 0` products, and modal keyboard accessibility (`Tab` focus trap and `Escape` dismissal) in `frontend/test/screens/catalog-states-and-a11y.spec.tsx`

### Implementation for User Story 4

- [x] T030 [P] [US4] Implement `ProductSkeleton`, empty catalog state, and retryable error banner in `frontend/src/features/products/ProductSkeleton.tsx` and `frontend/src/features/products/ProductCatalogScreen.tsx`
- [x] T031 [P] [US4] Enforce disabled `"Agotado"` button state when `product.stock === 0` and WebP image attributes (`width`, `height`, `aspect-ratio`, `srcSet`, `loading="lazy"`) in `frontend/src/features/products/ProductCard.tsx`
- [x] T032 [US4] Implement reusable keyboard focus-trap hook (`useFocusTrap`) and visible focus ring styles for `CardAndDeliveryModal` and `PaymentSummaryBackdrop` in `frontend/src/features/checkout/useFocusTrap.ts`

**Checkpoint**: All 4 user stories and all 5 screens are complete and independently verified.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final coverage gate verification (`>= 80%`), production bundle build check, and updating the root `README.md` with frontend architecture, Sandbox test cards, and coverage summary table.

- [x] T033 Run full frontend lint, strict TypeScript typecheck, Jest coverage suite (`>= 80%` lines, branches, functions, statements), and Vite production build in `frontend/package.json`
- [x] T034 Document frontend 5-screen flow diagram, Redux state persistence boundary, Sandbox test cards, and frontend Jest coverage table in `/README.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — starts immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 — blocks all user stories.
- **Phase 3 (`US1` - 5-Screen Checkout Flow & Stock Refresh, P1 MVP)**: Depends on Phase 2.
- **Phase 4 (`US2` - Real-Time Card/Delivery Validation & Declined Retry, P1)**: Depends on Phase 2 and integrates with Screen 2 and Screen 4 from Phase 3.
- **Phase 5 (`US3` - Reload Resilience & Route Guards, P2)**: Depends on Phase 3 (`App.tsx` routes and Redux persistence).
- **Phase 6 (`US4` - Responsive Catalog States, `"Agotado"`, & Accessibility, P2)**: Depends on Phase 2 and enhances Screen 1 and Screen 2 components. Can run in parallel with Phase 5.
- **Phase 7 (Polish)**: Depends on Phases 3–6.

### Parallel Opportunities

- Within Phase 1: `T002`, `T003`, `T004`, `T005` can run in parallel.
- Within Phase 2: `T006`, `T007`, `T008` can run in parallel.
- Within Phase 3 (`US1`): `T013`, `T014` (tests) and `T015`, `T016`, `T017`, `T018` (Screens 1, 2, 3, and 4) touch separate feature directories and can run in parallel.
- Within Phase 4 (`US2`): `T020`, `T021` (tests) and `T022`, `T023` (`cardValidation.ts` and `deliveryValidation.ts`) can run in parallel.
- Within Phase 6 (`US4`): `T029`, `T030`, `T031` can run in parallel.

---

## Parallel Example: User Story 1 (MVP)

```bash
# Build all four screen components in parallel:
Task T015: "Implement Screen 1 ProductCard and ProductCatalogScreen in frontend/src/features/products/..."
Task T016: "Implement Screen 2 CardAndDeliveryModal in frontend/src/features/checkout/..."
Task T017: "Implement Screen 3 PaymentSummaryBackdrop in frontend/src/features/summary/..."
Task T018: "Implement Screen 4 FinalStatusScreen in frontend/src/features/status/..."
```

---

## Implementation Strategy

### MVP First (`US1` + `US2`)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational Redux store, `volatileCardSession`, `/api/v1` client, gateway tokenizer).
2. Complete Phase 3 (`US1`: 5-screen checkout flow + server stock refresh).
3. Complete Phase 4 (`US2`: Luhn/brand validation, `aria-live` field errors, and `"Reintentar pago"`).
4. Complete Phase 5 (`US3`: page reload resilience and route guards), Phase 6 (`US4`: catalog skeletons/empty/error/`"Agotado"` and focus trap), and Phase 7 (coverage verification and README update).
