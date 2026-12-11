import styles from './ProductCatalog.module.css';

export const ProductSkeleton = (): JSX.Element => (
  <div className={styles.grid} aria-label="Cargando productos" role="status">
    <div className={styles.skeleton} />
    <div className={styles.skeleton} />
  </div>
);
