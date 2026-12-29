# Implementation Plan: Mobile-First Single-Product Credit Card Checkout SPA

**Branch**: `002-mobile-checkout-spa` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-mobile-checkout-spa/spec.md`

## Summary

Implement the mobile-first single-page application in `frontend/` using React 18, strict TypeScript 5, Redux Toolkit, and `redux-persist` to guide shoppers through the 5-screen credit card checkout flow: 1) Product catalog with live stock, 2) Accessible Card and Delivery modal with real-time VISA/MasterCard detection and Luhn validation, 3) Material Design Payment Summary backdrop with terms acceptance, 4) Final Status screen with retry/return actions, and 5) Product screen with server-refreshed stock. Card numbers and CVCs are tokenized directly against the payment gateway's public key, holding the token only in volatile RAM and persisting only non-sensitive checkout progress in `localStorage`.

## Technical Context

**Language/Version**: TypeScript 5.x (`strict: true`, no `any`), React 18, HTML5, CSS3 (CSS Modules + CSS custom properties)

**Primary Dependencies**: `react`, `react-dom`, `@reduxjs/toolkit`, `react-redux`, `redux-persist`, `react-router-dom` v6, Vite

**Storage**: Browser `localStorage` via `redux-persist` strictly limited to non-sensitive state (`currentStep`, `selectedProductId`, `quantity`, `customer`, `delivery`, `cardMeta` brand/last4, `fees`, `transactionId`, `reference`, `status`); volatile in-memory closure (`volatileCardSession.ts`) for `cardToken`

**Testing**: Jest + React Testing Library (`@testing-library/react`, `@testing-library/user-event`) + MSW (`msw`) with `coverageThreshold >= 80%` across lines, branches, functions, and statements

**Target Platform**: Modern mobile and desktop browsers (Chrome, Firefox, Safari, Edge) starting from `375x667` CSS px (iPhone SE 2020), deployed to private AWS S3 + CloudFront (OAC + HTTPS + security headers)

**Project Type**: Frontend React SPA package (`frontend/`) within a 2-package monorepo (`backend/`, `frontend/`, `infra/`)

**Performance Goals**: Zero horizontal overflow at `375x667` CSS px; zero layout shift (`CLS = 0`) using WebP images with explicit dimensions/`aspect-ratio` and `loading="lazy"`; touch targets `>= 44x44` CSS px

**Constraints**: Zero PAN, CVC, or `cardToken` bytes in `localStorage`, session storage, or logs; Spanish user-facing copy; bounded polling (`<= 8` attempts) for `PENDING` transactions; automatic retries restricted to read-only GET requests

**Scale/Scope**: 5 checkout screens, 4 Redux Toolkit slices (`products`, `checkout`, `payment`, `ui`), direct gateway card tokenization adapter, and typed `/api/v1` HTTP client

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked and confirmed after Phase 1 design.*

| Constitutional Principle | Pre-Research Gate | Post-Design Gate | Verification Evidence |
|--------------------------|-------------------|------------------|-----------------------|
| I. Hexagonal Architecture and Dependency Direction | PASS | PASS | `frontend/` is cleanly separated in the monorepo and communicates with `backend/` exclusively via versioned `/api/v1` contracts. |
| II. Railway-Oriented Business Flows | PASS | PASS | Frontend API client centrally parses RFC 7807 Problem Details produced by the backend ROP mapper. |
| III. Clean, Strictly Typed Code | PASS | PASS | Strict TypeScript without `any`, ESLint + Prettier, small single-responsibility components, hooks, and pure validation functions. |
| IV. Testability and Enforced Coverage | PASS | PASS | Jest + RTL + MSW suites covering reducers/slices, selectors, thunks, Luhn/brand validation, hooks, and all 5 screens with enforced 80% `coverageThreshold`. |
| V. Sensitive Data Protection | PASS | PASS | Direct card tokenization with gateway public key; `cardToken` stays in volatile RAM (`volatileCardSession.ts`); `redux-persist` stores only non-sensitive fields and at most `cardBrand` and `cardLast4`. |
| VI. OWASP-Aligned Security | PASS | PASS | CloudFront HTTPS and security headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy), client-generated `Idempotency-Key` on transaction creation and payment. |
| VII. Correct HTTP and API Design | PASS | PASS | Consumes `/api/v1` endpoints, formats integer `COP` centavos into Colombian peso display strings without floating-point arithmetic. |
| VIII. Infrastructure as Code and Reproducible Delivery | PASS | PASS | Deployed to private S3 + CloudFront with OAC via `infra/` Terraform and GitHub Actions CI/CD. |
| IX. Documentation and Operational Transparency | PASS | PASS | Documented in root `README.md` with Sandbox test cards, coverage table, and public CloudFront URL. |
| X. Git Workflow and Responsible AI Assistance | PASS | PASS | Feature branches/PRs, Conventional Commits, no evaluator company name. |
| XI. Mobile-First Product Experience and Resilience | PASS | PASS | Designed from `375x667` CSS px (iPhone SE 2020), 5-screen flow, reload resilience restoring progress and reconciling `PENDING` transactions without duplicate charges, WebP images with explicit dimensions. |

## Project Structure

### Documentation (this feature)

```text
specs/002-mobile-checkout-spa/
├── plan.md                         # This file (/speckit.plan command output)
├── research.md                     # Phase 0 output (/speckit.plan command)
├── data-model.md                   # Phase 1 output (/speckit.plan command)
├── quickstart.md                   # Phase 1 output (/speckit.plan command)
├── contracts/
│   └── ui-and-api-contracts.md     # Phase 1 UI & API integration contracts
└── tasks.md                        # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root)

