import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAppSelector } from '../store/hooks';
import { volatileCardSession } from '../services/volatileCardSession';

export type GuardedStep = 'DETAILS' | 'SUMMARY' | 'STATUS';

const useCanAccess = (step: GuardedStep): { allowed: boolean; fallback: string } => {
  const checkout = useAppSelector((state) => state.checkout);
  const payment = useAppSelector((state) => state.payment);

  if (step === 'DETAILS') {
    return {
      allowed: Boolean(checkout.selectedProductId) && checkout.quantity >= 1,
      fallback: '/',
    };
  }
  const hasContact = Boolean(checkout.customer.fullName && checkout.delivery.addressLine);
  if (step === 'SUMMARY') {
    const hasCard = volatileCardSession.hasToken() || Boolean(payment.transactionId);
    return {
      allowed: Boolean(checkout.selectedProductId) && hasContact && Boolean(checkout.cardMeta) && hasCard,
      fallback: '/checkout/details',
    };
  }
  return { allowed: Boolean(payment.transactionId), fallback: '/' };
};

export const CheckoutRouteGuard = ({
  step,
  children,
}: {
  step: GuardedStep;
  children: ReactNode;
}): JSX.Element => {
  const { allowed, fallback } = useCanAccess(step);
  if (!allowed) return <Navigate to={fallback} replace />;
  return <>{children}</>;
};
