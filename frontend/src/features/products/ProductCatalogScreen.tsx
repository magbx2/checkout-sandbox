import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { checkoutActions, fetchFeeConfigThunk } from '../../store/slices/checkoutSlice';
import { fetchProductsThunk } from '../../store/slices/productsSlice';
import type { ProductView } from '../../types';
import { ProductCard } from './ProductCard';
import { ProductSkeleton } from './ProductSkeleton';
import styles from './ProductCatalog.module.css';

export const ProductCatalogScreen = (): JSX.Element => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { items, status, error } = useAppSelector((state) => state.products);

  useEffect(() => {
    void dispatch(fetchProductsThunk());
  }, [dispatch]);

  const handleCheckout = (product: ProductView, quantity: number): void => {
    dispatch(checkoutActions.selectProduct({ productId: product.id, quantity }));
    void dispatch(fetchFeeConfigThunk());
    navigate('/checkout/details');
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Tienda</h1>
        <p className={styles.subtitle}>Elige tu producto y paga con tarjeta de crédito.</p>
      </header>

      {(status === 'idle' || status === 'loading') && <ProductSkeleton />}

      {status === 'failed' && (
        <section className={styles.state} role="alert">
          <p className={styles.error}>{error}</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => void dispatch(fetchProductsThunk())}
          >
            Reintentar
          </button>
        </section>
      )}

      {status === 'succeeded' && items.length === 0 && (
        <section className={styles.state}>
          <p>No hay productos disponibles por ahora.</p>
        </section>
      )}

      {status === 'succeeded' && items.length > 0 && (
        <div className={styles.grid}>
          {items.map((product) => (
            <ProductCard key={product.id} product={product} onCheckout={handleCheckout} />
          ))}
        </div>
      )}
    </main>
  );
};
