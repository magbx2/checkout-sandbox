---
description: "Task list for Single-Product Credit Card Checkout and Payment Orchestration Service (001-checkout-payment-backend)"
---

# Tasks: Single-Product Credit Card Checkout and Payment Orchestration Service

**Input**: Design documents from `/specs/001-checkout-payment-backend/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/openapi.yaml`, `quickstart.md`

**Tests**: Included as explicitly required by `SC-006` and Constitutional Principle IV (`coverageThreshold >= 80%` global, `>= 90%` domain/use cases, unit tests with port doubles, Supertest controller tests, and ephemeral PostgreSQL integration tests).

**Organization**: Tasks are grouped by user story (`US1` to `US4`) to enable independent implementation and testing of each increment.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`[US1]`, `[US2]`, `[US3]`, `[US4]`)
- Exact file paths and verbatim `data-model.md` column/validation constraints are included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Monorepo and `backend/` package initialization, strict TypeScript, linting, formatting, commit hooks, and local Docker Compose orchestration.

- [x] T001 Initialize monorepo root configuration and `.gitignore` (excluding `.env`, `node_modules/`, `dist/`, `coverage/`) in `/package.json` and `/.gitignore`
- [x] T002 Create environment variable template without real secrets (`DATABASE_URL`, `BASE_FEE_IN_CENTS=300000`, `DELIVERY_FEE_IN_CENTS=800000`, `GATEWAY_BASE_URL`, `GATEWAY_PUBLIC_KEY`, `GATEWAY_PRIVATE_KEY`, `GATEWAY_INTEGRITY_SECRET`, `GATEWAY_EVENTS_SECRET`, `FRONTEND_ORIGIN`) in `/.env.example`
- [x] T003 Initialize NestJS 10 + TypeScript 5 (`strict: true`, `noImplicitAny: true`) package configuration in `backend/package.json` and `backend/tsconfig.json`
- [x] T004 [P] Configure ESLint, Prettier, commitlint, and Husky pre-commit hooks in `backend/.eslintrc.js`, `.prettierrc`, and `commitlint.config.js`
- [x] T005 [P] Configure Jest test runner with enforced `coverageThreshold` (`lines: 80`, `branches: 80`, `functions: 80`, `statements: 80`) in `backend/jest.config.ts`
- [x] T006 [P] Create multi-stage production Dockerfile for the backend service in `backend/Dockerfile` and local PostgreSQL + backend + frontend orchestration in `docker-compose.yml`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core ROP library (`Result<T, E>`), domain error discriminated union, RFC 7807 Problem Details mapper, shared ports (`ClockPort`, `IdGeneratorPort`), PII-masking structured logger, security middleware, and TypeORM PostgreSQL schema.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [x] T007 Implement custom Railway-Oriented Programming `Result<T, E>` (`Ok`/`Err`, `map`, `flatMap`, `flatMapAsync`, `mapError`, `tap`, `pipe`, `combine`) in `backend/src/shared/rop/result.ts` and unit tests in `backend/test/unit/shared/result.spec.ts`
- [x] T008 [P] Define discriminated `DomainError` union (`ProductNotFound`, `InsufficientStock`, `InvalidQuantity`, `ValidationFailed`, `TransactionNotFound`, `TransactionNotPending`, `InvalidCardToken`, `GatewayDeclined`, `GatewayUnavailable`, `GatewayInvalidResponse`, `InvalidWebhookSignature`, `InsufficientStockAtApproval`) in `backend/src/shared/domain/domain-error.ts`
- [x] T009 [P] Implement single RFC 7807 Problem Details mapper and NestJS exception filter (mapping `DomainError` to HTTP `400`, `404`, `409`, `422`, `429`, `502`, `503` without stack traces) in `backend/src/shared/interface/problem-details.mapper.ts` and `backend/src/shared/interface/problem-details.filter.ts`
- [x] T010 [P] Define `ClockPort` and `IdGeneratorPort` interfaces and their infrastructure adapters (`SystemClockAdapter`, `UuidGeneratorAdapter`, and `TX-YYYYMMDD-XXXXXX` reference generator) in `backend/src/shared/domain/clock.port.ts`, `backend/src/shared/domain/id-generator.port.ts`, `backend/src/shared/infrastructure/system-clock.adapter.ts`, and `backend/src/shared/infrastructure/uuid-generator.adapter.ts`
- [x] T011 [P] Implement structured JSON logger that masks PII (`email`, `phone`, `addressLine`) and strips `cardToken`, PAN, and CVC in `backend/src/shared/infrastructure/logger/pii-masking.logger.ts`
- [x] T012 [P] Implement typed environment configuration loader and validator in `backend/src/config/env.config.ts`
- [x] T013 Configure TypeORM `DataSource` and initial database migration creating `products`, `customers`, `transactions`, and `deliveries` tables with all `CHECK` and `UNIQUE` constraints in `backend/src/shared/infrastructure/persistence/data-source.ts` and `backend/src/shared/infrastructure/persistence/migrations/1700000000000-InitialSchema.ts`
- [x] T014 Configure NestJS bootstrap with `/api/v1` global prefix, Helmet (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy`), restricted CORS (`FRONTEND_ORIGIN`), global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), NestJS Throttler, and Swagger at `/docs` in `backend/src/main.ts` and `backend/src/app.module.ts`

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 2 - Product Catalog, Stock Inspection, and Fee Transparency (Priority: P1) 🎯

**Goal**: Seed 6 sample products automatically (including 1 low-stock item with `stock = 1` and 1 out-of-stock item with `stock = 0`) and expose `GET /api/v1/products`, `GET /api/v1/products/:id`, and `GET /api/v1/config/fees` returning base/delivery fees in integer COP centavos and the payment provider's acceptance token and permalink.

**Independent Test**: Request `GET /api/v1/products`, `GET /api/v1/products/:id`, and `GET /api/v1/config/fees` against an ephemeral database and fake gateway adapter to verify seeded products, `404` Problem Details on unknown product ID, and fee/acceptance token payloads.

### Tests for User Story 2 ⚠️

- [x] T015 [P] [US2] Write unit tests for `ListProductsUseCase`, `GetProductByIdUseCase`, and `GetFeeConfigurationUseCase` (happy path + `ProductNotFound` + `GatewayUnavailable` error branches) in `backend/test/unit/products/products.use-cases.spec.ts`
- [x] T016 [P] [US2] Write ephemeral PostgreSQL integration tests for `TypeOrmProductRepository` and idempotent `ProductSeeder` (verifying 6 products including `stock = 1` and `stock = 0`) in `backend/test/integration/products.repository.integration.spec.ts`
- [x] T017 [P] [US2] Write Supertest controller tests for `GET /api/v1/products`, `GET /api/v1/products/:id`, and `GET /api/v1/config/fees` in `backend/test/controller/products-and-config.controller.spec.ts`

### Implementation for User Story 2

- [x] T018 [P] [US2] Create pure `Product` domain entity and `ProductRepositoryPort` enforcing constraints (`id: UUID PRIMARY KEY`, `name: VARCHAR(150) NOT NULL`, `description: TEXT NOT NULL`, `price_in_cents: INTEGER NOT NULL CHECK (price_in_cents > 0)`, `stock: INTEGER NOT NULL CHECK (stock >= 0)`, `image_url: VARCHAR(500) NOT NULL`, `created_at: TIMESTAMPTZ NOT NULL`, `updated_at: TIMESTAMPTZ NOT NULL`) in `backend/src/modules/products/domain/product.entity.ts` and `backend/src/modules/products/domain/product.repository.port.ts`
- [x] T019 [P] [US2] Create `ProductOrmEntity`, `TypeOrmProductRepository` (including conditional atomic `decrementStockIfAvailable(productId, quantity)` with `stock >= quantity`), and idempotent 6-product `ProductSeeder` in `backend/src/modules/products/infrastructure/product.orm-entity.ts`, `backend/src/modules/products/infrastructure/typeorm-product.repository.ts`, and `backend/src/shared/infrastructure/persistence/seeds/product.seeder.ts`
- [x] T020 [US2] Implement `ListProductsUseCase` and `GetProductByIdUseCase` using ROP `Result<T, DomainError>` in `backend/src/modules/products/application/list-products.use-case.ts` and `backend/src/modules/products/application/get-product-by-id.use-case.ts`
- [x] T021 [US2] Define `PaymentGatewayPort` interface (including `getMerchantAcceptanceToken()` returning `{ acceptanceToken, acceptancePermalink }`) and `GetFeeConfigurationUseCase` (default `base_fee_in_cents = 300000`, `delivery_fee_in_cents = 800000`, `currency = 'COP'`) in `backend/src/modules/payments/domain/payment-gateway.port.ts` and `backend/src/modules/payments/application/get-fee-configuration.use-case.ts`
- [x] T022 [US2] Implement `ProductsController` (`GET /api/v1/products`, `GET /api/v1/products/:id`) and `ConfigController` (`GET /api/v1/config/fees`) with OpenAPI decorators and single-file module DI bindings in `backend/src/modules/products/interface/products.controller.ts`, `backend/src/modules/payments/interface/config.controller.ts`, and `backend/src/modules/products/products.module.ts`

**Checkpoint**: Catalog, product detail, and fee configuration endpoints are independently functional and tested.

---

## Phase 4: User Story 1 - Single-Product Checkout and Payment Execution (Priority: P1) 🎯 MVP

**Goal**: Enable creating a `PENDING` transaction (`POST /api/v1/transactions`) with customer upsert by email and shipping snapshot validation, and executing credit card payment (`POST /api/v1/transactions/:id/payments`) with SHA-256 integrity signature, bounded gateway polling, and atomic `APPROVED` fulfillment (`Delivery` creation + `Transaction` update + conditional stock deduction `stock >= quantity` in a single DB transaction).

**Independent Test**: Create a `PENDING` transaction via `POST /api/v1/transactions` and execute payment via `POST /api/v1/transactions/:id/payments` with approved, declined, and concurrent last-unit tokens to verify `APPROVED` fulfillment, `DECLINED` no-op on stock, and `409` `ERROR` on post-gateway stock exhaustion.

### Tests for User Story 1 ⚠️

- [x] T023 [P] [US1] Write unit tests for `IntegritySignatureService` (`SHA-256(reference + totalInCents + currency + integritySecret)`), `CreateTransactionUseCase`, and `ProcessPaymentUseCase` (covering `APPROVED`, `DECLINED`, `ERROR`, `VOIDED`, `ProductNotFound`, `InsufficientStock`, `InvalidQuantity`, `TransactionNotPending`, `InsufficientStockAtApproval`, and `GatewayUnavailable`) in `backend/test/unit/transactions/create-and-pay-transaction.use-cases.spec.ts`
- [x] T024 [P] [US1] Write ephemeral PostgreSQL integration tests for customer upsert by email, atomic `TransactionFinalizerAdapter` (`Delivery` creation + `Transaction` status update + conditional `stock >= quantity` decrement), and two concurrent checkouts competing for `stock = 1` in `backend/test/integration/transaction-fulfillment.integration.spec.ts`
- [x] T025 [P] [US1] Write Supertest controller tests for `POST /api/v1/transactions` and `POST /api/v1/transactions/:id/payments` (verifying `201` + `Location`, `400`, `404`, `409`, `422`, `502`, `503` Problem Details) in `backend/test/controller/transactions-payments.controller.spec.ts`

### Implementation for User Story 1

- [x] T026 [P] [US1] Create `Customer` domain entity and `CustomerRepositoryPort` (`upsertByEmail`) enforcing constraints (`id: UUID PRIMARY KEY`, `full_name: VARCHAR(150) NOT NULL`, `email: VARCHAR(254) NOT NULL UNIQUE`, `phone: VARCHAR(30) NOT NULL` matching `^(\+?57)?3\d{9}$`, `created_at: TIMESTAMPTZ NOT NULL`) in `backend/src/modules/customers/domain/customer.entity.ts` and `backend/src/modules/customers/domain/customer.repository.port.ts`
- [x] T027 [P] [US1] Create `Transaction` domain entity and `TransactionRepositoryPort` enforcing constraints (`id: UUID PRIMARY KEY`, `reference: VARCHAR(64) NOT NULL UNIQUE`, `product_id: UUID NOT NULL`, `customer_id: UUID NOT NULL`, `quantity: INTEGER NOT NULL CHECK (quantity >= 1)`, `product_amount_in_cents: INTEGER NOT NULL`, `base_fee_in_cents: INTEGER NOT NULL`, `delivery_fee_in_cents: INTEGER NOT NULL`, `total_in_cents: INTEGER NOT NULL`, `currency: VARCHAR(3) NOT NULL DEFAULT 'COP'`, `status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'ERROR' | 'VOIDED'`, `gateway_transaction_id: VARCHAR(100) NULLABLE`, `gateway_status_message: TEXT NULLABLE`, `card_brand: VARCHAR(20) NULLABLE`, `card_last4: VARCHAR(4) NULLABLE`, `idempotency_key: VARCHAR(100) NOT NULL UNIQUE`, `delivery_snapshot: JSONB NOT NULL`) in `backend/src/modules/transactions/domain/transaction.entity.ts` and `backend/src/modules/transactions/domain/transaction.repository.port.ts`
- [x] T028 [P] [US1] Create `Delivery` domain entity and `DeliveryRepositoryPort` enforcing constraints (`id: UUID PRIMARY KEY`, `transaction_id: UUID NOT NULL UNIQUE`, `customer_id: UUID NOT NULL`, `product_id: UUID NOT NULL`, `quantity: INTEGER NOT NULL CHECK (quantity >= 1)`, `address_line: VARCHAR(200) NOT NULL`, `city: VARCHAR(100) NOT NULL`, `department: VARCHAR(100) NOT NULL`, `postal_code: VARCHAR(20) NOT NULL`, `contact_phone: VARCHAR(30) NOT NULL`, `status: 'PENDING_SHIPMENT'`) in `backend/src/modules/deliveries/domain/delivery.entity.ts` and `backend/src/modules/deliveries/domain/delivery.repository.port.ts`
- [x] T029 [P] [US1] Implement `CustomerOrmEntity`, `TransactionOrmEntity`, `DeliveryOrmEntity`, and TypeORM repositories including atomic `TypeOrmTransactionFinalizerAdapter` (executing `SELECT ... FOR UPDATE`, conditional `UPDATE products SET stock = stock - :qty WHERE id = :productId AND stock >= :qty`, `Delivery` insert on `APPROVED`, or `status = 'ERROR'` on stock conflict) in `backend/src/modules/customers/infrastructure/typeorm-customer.repository.ts`, `backend/src/modules/transactions/infrastructure/typeorm-transaction.repository.ts`, `backend/src/modules/deliveries/infrastructure/typeorm-delivery.repository.ts`, and `backend/src/modules/transactions/infrastructure/typeorm-transaction-finalizer.adapter.ts`
- [x] T030 [P] [US1] Implement `IntegritySignatureService` (`SHA-256(reference + totalInCents + currency + integritySecret)`), `HttpPaymentGatewayAdapter` (charge creation + status query), and deterministic `FakePaymentGatewayAdapter` for CI/tests in `backend/src/modules/payments/domain/integrity-signature.service.ts`, `backend/src/modules/payments/infrastructure/gateway-http.adapter.ts`, and `backend/src/modules/payments/infrastructure/fake-payment-gateway.adapter.ts`
- [x] T031 [US1] Implement `CreateTransactionUseCase` with ROP `Result` pipeline (idempotency check by `Idempotency-Key`, product lookup, `quantity >= 1` and `quantity <= stock` checks, integer centavo calculation `total_in_cents = price_in_cents * quantity + base_fee_in_cents + delivery_fee_in_cents`, customer upsert by email, `PENDING` persistence) in `backend/src/modules/transactions/application/create-transaction.use-case.ts`
- [x] T032 [US1] Implement `ProcessPaymentUseCase` with ROP `Result` pipeline (verify transaction exists and is `PENDING`, compute SHA-256 integrity signature, call `PaymentGatewayPort.createCharge`, perform bounded polling with backoff if `PENDING`, invoke atomic `TransactionFinalizerPort`, and trigger best-effort void if stock was exhausted concurrently) in `backend/src/modules/transactions/application/process-payment.use-case.ts`
- [x] T033 [US1] Create strict `class-validator` DTOs (`CreateTransactionDto`, `PayTransactionDto`) and `TransactionsController` (`POST /api/v1/transactions` returning `201` + `Location` header, `POST /api/v1/transactions/:id/payments`) with single-place DI wiring in `backend/src/modules/transactions/interface/dto/create-transaction.dto.ts`, `backend/src/modules/transactions/interface/dto/pay-transaction.dto.ts`, `backend/src/modules/transactions/interface/transactions.controller.ts`, and `backend/src/modules/transactions/transactions.module.ts`

**Checkpoint**: User Story 1 (MVP) checkout creation, payment orchestration, and atomic stock/delivery fulfillment are complete and independently verified.

---

## Phase 5: User Story 3 - Idempotent Retries, Progress Recovery, and Asynchronous Reconciliation (Priority: P2)

**Goal**: Provide `GET /api/v1/transactions/:id` (with live provider reconciliation when `PENDING`) so clients can recover checkout state after a browser reload, and `POST /api/v1/webhooks/payments` with cryptographic event checksum verification and idempotent finalization.

**Independent Test**: Query `GET /api/v1/transactions/:id` for a `PENDING` transaction to verify live reconciliation, and post signed and invalid-signature payloads to `POST /api/v1/webhooks/payments` twice to confirm idempotent finalization and `400` on invalid signatures.

### Tests for User Story 3 ⚠️

- [x] T034 [P] [US3] Write unit tests for `GetTransactionByIdUseCase`, `WebhookSignatureVerifierService`, and `ReconcilePaymentWebhookUseCase` (covering valid/invalid checksums, duplicate webhooks, and `PENDING` -> `APPROVED`/`DECLINED` transitions) in `backend/test/unit/webhooks/webhook-reconciliation.use-cases.spec.ts`
- [x] T035 [P] [US3] Write Supertest controller tests for `GET /api/v1/transactions/:id` and `POST /api/v1/webhooks/payments` in `backend/test/controller/reconciliation-and-webhooks.controller.spec.ts`

### Implementation for User Story 3

- [x] T036 [P] [US3] Implement `WebhookSignatureVerifierService` verifying SHA-256 digest of dynamically resolved `signature.properties` + `timestamp` + `GATEWAY_EVENTS_SECRET` via `crypto.timingSafeEqual` in `backend/src/modules/webhooks/domain/webhook-signature-verifier.service.ts`
- [x] T037 [US3] Implement `GetTransactionByIdUseCase` (reconciling `PENDING` transactions against `PaymentGatewayPort.getTransactionStatus` when `gateway_transaction_id` is present and returning product, amounts, `card_brand`, `card_last4`, and `delivery`) in `backend/src/modules/transactions/application/get-transaction-by-id.use-case.ts`
- [x] T038 [US3] Implement `ReconcilePaymentWebhookUseCase` and `WebhooksController` (`POST /api/v1/webhooks/payments` returning fast `200 { received: true }` or `400` Problem Details on invalid signature) with module DI binding in `backend/src/modules/webhooks/application/reconcile-payment-webhook.use-case.ts`, `backend/src/modules/webhooks/interface/webhooks.controller.ts`, and `backend/src/modules/webhooks/webhooks.module.ts`
- [x] T039 [US3] Register `GET /api/v1/transactions/:id` in `backend/src/modules/transactions/interface/transactions.controller.ts`

**Checkpoint**: Idempotent retries, status recovery, and signed webhook reconciliation are complete and independently verified.

---

## Phase 6: User Story 4 - Read-Only Resource Inspection and Service Health Verification (Priority: P3)

**Goal**: Expose `GET /api/v1/customers/:id`, `GET /api/v1/deliveries/:id`, and `GET /api/v1/health` for read-only resource inspection and load-balancer health checks.

**Independent Test**: Request `GET /api/v1/customers/:id`, `GET /api/v1/deliveries/:id`, and `GET /api/v1/health` via Supertest to verify `200` representations and `404` Problem Details on unknown IDs.

### Tests for User Story 4 ⚠️

- [x] T040 [P] [US4] Write unit and Supertest controller tests for `GET /api/v1/customers/:id`, `GET /api/v1/deliveries/:id`, and `GET /api/v1/health` in `backend/test/controller/customers-deliveries-health.controller.spec.ts`

### Implementation for User Story 4

- [x] T041 [P] [US4] Implement `GetCustomerByIdUseCase` and `CustomersController` (`GET /api/v1/customers/:id`) with DI binding in `backend/src/modules/customers/application/get-customer-by-id.use-case.ts`, `backend/src/modules/customers/interface/customers.controller.ts`, and `backend/src/modules/customers/customers.module.ts`
- [x] T042 [P] [US4] Implement `GetDeliveryByIdUseCase` and `DeliveriesController` (`GET /api/v1/deliveries/:id`) with DI binding in `backend/src/modules/deliveries/application/get-delivery-by-id.use-case.ts`, `backend/src/modules/deliveries/interface/deliveries.controller.ts`, and `backend/src/modules/deliveries/deliveries.module.ts`
- [x] T043 [P] [US4] Implement `HealthController` (`GET /api/v1/health`) in `backend/src/shared/interface/health.controller.ts`

**Checkpoint**: All `/api/v1` endpoints across all four user stories are implemented and tested.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Postman collection export, AWS Terraform IaC (`infra/`), GitHub Actions CI/CD workflow, architectural dependency direction test, and comprehensive root `README.md`.

- [x] T044 [P] Export complete Postman v2.1 collection covering all `/api/v1` endpoints and error scenarios in `docs/postman/checkout-sandbox.postman_collection.json`
- [x] T045 [P] Write automated architectural boundary test verifying that `domain/` imports nothing from `@nestjs/*`, `typeorm`, or HTTP libraries and `application/` depends only on `domain/` in `backend/test/unit/architecture/hexagonal-boundaries.spec.ts`
- [x] T046 [P] Define AWS Terraform Infrastructure as Code (private S3 + CloudFront with OAC and security headers, ECR + App Runner/ECS Fargate with HTTPS, free-tier RDS PostgreSQL, and SSM/Secrets Manager parameters) in `infra/main.tf`, `infra/variables.tf`, `infra/backend.tf`, `infra/frontend.tf`, and `infra/outputs.tf`
- [x] T047 [P] Create GitHub Actions CI/CD pipeline executing lint, typecheck, `npm audit`, Jest tests with 80% coverage gate, Docker build, and deployment from `main` in `.github/workflows/ci-cd.yml`
- [x] T048 Update root `README.md` with project description, Mermaid hexagonal, flow, and ER diagrams, trade-offs, single-command `docker compose up`, environment variables, endpoint table with links to `/docs` and `docs/postman/`, Sandbox test cards, Jest coverage summary table, and AI assistance documentation in `/README.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — starts immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 — blocks all user stories.
- **Phase 3 (`US2` - Catalog & Fees, P1)**: Depends on Phase 2.
- **Phase 4 (`US1` - Checkout & Payment Execution, P1 MVP)**: Depends on Phase 2 and reuses `ProductRepositoryPort` and `PaymentGatewayPort` from Phase 3.
- **Phase 5 (`US3` - Retries, Recovery & Webhooks, P2)**: Depends on Phase 4 (`Transaction` entity and atomic `TransactionFinalizerPort`).
- **Phase 6 (`US4` - Read-Only Customers/Deliveries & Health, P3)**: Depends on Phase 2 (and domain entities from Phase 4). Can run in parallel with Phase 5.
- **Phase 7 (Polish, IaC, CI/CD & README)**: Depends on Phases 3–6.

### Parallel Opportunities

- Within Phase 2: `T008`, `T009`, `T010`, `T011`, and `T012` touch separate files under `backend/src/shared/` and can run in parallel.
- Within Phase 3 (`US2`): `T015`, `T016`, `T017` (tests) and `T018`, `T019` (domain & ORM entities) can run in parallel.
- Within Phase 4 (`US1`): `T023`, `T024`, `T025` (tests) and `T026`, `T027`, `T028`, `T029`, `T030` (entities, repositories, and payment gateway adapters) can run in parallel.
- Within Phase 6 (`US4`): `T041`, `T042`, `T043` operate on independent modules and can run in parallel.
- Within Phase 7 (Polish): `T044`, `T045`, `T046`, `T047` operate on independent directories (`docs/postman/`, `backend/test/`, `infra/`, `.github/workflows/`) and can run in parallel.

---

## Parallel Example: User Story 1 (MVP)

```bash
# Run domain entity & port creation in parallel:
Task T026: "Create Customer domain entity and CustomerRepositoryPort in backend/src/modules/customers/domain/..."
Task T027: "Create Transaction domain entity and TransactionRepositoryPort in backend/src/modules/transactions/domain/..."
Task T028: "Create Delivery domain entity and DeliveryRepositoryPort in backend/src/modules/deliveries/domain/..."
Task T030: "Implement IntegritySignatureService, HttpPaymentGatewayAdapter, and FakePaymentGatewayAdapter in backend/src/modules/payments/..."
```

---

## Implementation Strategy

### MVP First (`US2` + `US1`)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational ROP, Problem Details, TypeORM schema).
2. Complete Phase 3 (`US2`: seeded product catalog and fee configuration).
3. Complete Phase 4 (`US1`: idempotent transaction creation, SHA-256 signed payment execution, and atomic stock/delivery fulfillment).
4. Validate end-to-end approved, declined, and concurrent checkout scenarios using `quickstart.md`.
5. Complete Phase 5 (`US3`: reload status reconciliation and signed webhooks), Phase 6 (`US4`: read-only customer/delivery/health endpoints), and Phase 7 (Postman, Terraform IaC, CI/CD, and README).
