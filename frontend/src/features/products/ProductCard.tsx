import { useState } from 'react';
import type { ProductView } from '../../types';
import { formatCopFromCents } from '../../utils/currency';
import styles from './ProductCatalog.module.css';

interface ProductCardProps {
  product: ProductView;
  onCheckout: (product: ProductView, quantity: number) => void;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? Math.floor(value) : min));

export const ProductCard = ({ product, onCheckout }: ProductCardProps): JSX.Element => {
  const [quantity, setQuantity] = useState(1);
  const outOfStock = product.stock === 0;
  const max = Math.max(1, product.stock);

  return (
    <article className={styles.card}>
      <img
        className={styles.image}
        src={product.imageUrl}
        srcSet={`${product.imageUrl} 600w`}
        sizes="(max-width: 767px) 90vw, 320px"
        alt={product.name}
        width={600}
        height={600}
        loading="lazy"
        decoding="async"
      />
      <h2 className={styles.name}>{product.name}</h2>
      <p className={styles.description}>{product.description}</p>
      <p className={styles.price}>{formatCopFromCents(product.priceInCents)}</p>
      <span className={`${styles.stock} ${outOfStock ? styles.outOfStock : ''}`}>
        {outOfStock ? 'Sin unidades' : `Disponibles: ${product.stock}`}
      </span>
      <div className={styles.quantityRow}>
        <label className={styles.quantityLabel} htmlFor={`quantity-${product.id}`}>
          Cantidad
        </label>
        <input
          id={`quantity-${product.id}`}
          className={styles.quantityInput}
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          value={outOfStock ? 1 : quantity}
          disabled={outOfStock}
          onChange={(event) => setQuantity(clamp(Number(event.target.value), 1, max))}
        />
      </div>
      <button
        type="button"
        className={styles.cta}
        disabled={outOfStock}
        onClick={() => onCheckout(product, clamp(quantity, 1, max))}
      >
        {outOfStock ? 'Agotado' : 'Pagar con tarjeta de crédito'}
      </button>
    </article>
  );
};
