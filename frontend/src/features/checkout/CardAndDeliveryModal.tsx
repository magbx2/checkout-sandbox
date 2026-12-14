import { useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  checkoutActions,
  fetchFeeConfigThunk,
  selectCheckout,
  tokenizeCardThunk,
} from '../../store/slices/checkoutSlice';
import {
  detectCardBrand,
  formatCardNumber,
  validateCardForm,
  type CardFormErrors,
  type CardFormValues,
} from './validation/cardValidation';
import {
  validateCustomer,
  validateDelivery,
  type FieldErrors,
} from './validation/deliveryValidation';
import type { CustomerFormData, DeliveryFormData } from '../../store/slices/checkoutSlice';
import { CardBrandLogo } from './CardBrandLogo';
import { useFocusTrap } from './useFocusTrap';
import styles from './CardAndDeliveryModal.module.css';

const mergeMessages = (...groups: Array<Record<string, string | undefined>>): string[] =>
  groups.flatMap((group) => Object.values(group).filter((value): value is string => Boolean(value)));

export const CardAndDeliveryModal = (): JSX.Element => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const checkout = useAppSelector(selectCheckout);

  const [card, setCard] = useState<CardFormValues>({
    number: '',
    holder: '',
    expiry: '',
    cvc: '',
  });
  const [customer, setCustomer] = useState<CustomerFormData>(checkout.customer);
  const [delivery, setDelivery] = useState<DeliveryFormData>(checkout.delivery);
  const [installments, setInstallments] = useState(checkout.cardMeta?.installments ?? 1);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const cardNumberRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);

  const close = (): void => {
    navigate('/');
  };
  const dialogRef = useFocusTrap(true, close);
  const brand = detectCardBrand(card.number);
  const cardErrors: CardFormErrors = submitted ? validateCardForm(card) : {};
  const customerErrors: FieldErrors<CustomerFormData> = submitted ? validateCustomer(customer) : {};
  const deliveryErrors: FieldErrors<DeliveryFormData> = submitted ? validateDelivery(delivery) : {};
  const messages = mergeMessages(cardErrors, customerErrors, deliveryErrors);

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    cardNumberRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [card.number]);

  const countDigits = (value: string): number => value.replace(/\D/g, '').length;

  const caretForDigits = (formatted: string, digitCount: number): number => {
    if (digitCount <= 0) return 0;
    let seen = 0;
    for (let index = 0; index < formatted.length; index += 1) {
      if (/\d/.test(formatted[index] ?? '')) {
        seen += 1;
        if (seen === digitCount) return index + 1;
      }
    }
    return formatted.length;
  };

  const changeCardNumber = (event: ChangeEvent<HTMLInputElement>): void => {
    const input = event.target;
    const caret = input.selectionStart ?? input.value.length;
    const digitsBeforeCaret = countDigits(input.value.slice(0, caret));
    const formatted = formatCardNumber(input.value);
    pendingCaret.current = caretForDigits(formatted, digitsBeforeCaret);
    setCard((current) => ({ ...current, number: formatted }));
  };

  const validate = (): boolean => {
    const nextMessages = mergeMessages(
      validateCardForm(card),
      validateCustomer(customer),
      validateDelivery(delivery),
    );
    setSubmitted(true);
    return nextMessages.length === 0;
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setGeneralError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      if (!checkout.fees) await dispatch(fetchFeeConfigThunk()).unwrap();
      await dispatch(tokenizeCardThunk({ card, installments })).unwrap();
      dispatch(checkoutActions.setCustomer(customer));
      dispatch(checkoutActions.setDelivery(delivery));
      dispatch(checkoutActions.setStep('SUMMARY'));
      navigate('/checkout/summary');
    } catch (error) {
      setGeneralError(
        typeof error === 'string' ? error : 'No fue posible preparar la tarjeta. Inténtalo de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fieldError = (errors: Record<string, string | undefined>, key: string): string | undefined =>
    errors[key];

  return (
    <div className={styles.overlay}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="details-title"
        ref={dialogRef}
      >
        <h1 className={styles.title} id="details-title">
          Tarjeta y entrega
        </h1>
        <form onSubmit={(event) => void submit(event)} noValidate>
          <h2 className={styles.sectionTitle}>Tarjeta de crédito</h2>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="card-number">
              Número de tarjeta
            </label>
            <div className={styles.brandRow}>
              <input
                id="card-number"
                ref={cardNumberRef}
                className={styles.input}
                inputMode="numeric"
                autoComplete="cc-number"
                value={card.number}
                aria-invalid={Boolean(fieldError(cardErrors, 'number'))}
                aria-describedby={fieldError(cardErrors, 'number') ? 'card-number-error' : undefined}
                onChange={changeCardNumber}
              />
              <CardBrandLogo brand={brand} />
            </div>
            {fieldError(cardErrors, 'number') && (
              <span className={styles.error} id="card-number-error">
                {cardErrors.number}
              </span>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="card-holder">
              Titular de la tarjeta
            </label>
            <input
              id="card-holder"
              className={styles.input}
              autoComplete="cc-name"
              value={card.holder}
              aria-invalid={Boolean(fieldError(cardErrors, 'holder'))}
              onChange={(event) => setCard({ ...card, holder: event.target.value })}
            />
            {fieldError(cardErrors, 'holder') && (
              <span className={styles.error}>{cardErrors.holder}</span>
            )}
          </div>

          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="card-expiry">
                Vencimiento (MM/AA)
              </label>
              <input
                id="card-expiry"
                className={styles.input}
                placeholder="MM/AA"
                inputMode="numeric"
                autoComplete="cc-exp"
                value={card.expiry}
                aria-invalid={Boolean(fieldError(cardErrors, 'expiry'))}
                onChange={(event) => setCard({ ...card, expiry: event.target.value })}
              />
              {fieldError(cardErrors, 'expiry') && (
                <span className={styles.error}>{cardErrors.expiry}</span>
              )}
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="card-cvc">
                CVC
              </label>
              <input
                id="card-cvc"
                className={styles.input}
                inputMode="numeric"
                autoComplete="cc-csc"
                maxLength={4}
                value={card.cvc}
                aria-invalid={Boolean(fieldError(cardErrors, 'cvc'))}
                onChange={(event) =>
                  setCard({ ...card, cvc: event.target.value.replace(/\D/g, '').slice(0, 4) })
                }
              />
              {fieldError(cardErrors, 'cvc') && (
                <span className={styles.error}>{cardErrors.cvc}</span>
              )}
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="installments">
              Cuotas
            </label>
            <select
              id="installments"
              className={styles.input}
              value={installments}
              onChange={(event) => setInstallments(Number(event.target.value))}
            >
              {[1, 3, 6, 12, 18, 24, 36].map((value) => (
                <option key={value} value={value}>
                  {value} {value === 1 ? 'cuota' : 'cuotas'}
                </option>
              ))}
            </select>
          </div>

          <h2 className={styles.sectionTitle}>Datos de contacto</h2>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="full-name">
              Nombre completo
            </label>
            <input
              id="full-name"
              className={styles.input}
              autoComplete="name"
              value={customer.fullName}
              aria-invalid={Boolean(fieldError(customerErrors, 'fullName'))}
              onChange={(event) => setCustomer({ ...customer, fullName: event.target.value })}
            />
            {fieldError(customerErrors, 'fullName') && (
              <span className={styles.error}>{customerErrors.fullName}</span>
            )}
          </div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="email">
                Correo electrónico
              </label>
              <input
                id="email"
                className={styles.input}
                type="email"
                autoComplete="email"
                value={customer.email}
                aria-invalid={Boolean(fieldError(customerErrors, 'email'))}
                onChange={(event) => setCustomer({ ...customer, email: event.target.value })}
              />
              {fieldError(customerErrors, 'email') && (
                <span className={styles.error}>{customerErrors.email}</span>
              )}
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="phone">
                Celular
              </label>
              <input
                id="phone"
                className={styles.input}
                inputMode="tel"
                autoComplete="tel"
                value={customer.phone}
                aria-invalid={Boolean(fieldError(customerErrors, 'phone'))}
                onChange={(event) => setCustomer({ ...customer, phone: event.target.value })}
              />
              {fieldError(customerErrors, 'phone') && (
                <span className={styles.error}>{customerErrors.phone}</span>
              )}
            </div>
          </div>

          <h2 className={styles.sectionTitle}>Entrega</h2>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="address-line">
              Dirección
            </label>
            <input
              id="address-line"
              className={styles.input}
              autoComplete="street-address"
              value={delivery.addressLine}
              aria-invalid={Boolean(fieldError(deliveryErrors, 'addressLine'))}
              onChange={(event) => setDelivery({ ...delivery, addressLine: event.target.value })}
            />
            {fieldError(deliveryErrors, 'addressLine') && (
              <span className={styles.error}>{deliveryErrors.addressLine}</span>
            )}
          </div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="city">
                Ciudad
              </label>
              <input
                id="city"
                className={styles.input}
                value={delivery.city}
                aria-invalid={Boolean(fieldError(deliveryErrors, 'city'))}
                onChange={(event) => setDelivery({ ...delivery, city: event.target.value })}
              />
              {fieldError(deliveryErrors, 'city') && (
                <span className={styles.error}>{deliveryErrors.city}</span>
              )}
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="department">
                Departamento
              </label>
              <input
                id="department"
                className={styles.input}
                value={delivery.department}
                aria-invalid={Boolean(fieldError(deliveryErrors, 'department'))}
                onChange={(event) => setDelivery({ ...delivery, department: event.target.value })}
              />
              {fieldError(deliveryErrors, 'department') && (
                <span className={styles.error}>{deliveryErrors.department}</span>
              )}
            </div>
          </div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="postal-code">
                Código postal
              </label>
              <input
                id="postal-code"
                className={styles.input}
                autoComplete="postal-code"
                value={delivery.postalCode}
                aria-invalid={Boolean(fieldError(deliveryErrors, 'postalCode'))}
                onChange={(event) => setDelivery({ ...delivery, postalCode: event.target.value })}
              />
              {fieldError(deliveryErrors, 'postalCode') && (
                <span className={styles.error}>{deliveryErrors.postalCode}</span>
              )}
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="contact-phone">
                Celular de contacto
              </label>
              <input
                id="contact-phone"
                className={styles.input}
                inputMode="tel"
                value={delivery.contactPhone}
                aria-invalid={Boolean(fieldError(deliveryErrors, 'contactPhone'))}
                onChange={(event) => setDelivery({ ...delivery, contactPhone: event.target.value })}
              />
              {fieldError(deliveryErrors, 'contactPhone') && (
                <span className={styles.error}>{deliveryErrors.contactPhone}</span>
              )}
            </div>
          </div>

          <div className={styles.errors} aria-live="polite" role="status">
            {submitted && messages.length > 0 ? messages.join(' ') : ''}
          </div>
          {generalError && (
            <div className={styles.errors} role="alert">
              {generalError}
            </div>
          )}

          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={close}>
              Cancelar
            </button>
            <button type="submit" className={styles.primary} disabled={submitting}>
              {submitting ? 'Validando tarjeta…' : 'Continuar al resumen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