```text
frontend/
├── Dockerfile
├── index.html
├── jest.config.ts
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   └── images/
│       └── products/               # Optimized WebP product images
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── tokens.css              # Mobile-first CSS custom properties (375x667 base)
│   │   └── global.css
│   ├── config/
│   │   └── env.ts                  # VITE_API_BASE_URL, VITE_GATEWAY_PUBLIC_KEY, VITE_GATEWAY_PUBLIC_URL
│   ├── services/
│   │   ├── apiClient.ts            # Typed HTTP client with RFC 7807 Problem Details parser
│   │   ├── gatewayTokenizer.ts     # Direct card tokenization with public key
│   │   └── volatileCardSession.ts  # In-memory-only holder for cardToken
│   ├── store/
│   │   ├── store.ts                # Redux Toolkit store + redux-persist safe whitelist
│   │   ├── hooks.ts
│   │   └── slices/
│   │       ├── productsSlice.ts
│   │       ├── checkoutSlice.ts
│   │       ├── paymentSlice.ts
│   │       └── uiSlice.ts
│   ├── routes/
│   │   └── CheckoutRouteGuard.tsx  # Enforces step prerequisites & reload reconciliation
│   ├── features/
│   │   ├── products/
│   │   │   ├── ProductCatalogScreen.tsx
│   │   │   ├── ProductCard.tsx
│   │   │   └── ProductSkeleton.tsx
│   │   ├── checkout/
│   │   │   ├── CardAndDeliveryModal.tsx
│   │   │   ├── CardBrandLogo.tsx
│   │   │   └── validation/
│   │   │       ├── cardValidation.ts
│   │   │       └── deliveryValidation.ts
│   │   ├── summary/
│   │   │   └── PaymentSummaryBackdrop.tsx
│   │   └── status/
│   │       └── FinalStatusScreen.tsx
│   └── utils/
│       ├── currency.ts             # Integer COP centavos formatter
│       └── idempotency.ts          # Client Idempotency-Key generator
└── test/
    ├── msw/
    │   ├── handlers.ts
    │   └── server.ts
    ├── validation/
    ├── store/
    └── screens/
```

**Structure Decision**: `frontend/` package structured around Redux Toolkit domain slices (`products`, `checkout`, `payment`, `ui`), isolated services for `/api/v1` consumption, direct gateway tokenization, and volatile in-memory token storage (`volatileCardSession.ts`), and the 5-screen mobile-first flow under `src/features/`.

## Complexity Tracking

No constitutional violations exist; all 11 Core Principles and Domain Invariants are satisfied directly without exceptions.
