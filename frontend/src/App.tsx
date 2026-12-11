import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CardAndDeliveryModal } from './features/checkout/CardAndDeliveryModal';
import { ProductCatalogScreen } from './features/products/ProductCatalogScreen';
import { FinalStatusScreen } from './features/status/FinalStatusScreen';
import { PaymentSummaryBackdrop } from './features/summary/PaymentSummaryBackdrop';
import { CheckoutRouteGuard } from './routes/CheckoutRouteGuard';
import { useAppDispatch, useAppSelector } from './store/hooks';
import { reconcileCheckoutSessionThunk } from './store/slices/paymentSlice';

export const App = (): JSX.Element => {
  const dispatch = useAppDispatch();
  const transactionId = useAppSelector((state) => state.payment.transactionId);
  const status = useAppSelector((state) => state.payment.status);

  useEffect(() => {
    if (transactionId && status === 'PENDING') {
      void dispatch(reconcileCheckoutSessionThunk());
    }
  }, [dispatch, transactionId, status]);

  return (
    <Routes>
      <Route path="/" element={<ProductCatalogScreen />} />
      <Route
        path="/checkout/details"
        element={
          <CheckoutRouteGuard step="DETAILS">
            <CardAndDeliveryModal />
          </CheckoutRouteGuard>
        }
      />
      <Route
        path="/checkout/summary"
        element={
          <CheckoutRouteGuard step="SUMMARY">
            <PaymentSummaryBackdrop />
          </CheckoutRouteGuard>
        }
      />
      <Route
        path="/checkout/status"
        element={
          <CheckoutRouteGuard step="STATUS">
            <FinalStatusScreen />
          </CheckoutRouteGuard>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
