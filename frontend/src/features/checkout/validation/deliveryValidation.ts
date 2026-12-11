export interface CustomerFormValues {
  fullName: string;
  email: string;
  phone: string;
}

export interface DeliveryFormValues {
  addressLine: string;
  city: string;
  department: string;
  postalCode: string;
  contactPhone: string;
}

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOMBIAN_PHONE = /^(\+?57)?3\d{9}$/;
const POSTAL_CODE = /^[A-Za-z0-9 -]{4,20}$/;

export const isValidColombianPhone = (value: string): boolean =>
  COLOMBIAN_PHONE.test(value.replace(/\s/g, ''));

export const validateCustomer = (values: CustomerFormValues): FieldErrors<CustomerFormValues> => {
  const errors: FieldErrors<CustomerFormValues> = {};
  const fullName = values.fullName.trim();
  if (fullName.length < 2 || fullName.length > 150) {
    errors.fullName = 'Ingresa tu nombre completo (2 a 150 caracteres).';
  }
  if (!EMAIL.test(values.email.trim()) || values.email.trim().length > 254) {
    errors.email = 'Ingresa un correo electrónico válido.';
  }
  if (!isValidColombianPhone(values.phone)) {
    errors.phone = 'Ingresa un celular colombiano válido (ej. 3001234567).';
  }
  return errors;
};

export const validateDelivery = (values: DeliveryFormValues): FieldErrors<DeliveryFormValues> => {
  const errors: FieldErrors<DeliveryFormValues> = {};
  const addressLine = values.addressLine.trim();
  if (addressLine.length < 5 || addressLine.length > 200) {
    errors.addressLine = 'Ingresa una dirección de 5 a 200 caracteres.';
  }
  if (values.city.trim().length < 2 || values.city.trim().length > 100) {
    errors.city = 'Ingresa una ciudad de 2 a 100 caracteres.';
  }
  if (values.department.trim().length < 2 || values.department.trim().length > 100) {
    errors.department = 'Ingresa un departamento de 2 a 100 caracteres.';
  }
  if (!POSTAL_CODE.test(values.postalCode.trim())) {
    errors.postalCode = 'Ingresa un código postal de 4 a 20 caracteres.';
  }
  if (!isValidColombianPhone(values.contactPhone)) {
    errors.contactPhone = 'Ingresa un celular de contacto válido.';
  }
  return errors;
};

export const hasErrors = (errors: Record<string, string | undefined>): boolean =>
  Object.values(errors).some(Boolean);
