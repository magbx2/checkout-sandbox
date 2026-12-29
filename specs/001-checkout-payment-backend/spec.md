# Feature Specification: Single-Product Credit Card Checkout and Payment Orchestration Service

**Feature Branch**: `001-checkout-payment-backend`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Backend de una tienda con checkout de un solo producto pagado con tarjeta de crédito mediante una pasarela de pagos en Sandbox. Es una API REST en Node.js (NestJS, TypeScript) con arquitectura hexagonal y casos de uso con ROP, según la constitución del proyecto."

## Clarifications

### Session 2026-12-10

- Q: When two concurrent buyers purchase the last unit in stock and the second payment is approved after stock reaches zero, which terminal status should the backend record on that second transaction? (FR-015) → A: Record status as `ERROR` with a stock-exhausted status message (and attempt best-effort gateway void if applicable).
- Q: When a payment finishes as `DECLINED` or `ERROR` on Screen 4 and the shopper clicks `"Reintentar pago"`, how should the frontend and backend coordinate the retry attempt? (FR-012) → A: Return to Step 2 with customer/delivery fields pre-filled, re-tokenize the card, and create a new `PENDING` transaction with a new `Idempotency-Key`.
- Q: When `POST /api/v1/transactions` receives an email address that already belongs to an existing `Customer` record, how should the backend handle `fullName` and `phone` if they differ from the stored values? (FR-008) → A: Reuse the existing `Customer` ID and update `full_name` and `phone` to the latest submitted values.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Single-Product Checkout and Payment Execution (Priority: P1)

A shopper selects a single product and desired quantity, provides their contact and shipping information to initiate a pending order, and submits payment using a payment token generated directly with the payment provider, an acceptance token, and an installment count. The service orchestrates the charge with the payment provider, verifies the final payment outcome, and fulfills the order only when payment is approved.

**Why this priority**: Completing a single-product credit card purchase while guaranteeing stock and delivery consistency is the core business value of the store.

**Independent Test**: Can be fully tested by creating a pending transaction for an in-stock product, executing payment with a valid test card token, and verifying that an approved payment creates the delivery record and reduces product stock by the purchased quantity, whereas a declined payment leaves stock unchanged and creates no delivery.

**Acceptance Scenarios**:

1. **Given** a product with available stock of 5 units and configured base and delivery fees, **When** a customer creates a transaction for 2 units with valid customer and delivery details and an `Idempotency-Key`, **Then** the system creates a `PENDING` transaction with a unique human-readable reference (e.g., `TX-<date>-<random>`), calculates product, base fee, delivery fee, and total amounts in integer COP centavos, reuses or creates the customer by email, and returns `201` with a `Location` header and the transaction identifier and reference.
2. **Given** an existing `PENDING` transaction, **When** the customer submits a payment request with a valid `cardToken`, `acceptanceToken`, and `installments`, **Then** the system computes the payment integrity signature (`reference + totalInCents + currency + integritySecret`), submits the charge to the payment provider, polls with bounded retries and backoff if the provider initially responds `PENDING`, updates the transaction to `APPROVED`, creates a `PENDING_SHIPMENT` delivery record, and decrements the product stock by the purchased quantity atomically.
3. **Given** an existing `PENDING` transaction, **When** the payment provider returns `DECLINED`, `ERROR`, or `VOIDED`, **Then** the system updates the transaction to the corresponding terminal status along with the provider status message, does not create a delivery record, and leaves the product stock unchanged.

---

### User Story 2 - Product Catalog, Stock Inspection, and Fee Transparency (Priority: P1)

Before starting a checkout, a shopper inspects the catalog of available products, checks a specific product's details and real-time stock, and views the active base fee, delivery fee, and payment provider terms-acceptance token required to authorize the purchase.

**Why this priority**: Customers cannot make an informed purchase or submit a valid payment authorization without accurate product pricing, stock availability, fee breakdown, and provider acceptance terms.

**Independent Test**: Can be fully tested by requesting the seeded product list, fetching a specific product by identifier, and requesting the fee configuration endpoint to confirm integer centavo amounts and a valid provider acceptance token.

**Acceptance Scenarios**:

1. **Given** the store catalog initialized with 5 to 8 sample products (including at least one low-stock item and one out-of-stock item with `stock = 0`), **When** a client requests `/api/v1/products`, **Then** the system returns all seeded products with their identifier, name, description, price in integer COP centavos, available stock, and image URL.
2. **Given** a known product identifier, **When** a client requests `/api/v1/products/:id`, **Then** the system returns `200` with the product details, or `404` in standard Problem Details format if the identifier does not exist.
3. **Given** configured base and delivery fees, **When** a client requests `/api/v1/config/fees`, **Then** the system returns `200` with the active base fee in centavos, delivery fee in centavos, currency (`COP`), and the payment provider's terms acceptance token.

