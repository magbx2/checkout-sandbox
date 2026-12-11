export type CardBrand = 'VISA' | 'MASTERCARD';

export interface CardFormValues {
  number: string;
  holder: string;
  expiry: string;
  cvc: string;
}

export type CardFormErrors = Partial<Record<keyof CardFormValues, string>>;

export const onlyDigits = (value: string): string => value.replace(/\D/g, '');

export const detectCardBrand = (value: string): CardBrand | null => {
  const digits = onlyDigits(value);
  if (!digits) return null;
  if (digits.startsWith('4')) return 'VISA';
  const prefix2 = Number(digits.slice(0, 2));
  const prefix4 = Number(digits.slice(0, 4));
  if ((prefix2 >= 51 && prefix2 <= 55) || (digits.length >= 4 && prefix4 >= 2221 && prefix4 <= 2720)) {
    return 'MASTERCARD';
  }
  return null;
};

export const lengthForBrand = (brand: CardBrand | null): number[] =>
  brand === 'VISA' ? [13, 16, 19] : brand === 'MASTERCARD' ? [16] : [];

export const formatCardNumber = (value: string): string =>
  onlyDigits(value)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

export const luhnCheck = (value: string): boolean => {
  const digits = onlyDigits(value);
  if (digits.length < 2) return false;
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
};

export const isValidCardNumber = (value: string): boolean => {
  const digits = onlyDigits(value);
  const brand = detectCardBrand(digits);
  if (!brand) return false;
  return lengthForBrand(brand).includes(digits.length) && luhnCheck(digits);
};

export const validateExpiry = (value: string, now: Date = new Date()): boolean => {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (year < currentYear) return false;
  if (year === currentYear && month < currentMonth) return false;
  return true;
};

export const isValidCvc = (value: string, brand: CardBrand | null = 'VISA'): boolean => {
  const digits = onlyDigits(value);
  if (!brand) return false;
  return digits.length >= 3 && digits.length <= 4 && digits === value;
};

export const validateCardForm = (
  values: CardFormValues,
  now: Date = new Date(),
): CardFormErrors => {
  const errors: CardFormErrors = {};
  const brand = detectCardBrand(values.number);
  const digits = onlyDigits(values.number);

  if (!digits) {
    errors.number = 'Ingresa el número de la tarjeta.';
  } else if (!brand) {
    errors.number = 'Usa una tarjeta VISA o MasterCard.';
  } else if (!lengthForBrand(brand).includes(digits.length)) {
    errors.number = `La tarjeta ${brand} debe tener ${lengthForBrand(brand).join(' o ')} dígitos.`;
  } else if (!luhnCheck(digits)) {
    errors.number = 'El número de la tarjeta no es válido.';
  }

  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]{3,100}$/.test(values.holder.trim())) {
    errors.holder = 'Ingresa el nombre del titular (3 a 100 letras).';
  }
  if (!validateExpiry(values.expiry, now)) {
    errors.expiry = 'Ingresa una fecha MM/AA válida y futura.';
  }
  if (!isValidCvc(values.cvc, brand)) {
    errors.cvc = 'El CVC debe tener 3 o 4 dígitos.';
  }
  return errors;
};
