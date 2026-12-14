import MasterCard from './MasterCard';
import type { CardBrand } from './validation/cardValidation';
import Visa from './visa';

export const CardBrandLogo = ({ brand }: { brand: CardBrand | null }): JSX.Element | null => {
  if (!brand) return null;
  return (
    <span role="img" aria-label={`Tarjeta ${brand}`} data-testid="card-brand-logo">
      {brand === 'VISA' ? <Visa/> : <MasterCard/>}
    </span>
  );
};
