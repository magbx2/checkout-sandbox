# Feature Specification: Mobile-First Single-Product Credit Card Checkout SPA

**Feature Branch**: `002-mobile-checkout-spa`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Frontend SPA en React (TypeScript) para el checkout de un producto pagado con tarjeta de crédito, orientado a móvil (mobile first) y alimentado por la API REST del backend del proyecto. Usa Redux Toolkit (arquitectura Flux) y sigue la constitución del proyecto."

## Clarifications

### Session 2026-12-10

- Q: When a payment finishes as `DECLINED` or `ERROR` on Screen 4 and the shopper clicks `"Reintentar pago"`, how should the frontend and backend coordinate the retry attempt? (FR-012) → A: Return to Step 2 with customer/delivery fields pre-filled, re-tokenize the card, and create a new `PENDING` transaction with a new `Idempotency-Key`.
- Q: When two concurrent buyers purchase the last unit in stock and the second payment is approved after stock reaches zero, which terminal status should the backend record on that second transaction? (FR-015) → A: Record status as `ERROR` with a stock-exhausted status message (and attempt best-effort gateway void if applicable).
- Q: When `POST /api/v1/transactions` receives an email address that already belongs to an existing `Customer` record, how should the backend handle `fullName` and `phone` if they differ from the stored values? (FR-008) → A: Reuse the existing `Customer` ID and update `full_name` and `phone` to the latest submitted values.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Complete 5-Screen Credit Card Checkout with Live Stock Refresh (Priority: P1)

A mobile or desktop shopper browses available products, selects a product and quantity, enters credit card and shipping details in an accessible modal, reviews the itemized cost breakdown in a summary backdrop, accepts the payment terms, and submits payment. After seeing the final payment confirmation, the shopper returns to the store catalog and sees the product stock refreshed directly from the server.

**Why this priority**: Guiding the customer from product selection through credit card payment to verified stock update is the primary end-to-end value of the checkout application.

**Independent Test**: Can be fully tested by selecting an in-stock product, completing the card and shipping modal with a valid test card, confirming the summary backdrop, verifying the approved final status screen, and returning to the product screen to confirm updated server stock.

**Acceptance Scenarios**:

1. **Given** a product with available stock greater than `0`, **When** the shopper selects a valid quantity up to the available stock and presses `"Pagar con tarjeta de crédito"`, **Then** the application opens an accessible modal dialog for credit card and delivery details and moves to step 2.
2. **Given** the shopper enters a valid VISA or MasterCard number (passing Luhn and brand-length checks), cardholder name, non-expired `MM/AA` date, valid CVC, and complete customer and delivery fields, **When** the shopper advances to the summary step, **Then** the application tokenizes the card directly with the payment provider using its public key, stores only the token in volatile memory and only the card brand and last 4 digits in state, and opens the summary backdrop (step 3).
3. **Given** the summary backdrop displays the product amount, base fee, delivery fee, total in formatted COP, masked card, shipping address, and terms link, **When** the shopper accepts the terms and presses `"Pagar"`, **Then** the button enters a loading state preventing duplicate clicks, creates the `PENDING` transaction with a client-generated `Idempotency-Key`, requests payment execution with the card token, polls transaction status if initially `PENDING`, and transitions to the Final Status screen (step 4).
4. **Given** the Final Status screen displays an approved transaction outcome with reference and total amount, **When** the shopper presses `"Volver a la tienda"`, **Then** the application clears temporary checkout data, navigates to the product view (step 5), and fetches fresh product stock from the backend.

---

### User Story 2 - Real-Time Card & Delivery Validation and Declined Payment Recovery (Priority: P1)

As the shopper fills out the credit card and delivery modal, the interface formats card numbers in groups, detects VISA and MasterCard brands with their logo, and validates every field before allowing progression. If the payment provider declines the card or reports an error, the shopper sees a clear visual status and can retry payment without losing non-sensitive progress or altering product stock.

**Why this priority**: Preventing invalid payment submissions at the form level and allowing graceful recovery from declined cards directly protects conversion and user trust.

**Independent Test**: Can be tested by entering invalid card numbers (failing Luhn), expired dates, invalid CVCs, and incomplete shipping fields to verify inline errors and blocked progression, and then submitting a declined Sandbox test card to verify the declined status screen and `"Reintentar pago"` action.

**Acceptance Scenarios**:

