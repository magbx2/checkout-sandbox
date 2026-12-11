import type { CardBrand } from './validation/cardValidation';

export const CardBrandLogo = ({ brand }: { brand: CardBrand | null }): JSX.Element | null => {
  if (!brand) return null;
  return (
    <span role="img" aria-label={`Tarjeta ${brand}`} data-testid="card-brand-logo">
      {brand === 'VISA' ? 'VISA' : 'MasterCard'}
    </span>
  );
};
