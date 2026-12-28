# Checkout Sandbox

Mobile-first single-product checkout for credit card payments, built as a two-package
monorepo: a NestJS backend that orchestrates the payment gateway and inventory, and a
React SPA that guides shoppers through the 5-screen checkout flow.

The repository follows Hexagonal Architecture, Railway-Oriented Programming on the
backend, a strict TypeScript configuration in both packages, and enforced coverage gates.

## Architecture

```mermaid
flowchart LR
  User[Usuario móvil] --> SPA[React SPA]
  SPA -->|/api/v1| API[NestJS API]
  SPA -->|tokenización directa| Gateway[Payment Gateway Sandbox]
  API -->|cargo y consulta| Gateway
  API --> DB[(PostgreSQL)]
```

```mermaid
flowchart TB
  subgraph Interface
    Controllers[Controllers + DTOs]
  end
  subgraph Application
    UseCases[Use cases returning Result T,E]
  end
  subgraph Domain
    Entities[Entities + Ports]
  end
  subgraph Infrastructure
    ORM[TypeORM repositories]
    HTTP[Gateway HTTP adapter]
  end
  Controllers --> UseCases
  UseCases --> Entities
  ORM -.implements.-> Entities
  HTTP -.implements.-> Entities
```

```mermaid
erDiagram
  PRODUCTS ||--o{ TRANSACTIONS : "ordered in"
  CUSTOMERS ||--o{ TRANSACTIONS : "places"
  PRODUCTS ||--o{ DELIVERIES : "fulfilled in"
  CUSTOMERS ||--o{ DELIVERIES : "receives"
  TRANSACTIONS ||--o| DELIVERIES : "generates on APPROVED"
```

## Monorepo layout

```text
backend/    NestJS 10 REST API (products, customers, transactions, deliveries, payments, webhooks)
frontend/   React 18 + Vite + Redux Toolkit SPA
infra/      Optional Terraform for S3 + CloudFront, ECR + App Runner, RDS PostgreSQL and SSM
docs/       Exported Postman collection and deployment guides
render.yaml  Render Blueprint (static site + API web service + Postgres)
```

## Quickstart

Prerequisites: Node.js 22+, npm 10+, Docker and Docker Compose v2.

```bash
cp .env.example .env
docker compose up --build
```

- API health: `http://localhost:3000/api/v1/health`
- Swagger UI: `http://localhost:3000/docs`
- SPA: `http://localhost:5173`
- Postman: `docs/postman/checkout-sandbox.postman_collection.json`

`docker compose` reads the root `.env` automatically. The Compose stack starts PostgreSQL, applies migrations, seeds six demo products
(including one low-stock item with `stock = 1` and one out-of-stock item), and runs
out of the box in deterministic `fake` gateway mode with `.env.example`. For real
sandbox payments set `PAYMENT_GATEWAY_DRIVER=http`, fill the `PAYMENT_GATEWAY_*` values
and `VITE_GATEWAY_*` variables from the provider dashboard, then rebuild; the backend
refuses to start in `http` mode while required values are missing or placeholders.

### Live deployment

- SPA: <https://checkout-sandbox-frontend.onrender.com>
- API health: <https://checkout-sandbox-backend.onrender.com/api/v1/health>
- Public Swagger UI: <https://checkout-sandbox-backend.onrender.com/docs>
- Postman collection: [`docs/postman/checkout-sandbox.postman_collection.json`](./docs/postman/checkout-sandbox.postman_collection.json)

> The Render services must have the `PAYMENT_GATEWAY_*` backend secrets and
> `VITE_GATEWAY_*` frontend variables configured in the dashboard for the live app to
> run against the UAT sandbox. For a deterministic demo without credentials, set
> `PAYMENT_GATEWAY_DRIVER=fake`.

### Local commands

```bash
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend run test:cov   # requires TEST_DATABASE_URL + RUN_INTEGRATION_TESTS=true for the 80% gate
npm --prefix backend run test:integration
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run test:cov
npm --prefix frontend run build
```