1. **Given** the shopper is typing a card number in the modal, **When** the digits match VISA or MasterCard prefixes, **Then** the field automatically formats the digits in groups and displays the corresponding brand logo.
2. **Given** the modal contains an invalid Luhn check, wrong digit length for the detected brand, expired `MM/AA` date, invalid 3- or 4-digit CVC, missing cardholder name, or invalid customer/delivery fields, **When** the shopper interacts with the fields or attempts to continue, **Then** clear field-level error messages are announced via `aria-live` and progression to the summary backdrop is blocked.
3. **Given** a payment attempt results in `DECLINED` or `ERROR`, **When** the Final Status screen renders, **Then** the application visually distinguishes the failure state, shows the transaction reference and provider reason, leaves stock unchanged, and provides `"Reintentar pago"` and `"Volver a la tienda"` actions.

---

### User Story 3 - Page Reload Resilience and Route Guard Protection (Priority: P2)

A shopper accidentally refreshes the browser tab or navigates directly to a deep checkout URL at any point in the flow. The application restores non-sensitive progress from browser storage, reconciles any in-flight `PENDING` transaction with the backend without double-charging, and redirects safely if saved state is incomplete or inconsistent.

**Why this priority**: Mobile users frequently experience tab reloads or accidental back/refresh actions during checkout; resilience prevents lost orders and duplicate charges.

**Independent Test**: Can be tested by reloading the page at each step of the flow, verifying that step 2 restores customer/delivery fields without ever storing card numbers or CVC, verifying that reloading with a `PENDING` transaction queries transaction status and resumes to final status, and verifying that navigating directly to a guarded route without required state redirects to a safe valid step.

**Acceptance Scenarios**:

1. **Given** the shopper has filled in customer and delivery information and reloads the browser, **When** the application rehydrates state from local storage, **Then** the selected product, quantity, and customer/delivery fields are restored while card number, CVC, and card token are never present in local storage or persisted state.
2. **Given** a transaction was created and remained `PENDING` when the browser reloaded, **When** the application starts up, **Then** it queries the transaction status from the backend by transaction ID, continues bounded polling if still `PENDING` or displays the final status if resolved, and never initiates a duplicate payment charge.
3. **Given** a user attempts to open a step route directly with missing prerequisite state or corrupted storage data, **When** the route guard evaluates the state, **Then** the application resets or redirects safely to the appropriate prior step or product catalog screen.

---

### User Story 4 - Mobile-First Responsive Catalog, Loading States, and Accessibility (Priority: P2)

A shopper on a compact mobile screen (`375x667` CSS px) or desktop browser explores the product catalog with smooth loading skeletons, zero layout shift as product images load, full keyboard and screen-reader accessibility, and clear out-of-stock indicators.

**Why this priority**: Ensures the store is usable across mobile, tablet, and desktop viewports and meets accessibility and visual stability standards.

**Independent Test**: Can be tested by rendering the catalog at `375x667` CSS px and desktop viewports, verifying zero horizontal scroll, checking `"Agotado"` disabled states for zero-stock products, testing keyboard focus trapping and `Escape` dismissal in the modal, and simulating loading, empty, and network-error states.

**Acceptance Scenarios**:

1. **Given** the product catalog is loading, empty, or fails to load, **When** the Product screen renders, **Then** the user sees loading skeletons while fetching, a clear empty message if no products exist, or an error state with a retry button that re-fetches the catalog.
2. **Given** a product has `stock = 0`, **When** it is displayed on the Product screen, **Then** its action button is disabled, displays `"Agotado"`, and prevents opening the checkout modal.
3. **Given** a `375x667` CSS px viewport (iPhone SE 2020) up through tablet and desktop viewports, **When** any of the 5 checkout screens is displayed, **Then** no horizontal scrollbar or off-screen element overflow occurs, interactive touch targets measure at least `44x44` CSS px, and images reserve explicit dimensions or aspect ratio so layout shift does not occur.

---

### Edge Cases

