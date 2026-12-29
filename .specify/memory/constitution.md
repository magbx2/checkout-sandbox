<!--
Sync Impact Report
==================
Version change: unversioned scaffold -> 1.0.0
Modified principles:
- Template Principle 1 -> I. Hexagonal Architecture and Dependency Direction
- Template Principle 2 -> II. Railway-Oriented Business Flows
- Template Principle 3 -> III. Clean, Strictly Typed Code
- Template Principle 4 -> IV. Testability and Enforced Coverage
- Template Principle 5 -> V. Sensitive Data Protection
Added principles and sections:
- VI. OWASP-Aligned Security
- VII. Correct HTTP and API Design
- VIII. Infrastructure as Code and Reproducible Delivery
- IX. Documentation and Operational Transparency
- X. Git Workflow and Responsible AI Assistance
- XI. Mobile-First Product Experience and Resilience
- Domain and Product Invariants
- Delivery and Compliance Workflow
Removed sections: none (initial ratification replacing template placeholders)
Templates requiring updates:
- .specify/templates/plan-template.md: ✅ compatible (Constitution Check reads this file at runtime)
- .specify/templates/spec-template.md: ✅ compatible
- .specify/templates/tasks-template.md: ✅ compatible
Follow-up TODOs: none
-->

# Checkout Sandbox Monorepo Constitution

## Core Principles

### I. Hexagonal Architecture and Dependency Direction
The monorepo MUST contain two packages: `backend/` (Node.js, NestJS, and
TypeScript) and `frontend/` (React and TypeScript SPA). The backend MUST use
Hexagonal Architecture (Ports and Adapters). Every module MUST separate code
into four layers: `domain` (entities, value objects, and port interfaces),
`application` (use cases), `infrastructure` (adapters including ORM
repositories, payment gateway HTTP client, clock, and ID generator), and
`interface` (controllers and DTOs). The backend MUST be organized into the
`products`, `customers`, `transactions`, `deliveries`, `payments` (exposing
the `PaymentGateway` port), and `webhooks` modules. Dependency direction is
strict: `domain` MUST NOT import anything from NestJS, the ORM, or HTTP
libraries; `application` MUST depend only on `domain`; controllers in
`interface` MUST contain no business logic and MUST only validate input,
invoke a use case, and translate the output to HTTP. Each module MUST wire
ports to adapters in a single dependency-injection composition file. This
ensures every business rule is testable in isolation and replaceable at the
adapter boundary.

### II. Railway-Oriented Business Flows
The backend MUST define a custom `Result<T, E>` type (`Ok`/`Err`) in
`shared/rop` providing `map`, `flatMap`, `mapError`, `tap`, `pipe`, and
`combine`. Application use cases MUST be implemented as chains of steps that
return `Result` values and MUST NOT throw exceptions for expected business
outcomes. Domain errors MUST be modeled as discriminated unions (including
`ProductNotFound`, `InsufficientStock`, `InvalidCardToken`,
`GatewayDeclined`, and `GatewayUnavailable`). A single function in the
`interface` layer MUST map every domain error to its corresponding HTTP
status code and an RFC 7807 Problem Details response body. This makes all
control flows explicit, type-safe, and verifiable during code review.

### III. Clean, Strictly Typed Code
TypeScript MUST run in strict mode across `backend/` and `frontend/`, and the
use of `any` is forbidden. ESLint, Prettier, commitlint, and Husky MUST be
configured and enforced on repository commits. Functions MUST remain small
and follow a single responsibility, identifiers MUST reveal intent, and the
codebase MUST contain no obvious comments, no dead code, and no magic numbers
(fees, thresholds, and limits MUST come from typed configuration). SOLID and
DRY principles MUST be applied pragmatically without speculative
abstractions: the simplest implementation that satisfies all requirements
MUST be chosen.

