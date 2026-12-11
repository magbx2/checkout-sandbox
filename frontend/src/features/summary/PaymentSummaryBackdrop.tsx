import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  checkoutActions,
  selectFeeTotals,
  selectMaskedCard,
  selectCheckout,
} from '../../store/slices/checkoutSlice';
import {
  paymentActions,
  selectIsProcessing,
  submitCheckoutPaymentThunk,
} from '../../store/slices/paymentSlice';
import { formatCopFromCents } from '../../utils/currency';
import { useFocusTrap } from '../checkout/useFocusTrap';
import styles from './PaymentSummaryBackdrop.module.css';

export const PaymentSummaryBackdrop = (): JSX.Element => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const checkout = useAppSelector(selectCheckout);
  const payment = useAppSelector((state) => state.payment);
  const processing = useAppSelector(selectIsProcessing);
  const totals = useAppSelector(selectFeeTotals);
  const maskedCard = useAppSelector(selectMaskedCard);
  const product = useAppSelector((state) =>
    state.products.items.find((item) => item.id === state.checkout.selectedProductId),
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    dispatch(paymentActions.ensureIdempotencyKey());
  }, [dispatch]);

  const back = (): void => {
    dispatch(checkoutActions.setStep('DETAILS'));
    navigate('/checkout/details');
  };

  const sheetRef = useFocusTrap(true, back);

  const pay = async (): Promise<void> => {
    if (!checkout.termsAccepted || submitting || processing) return;
    setSubmitting(true);
    const result = await dispatch(submitCheckoutPaymentThunk());
    setSubmitting(false);
    if (submitCheckoutPaymentThunk.fulfilled.match(result) && result.payload.id) {
      dispatch(checkoutActions.setStep('STATUS'));
      navigate('/checkout/status');
    }
  };

  const busy = submitting || processing;
  const errorMessage = payment.errorMessage;

  return (
    <div className={styles.overlay}>
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-title"
        ref={sheetRef}
      >
        <h1 className={styles.title} id="summary-title">
          Resumen del pago
        </h1>

        <div className={styles.rows}>
          <div className={styles.row}>
            <span>{product ? `${product.name} × ${checkout.quantity}` : 'Producto'}</span>
            <span>{formatCopFromCents(totals.subtotalInCents)}</span>
          </div>
          <div className={styles.row}>
            <span>Tarifa base</span>
            <span>{formatCopFromCents(totals.baseFeeInCents)}</span>
          </div>
          <div className={styles.row}>
            <span>Envío</span>
            <span>{formatCopFromCents(totals.deliveryFeeInCents)}</span>
          </div>
          <div className={`${styles.row} ${styles.total}`}>
            <span>Total</span>
            <span>{formatCopFromCents(totals.totalInCents)}</span>
          </div>
        </div>

        <p className={styles.meta}>Tarjeta: {maskedCard ?? 'Sin tarjeta'}</p>
        <p className={styles.meta}>
          Entrega: {checkout.delivery.addressLine}, {checkout.delivery.city},{' '}
          {checkout.delivery.department}
        </p>

        <label className={styles.terms}>
          <input
            type="checkbox"
            checked={checkout.termsAccepted}
            onChange={(event) => dispatch(checkoutActions.setTermsAccepted(event.target.checked))}
          />
          <span>
            Acepto los{' '}
            <a
              href={checkout.fees?.acceptancePermalink ?? '#'}
              target="_blank"
              rel="noreferrer noopener"
            >
              términos y condiciones
            </a>{' '}
            del pago.
          </span>
        </label>

        {errorMessage && (
          <div className={styles.alert} role="alert">
            {errorMessage}
          </div>
        )}

        <button type="button" className={styles.secondary} onClick={back} disabled={busy}>
          Volver a editar
        </button>
        <button
          type="button"
          className={styles.primary}
          onClick={() => void pay()}
          disabled={!checkout.termsAccepted || busy}
        >
          {busy ? 'Procesando pago…' : 'Pagar'}
        </button>
      </div>
    </div>
  );
};
