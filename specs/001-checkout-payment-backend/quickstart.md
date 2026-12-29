# Quickstart & Validation Guide: Single-Product Credit Card Checkout and Payment Orchestration Service (`001-checkout-payment-backend`)

## Prerequisites

- Node.js 20 LTS and npm 10+
- Docker and Docker Compose v2
- Copy `.env.example` to `.env` (contains Sandbox defaults and local PostgreSQL connection variables; no real credentials committed)

## 1. Single-Command Local Startup

Start PostgreSQL, run migrations + idempotent product seed (6 sample products including 1 low-stock and 1 out-of-stock), and launch the backend API and frontend SPA:

```bash
docker compose up --build
```

Verify health, Swagger/OpenAPI, and seeded catalog:

- Health check: `GET http://localhost:3000/api/v1/health` -> `200 OK`
- OpenAPI / Swagger UI: `http://localhost:3000/docs`
- Postman collection: `docs/postman/checkout-sandbox.postman_collection.json`

## 2. Automated Test Suite & Coverage Verification

Run unit, Supertest controller, and ephemeral PostgreSQL integration tests with enforced `coverageThreshold` (`>= 80%` global, `>= 90%` domain & use cases):

```bash
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend run test:cov
```

## 3. End-to-End API Validation Scenarios

See [contracts/openapi.yaml](./contracts/openapi.yaml) and [data-model.md](./data-model.md) for payload schemas and state transitions.

### Scenario A: Approved Payment & Atomic Stock Deduction (`SC-001`)

1. Fetch products via `GET /api/v1/products` and note an in-stock product's `id` and initial `stock`.
2. Fetch fee configuration and `acceptanceToken` via `GET /api/v1/config/fees`.
3. Create a pending transaction via `POST /api/v1/transactions` with header `Idempotency-Key: test-key-001`. Confirm `201 Created`, `Location` header, and `status: "PENDING"`. Confirm product `stock` is still unchanged.
4. Execute payment via `POST /api/v1/transactions/{id}/payments` with an approved Sandbox `cardToken` (`tok_test_approved_4242`) and `acceptanceToken`.
5. Confirm `200 OK` with `status: "APPROVED"`, non-null `delivery` (`status: "PENDING_SHIPMENT"`), and `GET /api/v1/products/{productId}` showing `stock` decremented by `quantity`.

### Scenario B: Declined Payment Leaves Stock Unchanged (`SC-002`)

1. Create a pending transaction with `Idempotency-Key: test-key-002`.
2. Execute payment with a declined Sandbox `cardToken` (`tok_test_declined_0002`).
3. Confirm `200 OK` with `status: "DECLINED"`, `delivery: null`, and unchanged product `stock`.

### Scenario C: Idempotent Retries (`SC-004`)

1. Repeat `POST /api/v1/transactions` with `Idempotency-Key: test-key-001` and confirm the identical transaction ID and reference are returned without creating a second record.
2. Send a signed webhook event to `POST /api/v1/webhooks/payments` for the already-approved transaction and confirm `200 OK` with zero duplicate deliveries or stock deductions.

### Scenario D: Concurrent Checkout of Last Unit in Stock (`SC-003`)

1. Select the seeded low-stock product (`stock = 1`).
2. Create two `PENDING` transactions (`TX-A` and `TX-B`) for `quantity = 1`.
3. Execute payment approval concurrently for both transactions.
4. Confirm exactly one transaction finishes `APPROVED` with a `Delivery` and `stock = 0`, while the second transaction fails atomic stock deduction (`stock >= quantity`), returns `409 Conflict` Problem Details, and is recorded as `ERROR` with zero overselling.