### IV. Testability and Enforced Coverage
Both `backend/` and `frontend/` MUST use Jest with a global
`coverageThreshold` of at least 80% across lines, branches, functions, and
statements so CI fails automatically if coverage drops, while `domain` and
`application` use cases MUST target 90% or higher coverage. Backend suites
MUST include unit tests for domain logic and use cases using port test
doubles (covering the happy path and every error branch), controller tests
with Supertest, and repository integration tests against an ephemeral
PostgreSQL instance. Frontend suites MUST use Jest, React Testing Library,
and MSW to test reducers/slices, selectors, thunks, validations, hooks, and
components. CI MUST never call the real payment gateway and MUST use a fake
gateway adapter instead. A coverage summary table MUST be published in the
root `README.md`.

### V. Sensitive Data Protection
Full credit card numbers and CVC codes MUST never reach the backend, MUST NOT
be written to logs or the database, and MUST NOT be stored in `localStorage`
or persisted Redux state. The frontend MUST tokenize card data directly
against the payment gateway using the gateway public key and send only the
resulting token to the backend. The backend MUST persist at most the card
brand and last 4 digits. Private keys, integrity secrets, and webhook event
secrets MUST live exclusively in environment variables (and in AWS Secrets
Manager or SSM Parameter Store in cloud environments). The repository MUST
provide `.env.example` without real secrets, list `.env` in `.gitignore`, and
never commit credentials. Application logs MUST be structured, mask PII, and
never output tokens or card details.

