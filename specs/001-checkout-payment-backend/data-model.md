# Phase 1 Data Model: Single-Product Credit Card Checkout and Payment Orchestration Service (`001-checkout-payment-backend`)

## Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    PRODUCTS ||--o{ TRANSACTIONS : "ordered in"
    PRODUCTS ||--o{ DELIVERIES : "fulfilled in"
    CUSTOMERS ||--o{ TRANSACTIONS : "places"
    CUSTOMERS ||--o{ DELIVERIES : "receives"
    TRANSACTIONS ||--o| DELIVERIES : "generates on APPROVED"

    PRODUCTS {
        uuid id PK
        varchar(150) name
        text description
        integer price_in_cents
        integer stock
        varchar(500) image_url
        timestamptz created_at
        timestamptz updated_at
    }

    CUSTOMERS {
        uuid id PK
        varchar(150) full_name
        varchar(254) email UK
        varchar(30) phone
        timestamptz created_at
    }

    TRANSACTIONS {
        uuid id PK
        varchar(64) reference UK
        uuid product_id FK
        uuid customer_id FK
        integer quantity
        integer product_amount_in_cents
        integer base_fee_in_cents
        integer delivery_fee_in_cents
        integer total_in_cents
        varchar(3) currency
        varchar(20) status
        varchar(100) gateway_transaction_id
        text gateway_status_message
        varchar(20) card_brand
        varchar(4) card_last4
        varchar(100) idempotency_key UK
        jsonb delivery_snapshot
        timestamptz created_at
        timestamptz updated_at
    }

    DELIVERIES {
        uuid id PK
        uuid transaction_id UK,FK
        uuid customer_id FK
        uuid product_id FK
        integer quantity
        varchar(200) address_line
        varchar(100) city
        varchar(100) department
        varchar(20) postal_code
        varchar(30) contact_phone
        varchar(30) status
        timestamptz created_at
    }
```

## Entities & Column Specifications

### 1. `Product` (`products`)

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | `UUID` | `PRIMARY KEY` | Product identifier |
| `name` | `VARCHAR(150)` | `NOT NULL` | Display name |
| `description` | `TEXT` | `NOT NULL` | Full product description |
| `price_in_cents` | `INTEGER` | `NOT NULL`, `CHECK (price_in_cents > 0)` | Unit price in integer COP centavos |
| `stock` | `INTEGER` | `NOT NULL`, `CHECK (stock >= 0)` | Available inventory units |
| `image_url` | `VARCHAR(500)` | `NOT NULL` | Optimized WebP asset URL |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Last update timestamp |

**Seed Invariant**: Seeded idempotently with 6 sample products (within the 5-8 range), including 1 low-stock item (`stock = 1`) and 1 out-of-stock item (`stock = 0`).

---

### 2. `Customer` (`customers`)

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | `UUID` | `PRIMARY KEY` | Customer identifier |
| `full_name` | `VARCHAR(150)` | `NOT NULL` | Customer full name (2..150 chars) |
| `email` | `VARCHAR(254)` | `NOT NULL`, `UNIQUE` | Normalized lowercase email address |
| `phone` | `VARCHAR(30)` | `NOT NULL` | Plausible Colombian phone (`^(\+?57)?3\d{9}$` or local 10-digit format) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Initial registration timestamp |

**Upsert Invariant (`FR-008`)**: When `POST /api/v1/transactions` receives an email already present in `customers`, the existing `id` is reused and `full_name` and `phone` are updated to the latest submitted values.

---

### 3. `Transaction` (`transactions`)

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | `UUID` | `PRIMARY KEY` | Transaction identifier |
| `reference` | `VARCHAR(64)` | `NOT NULL`, `UNIQUE` | Human-readable reference `TX-YYYYMMDD-XXXXXX` |
| `product_id` | `UUID` | `NOT NULL`, `FK -> products(id)` | Purchased product |
| `customer_id` | `UUID` | `NOT NULL`, `FK -> customers(id)` | Purchasing customer |
| `quantity` | `INTEGER` | `NOT NULL`, `CHECK (quantity >= 1)` | Units ordered |
| `product_amount_in_cents` | `INTEGER` | `NOT NULL`, `CHECK (product_amount_in_cents > 0)` | `price_in_cents * quantity` |
| `base_fee_in_cents` | `INTEGER` | `NOT NULL`, `CHECK (base_fee_in_cents >= 0)` | Fixed base fee in centavos (default `300000` = 3,000 COP) |
| `delivery_fee_in_cents` | `INTEGER` | `NOT NULL`, `CHECK (delivery_fee_in_cents >= 0)` | Fixed delivery fee in centavos (default `800000` = 8,000 COP) |
| `total_in_cents` | `INTEGER` | `NOT NULL`, `CHECK (total_in_cents > 0)` | `product_amount_in_cents + base_fee_in_cents + delivery_fee_in_cents` |
| `currency` | `VARCHAR(3)` | `NOT NULL DEFAULT 'COP'` | ISO currency code (`COP`) |
| `status` | `VARCHAR(20)` | `NOT NULL` | `PENDING`, `APPROVED`, `DECLINED`, `ERROR`, `VOIDED` |
| `gateway_transaction_id` | `VARCHAR(100)` | `NULLABLE`, `INDEX` | External payment provider transaction ID |
| `gateway_status_message` | `TEXT` | `NULLABLE` | Provider status message or stock-conflict message |
| `card_brand` | `VARCHAR(20)` | `NULLABLE` | `VISA` or `MASTERCARD` |
| `card_last4` | `VARCHAR(4)` | `NULLABLE` | Last 4 digits of card (never full PAN or CVC) |
| `idempotency_key` | `VARCHAR(100)` | `NOT NULL`, `UNIQUE` | Client-supplied `Idempotency-Key` header |
| `delivery_snapshot` | `JSONB` | `NOT NULL` | Validated shipping fields (`addressLine`, `city`, `department`, `postalCode`, `contactPhone`) captured on creation so `deliveries` row is only materialized on `APPROVED` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Last status update timestamp |

---

### 4. `Delivery` (`deliveries`)

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | `UUID` | `PRIMARY KEY` | Delivery identifier |
| `transaction_id` | `UUID` | `NOT NULL`, `UNIQUE`, `FK -> transactions(id)` | 1:1 link to approved transaction |
| `customer_id` | `UUID` | `NOT NULL`, `FK -> customers(id)` | Recipient customer |
| `product_id` | `UUID` | `NOT NULL`, `FK -> products(id)` | Shipped product |
| `quantity` | `INTEGER` | `NOT NULL`, `CHECK (quantity >= 1)` | Shipped quantity |
| `address_line` | `VARCHAR(200)` | `NOT NULL` | Street address (5..200 chars) |
| `city` | `VARCHAR(100)` | `NOT NULL` | City name (2..100 chars) |
| `department` | `VARCHAR(100)` | `NOT NULL` | Colombian department/state (2..100 chars) |
| `postal_code` | `VARCHAR(20)` | `NOT NULL` | Postal code (4..20 chars) |
| `contact_phone` | `VARCHAR(30)` | `NOT NULL` | Delivery contact phone |
| `status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'PENDING_SHIPMENT'` | `PENDING_SHIPMENT` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Fulfillment creation timestamp |

---

## State Transitions (`Transaction.status`)

| From | To | Trigger | Atomic Side Effects |
|------|----|---------|---------------------|
| *(new)* | `PENDING` | `POST /api/v1/transactions` | Validate product & `stock >= quantity`; upsert `Customer` by email; save `Transaction` with `idempotency_key` and `delivery_snapshot`. Stock is NOT decremented. |
| `PENDING` | `PENDING` | `POST /api/v1/transactions/:id/payments` (gateway timeout or still pending after bounded polling) | Record `gateway_transaction_id`, `card_brand`, `card_last4`. Return `200` (if still polling) or `502`/`503` (if gateway unreachable). |
| `PENDING` | `APPROVED` | Payment gateway returns `APPROVED` (via synchronous poll, `GET /transactions/:id`, or `POST /webhooks/payments`) **AND** conditional `UPDATE products SET stock = stock - :qty WHERE id = :productId AND stock >= :qty` affects 1 row | In one DB transaction: decrement `products.stock`, create `deliveries` row (`PENDING_SHIPMENT`), set `transactions.status = 'APPROVED'`. |
| `PENDING` | `ERROR` (409 conflict) | Payment gateway returns `APPROVED` **BUT** conditional stock update affects 0 rows (`stock < quantity` due to concurrent purchase) | Set `transactions.status = 'ERROR'` with `gateway_status_message = 'Stock exhausted during concurrent checkout'`, attempt best-effort gateway void, create NO delivery, return HTTP `409`. |
| `PENDING` | `DECLINED` / `ERROR` / `VOIDED` | Payment gateway returns `DECLINED`, `ERROR`, or `VOIDED` | Update `transactions.status` and `gateway_status_message`. Do not touch stock or create delivery. |
| Terminal (`APPROVED`, `DECLINED`, `ERROR`, `VOIDED`) | *(same)* | Duplicate webhook or idempotent status query | No-op (idempotent return). New payment execution against non-`PENDING` transaction returns `409`. |
