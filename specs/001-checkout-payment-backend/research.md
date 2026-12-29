# Phase 0 Research: Single-Product Credit Card Checkout and Payment Orchestration Service (`001-checkout-payment-backend`)

## 1. Hexagonal Module Layout & ORM Adapter Choice

- **Decision**: Use NestJS 10 with TypeScript 5 (`strict: true`) and TypeORM 0.3 with the `pg` driver inside `infrastructure/` adapters, keeping `domain/` and `application/` 100% free of NestJS and TypeORM imports.
- **Rationale**:
  - TypeORM supports explicit `QueryRunner` / `DataSource.transaction(...)` blocks and parameterized `createQueryBuilder()` conditional updates (`UPDATE products SET stock = stock - :qty WHERE id = :id AND stock >= :qty`), which is essential for the constitutional concurrency invariant.
  - Separating ORM entities (`*OrmEntity`) in `infrastructure/persistence/entities/` from pure domain entities in `domain/entities/` guarantees that domain logic has zero framework or decorator dependencies.
  - Each module (`products`, `customers`, `transactions`, `deliveries`, `payments`, `webhooks`) binds its domain port interfaces (Symbol tokens) to infrastructure adapters in a single `*.module.ts` file.
- **Alternatives considered**:
  - *Prisma*: Strong typing, but conditional atomic updates returning affected rows inside shared interactive transactions require raw queries or extra round-trips.
  - *Drizzle ORM*: Lightweight, but TypeORM has first-class NestJS ecosystem integration and migration tooling familiar to technical evaluators.

## 2. Railway-Oriented Programming (`Result<T, E>`) & RFC 7807 Mapping

- **Decision**: Implement a zero-dependency `Result<T, E>` algebraic data type (`Ok<T>` / `Err<E>`) in `backend/src/shared/rop/result.ts` exposing `ok`, `err`, `isOk`, `isErr`, `map`, `flatMap`, `flatMapAsync`, `mapError`, `tap`, `pipe`, and `combine`. Map discriminated domain errors (`DomainError` union) in a single `backend/src/shared/interface/problem-details.mapper.ts` to RFC 7807 `application/problem+json` responses.
- **Rationale**:
  - Satisfies Constitutional Principle II without external functional libraries.
  - Adding async chaining helpers alongside synchronous `map`/`flatMap`/`pipe`/`combine` allows use cases that query repositories and the payment gateway to remain pure Result pipelines without throwing exceptions for expected business failures.
  - A single mapper function ensures deterministic HTTP status codes (`400`, `404`, `409`, `422`, `429`, `502`, `503`) and uniform RFC 7807 fields (`type`, `title`, `status`, `detail`, `instance`, plus optional `errors` array for field validation).
- **Alternatives considered**:
  - *`neverthrow` package*: Constitution Principle II explicitly mandates a custom `Result<T, E>` in `shared/rop`.
  - *NestJS HttpException in use cases*: Violates Hexagonal Architecture and ROP rules.

## 3. Payment Gateway Sandbox Protocol

- **Decision**: Implement `HttpPaymentGatewayAdapter` in `backend/src/modules/payments/infrastructure/gateway-http.adapter.ts` implementing the `PaymentGateway` domain port against the payment provider Sandbox REST API (base URL configured via `PAYMENT_GATEWAY_BASE_URL`):
  1. **Acceptance Token & Permalink** (`GET /merchants/{publicKey}`): Fetches `presigned_acceptance.acceptance_token` and `presigned_acceptance.permalink` for `GET /api/v1/config/fees`.
  2. **Integrity Signature**: Computes `SHA-256("${reference}${amountInCents}${currency}${integritySecret}")` as a lowercase hex digest inside a dedicated domain/infrastructure service before creating the charge.
  3. **Charge Creation** (`POST /transactions` authenticated with `Bearer ${privateKey}` or public key per endpoint specification): Sends `amount_in_cents`, `currency: "COP"`, `customer_email`, `reference`, `acceptance_token`, `signature`, and `payment_method: { type: "CARD", token: cardToken, installments }`.
  4. **Bounded Polling** (`GET /transactions/{gatewayTransactionId}`): If initial status is `PENDING`, polls up to `GATEWAY_POLL_MAX_ATTEMPTS` (default `4`) with backoff (`GATEWAY_POLL_INTERVAL_MS`, default `750ms` base) before returning the current status.
  5. **Webhook Signature Verification** (`POST /api/v1/webhooks/payments`): Resolves the values specified in `signature.properties` from `data`, concatenates them with `timestamp` and `GATEWAY_EVENTS_SECRET`, computes the SHA-256 hex digest, and compares it using `crypto.timingSafeEqual` against `signature.checksum` (or header `X-Event-Checksum`).