---

### User Story 3 - Idempotent Retries, Progress Recovery, and Asynchronous Reconciliation (Priority: P2)

A shopper refreshes the page mid-checkout, clicks the submit button twice, experiences a temporary network interruption, or encounters a delayed payment provider response. The system recovers the checkout state without duplicating transactions, double-charging the card, or losing payment updates delivered asynchronously by the payment provider.

**Why this priority**: Real-world payment flows suffer from browser reloads, client retries, and provider latency; financial and inventory integrity depend on strict idempotency and reliable reconciliation.

**Independent Test**: Can be tested by repeating transaction creation with the same `Idempotency-Key`, repeating payment execution on an already processed or in-flight transaction, fetching transaction state via `/api/v1/transactions/:id`, and sending signed webhook notifications to `/api/v1/webhooks/payments`.

**Acceptance Scenarios**:

1. **Given** a client that already submitted `POST /api/v1/transactions` with a specific `Idempotency-Key`, **When** the same request is sent again with the identical `Idempotency-Key`, **Then** the system returns the existing transaction without creating a duplicate transaction or duplicate customer record.
2. **Given** a transaction whose payment has already been finalized or is being retried with the same transaction identifier, **When** `POST /api/v1/transactions/:id/payments` or `POST /api/v1/webhooks/payments` receives the outcome more than once, **Then** the system processes the finalization idempotently so at most one charge, one delivery record, and one stock deduction occur.
3. **Given** an in-progress or completed checkout, **When** the client requests `GET /api/v1/transactions/:id`, **Then** the system returns the current transaction status, amount breakdown, associated product summary, card brand and last 4 digits (if available), and delivery details (if created), enabling the client to restore checkout progress after a browser refresh.
4. **Given** a transaction that remained `PENDING` because the payment provider timed out during synchronous polling, **When** the payment provider later sends a signed event to `POST /api/v1/webhooks/payments` or the client queries transaction status, **Then** the system verifies the webhook signature (for webhooks), reconciles the transaction status, and atomically creates the delivery and decrements stock if approved.

---

### User Story 4 - Read-Only Resource Inspection and Service Health Verification (Priority: P3)

Authorized clients and infrastructure monitors inspect created customer and delivery records by identifier and verify that the service is healthy and ready to receive traffic.

**Why this priority**: Completes read-only resource visibility across all core domain entities and allows load balancers to monitor service availability.

**Independent Test**: Can be tested by retrieving an existing customer via `GET /api/v1/customers/:id`, retrieving a created delivery via `GET /api/v1/deliveries/:id`, and polling `GET /api/v1/health`.

**Acceptance Scenarios**:

1. **Given** a registered customer and a fulfilled delivery, **When** a client requests `GET /api/v1/customers/:id` or `GET /api/v1/deliveries/:id`, **Then** the system returns `200` with the corresponding resource representation, or `404` if not found.
2. **Given** a running service instance, **When** a load balancer or monitor requests `GET /api/v1/health`, **Then** the system responds with `200` indicating operational health.

---

### Edge Cases

