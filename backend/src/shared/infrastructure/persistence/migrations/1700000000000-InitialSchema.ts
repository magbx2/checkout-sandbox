import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE products (
        id UUID PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        description TEXT NOT NULL,
        price_in_cents INTEGER NOT NULL CHECK (price_in_cents > 0),
        stock INTEGER NOT NULL CHECK (stock >= 0),
        image_url VARCHAR(500) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE TABLE customers (
        id UUID PRIMARY KEY,
        full_name VARCHAR(150) NOT NULL,
        email VARCHAR(254) NOT NULL UNIQUE,
        phone VARCHAR(30) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE TABLE transactions (
        id UUID PRIMARY KEY,
        reference VARCHAR(64) NOT NULL UNIQUE,
        product_id UUID NOT NULL REFERENCES products(id),
        customer_id UUID NOT NULL REFERENCES customers(id),
        quantity INTEGER NOT NULL CHECK (quantity >= 1),
        product_amount_in_cents INTEGER NOT NULL CHECK (product_amount_in_cents > 0),
        base_fee_in_cents INTEGER NOT NULL CHECK (base_fee_in_cents >= 0),
        delivery_fee_in_cents INTEGER NOT NULL CHECK (delivery_fee_in_cents >= 0),
        total_in_cents INTEGER NOT NULL CHECK (total_in_cents > 0),
        currency VARCHAR(3) NOT NULL DEFAULT 'COP',
        status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED', 'ERROR', 'VOIDED')),
        gateway_transaction_id VARCHAR(100),
        gateway_status_message TEXT,
        card_brand VARCHAR(20),
        card_last4 VARCHAR(4),
        idempotency_key VARCHAR(100) NOT NULL UNIQUE,
        delivery_snapshot JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query('CREATE INDEX idx_transactions_gateway ON transactions (gateway_transaction_id);');
    await queryRunner.query(`
      CREATE TABLE deliveries (
        id UUID PRIMARY KEY,
        transaction_id UUID NOT NULL UNIQUE REFERENCES transactions(id),
        customer_id UUID NOT NULL REFERENCES customers(id),
        product_id UUID NOT NULL REFERENCES products(id),
        quantity INTEGER NOT NULL CHECK (quantity >= 1),
        address_line VARCHAR(200) NOT NULL,
        city VARCHAR(100) NOT NULL,
        department VARCHAR(100) NOT NULL,
        postal_code VARCHAR(20) NOT NULL,
        contact_phone VARCHAR(30) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'PENDING_SHIPMENT',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS deliveries;');
    await queryRunner.query('DROP TABLE IF EXISTS transactions;');
    await queryRunner.query('DROP TABLE IF EXISTS customers;');
    await queryRunner.query('DROP TABLE IF EXISTS products;');
  }
}