- **Rationale**:
  - Aligns with the provider Sandbox specification while isolating all provider-specific payloads behind the `PaymentGateway` port so unit and CI tests use a deterministic `FakePaymentGatewayAdapter`.
- **Alternatives considered**:
  - *Calling the live Sandbox in CI*: Explicitly forbidden by Constitutional Principle IV.

## 4. Atomic Payment Fulfillment, Concurrency Control & Idempotency

- **Decision**:
  - **Idempotent Transaction Creation**: `transactions.idempotency_key` has a `UNIQUE` index. When `POST /api/v1/transactions` receives an existing `Idempotency-Key`, the use case returns the existing transaction (HTTP `200`/`201` with `Location` header) without inserting a new row.
  - **Pending Shipping Snapshot**: `POST /api/v1/transactions` stores the validated delivery address fields in a `shipping_snapshot` JSONB column (or dedicated columns) on the `transactions` row while status is `PENDING`. No row is inserted into `deliveries` until the transaction transitions to `APPROVED`.
  - **Atomic Fulfillment on `APPROVED`**: A single database transaction (`UnitOfWork` / `TransactionFinalizerPort`) locks the transaction row (`SELECT ... FOR UPDATE`), checks if it is already finalized (returning `Ok` idempotently if already `APPROVED`), executes `UPDATE products SET stock = stock - :qty, updated_at = NOW() WHERE id = :productId AND stock >= :qty`, and:
    - If `affected === 1`: updates `transactions.status = 'APPROVED'`, inserts the `deliveries` row (`UNIQUE(transaction_id)`), and commits.
    - If `affected === 0`: updates `transactions.status = 'ERROR'` with `gateway_status_message = 'Insufficient stock at approval time'`, commits the error state, attempts a best-effort gateway void, and returns `Err(InsufficientStockAtApproval)` mapped to HTTP `409`.
- **Rationale**:
  - Guarantees that two concurrent checkouts for the last unit in stock can never both decrement stock or create two deliveries, and duplicate webhook/polling/payment calls are 100% idempotent.
- **Alternatives considered**:
  - *Reserving/decrementing stock on `POST /api/v1/transactions`*: Explicitly forbidden by Constitutional Domain Invariants ("Stock MUST be decremented only for an approved payment").
  - *Application-level read-then-write stock check without conditional `WHERE stock >= :qty`*: Vulnerable to race conditions under concurrent requests.

## 5. Ephemeral PostgreSQL Testing Strategy

- **Decision**: Use `pg-mem` (or an ephemeral test PostgreSQL schema/container in Docker/CI) with TypeORM in repository integration tests (`*.integration.spec.ts`), plus a real PostgreSQL service container in GitHub Actions CI, ensuring repository integration tests run fast locally and against real PostgreSQL in CI.
- **Rationale**:
  - Verifies SQL queries, unique constraints (`email`, `reference`, `idempotency_key`, `transaction_id`), and atomic conditional stock updates (`stock >= quantity`) without external flakiness.
- **Alternatives considered**:
  - *Mocking the repository in all tests*: Violates Constitutional Principle IV, which requires repository integration tests against ephemeral PostgreSQL.

## 6. Infrastructure as Code (AWS)

- **Decision**: Define AWS infrastructure using Terraform in `infra/` with modular resources for:
  - Private S3 bucket + CloudFront distribution with Origin Access Control (OAC) and response headers policy (HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy) for `frontend/`.
  - ECR repository + AWS App Runner service (or ECS Fargate) with HTTPS for `backend/`.
  - RDS PostgreSQL (`db.t3.micro` / `db.t4g.micro` free-tier eligible) in private subnets/security group.
  - AWS SSM Parameter Store / Secrets Manager for `DATABASE_URL`, `GATEWAY_PRIVATE_KEY`, `GATEWAY_INTEGRITY_SECRET`, and `GATEWAY_EVENTS_SECRET`.
- **Rationale**:
  - Declarative, inspectable in code review (`terraform fmt` and `terraform validate` in CI), and directly satisfies Principle VIII.
- **Alternatives considered**:
  - *Manual AWS Console setup*: Forbidden by Principle VIII.
