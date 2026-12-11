import { Inject, Injectable } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { AppConfig } from '../../../../config/env.config';
import { ProductOrmEntity } from '../../../../modules/products/infrastructure/product.orm-entity';
import { APP_CONFIG, DATA_SOURCE } from '../../../tokens';

interface SeedProduct {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  imageFile: string;
}

const SEED_PRODUCTS: readonly SeedProduct[] = [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    name: 'Audífonos Inalámbricos',
    description: 'Audífonos Bluetooth con cancelación de ruido y hasta 30 horas de batería.',
    priceInCents: 19990000,
    stock: 12,
    imageFile: 'audifonos.webp',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    name: 'Smartwatch Deportivo',
    description: 'Reloj inteligente con GPS, monitor de ritmo cardíaco y pantalla AMOLED.',
    priceInCents: 24990000,
    stock: 8,
    imageFile: 'smartwatch.webp',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    name: 'Bocina Portátil',
    description: 'Bocina resistente al agua con sonido estéreo y 12 horas de reproducción.',
    priceInCents: 14990000,
    stock: 15,
    imageFile: 'bocina.webp',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000004',
    name: 'Teclado Mecánico',
    description: 'Teclado mecánico compacto con switches táctiles e iluminación retroiluminada.',
    priceInCents: 18990000,
    stock: 6,
    imageFile: 'teclado.webp',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000005',
    name: 'Mouse Ergonómico',
    description: 'Mouse inalámbrico ergonómico con seguimiento preciso y batería recargable.',
    priceInCents: 7990000,
    stock: 1,
    imageFile: 'mouse.webp',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000006',
    name: 'Cámara Web HD',
    description: 'Cámara web 1080p con micrófono integrado y obturador de privacidad.',
    priceInCents: 12990000,
    stock: 0,
    imageFile: 'camara.webp',
  },
];

@Injectable()
export class ProductSeeder {
  constructor(
    @Inject(DATA_SOURCE) private readonly dataSource: DataSource,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async seed(): Promise<void> {
    const now = new Date();
    const rows = SEED_PRODUCTS.map((product) => ({
      id: product.id,
      name: product.name,
      description: product.description,
      priceInCents: product.priceInCents,
      stock: product.stock,
      imageUrl: `${this.config.frontendOrigin}/images/products/${product.imageFile}`,
      createdAt: now,
      updatedAt: now,
    }));
    await this.dataSource
      .getRepository(ProductOrmEntity)
      .createQueryBuilder()
      .insert()
      .values(rows)
      .orIgnore()
      .execute();
  }
}
