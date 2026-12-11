import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { checkoutActions } from '../../store/slices/checkoutSlice';
import {
  paymentActions,
  pollTransactionStatusThunk,
  selectPayment,
} from '../../store/slices/paymentSlice';
import { volatileCardSession } from '../../services/volatileCardSession';
import { formatCopFromCents } from '../../utils/currency';
import styles from './FinalStatusScreen.module.css';

const VIEWS: Record<
  string,
  { badge: string; title: string; message: string; className: string }
> = {
  APPROVED: {
    badge: 'APROBADO',
    title: 'Pago aprobado',
    message: 'Tu compra fue confirmada y la entrega quedó programada.',
    className: styles.approved ?? '',
  },
  DECLINED: {
    badge: 'RECHAZADO',
    title: 'Pago rechazado',
    message: 'El banco rechazó el pago. Puedes intentarlo con otra tarjeta.',
    className: styles.declined ?? '',
  },
  ERROR: {
    badge: 'ERROR',
    title: 'No pudimos completar el pago',
    message: 'Ocurrió un problema al procesar el pago. Inténtalo de nuevo.',
    className: styles.error ?? '',
  },
  PENDING: {
    badge: 'PENDIENTE',
    title: 'Pago pendiente',
    message: 'Estamos confirmando el pago con la pasarela. Actualiza el estado en un momento.',
    className: styles.pending ?? '',
  },
  VOIDED: {
    badge: 'ANULADO',
    title: 'Pago anulado',
    message: 'El pago fue anulado y no se realizó ningún cobro.',
    className: styles.declined ?? '',
  },
};

export const FinalStatusScreen = (): JSX.Element => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const payment = useAppSelector(selectPayment);
  const product = useAppSelector((state) =>
    state.products.items.find((item) => item.id === state.checkout.selectedProductId),
  );
  const view = VIEWS[payment.status] ?? VIEWS.PENDING;
  const canRetry = payment.status === 'DECLINED' || payment.status === 'ERROR';

  const retry = (): void => {
    volatileCardSession.clear();
    dispatch(paymentActions.resetPayment());
    dispatch(checkoutActions.prepareRetry());
    navigate('/checkout/details');
  };

  const returnToStore = (): void => {
    volatileCardSession.clear();
    dispatch(paymentActions.resetPayment());
    dispatch(checkoutActions.resetCheckout());
    navigate('/');
  };

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="status-title">
        <span className={`${styles.badge} ${view.className}`}>{view.badge}</span>
        <h1 className={styles.title} id="status-title">
          {view.title}
        </h1>
        <p className={styles.message}>
          {payment.gatewayStatusMessage ?? payment.errorMessage ?? view.message}
        </p>

        <div className={styles.summary}>
          <div className={styles.row}>
            <span>Producto</span>
            <span>{product ? product.name : 'Compra'}</span>
          </div>
          <div className={styles.row}>
            <span>Referencia</span>
            <span>{payment.reference ?? '—'}</span>
          </div>
          <div className={`${styles.row} ${styles.total}`}>
            <span>Total</span>
            <span>{payment.totalInCents === null ? '—' : formatCopFromCents(payment.totalInCents)}</span>
          </div>
          {payment.delivery && (
            <div className={styles.row}>
              <span>Entrega</span>
              <span>
                {payment.delivery.addressLine}, {payment.delivery.city}
              </span>
            </div>
          )}
        </div>

        <div className={styles.actions}>
          {canRetry && (
            <button type="button" className={styles.primary} onClick={retry}>
              Reintentar pago
            </button>
          )}
          {payment.status === 'PENDING' && payment.transactionId && (
            <button
              type="button"
              className={styles.primary}
              onClick={() => void dispatch(pollTransactionStatusThunk(payment.transactionId as string))}
            >
              Actualizar estado
            </button>
          )}
          <button type="button" className={styles.secondary} onClick={returnToStore}>
            Volver a la tienda
          </button>
        </div>
      </section>
    </main>
  );
};
