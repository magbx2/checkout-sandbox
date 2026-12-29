# Implementation Plan: Single-Product Credit Card Checkout and Payment Orchestration Service

**Branch**: `001-checkout-payment-backend` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-checkout-payment-backend/spec.md`

## Summary

Implement the backend REST API (`/api/v1`) in `backend/` using Node.js 20, NestJS 10, and strict TypeScript 5 following Hexagonal Architecture (`domain`, `application`, `infrastructure`, `interface`) and Railway-Oriented Programming (`Result<T, E>` in `shared/rop`). The service exposes seeded product catalog and stock endpoints, fee and gateway acceptance terms configuration, idempotent `PENDING` transaction creation, SHA-256 signed credit card payment execution via the `PaymentGateway` port with bounded status polling, signed webhook reconciliation, and atomic delivery creation + conditional stock deduction (`stock >= quantity`) inside a single PostgreSQL transaction.

## Technical Context

**Language/Version**: TypeScript 5.x (`strict: true`, no `any`) on Node.js 20 LTS

**Primary Dependencies**: NestJS 10 (`@nestjs/common`, `@nestjs/core`, `@nestjs/config`, `@nestjs/swagger`, `@nestjs/throttler`), TypeORM 0.3 + `pg`, `class-validator`, `class-transformer`, `helmet`

**Storage**: PostgreSQL 16 (RDS PostgreSQL free-tier in AWS; Docker Compose locally; ephemeral PostgreSQL in repository integration tests)

**Testing**: Jest + Supertest + ephemeral PostgreSQL (`coverageThreshold >= 80%` global, `>= 90%` target on `domain` and `application`)

**Target Platform**: Linux container (Docker image in AWS ECR running on AWS App Runner / ECS Fargate behind HTTPS)

**Project Type**: Backend REST API package (`backend/`) within a 2-package monorepo (`backend/`, `frontend/`, `infra/`)

**Performance Goals**: `< 200ms` p95 for local read/create endpoints; bounded synchronous gateway polling (`<= 4` attempts with `750ms` base backoff); fast `200 OK` webhook acknowledgment

**Constraints**: Integer `COP` centavos only; zero PAN/CVC acceptance or persistence; RFC 7807 Problem Details for all errors; atomic `APPROVED` fulfillment (`Delivery` + `Transaction` update + `stock >= quantity` conditional decrement)

**Scale/Scope**: 6 domain modules (`products`, `customers`, `transactions`, `deliveries`, `payments`, `webhooks`), 4 persistent entities (`Product`, `Customer`, `Transaction`, `Delivery`), 10 REST endpoints under `/api/v1` plus `/docs` OpenAPI and `docs/postman/`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked and confirmed after Phase 1 design.*

| Constitutional Principle | Pre-Research Gate | Post-Design Gate | Verification Evidence |
|--------------------------|-------------------|------------------|-----------------------|
| I. Hexagonal Architecture and Dependency Direction | PASS | PASS | Every module separates `domain`, `application`, `infrastructure`, `interface`; `domain` has zero NestJS/ORM/HTTP imports; single DI binding per `*.module.ts`. |
| II. Railway-Oriented Business Flows | PASS | PASS | Custom `Result<T, E>` (`Ok`/`Err`) in `backend/src/shared/rop` with `map`, `flatMap`, `mapError`, `tap`, `pipe`, `combine`; discriminated `DomainError` union mapped in one `problem-details.mapper.ts`. |
| III. Clean, Strictly Typed Code | PASS | PASS | `tsconfig.json` strict mode, ESLint + Prettier + commitlint + Husky, configurable fees (`BASE_FEE_IN_CENTS`, `DELIVERY_FEE_IN_CENTS`) with zero magic numbers. |
| IV. Testability and Enforced Coverage | PASS | PASS | Jest `coverageThreshold` set to 80% global (90%+ domain/use-cases), port doubles, Supertest controller tests, ephemeral PostgreSQL integration tests, fake gateway adapter in CI. |
| V. Sensitive Data Protection | PASS | PASS | Only `cardToken` accepted; at most `card_brand` and `card_last4` stored; structured PII-masking logger; `.env.example` without secrets and `.env` in `.gitignore`. |
| VI. OWASP-Aligned Security | PASS | PASS | Helmet headers, restricted CORS, NestJS Throttler on write endpoints, strict `class-validator` (`whitelist: true`, `forbidNonWhitelisted: true`), `Idempotency-Key`, webhook SHA-256 signature verification, `npm audit` in CI. |
| VII. Correct HTTP and API Design | PASS | PASS | Versioned `/api/v1`, plural nouns, exact status codes (`200`, `201` + `Location`, `400`, `404`, `409`, `422`, `429`, `502`, `503`), integer `COP` centavos, Swagger at `/docs`, Postman collection in `docs/postman/`. |
| VIII. Infrastructure as Code and Reproducible Delivery | PASS | PASS | Terraform in `infra/` (S3 + CloudFront OAC, ECR + App Runner/ECS Fargate, RDS PostgreSQL, SSM/Secrets Manager), GitHub Actions CI/CD, idempotent migrations and 6-product seed. |
| IX. Documentation and Operational Transparency | PASS | PASS | Root `README.md` with Mermaid hexagonal, flow, and ER diagrams, single-command `docker compose up`, Sandbox cards, coverage summary, and AI usage documentation. |
| X. Git Workflow and Responsible AI Assistance | PASS | PASS | Feature branches/PRs, Conventional Commits, no evaluator company name in repo metadata or README. |
| XI. Mobile-First Product Experience and Resilience | PASS | PASS | Backend supports reload recovery via `GET /api/v1/transactions/:id` and authoritative stock refresh via `GET /api/v1/products`. |

## Project Structure

### Documentation (this feature)

```text
specs/001-checkout-payment-backend/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/
│   └── openapi.yaml     # Phase 1 OpenAPI 3.1 contract
└── tasks.md             # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root)

