# Phase 0 Research: Mobile-First Single-Product Credit Card Checkout SPA (`002-mobile-checkout-spa`)

## 1. Frontend Build Tooling, UI Architecture & Styling

- **Decision**: Use React 18 + TypeScript 5 (`strict: true`) bundled with Vite, React Router v6 for step-synchronized routing and route guards, and CSS Modules with global CSS custom properties (design tokens in `src/styles/tokens.css`) for mobile-first styling from `375x667` CSS px (iPhone SE 2020) upward.
- **Rationale**:
  - CSS Modules + CSS custom properties provide zero-runtime overhead, deterministic class scoping, full control over `375x667` layout bounds (`max-width: 100%`, `overflow-x: hidden`, CSS Grid/Flexbox breakpoints at `768px` and `1024px`), `44x44px` minimum touch targets, and `@media (prefers-reduced-motion: reduce)` support.
  - React Router v6 enables declarative route guards (`/`, `/checkout/details`, `/checkout/summary`, `/checkout/status`) that synchronize with the Redux `checkout.currentStep` state.
- **Alternatives considered**:
  - *Heavy UI component libraries*: Increase bundle size and often require overrides to guarantee zero horizontal overflow at `375x667` CSS px.

## 2. Redux Toolkit State Architecture & Safe Persistence Boundary

- **Decision**: Organize state into four Redux Toolkit slices (`productsSlice`, `checkoutSlice`, `paymentSlice`, `uiSlice`) with `createAsyncThunk` for side effects and pure memoized selectors. Configure `redux-persist` using `localStorage` with an explicit whitelist covering ONLY safe non-sensitive slices/fields:
  - Persisted (`checkout` & `payment` safe fields): `currentStep`, `selectedProductId`, `quantity`, `customer` (`fullName`, `email`, `phone`), `delivery` (`addressLine`, `city`, `department`, `postalCode`, `contactPhone`), `fees`, `termsAccepted`, `cardMeta` (`cardBrand`, `cardLast4`, `installments`), `idempotencyKey`, `transactionId`, `reference`, `status`, `totalInCents`, `errorMessage`.
  - Volatile memory only (never in Redux store or `localStorage`): raw card number (PAN), CVC, expiration date, cardholder name (held in local component state inside the modal and cleared immediately on unmount/tokenization), and the provider `cardToken` (held in an in-memory singleton module `volatileCardSession.ts`).
- **Rationale**:
  - Satisfies Constitutional Principle V and XI: full card numbers, CVCs, and raw payment tokens never enter Redux persisted state, `localStorage`, or logs, yet a browser reload restores the active step, customer/delivery form inputs, and any in-flight `transactionId`.
- **Alternatives considered**:
  - *Storing `cardToken` in `sessionStorage` or `localStorage`*: Forbidden by Principle V ("never output tokens or card details" / "keep the resulting `cardToken` only in volatile memory").

## 3. Direct Card Tokenization & Brand/Luhn Validation

- **Decision**:
  - Implement pure validation utilities in `frontend/src/features/checkout/validation/cardValidation.ts`:
    - Brand detection from IIN prefixes while typing: VISA (`^4`), MasterCard (`^(5[1-5]|2(2[2-9][1-9]|2[3-9]\d|[3-6]\d{2}|7[01]\d|720))`).
    - Automatic 4-digit group formatting (`#### #### #### ####`).
    - Luhn checksum validation on stripped digits (16 digits for standard VISA/MasterCard; 13/16/19 supported for VISA).
    - Expiration validation (`MM/AA` parsed against current month/year via injected clock helper).
    - CVC validation (`3` digits for VISA/MasterCard).
  - Tokenize directly from the browser against the payment gateway public endpoint (`POST ${VITE_GATEWAY_PUBLIC_KEY_URL}/tokens/cards` with `Bearer ${VITE_GATEWAY_PUBLIC_KEY}`), storing the returned `token` in `volatileCardSession` and dispatching only `{ cardBrand, cardLast4, installments }` to Redux.
  - Provide a configurable Sandbox/local mock tokenization mode when running against local Docker Compose or MSW tests so developers and CI can exercise the entire flow without external network dependency.
- **Rationale**:
  - Guarantees PCI-like isolation where the backend never sees raw card digits or CVC.
- **Alternatives considered**:
  - *Proxying card digits through the backend*: Explicitly prohibited by Constitutional Principle V.

## 4. Reload Resilience &Bounded Polling Strategy

- **Decision**:
  - On app bootstrap after `redux-persist` rehydration (`reconcileCheckoutSessionThunk`):
    - If `payment.transactionId` exists and `payment.status === 'PENDING'`, immediately call `GET /api/v1/transactions/:id` to synchronize state and resume bounded polling (`pollTransactionStatusThunk`, up to 8 attempts every 1.5s) until terminal (`APPROVED`, `DECLINED`, `ERROR`, `VOIDED`) or polling window expiry.
    - If `checkout.currentStep === 'SUMMARY'` (Step 3) and `payment.transactionId` is null, check `volatileCardSession.getToken()`. Because a full page reload clears volatile RAM, the guard automatically transitions `currentStep` back to `'DETAILS'` (Step 2) with all customer and delivery fields pre-populated and prompts the user to re-enter their card details.
    - If persisted state is corrupted or references a non-existent product, reset cleanly to `'PRODUCT'` (Step 1).
- **Rationale**:
  - Prevents duplicate charges on reload, handles lost volatile tokens gracefully without crashing, and satisfies `SC-003` and `SC-004`.
- **Alternatives considered**:
  - *Allowing Step 3 to stay open after reload without a `cardToken`*: Would fail when the user clicks `"Pagar"`.

## 5. Testing Strategy (Jest + React Testing Library + MSW)

- **Decision**: Configure Jest with `jest-environment-jsdom`, `@testing-library/react`, `@testing-library/user-event`, and `msw` (Mock Service Worker) with `coverageThreshold` set to `80%` across lines, branches, functions, and statements.
- **Rationale**:
  - Enables realistic integration tests of all 5 screens, modal focus trapping and `Escape` dismissal, backdrop transitions, Luhn/brand validation edge cases, Redux slices/selectors/thunks, and reload rehydration without mocking internal Redux or fetch calls.
- **Alternatives considered**:
  - *Component shallow rendering*: Does not test real DOM accessibility (`aria-modal`, `aria-live`) or network interactions.
