import type { Money } from '../api/types';

export function formatMoney(currency: string, n: number) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${currency} ${Math.round(n)}`;
  }
}

/** "$1,200 · €300", or "—" when empty. Largest amount first. */
export const formatMoneyMap = (m: Money | null | undefined) =>
  Object.entries(m ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => formatMoney(c, n))
    .join(' · ') || '—';