- **Product does not exist**: Creating a transaction or querying detail for an unknown `productId` returns `404` with RFC 7807 Problem Details.
- **Out-of-stock or insufficient stock**: Creating a transaction when `stock = 0` or `quantity > stock` returns `409` with RFC 7807 Problem Details.
- **Invalid quantity**: Submitting a quantity that is less than `1` or not an integer returns `422` with RFC 7807 Problem Details.
- **Unknown or malformed payload fields**: Requests containing unwhitelisted properties, missing required fields (such as missing `cardToken` or `acceptanceToken`), invalid email format, implausible Colombian phone format, or delivery fields exceeding maximum length limits return `400` or `422` in RFC 7807 Problem Details format without leaking internal details.
- **Non-pending transaction payment attempt**: Attempting to execute payment on a transaction that does not exist returns `404`; attempting to pay a transaction that has already transitioned out of `PENDING` to a different state returns `409` unless it is an idempotent retry for the same transaction state.
- **Concurrent purchases of the last unit in stock**: When two shoppers concurrently attempt to buy the last available unit, stock is only decremented upon payment approval using an atomic conditional check (`stock >= quantity`). The first approved purchase succeeds, creates the delivery, and reduces stock to `0`; the second transaction cannot decrement stock, returns `409`, and is recorded with status `ERROR` and a stock-exhausted status message (with a best-effort gateway void attempt if applicable) without leaving partial delivery data or negative stock.
- **Payment gateway timeout or unavailability**: If the payment provider is unreachable, responds with an upstream error, or does not resolve within the bounded polling window, the system returns `502` or `503` in RFC 7807 Problem Details format while keeping the transaction safely in `PENDING` for subsequent reconciliation.
- **Invalid webhook signature**: If `POST /api/v1/webhooks/payments` receives an event whose cryptographic signature does not match the configured events secret, the system rejects the request and makes no state changes.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST expose all business endpoints under the `/api/v1` prefix and return all error responses as RFC 7807 Problem Details without stack traces or internal implementation details.
- **FR-002**: The system MUST automatically and idempotently seed 5 to 8 sample products on startup or migration, including at least one low-stock product and at least one out-of-stock product (`stock = 0`), and MUST NOT expose any endpoint to create, update, or delete products.
- **FR-003**: The system MUST expose `GET /api/v1/products` to list all products with description, price in integer COP centavos, image URL, and available stock, and `GET /api/v1/products/:id` to retrieve a single product or return `404` if not found.
- **FR-004**: The system MUST expose `GET /api/v1/config/fees` returning the configured fixed base fee in centavos (default equivalent to `3,000 COP`), the configured fixed delivery fee in centavos (default equivalent to `8,000 COP`), the currency code (`COP`), and the payment provider's terms acceptance token and terms document permalink URL.
- **FR-005**: The system MUST represent and calculate all monetary values in integer Colombian peso centavos (`COP`), using the formula `total_in_cents = (price_in_cents * quantity) + base_fee_in_cents + delivery_fee_in_cents`, and MUST never use floating-point numbers for money.
- **FR-006**: The system MUST expose `POST /api/v1/transactions` requiring an `Idempotency-Key` header and a payload containing `productId`, `quantity`, `customer` (`fullName`, `email`, `phone`), and `delivery` (`addressLine`, `city`, `department`, `postalCode`, `contactPhone`).
- **FR-007**: When creating a transaction, the system MUST validate that the product exists (`404` otherwise), that `quantity` is an integer greater than or equal to `1` (`422` otherwise), and that `quantity <= product.stock` (`409` otherwise).
- **FR-008**: When creating a transaction, the system MUST reuse an existing customer record if one already exists with the same normalized email address, updating `full_name` and `phone` to the latest submitted values, or create a new customer record otherwise.
- **FR-009**: When `POST /api/v1/transactions` succeeds, the system MUST persist the transaction in `PENDING` status with a unique human-readable `reference` (e.g., `TX-<date>-<random>`) and the unique `idempotency_key`, and return `201` with a `Location` header pointing to `/api/v1/transactions/:id`; repeating the request with the same `Idempotency-Key` MUST return the same transaction without creating duplicates.
- **FR-010**: The system MUST expose `POST /api/v1/transactions/:id/payments` accepting `{ cardToken, acceptanceToken, installments }` to execute payment for an existing `PENDING` transaction.
- **FR-011**: The system MUST never accept, process, log, or persist full credit card numbers (PAN) or CVC codes; it MUST only receive the provider-issued `cardToken` and store at most `card_brand` and `card_last4`.
- **FR-012**: Before invoking the payment provider to create a charge, the system MUST compute the SHA-256 integrity signature over the concatenation of `reference`, `total_in_cents`, `currency`, and the configured integrity secret.
- **FR-013**: Because the payment provider may initially return `PENDING`, the system MUST query the provider's transaction status using bounded retries with backoff before returning a synchronous response.
- **FR-014**: When a payment reaches `APPROVED`, the system MUST update the transaction status to `APPROVED`, create the `Delivery` record in `PENDING_SHIPMENT` status, and decrement the product's `stock` by `quantity` using an atomic conditional update (`stock >= quantity`) inside a single database transaction.
- **FR-015**: If two concurrent checkouts attempt to claim insufficient stock at the moment of payment approval (`stock < quantity`), the conditional stock update MUST fail safely, the system MUST respond with `409`, and the transaction MUST be recorded in `ERROR` status with a stock-exhausted status message (attempting a best-effort gateway void if applicable) without creating a delivery or allowing negative stock.
- **FR-016**: When a payment reaches `DECLINED`, `ERROR`, or `VOIDED`, the system MUST update the transaction status and `gateway_status_message` accordingly and MUST NOT create a delivery record or decrement product stock.
- **FR-017**: If the payment provider times out or is unavailable during payment execution, the system MUST keep the transaction in `PENDING` status, preserve all recorded data, and return `502` or `503` in RFC 7807 Problem Details format.
- **FR-018**: The system MUST expose `GET /api/v1/transactions/:id` returning transaction status, reference, monetary breakdown, product summary, `card_brand`, `card_last4`, and delivery details (if created), and reconciling `PENDING` transactions against the payment provider when a `gateway_transaction_id` is present.
- **FR-019**: The system MUST expose `POST /api/v1/webhooks/payments` to receive asynchronous payment provider events, verify the event signature using the configured events secret, reconcile the matching transaction idempotently (including atomic delivery creation and stock deduction if transitioning to `APPROVED`), and return `200` promptly.
- **FR-020**: The system MUST expose read-only endpoints `GET /api/v1/customers/:id`, `GET /api/v1/deliveries/:id`, and `GET /api/v1/health`.
- **FR-021**: The system MUST validate and sanitize all incoming inputs, rejecting unknown fields, validating email format, plausible Colombian phone numbers, and delivery field length bounds, masking PII in structured logs, enforcing rate limiting on write endpoints, and restricting CORS to the configured frontend origin.
- **FR-022**: The system MUST publish interactive OpenAPI/Swagger documentation at `/docs` and provide an exported Postman collection under `docs/postman/`.

