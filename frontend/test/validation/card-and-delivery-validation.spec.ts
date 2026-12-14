import {
  detectCardBrand,
  formatCardNumber,
  isValidCardNumber,
  isValidCvc,
  luhnCheck,
  validateCardForm,
  validateExpiry,
} from '../../src/features/checkout/validation/cardValidation';
import {
  isValidColombianPhone,
  validateCustomer,
  validateDelivery,
} from '../../src/features/checkout/validation/deliveryValidation';

const now = new Date(2026, 11, 11);

describe('card validation', () => {
  it('detects VISA and MasterCard brands', () => {
    expect(detectCardBrand('4242 4242 4242 4242')).toBe('VISA');
    expect(detectCardBrand('5555555555554444')).toBe('MASTERCARD');
    expect(detectCardBrand('2221000000000009')).toBe('MASTERCARD');
    expect(detectCardBrand('2720000000000005')).toBe('MASTERCARD');
    expect(detectCardBrand('9999')).toBeNull();
    expect(detectCardBrand('')).toBeNull();
  });

  it('formats digits in groups of four', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('4242-4242')).toBe('4242 4242');
  });

  it('validates Luhn checksums and brand lengths', () => {
    expect(luhnCheck('4242424242424242')).toBe(true);
    expect(luhnCheck('4242424242424241')).toBe(false);
    expect(luhnCheck('4')).toBe(false);
    expect(isValidCardNumber('4242424242424242')).toBe(true);
    expect(isValidCardNumber('4111111111111111')).toBe(true);
    expect(isValidCardNumber('5555555555554444')).toBe(true);
    expect(isValidCardNumber('424242424242')).toBe(false);
    expect(isValidCardNumber('1234567890123456')).toBe(false);
  });

  it('validates expiration dates against an injected clock', () => {
    expect(validateExpiry('12/26', now)).toBe(true);
    expect(validateExpiry('01/27', now)).toBe(true);
    expect(validateExpiry('11/26', now)).toBe(false);
    expect(validateExpiry('12/25', now)).toBe(false);
    expect(validateExpiry('13/27', now)).toBe(false);
    expect(validateExpiry('1/27', now)).toBe(false);
  });

  it('validates CVC lengths per brand', () => {
    expect(isValidCvc('123', 'VISA')).toBe(true);
    expect(isValidCvc('1234', 'MASTERCARD')).toBe(true);
    expect(isValidCvc('12', 'VISA')).toBe(false);
    expect(isValidCvc('12a', 'VISA')).toBe(false);
    expect(isValidCvc('123', null)).toBe(false);
  });

  it('produces field-level card errors', () => {
    expect(validateCardForm({ number: '', holder: '', expiry: '', cvc: '' }, now)).toEqual({
      number: 'Ingresa el número de la tarjeta.',
      holder: 'Ingresa el nombre del titular (3 a 100 letras).',
      expiry: 'Ingresa una fecha MM/AA válida y futura.',
      cvc: 'El CVC debe tener 3 o 4 dígitos.',
    });
    expect(
      validateCardForm({ number: '9999 9999', holder: 'AB', expiry: '12/30', cvc: '12' }, now),
    ).toMatchObject({
      number: 'Usa una tarjeta VISA o MasterCard.',
      holder: expect.stringContaining('titular'),
      cvc: expect.stringContaining('CVC'),
    });
    expect(
      validateCardForm(
        { number: '4242 4242 4242', holder: 'Juan Pérez', expiry: '12/30', cvc: '123' },
        now,
      ).number,
    ).toContain('debe tener');
    expect(
      validateCardForm(
        { number: '4242 4242 4242 4241', holder: 'Juan Pérez', expiry: '12/30', cvc: '123' },
        now,
      ).number,
    ).toBe('El número de la tarjeta no es válido.');
    expect(
      validateCardForm(
        { number: '4242 4242 4242 4242', holder: 'Juan Pérez', expiry: '12/30', cvc: '123' },
        now,
      ),
    ).toEqual({});
    expect(
      validateCardForm(
        { number: '4111 1111 1111 1111', holder: 'Juan Pérez', expiry: '12/30', cvc: '123' },
        now,
      ),
    ).toEqual({});
  });
});

describe('delivery validation', () => {
  const customer = { fullName: 'Juan Pérez', email: 'juan@example.com', phone: '3001234567' };
  const delivery = {
    addressLine: 'Calle 123 #45-67',
    city: 'Bogotá',
    department: 'Cundinamarca',
    postalCode: '110111',
    contactPhone: '3001234567',
  };

  it('accepts valid Colombian phone formats', () => {
    expect(isValidColombianPhone('3001234567')).toBe(true);
    expect(isValidColombianPhone('+573001234567')).toBe(true);
    expect(isValidColombianPhone('300 123 4567')).toBe(true);
    expect(isValidColombianPhone('2001234567')).toBe(false);
    expect(isValidColombianPhone('30012345')).toBe(false);
  });

  it('validates customer fields', () => {
    expect(validateCustomer(customer)).toEqual({});
    expect(validateCustomer({ fullName: 'J', email: 'bad', phone: '1' })).toEqual({
      fullName: expect.stringContaining('nombre'),
      email: 'Ingresa un correo electrónico válido.',
      phone: expect.stringContaining('celular'),
    });
  });

  it('validates delivery fields', () => {
    expect(validateDelivery(delivery)).toEqual({});
    expect(
      validateDelivery({
        addressLine: 'abc',
        city: 'x',
        department: '',
        postalCode: '!!',
        contactPhone: '123',
      }),
    ).toEqual({
      addressLine: expect.stringContaining('dirección'),
      city: expect.stringContaining('ciudad'),
      department: expect.stringContaining('departamento'),
      postalCode: expect.stringContaining('código postal'),
      contactPhone: expect.stringContaining('celular'),
    });
  });
});