- **Out-of-stock product (`stock = 0`)**: The product card disables quantity selection and the purchase CTA, displaying `"Agotado"`.
- **Quantity exceeding available stock**: The quantity selector caps selection between `1` and the product's current `stock`.
- **Reloading on the Summary Backdrop (Step 3) before creating a transaction**: Because the tokenized card token is held only in volatile memory for security, reloading before transaction submission safely returns the shopper to Step 2 with customer/delivery fields pre-filled so they can re-enter card details.
- **Double click on `"Pagar"`**: The button disables immediately on click and reuses the same client-generated `Idempotency-Key` for the transaction attempt so duplicate submissions cannot occur.
- **Polling timeout while transaction remains `PENDING`**: If bounded polling reaches its maximum time/attempt limit without a terminal status, the Final Status screen displays a clear pending state with the transaction reference and allows the user to refresh status or return to the store without triggering a second charge.
- **Stock depleted by another buyer during checkout (`409` conflict)**: The application parses the backend Problem Details response, displays an understandable stock-unavailable message on the status/error view, and refreshes product stock when returning to the catalog.
- **Keyboard and reduced-motion accessibility**: Pressing `Escape` closes the modal when not mid-payment, focus stays trapped inside the open modal, and users with `prefers-reduced-motion` experience instant or non-vestibular transitions.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST guide the user through a 5-screen checkout flow: 1) Product catalog/detail, 2) Card and delivery modal, 3) Payment summary backdrop, 4) Final status, and 5) Product catalog with refreshed server stock.
- **FR-002**: On Screen 1 (Product), the application MUST fetch and display products with optimized WebP image, name, description, formatted COP currency price, available stock units, a quantity selector bounded between `1` and available `stock`, and a `"Pagar con tarjeta de crédito"` button that becomes disabled with the label `"Agotado"` when `stock = 0`.
- **FR-003**: On Screen 1 (Product), the application MUST display skeleton placeholders while loading, an empty state when no products are returned, and an error banner/view with a retry action when the catalog request fails.
- **FR-004**: On Screen 2 (Card and Delivery modal), the application MUST render an accessible modal dialog with `aria-modal="true"`, keyboard focus trapping, visible focus rings, and `Escape` key dismissal.
- **FR-005**: The credit card section of the modal MUST automatically format the card number into digit groups as the user types, detect VISA and MasterCard card brands in real time, and display the corresponding brand logo.
- **FR-006**: The credit card section MUST validate the card number using the Luhn algorithm and brand-specific digit length, verify that the expiration date (`MM/AA`) is valid and not in the past, require a 3- or 4-digit CVC matching brand rules, and require a non-empty cardholder name.
- **FR-007**: The delivery and customer section of the modal MUST require and validate full name, email address, plausible Colombian phone number, street address line, city, department, and postal code, displaying field-level error messages announced via `aria-live` and blocking progression while any field is invalid.
- **FR-008**: Upon valid submission of Screen 2, the application MUST tokenize the credit card directly against the payment provider using the configured public key, keep the resulting `cardToken` only in volatile memory, retain only `cardBrand` and `cardLast4` in application state, and NEVER store the full card number or CVC in persisted state, `localStorage`, session storage, or logs.
- **FR-009**: On Screen 3 (Payment Summary backdrop), the application MUST display a Material Design backdrop showing the selected product, quantity, product subtotal, base fee, delivery fee, and total amount (sourced from the fee configuration endpoint), along with the masked card (`cardBrand` and `cardLast4`), delivery address, a back/edit action, and a mandatory terms acceptance control linking to the payment provider's terms document.
- **FR-010**: Pressing `"Pagar"` on Screen 3 MUST require prior terms acceptance, immediately disable the button in a loading state to prevent double submission, create the `PENDING` transaction in the backend using a client-generated `Idempotency-Key`, and submit the payment using the in-memory `cardToken`, the provider `acceptanceToken`, and selected installments.
- **FR-011**: If the payment execution response returns `PENDING`, the application MUST perform bounded polling against the transaction status endpoint until the transaction reaches a terminal status (`APPROVED`, `DECLINED`, `ERROR`, `VOIDED`) or the maximum polling window expires.
- **FR-012**: On Screen 4 (Final Status), the application MUST visually distinguish `APPROVED`, `DECLINED`, `ERROR`, and `PENDING` outcomes, display the transaction reference, total amount, and user-facing status message, offer `"Reintentar pago"` when payment was declined or failed before fulfillment (returning the user to Screen 2 with customer and delivery fields pre-filled to re-tokenize the card and create a new `PENDING` transaction with a fresh `Idempotency-Key`), offer `"Volver a la tienda"`, and clear temporary checkout state when finishing the flow.
- **FR-013**: On Screen 5 (Product with updated stock), returning to the store MUST re-fetch the product catalog from the backend so displayed stock reflects authoritative server state rather than local arithmetic.
- **FR-014**: Application state MUST follow a unidirectional data flow organized into dedicated slices (`products`, `checkout`, `payment`, and `ui`) with pure reducers, pure selectors, and asynchronous thunks.
- **FR-015**: Browser persistence MUST save only non-sensitive checkout progress (current step, selected product ID and quantity, non-sensitive customer and delivery fields, fee configuration, and transaction ID, reference, and status) and MUST restore progress on page reload, reconciling any `PENDING` transaction via `GET /api/v1/transactions/:id` without duplicating charges or resetting safely if persisted state is inconsistent.
- **FR-016**: SPA routes MUST reflect the active checkout step and enforce route guards so users cannot jump directly to later steps without the required state.
- **FR-017**: The UI MUST be built mobile-first starting from a `375x667` CSS px viewport (iPhone SE 2020) with zero horizontal scroll or off-screen overflow, scale responsively to tablet and desktop via CSS Grid and Flexbox, enforce touch targets of at least `44x44` CSS px, honor `prefers-reduced-motion`, and render product images in WebP with explicit dimensions or `aspect-ratio`, `srcset`, and lazy loading to prevent layout shifts.
- **FR-018**: All API communication MUST use an environment-configured base URL, parse RFC 7807 Problem Details error payloads centrally, enforce request timeouts, and restrict automatic network retries to read-only requests.