```text
backend/
├── Dockerfile
├── jest.config.ts
├── package.json
├── tsconfig.json
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── config/
│   │   └── env.config.ts
│   ├── shared/
│   │   ├── rop/
│   │   │   └── result.ts
│   │   ├── domain/
│   │   │   ├── domain-error.ts
│   │   │   ├── clock.port.ts
│   │   │   └── id-generator.port.ts
│   │   ├── infrastructure/
│   │   │   ├── system-clock.adapter.ts
│   │   │   ├── uuid-generator.adapter.ts
│   │   │   ├── logger/
│   │   │   │   └── pii-masking.logger.ts
│   │   │   └── persistence/
│   │   │       ├── data-source.ts
│   │   │       ├── migrations/
│   │   │       └── seeds/
│   │   │           └── product.seeder.ts
│   │   └── interface/
│   │       ├── problem-details.mapper.ts
│   │       └── problem-details.filter.ts
│   └── modules/
│       ├── products/
│       │   ├── domain/
│       │   ├── application/
│       │   ├── infrastructure/
│       │   ├── interface/
│       │   └── products.module.ts
│       ├── customers/
│       │   ├── domain/
│       │   ├── application/
│       │   ├── infrastructure/
│       │   ├── interface/
│       │   └── customers.module.ts
│       ├── transactions/
│       │   ├── domain/
│       │   ├── application/
│       │   ├── infrastructure/
│       │   ├── interface/
│       │   └── transactions.module.ts
│       ├── deliveries/
│       │   ├── domain/
│       │   ├── application/
│       │   ├── infrastructure/
│       │   ├── interface/
│       │   └── deliveries.module.ts
│       ├── payments/
│       │   ├── domain/
│       │   │   ├── payment-gateway.port.ts
│       │   │   └── integrity-signature.service.ts
│       │   ├── application/
│       │   ├── infrastructure/
│       │   │   ├── gateway-http.adapter.ts
│       │   │   └── fake-payment-gateway.adapter.ts
│       │   ├── interface/
│       │   └── payments.module.ts
│       └── webhooks/
│           ├── domain/
│           ├── application/
│           ├── infrastructure/
│           ├── interface/
│           └── webhooks.module.ts
└── test/
    ├── unit/
    ├── integration/
    └── controller/

docs/
└── postman/
    └── checkout-sandbox.postman_collection.json

infra/
├── main.tf
├── variables.tf
├── outputs.tf
├── backend.tf
└── frontend.tf

docker-compose.yml
.env.example
README.md
```

**Structure Decision**: Monorepo layout with `backend/` organized strictly by domain module (`products`, `customers`, `transactions`, `deliveries`, `payments`, `webhooks`) and four hexagonal layers (`domain`, `application`, `infrastructure`, `interface`) per module, plus `shared/rop` for `Result<T, E>`, `docs/postman/` for the exported Postman collection, and `infra/` for AWS Terraform definitions.

## Complexity Tracking

No constitutional violations exist; all 11 Core Principles and Domain Invariants are satisfied directly without exceptions.
