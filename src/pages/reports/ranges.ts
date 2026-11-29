/** Date-range presets for reports. Days are YYYY-MM-DD in UTC, matching the API. */
export type RangePreset = 'this_month' | 'last_month' | 'this_quarter' | 'last_90' | 'this_year' | 'custom';

export const PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_quarter', label: 'This quarter' },
  { value: 'last_90', label: 'Last 90 days' },
  { value: 'this_year', label: 'This year' },
  { value: 'custom', label: 'Custom' },
];

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

export function presetRange(preset: Exclude<RangePreset, 'custom'>, now = new Date()): { from: string; to: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  switch (preset) {
    case 'this_month':
      return { from: iso(utc(y, m, 1)), to: iso(now) };
    case 'last_month':
      return { from: iso(utc(y, m - 1, 1)), to: iso(utc(y, m, 0)) };
    case 'this_quarter':
      return { from: iso(utc(y, m - (m % 3), 1)), to: iso(now) };
    case 'last_90':
      return { from: iso(new Date(now.getTime() - 89 * 86_400_000)), to: iso(now) };
    case 'this_year':
      return { from: iso(utc(y, 0, 1)), to: iso(now) };
  }
}

/** A sensible bucket size for the trend chart. */
export function intervalFor(from: string, to: string): 'day' | 'week' | 'month' {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  return days <= 31 ? 'day' : days <= 120 ? 'week' : 'month';
}