### Key Entities

- **Catalog Product View**: Represents a product displayed in the store (`id`, `name`, `description`, `priceInCents`, `stock`, `imageUrl`).
- **Checkout Draft**: Represents the shopper's in-progress order state (`currentStep`, `selectedProductId`, `quantity`, non-sensitive `customer` details, non-sensitive `delivery` address details, `fees` breakdown, and terms acceptance state).
- **Volatile Card Session**: Represents the in-memory-only payment token (`cardToken`) plus non-sensitive display metadata (`cardBrand`, `cardLast4`, `installments`).
- **Payment Execution State**: Represents the transaction lifecycle tracked by the client (`idempotencyKey`, `transactionId`, `reference`, `status`, `totalInCents`, `errorMessage`, and polling state).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of shoppers using a valid approved test card can complete the 5-screen checkout flow and observe the authoritative updated product stock on return to the catalog.
- **SC-002**: 100% of invalid card inputs (failing Luhn, expired date, invalid CVC, or unsupported length) and incomplete delivery fields are caught before payment tokenization with visible and screen-reader-announced field errors.
- **SC-003**: 0 bytes of full credit card numbers (PAN), CVC values, or raw payment tokens are written to `localStorage`, session storage, or console logs across the entire checkout lifecycle and across page reloads.
- **SC-004**: 100% of page reloads during any checkout step either restore the exact step and reconcile `PENDING` transactions without duplicate charges, or safely return the user to the appropriate step when volatile card token re-entry is required.
- **SC-005**: 0 horizontal overflow or layout-shift errors occur across all 5 screens from `375x667` CSS px (iPhone SE 2020) up to desktop viewports (`1440px+`).
- **SC-006**: Automated test suites covering validations, brand detection, state slices, selectors, async thunks, storage rehydration, modal accessibility, backdrop summary, bounded polling, and all 5 screens achieve greater than 80% coverage across lines, branches, functions, and statements.

## Out of Scope

- User login, registration, or saved customer profiles.
- Multi-product shopping cart (checkout is strictly for a single selected product with a chosen quantity).
- Alternative payment methods other than VISA and MasterCard credit cards.
- Multi-language internationalization (user-facing copy is in Spanish for Colombia, with `COP` currency formatting).

## Assumptions

- All user-facing copy is presented in Spanish (`"Pagar con tarjeta de crédito"`, `"Agotado"`, `"Pagar"`, `"Reintentar pago"`, `"Volver a la tienda"`) and monetary values received from the API in integer `COP` centavos are formatted for display in Colombian pesos (`COP`).
- Installment selection defaults to `1` installment and allows standard credit card installment counts (e.g., `1` to `36` installments) in the payment form or summary.
- When a user reloads the browser while on Screen 3 (Summary Backdrop) *before* pressing `"Pagar"`, the volatile in-memory `cardToken` is intentionally cleared by the browser reload; the route guard preserves all customer/delivery fields and returns the user to Screen 2 (Card and Delivery modal) to re-tokenize the card safely.
- When a user reloads the browser *after* pressing `"Pagar"` (once a `transactionId` exists), the application restores Screen 3/4 and reconciles the transaction via `GET /api/v1/transactions/:id` without requiring the card token again.