Backend coverage includes PostgreSQL integration tests. Start a disposable database
and pass its URL as shown in [Test coverage](#test-coverage) before running
`test:cov`; without it the integration suites are skipped and the Jest threshold fails.

## Deploying to Render

The repository includes a [Render Blueprint](./render.yaml) that provisions a Vite
static site, a NestJS web service and a Render Postgres database in one sync. The
Blueprint wires the service URLs with `RENDER_EXTERNAL_URL`, injects `DATABASE_URL`,
runs migrations and the idempotent product seed on backend bootstrap, and enables the
SPA fallback rewrite.

1. Push the `development` branch to GitHub.
2. In the Render Dashboard, choose **New → Blueprint** and select the repository.
3. Keep the `development` branch and click **Apply**.
4. Wait for the backend and frontend builds, then open the static site URL.

The Blueprint defaults to the real UAT sandbox (`PAYMENT_GATEWAY_DRIVER=http`) and
declares `PAYMENT_GATEWAY_BASE_URL`, `PAYMENT_GATEWAY_PUBLIC_KEY`,
`PAYMENT_GATEWAY_PRIVATE_KEY`, `PAYMENT_GATEWAY_INTEGRITY_SECRET`,
`PAYMENT_GATEWAY_EVENTS_SECRET`, `VITE_GATEWAY_BASE_URL` and `VITE_GATEWAY_PUBLIC_KEY`
as `sync: false`, so Render prompts for them on sync and keeps them out of the
repository. Set the backend to `fake` and leave the gateway values empty if you want a
deterministic demo without credentials. The Blueprint defaults to Render's free plans;
see the guide for the 30-day Postgres expiry and cold starts. See
[`docs/deploy-render.md`](./docs/deploy-render.md) for URL wiring, gateway
credentials, custom domains, free-plan caveats and troubleshooting.

```bash
# Validate the Blueprint (requires the Render CLI)
render blueprints validate
```

## Environment variables

| Variable | Purpose | Default |
|----------|---------|---------|
| `DATABASE_URL` | PostgreSQL connection string (host `postgres` inside Compose) | `postgres://checkout:checkout@postgres:5432/checkout` |
| `POSTGRES_USER` | PostgreSQL user created by the Compose database | `checkout` |
| `POSTGRES_PASSWORD` | PostgreSQL password created by the Compose database | `checkout` |
| `POSTGRES_DB` | PostgreSQL database name | `checkout` |
| `POSTGRES_PORT` | Host port forwarded to PostgreSQL | `5432` |
| `PORT` | API port inside and outside the container | `3000` |
| `FRONTEND_PORT` | Host port for the SPA container | `5173` |
| `FRONTEND_ORIGIN` | CORS allowlist and seeded image origin | `http://localhost:5173` |
| `DATABASE_MIGRATE` | Run idempotent migrations on backend bootstrap | `true` |
| `DATABASE_LOGGING` | Enable TypeORM query logging | `false` |
| `BASE_FEE_IN_CENTS` | Fixed base fee in COP centavos | `300000` |
| `DELIVERY_FEE_IN_CENTS` | Fixed delivery fee in COP centavos | `800000` |
| `PAYMENT_GATEWAY_BASE_URL` | Payment gateway API base URL from the provider dashboard | required in `http` mode |
| `PAYMENT_GATEWAY_PUBLIC_KEY` | Gateway public key (`pub_test_...`, `pub_stagtest_...` or `pub_prod_...`) | required in `http` mode |
| `PAYMENT_GATEWAY_PRIVATE_KEY` | Gateway private key (`prv_test_...`, `prv_stagtest_...` or `prv_prod_...`) | required in `http` mode |
| `PAYMENT_GATEWAY_INTEGRITY_SECRET` | Gateway integrity secret (`test_integrity_...`, `stagtest_integrity_...` or `prod_integrity_...`) | required in `http` mode |
| `PAYMENT_GATEWAY_EVENTS_SECRET` | Gateway events secret (`test_events_...`, `stagtest_events_...` or `prod_events_...`) | required in `http` mode |
| `PAYMENT_GATEWAY_DRIVER` | `fake` for local/CI or `http` for the real gateway API | `fake` |
| `GATEWAY_POLL_MAX_ATTEMPTS` | Bounded payment polling attempts | `4` |
| `GATEWAY_POLL_INTERVAL_MS` | Base polling backoff | `750` |
| `VITE_API_BASE_URL` | SPA API base URL baked at build time | `http://localhost:3000/api/v1` |
| `VITE_GATEWAY_BASE_URL` | Gateway URL used for card tokenization | required for real tokenization |
| `VITE_GATEWAY_PUBLIC_KEY` | Gateway public key used in the browser | required for real tokenization |
| `VITE_POLL_INTERVAL_MS` | SPA polling interval | `1500` |
| `VITE_POLL_MAX_ATTEMPTS` | SPA polling attempts | `8` |

Never commit `.env`. Only `.env.example` is versioned.

## API endpoints (`/api/v1`)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Load-balancer health check |
| `GET` | `/products` | Seeded catalog with live stock |
| `GET` | `/products/:id` | Product detail (`404` Problem Details when missing) |
| `GET` | `/config/fees` | Base fee, delivery fee, currency and acceptance terms |
| `POST` | `/transactions` | Create a `PENDING` transaction (`Idempotency-Key` required) |
| `GET` | `/transactions/:id` | Status, amounts, product, masked card and delivery |
| `POST` | `/transactions/:id/payments` | Execute the card payment against the gateway |
| `POST` | `/webhooks/payments` | Signed, idempotent gateway event reconciliation |
| `GET` | `/customers/:id` | Read-only customer representation |
| `GET` | `/deliveries/:id` | Read-only delivery representation |

All errors use RFC 7807 `application/problem+json` with `type`, `title`, `status`,
`detail`, `instance` and `code`.

### Payment guarantees

- Stock is decremented only when a payment is approved, through a conditional
  `UPDATE ... WHERE stock >= quantity` inside the same database transaction that
  creates the delivery and flips the status to `APPROVED`.
- Concurrent approvals for the last unit produce exactly one `APPROVED` transaction;
  the loser is recorded as `ERROR` with `Insufficient stock at approval time` and HTTP
  `409`, and a best-effort void is attempted.
- Duplicate `Idempotency-Key` values return the original transaction. Duplicate
  payments and webhooks are idempotent because terminal transactions are never
  re-finalized.
- Full PANs and CVCs never reach the API; only `card_brand` and `card_last4` are stored.

## Sandbox test cards

The bundled fake gateway maps token substrings to outcomes, so local and CI runs are
deterministic:

| Token | Outcome |
|-------|---------|
| `tok_test_approved_4242` | `APPROVED` with a delivery and stock deduction |
| `tok_test_declined_0002` | `DECLINED`, stock unchanged |
| `tok_test_error_0001` | `ERROR`, stock unchanged |
| `tok_test_voided_0001` | `VOIDED`, stock unchanged |
| `tok_test_pending_0001` | `PENDING`, reconciled by polling or webhook |

For the real gateway API (sandbox, UAT sandbox or production) use the credentials and
base URL from your provider dashboard and set `PAYMENT_GATEWAY_DRIVER=http`.


## Frontend (5-screen mobile-first SPA)

```mermaid
flowchart LR
  S1[1. Producto] -->|"Pagar con tarjeta de crédito"| S2[2. Tarjeta y entrega]
  S2 -->|tokeniza y guarda solo brand + last4| S3[3. Resumen del pago]
  S3 -->|"Pagar" + Idempotency-Key| S4[4. Estado final]
  S4 -->|"Volver a la tienda"| S5[5. Catálogo con stock del servidor]
  S4 -->|"Reintentar pago"| S2
```

| Screen | Route | Highlights |
|--------|-------|------------|
| Product | `/` | Skeletons, empty/error states, quantity bound to stock, `"Agotado"` disabled at `stock = 0` |
| Card & delivery | `/checkout/details` | Accessible dialog, focus trap, `Escape`, live brand logo, 4-digit grouping, Luhn/expiry/CVC and Colombian phone validation with `aria-live` |
| Summary | `/checkout/summary` | Material backdrop, itemized COP totals, masked card, terms link and `"Pagar"` loading state |
| Final status | `/checkout/status` | Distinct `APPROVED` / `DECLINED` / `ERROR` / `PENDING` / `VOIDED` views, reference, total, `"Reintentar pago"` and `"Volver a la tienda"` |
| Updated catalog | `/` | Re-fetches `GET /api/v1/products` so stock always comes from the server |

State is organized in four Redux Toolkit slices (`products`, `checkout`, `payment`, `ui`).
`redux-persist` stores only safe checkout progress: selected product and quantity,
customer and delivery fields, fee configuration, card brand/last 4, idempotency key,
transaction reference/status and amounts. PAN, CVC, cardholder data and the gateway
token never enter Redux or `localStorage`; the token lives only in the in-memory
`volatileCardSession` closure. Reloading before payment returns the shopper to the
details modal, while reloading after transaction creation reconciles the `PENDING`
transaction through `GET /api/v1/transactions/:id`.

### Real gateway mode

`.env.example` defaults to `PAYMENT_GATEWAY_DRIVER=fake` so the local demo works
without credentials. To exercise the real sandbox, set the driver and replace the
placeholder values with the base URL, keys and secrets from your payment provider
dashboard:

```dotenv
PAYMENT_GATEWAY_DRIVER=http
PAYMENT_GATEWAY_BASE_URL=https://sandbox.gateway.example/v1
PAYMENT_GATEWAY_PUBLIC_KEY=pub_test_replace_me
PAYMENT_GATEWAY_PRIVATE_KEY=prv_test_replace_me
PAYMENT_GATEWAY_INTEGRITY_SECRET=test_integrity_replace_me
PAYMENT_GATEWAY_EVENTS_SECRET=test_events_replace_me
VITE_GATEWAY_BASE_URL=https://sandbox.gateway.example/v1
VITE_GATEWAY_PUBLIC_KEY=pub_test_replace_me
```

Use the same base URL for `PAYMENT_GATEWAY_BASE_URL` and `VITE_GATEWAY_BASE_URL` and
the same public key for `PAYMENT_GATEWAY_PUBLIC_KEY` and `VITE_GATEWAY_PUBLIC_KEY`, then
rebuild so the frontend receives the browser configuration:

```bash
docker compose up --build
```

The base URL is always explicit; it is not inferred from the keys. The public key is
safe to expose in the browser bundle; private key, integrity secret and events secret
must stay on the backend.

The backend refuses to start in `http` mode when any required `PAYMENT_GATEWAY_*` value
is missing or still a placeholder (including `mock`), or when the keys mix test, UAT and
production prefixes. Card validation in the SPA is generic (VISA/MasterCard prefix,
length and Luhn checksum); there is no card-number allowlist. Any valid VISA or
MasterCard test card accepted by the provider is tokenized directly from the browser,
and the provider decides whether the charge is approved or declined. The API only ever
receives the resulting token. Hardcoded numbers exist exclusively in the local mock
adapter used for demos and tests, never in the real gateway path.

Card tokenization runs directly from the browser. When `VITE_GATEWAY_PUBLIC_KEY` and
`VITE_GATEWAY_BASE_URL` are configured the SPA calls the gateway tokenization endpoint;
when the public key is empty or a placeholder the SPA uses deterministic local mock
tokens. Mock card `4242 4242 4242 4242` is approved and `4111 1111 1111 1111` is
declined, matching the documented sandbox cards. Numbers ending in `0002` decline,
those ending in `0001` return an error, and any other valid Luhn number is approved.

Frontend verification:

```bash
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run test:cov
npm --prefix frontend run build
```

## Test coverage

Backend suite: **100 tests** across unit, controller, architecture and PostgreSQL
integration tests. Frontend suite: **62 tests** covering validations, slices, thunks,
storage persistence, route guards, accessibility and all 5 screens.

| Package | Statements | Branches | Functions | Lines |
|---------|-----------|----------|-----------|-------|
| backend | 96.48% | 86.72% | 94.48% | 96.38% |
| frontend | 97.04% | 87.77% | 95.56% | 97.53% |

Coverage thresholds are enforced by Jest at 80% globally and 90% for backend domain and
application layers. Integration tests connect to an ephemeral PostgreSQL database:

```bash
docker run -d --rm --name payment-gateway-test-postgres \
  -e POSTGRES_USER=checkout -e POSTGRES_PASSWORD=checkout -e POSTGRES_DB=checkout_test \
  -p 5433:5432 postgres:16-alpine
TEST_DATABASE_URL=postgres://checkout:checkout@localhost:5433/checkout_test \
  npm --prefix backend run test:integration
```

## Infrastructure and delivery

`render.yaml` is the primary deployment definition: a Render Static Site for the SPA, a
Render Web Service for the API and a Render Postgres database, all wired with Blueprint
references. Render deploys pushes to `development` after the GitHub Actions checks
pass. If you later move the deployment to `main`, update `branch` in `render.yaml` and
the workflow triggers.

`infra/` remains as an optional AWS alternative. It provisions a private S3 bucket
behind CloudFront with OAC and security headers, an ECR repository plus App Runner
service over HTTPS, a free-tier eligible RDS PostgreSQL instance, and SSM parameters for
`DATABASE_URL` and gateway secrets. GitHub Actions runs lint, typecheck, coverage,
`npm audit` and the Docker build; it does not deploy the AWS stack automatically.

## Trade-offs

- **Render Blueprint as the managed deployment path** keeps the frontend on a CDN and
  the API on a managed Node runtime; the optional App Runner stack trades that
  simplicity for AWS-specific networking control.
- **Fake gateway adapter as the default** makes local and CI runs deterministic; the real
  payment real gateway adapter is enabled explicitly.
- **Server-side polling** is bounded to stay inside an HTTP request lifecycle; slower
  outcomes are recovered through `GET /transactions/:id` or signed webhooks.
- **Shipping snapshot on the transaction** defers delivery creation until approval, so
  declined or pending transactions never leave partial fulfillment rows.

## AI assistance

AI assistance was used to draft and review specifications, implementation, and tests.
Every generated change was validated with lint, strict typechecking, automated tests,
and coverage gates before being committed.
