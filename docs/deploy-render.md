# Deploying to Render

This repository ships a [Render Blueprint](https://render.com/docs/infrastructure-as-code)
at `render.yaml`. One sync provisions the frontend, the API and the database:

```mermaid
flowchart LR
  Browser -->|HTTPS| Frontend["checkout-sandbox-frontend\nStatic Site (Vite CDN)"]
  Browser -->|fetch /api/v1| Backend["checkout-sandbox-backend\nWeb Service (NestJS)"]
  Backend -->|DATABASE_URL| DB[("checkout-sandbox-db\nRender Postgres")]
  Backend -->|tokenization / charge| Gateway[Payment Gateway]
```

| Resource | Render type | Details |
|----------|-------------|---------|
| `checkout-sandbox-frontend` | Static Site | Builds `frontend/` with Vite, publishes `dist/`, rewrites SPA routes to `index.html` |
| `checkout-sandbox-backend` | Web Service (Node) | Builds `backend/` with `tsc`, runs `node dist/main.js` on `$PORT` |
| `checkout-sandbox-db` | Render Postgres 16 | Internal-only network access (`ipAllowList: []`) |

## One-time setup

1. Push this repository (including `render.yaml`) to GitHub.
2. In the Render Dashboard, select **New → Blueprint**.
3. Pick the repository and the `development` branch, review the resources and click
   **Apply**. The branch must exist on the remote before the Blueprint sync; push it
   with `git push -u origin development` if needed.
4. The Blueprint deploys in real UAT sandbox mode (`PAYMENT_GATEWAY_DRIVER=http`).
   Render prompts for the five backend values (`PAYMENT_GATEWAY_BASE_URL`,
   `PAYMENT_GATEWAY_PUBLIC_KEY`, `PAYMENT_GATEWAY_PRIVATE_KEY`,
   `PAYMENT_GATEWAY_INTEGRITY_SECRET`, `PAYMENT_GATEWAY_EVENTS_SECRET`) and the
   frontend `VITE_GATEWAY_BASE_URL` and `VITE_GATEWAY_PUBLIC_KEY` because they are
   declared with `sync: false`. For a deterministic demo without credentials, set
   `PAYMENT_GATEWAY_DRIVER=fake` and leave the gateway values empty; the live
   deployment is currently running in that demo mode until the values are added in
   the dashboard.
5. Wait for both builds to finish. Render may deploy the backend twice: the first
   deploy creates the service, then Render resolves the frontend URL into
   `FRONTEND_ORIGIN` and redeploys it. If the frontend was built before the backend
   URL existed, redeploy the frontend once (or run a Blueprint sync).
6. Open the static site URL. For the checked-in deployment:
   - SPA: <https://checkout-sandbox-frontend.onrender.com>
   - API health: <https://checkout-sandbox-backend.onrender.com/api/v1/health>
   - Swagger UI: <https://checkout-sandbox-backend.onrender.com/docs>

### How the URLs are wired

Service URLs are not committed. The Blueprint uses cross-service references:

| Variable | Service | Source |
|----------|---------|--------|
| `BACKEND_URL` | frontend (build time) | backend `RENDER_EXTERNAL_URL` |
| `VITE_API_BASE_URL` | frontend (build time) | `${BACKEND_URL%/}/api/v1`, set by `buildCommand` |
| `FRONTEND_ORIGIN` | backend (runtime) | frontend `RENDER_EXTERNAL_URL` |
| `DATABASE_URL` | backend (runtime) | `fromDatabase: checkout-sandbox-db` |

The frontend build command falls back to `https://checkout-sandbox-backend.onrender.com`
when `BACKEND_URL` is empty or unresolved, so the SPA never ships with a relative
`/api/v1` base URL. Update that fallback if you rename the backend service or move it
to a custom domain.

`VITE_*` values are baked into the static bundle at build time. Changing the backend
URL or any `VITE_*` value requires a frontend redeploy.

The frontend host only serves the static bundle: its `/* -> /index.html` rewrite is
what makes client-side routes work. Calling `/api/v1/*` on the frontend host returns
`index.html` by design; API requests must go to the backend host
(`https://checkout-sandbox-backend.onrender.com/api/v1/*`).

## Backend environment variables

All values below are declared in `render.yaml`; Render resolves the references by name.

| Variable | Value / source |
|----------|----------------|
| `NODE_VERSION` | `22.23.5` |
| `DATABASE_URL` | `fromDatabase` → `checkout-sandbox-db` |
| `DATABASE_MIGRATE` | `true` (migrations run on bootstrap) |
| `DATABASE_LOGGING` | `false` |
| `FRONTEND_ORIGIN` | frontend `RENDER_EXTERNAL_URL` (CORS + seeded image URLs) |
| `PAYMENT_GATEWAY_DRIVER` | `http` (set `fake` for deterministic local payments) |
| `PAYMENT_GATEWAY_BASE_URL` | `sync: false` (prompted on sync; provider API base URL) |
| `BASE_FEE_IN_CENTS` | `300000` |
| `DELIVERY_FEE_IN_CENTS` | `800000` |
| `GATEWAY_POLL_MAX_ATTEMPTS` | `4` |
| `GATEWAY_POLL_INTERVAL_MS` | `750` |
| `PAYMENT_GATEWAY_PUBLIC_KEY` | `sync: false` (prompted on sync, required in `http` mode) |
| `PAYMENT_GATEWAY_PRIVATE_KEY` | `sync: false` (prompted on sync, required in `http` mode) |
| `PAYMENT_GATEWAY_INTEGRITY_SECRET` | `sync: false` (prompted on sync, required in `http` mode) |
| `PAYMENT_GATEWAY_EVENTS_SECRET` | `sync: false` (prompted on sync, required in `http` mode) |

The product seed is idempotent (`INSERT ... OR IGNORE`) and runs on every bootstrap, so
new deploys do not duplicate catalog rows. It stores absolute image URLs built from
`FRONTEND_ORIGIN` on first insert.

## Frontend environment variables

| Variable | Value / source |
|----------|----------------|
| `NODE_VERSION` | `22.23.5` |
| `BACKEND_URL` | backend `RENDER_EXTERNAL_URL` |
| `VITE_API_BASE_URL` | `$BACKEND_URL/api/v1` (set by `buildCommand`) |
| `VITE_GATEWAY_BASE_URL` | `sync: false` (prompted on sync; provider API base URL) |
| `VITE_GATEWAY_PUBLIC_KEY` | `sync: false` (prompted on sync; public key for browser tokenization) |
| `VITE_POLL_INTERVAL_MS` | `1500` |
| `VITE_POLL_MAX_ATTEMPTS` | `8` |

## Real gateway mode

`render.yaml` is configured for the real UAT sandbox (`PAYMENT_GATEWAY_DRIVER=http`).
Add the backend base URL, public key, private key, integrity secret and events secret,
plus the frontend base URL and public key, in the Render Dashboard (or provide them
when the Blueprint prompts), then trigger a redeploy:

- Backend service:
  - `PAYMENT_GATEWAY_BASE_URL=<gateway API base URL>`
  - `PAYMENT_GATEWAY_PUBLIC_KEY=<gateway public key>`
  - `PAYMENT_GATEWAY_PRIVATE_KEY=<gateway private key>`
  - `PAYMENT_GATEWAY_INTEGRITY_SECRET=<gateway integrity secret>`
  - `PAYMENT_GATEWAY_EVENTS_SECRET=<gateway events secret>`
- Frontend service:
  - `VITE_GATEWAY_BASE_URL=<gateway API base URL>`
  - `VITE_GATEWAY_PUBLIC_KEY=<gateway public key>`

After redeploying, verify `GET /api/v1/config/fees` returns a JWT-like acceptance
token (not `fake_acceptance_token`) and that the frontend bundle does not contain
`gatewayMock:!0`; then run a sandbox payment end to end.

The base URL must match the environment of the keys (sandbox, UAT or production). It is
always explicit and is not inferred from key prefixes.

The backend refuses to start in `http` mode when a required `PAYMENT_GATEWAY_*` value is
missing, still a placeholder (including `mock`), or mixes test, UAT and production keys.

Configure the gateway events webhook URL as
`https://<backend-host>/api/v1/webhooks/payments` and use the same events secret from your
provider dashboard.

Secrets are declared in `render.yaml` as `sync: false` without values, so nothing
sensitive is committed and dashboard values survive Blueprint syncs. The public key is
safe to expose to the browser, but it is still managed from the dashboard for
consistency.

## Custom domains

- **Frontend custom domain:** add the domain to the static site, then replace the
  backend `FRONTEND_ORIGIN` `fromService` block in `render.yaml` with
  `value: https://your-domain` and redeploy the backend. This keeps CORS and seed image
  URLs aligned.
- **Backend custom domain:** the frontend currently derives its API URL from the
  backend's `onrender.com` URL. To call a custom API domain, add
  `VITE_API_BASE_URL=https://api.your-domain/api/v1` to the frontend service in the
  Render Dashboard and change the frontend `buildCommand` in `render.yaml` to
  `npm ci --include=dev && npm run build`, then commit and redeploy. Alternatively keep
  using the `onrender.com` backend URL, which is public and stable.
- Changing the frontend domain only affects rows seeded afterwards; existing product
  image URLs are not rewritten. If you disable the frontend's `onrender.com`
  subdomain, update those URLs or recreate the database.

## Deploys and CI

`render.yaml` sets `autoDeployTrigger: checksPass` for both services, so Render waits
for the GitHub Actions checks in `.github/workflows/ci-cd.yml` before deploying a push
to `development`. The workflow runs on pushes and pull requests targeting `development`
or `main`; if you change the deployment branch, update both `render.yaml` and the
workflow triggers. The workflow runs lint, typecheck, coverage tests, builds and the
backend container build. It no longer deploys to AWS; Render owns the deployment.

You can always trigger a deploy manually from the Render Dashboard. To validate the
Blueprint before pushing:

```bash
# With the Render CLI installed:
render blueprints validate

# Or check the YAML syntax locally:
python3 -c "import yaml; yaml.safe_load(open('render.yaml'))"
```

## Free plan caveats

The Blueprint uses Render's free plans so the stack can be previewed at no cost:

- Free web services spin down after 15 minutes without traffic. The next request
  takes roughly a minute to cold-start.
- Free Postgres databases expire **30 days after creation**. Upgrade the database to
  a paid plan (for example `0.1c-256mb`) before the 14-day grace period ends, or
  change `plan` under `databases` in `render.yaml`.
- Free databases are limited to 1 GB, have no backups and may receive maintenance
  restarts.
- Static sites are free; bandwidth and build minutes count against the workspace.
- Each workspace can have only one free Postgres database.

For a real deployment, change the backend `plan` to at least `0.5c-512mb` and the
database `plan` to `0.1c-256mb` (or larger). See Render's
[free tier documentation](https://render.com/docs/free) for the current limits.

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| Browser shows a CORS error | `FRONTEND_ORIGIN` is empty or stale. Redeploy the backend after the frontend URL is assigned. |
| `/api/v1/*` on the frontend URL returns `index.html` with HTTP 200 | Expected: the static site rewrites all paths to `index.html`. Call the backend URL instead. |
| The SPA itself gets HTML instead of JSON from the API | The frontend bundle was built with a relative `/api/v1` base URL, so requests hit the static site. Redeploy the frontend after a Blueprint sync (or set `BACKEND_URL` / `VITE_API_BASE_URL` explicitly) and verify the bundle contains the backend `onrender.com` URL. |
| `tsc: not found` during build | `NODE_ENV=production` was set at build time. The Blueprint uses `npm ci --include=dev`; do not set `NODE_ENV` as a service environment variable. |
| `No open ports detected` | The process must read `process.env.PORT` and bind `0.0.0.0`. The NestJS bootstrap already does this. |
| Database connection refused | Confirm the service and database are in the same region and `DATABASE_URL` uses the internal `fromDatabase` connection string. |
| First request is slow | Expected on the free plan after the 15-minute idle spin-down. |

## Running the same stack locally

The Docker Compose stack remains the local equivalent:

```bash
cp .env.example .env
docker compose up --build
```

Compose uses the local fake gateway by default, applies migrations and seeds the same
six products. To run the real UAT sandbox set `PAYMENT_GATEWAY_DRIVER=http` and fill
the `PAYMENT_GATEWAY_*` and `VITE_GATEWAY_*` values in `.env` with the base URL, keys and
secrets from your provider dashboard. Render uses the native Node runtime instead of the
backend container; both run the same compiled `dist/main.js`.