### VI. OWASP-Aligned Security
Production endpoints MUST enforce HTTPS. The backend API MUST configure
Helmet security headers (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`,
`Referrer-Policy`, and `Content-Security-Policy`), and CloudFront MUST
configure equivalent security headers for the frontend. CORS MUST be
restricted to the configured frontend origin, and write endpoints MUST
enforce rate limiting via NestJS Throttler. All incoming payloads MUST be
validated and sanitized with `class-validator` using `whitelist: true` and
`forbidNonWhitelisted: true`, database access MUST use parameterized ORM
queries, and error responses MUST never leak stack traces or internal
details. Transaction creation and payment processing endpoints MUST enforce
idempotency via the `Idempotency-Key` header. Incoming gateway webhooks MUST
verify cryptographic event signatures before execution, and CI MUST execute
`npm audit`.

### VII. Correct HTTP and API Design
The REST API MUST be versioned under `/api/v1`, use plural resource nouns,
apply semantic HTTP methods, and return accurate status codes (`200`, `201`,
`400`, `404`, `409`, `422`, `429`, `502`, and `503`). Resource creation
responses (`201`) MUST include a `Location` header, and collection endpoints
MUST support pagination where applicable. All monetary amounts MUST be
represented and stored as integer cents in `COP` (`centavos`), never as
floating-point numbers. Interactive Swagger/OpenAPI documentation MUST be
served at `/docs`, an exported Postman collection MUST be committed under
`docs/postman/`, and both MUST be linked from `README.md`.

### VIII. Infrastructure as Code and Reproducible Delivery
All cloud resources MUST run on AWS and be defined as Infrastructure as Code
using Terraform or AWS CDK in `infra/`. The frontend MUST deploy to a private
S3 bucket fronted by CloudFront with Origin Access Control (OAC), HTTPS, and
security headers. The backend MUST be built as a Docker image stored in ECR
and executed on an HTTPS-enabled managed container service (AWS App Runner or
ECS Fargate). Persistence MUST use an RDS PostgreSQL instance eligible for
the AWS free tier, with secrets managed in AWS Secrets Manager or SSM
Parameter Store. GitHub Actions CI/CD MUST run linting, typechecking, test
suites with coverage thresholds, builds, and automated deployment from
`main`. Database migrations and sample product seeding MUST execute
automatically and idempotently. The public frontend URL MUST be delivered and
configured against the deployed backend API.

### IX. Documentation and Operational Transparency
The root `README.md` MUST document the project description, hexagonal and
request-flow architecture diagrams, a Mermaid ER data-model diagram, key
architectural decisions and trade-offs, single-command local execution via
`docker compose`, environment variables, API endpoints with links to `/docs`
Swagger and `docs/postman/`, Sandbox test cards, coverage summary tables,
deployed public URLs, and a transparent account of how AI tools (Spec Kit and
coding assistants) were used during development.

### X. Git Workflow and Responsible AI Assistance
Development MUST follow a one-branch-per-feature and one-Pull-Request-per-
branch workflow with small, frequent commits formatted according to
Conventional Commits so the repository history reflects real, incremental
progress. The repository MUST be public, and its name, description, and
`README.md` MUST NOT contain the evaluating company's name. Every AI-assisted
artifact or code change MUST pass human verification against all
constitutional checks before merge.

### XI. Mobile-First Product Experience and Resilience
The frontend UI MUST be designed mobile-first starting at a `375x667` CSS px
viewport (iPhone SE 2020) with zero horizontal scroll or overflow, scaling to
tablet and desktop layouts with CSS Flexbox or Grid. The user journey MUST
implement the 5-screen flow: Product -> Card and Delivery -> Summary
(backdrop) -> Final Status -> Product with updated stock. The application
MUST survive page reloads by restoring the active step, non-sensitive form
fields, and any pending transaction ID while never persisting sensitive card
data or submitting duplicate charges. Product images MUST use optimized WebP
assets, explicit width/height dimensions, and lazy loading to prevent layout
shifts.

## Domain and Product Invariants

Payment execution and stock management MUST enforce the following invariants:

1. **Mandatory payment sequence**: The backend MUST first persist the
   transaction in `PENDING` status, then invoke the `PaymentGateway` port,
   then update the transaction status to `APPROVED`, `DECLINED`, `ERROR`, or
   `VOIDED`, and only when the status is `APPROVED` create the delivery
   record and decrement product stock atomically inside a single database
   transaction.
2. **Concurrency-safe stock decrement**: Stock MUST only be decremented on an
   approved payment using a conditional atomic update (`stock >= quantity`)
   so concurrent checkouts can never oversell inventory.
3. **Resilient reconciliation and idempotency**: If the payment gateway times
   out or fails to respond, the transaction MUST remain `PENDING` and be
   reconcilable through both status polling and signed webhook events;
   finalization of transaction state, delivery creation, and stock deduction
   MUST be strictly idempotent.

## Delivery and Compliance Workflow

Every feature branch and Pull Request MUST satisfy the following Definition
of Done before merge:

- Linting and strict TypeScript type checks pass with zero errors in both
  `backend/` and `frontend/`.
- Automated test suites pass and meet or exceed the enforced `80%` global
  `coverageThreshold` (`90%+` target for domain and use cases).
- Swagger/OpenAPI annotations, exported Postman definitions, or frontend UI
  tests are updated to reflect any contract or behavior changes.
- `README.md` diagrams, endpoint tables, coverage tables, and operational
  instructions are updated in the same Pull Request.
- Code review explicitly verifies dependency direction, ROP error handling,
  secret and PII boundaries, idempotency, and atomic stock updates.

## Governance

This constitution supersedes ad-hoc conventions across the monorepo. Any
exception to a principle MUST be justified in writing in the Pull Request
description, detailing the technical reason, blast radius, and remediation
plan, and MUST be approved during Pull Request review.

Amendments to this constitution MUST be proposed via Pull Request, update
`.specify/memory/constitution.md`, include a rationale for the change, and
increment the semantic version as follows:

- **MAJOR**: Removes or redefines an existing principle or invariant in a
  backward-incompatible manner.
- **MINOR**: Adds a new principle, section, or materially expanded mandatory
  check.
- **PATCH**: Clarifies wording, fixes formatting, or refines guidance without
  changing compliance rules.

Compliance is reviewed on every Pull Request against the Definition of Done
and the eleven Core Principles above.

**Version**: 1.0.0 | **Ratified**: 2026-12-10 | **Last Amended**: 2026-12-10
