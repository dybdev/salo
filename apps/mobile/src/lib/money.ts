export const formatMoney = (centavos: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: centavos % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(centavos / 100);

export function toCentavos(value: string) {
  const amount = value.trim();
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount)) return null;
  const [pesos, cents = ''] = amount.split('.');
  const result = Number(pesos) * 100 + Number(cents.padEnd(2, '0'));
  return result > 0 ? result : null;
}

export const shortDate = (date: string) =>
  new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${date.slice(0, 10)}T00:00:00Z`));
