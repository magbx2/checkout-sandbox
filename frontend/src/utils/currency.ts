const formatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

export const formatCopFromCents = (cents: number): string => formatter.format(Math.round(cents / 100));