### Key Entities

- **Product**: Represents a catalog item available for single-product checkout. Attributes: `id` (UUID), `name`, `description`, `price_in_cents` (integer COP centavos), `stock` (integer >= 0), `image_url`, `created_at`, `updated_at`.
- **Customer**: Represents a buyer identified and reused by email address. Attributes: `id` (UUID), `full_name`, `email` (unique), `phone`, `created_at`.
- **Transaction**: Represents a single-product checkout order and its payment lifecycle. Attributes: `id` (UUID), `reference` (unique, human-readable `TX-<date>-<random>`), `product_id`, `customer_id`, `quantity`, `product_amount_in_cents`, `base_fee_in_cents`, `delivery_fee_in_cents`, `total_in_cents`, `currency` (`COP`), `status` (`PENDING`, `APPROVED`, `DECLINED`, `ERROR`, `VOIDED`), `gateway_transaction_id`, `gateway_status_message`, `card_brand`, `card_last4`, `idempotency_key` (unique), `created_at`, `updated_at`, plus captured shipping details needed to materialize the delivery upon approval.
- **Delivery**: Represents the shipment fulfillment record created exclusively when a transaction is `APPROVED`. Attributes: `id` (UUID), `transaction_id` (unique), `customer_id`, `product_id`, `quantity`, `address_line`, `city`, `department`, `postal_code`, `contact_phone`, `status` (`PENDING_SHIPMENT`), `created_at`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of approved payments result in an `APPROVED` transaction, exactly one `PENDING_SHIPMENT` delivery record, and an exact stock reduction equal to the purchased quantity.
- **SC-002**: 100% of declined, voided, or errored payments leave product stock unchanged and create zero delivery records.
- **SC-003**: Under concurrent purchase attempts for the last available unit of stock, 0% of transactions oversell inventory or drive product stock below zero.
- **SC-004**: 100% of duplicate transaction creation requests with the same `Idempotency-Key` and 100% of duplicate payment or webhook notifications for the same transaction produce an idempotent outcome with zero duplicate charges, deliveries, or stock deductions.
- **SC-005**: 0 instances of full card numbers (PAN), CVC codes, or unmasked personal secrets appear in stored records, error payloads, or application logs.
- **SC-006**: Automated test suites verify happy paths, validation errors, idempotency, concurrency, and provider failure scenarios while maintaining more than 80% global test coverage across lines, branches, functions, and statements (and 90% or higher in domain and use-case logic).

## Out of Scope

- User accounts, login, or authentication flows.
- Administrative endpoints for creating, updating, or deleting products.
- Multi-product shopping carts or multiple line items per transaction.
- Real transactional email or SMS notifications.
- Payment refunds, partial captures, or post-approval cancellations.

## Assumptions

- Fixed default fees are `3,000 COP` (`300,000` centavos) for the base fee and `8,000 COP` (`800,000` centavos) for the delivery fee when environment variables are not overridden, and product prices are configured and stored in integer COP centavos.
- Shipping address details submitted during `POST /api/v1/transactions` are retained with the pending transaction context so that the `Delivery` record is only created in the `deliveries` table when the payment reaches `APPROVED`, strictly adhering to the rule that declined or pending transactions have no `Delivery` entity created yet.
- Bounded polling during `POST /api/v1/transactions/:id/payments` uses a small configurable retry count and exponential/linear backoff suitable for an HTTP request lifecycle (e.g., up to 3-5 attempts over a few seconds) before returning the current state or a gateway timeout response.
- Plausible Colombian phone validation accepts standard 10-digit mobile numbers (optionally prefixed with `+57`) and standard local formats.
