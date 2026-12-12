/**
 * Shared pieces of the dashboard charts: palette, data shaping, scales,
 * the hover tooltip and the legend. Charts are hand-written SVG (no chart
 * library), as the trend charts of the team report.
 *
 * Palette: the categorical order and the blue ramps come from the data-viz
 * reference palette and were checked with its validator (light surface):
 * adjacent colour-blind ΔE ≥ 11.8, normal-vision ΔE ≥ 20.5. Four slots are
 * under 3:1 contrast on white, so every chart has a legend, tooltips and a
 * table view.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Paper, Stack, Typography } from '@mui/material';
import type { ReportCell, ReportDimension, ReportGroup, WidgetData } from '../../../api/types';
import { formatGroupKey, formatNumber } from '../../reports/custom/helpers';

/** Categorical series colours, in fixed order (never cycled). */
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const MAX_SERIES = SERIES.length;
/** "Other" (folded series) and empty groups. */
export const OTHER_COLOR = '#9e9e9e';
/** Sequential blue, light → dark (heat maps). */
export const SEQUENTIAL = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
/** Ordinal blue for ordered marks (funnel stages); the light end still clears 2:1 on white. */
export const ORDINAL = ['#84b9f3', '#519ced', '#2370cd', '#1757ac', '#0e3d7e'];
export const GRID = '#e6e6e6';
export const AXIS_TEXT = '#666666';
export const SURFACE = '#ffffff';

export const OTHER = '__other__';

// ---------------------------------------------------------------------------
// Data shaping
// ---------------------------------------------------------------------------

export const measureOf = (g: ReportGroup, key: string): number | null => (key === 'count' ? g.count : (g.values[key] ?? null));

export interface Category { key: ReportCell; label: string }

/**
 * Orders the values of a dimension: picklists in option order, periods
 * oldest first, anything else as the server sent it. Empty goes last.
 */
export function orderKeys<T extends { key: ReportCell }>(dim: ReportDimension, items: T[]): T[] {
  const rank = (k: ReportCell) => {
    if (k === null) return Infinity;
    if (dim.options) {
      const i = dim.options.indexOf(String(k));
      return i < 0 ? dim.options.length : i;
    }
    return 0;
  };
  const sorted = [...items];
  if (dim.options) sorted.sort((a, b) => rank(a.key) - rank(b.key));
  else if (dim.interval) sorted.sort((a, b) => (a.key === null ? 1 : b.key === null ? -1 : String(a.key).localeCompare(String(b.key))));
  else sorted.sort((a, b) => (a.key === null ? 1 : 0) - (b.key === null ? 1 : 0));
  return sorted;
}

export const keyId = (k: ReportCell) => (k && typeof k === 'object' && !Array.isArray(k) ? k.id : JSON.stringify(k));

export function labelOf(dim: ReportDimension, key: ReportCell) {
  return formatGroupKey(dim.type, dim.interval, key);
}

/** Groups with every dimension (the leaves), skipping subtotals and the total. */
export const leaves = (data: WidgetData) => (data.groups ?? []).filter((g) => g.level === (data.dimensions?.length ?? 0));

/** One dimension: one value per category. */
export function categorySeries(data: WidgetData, measureKey: string) {
  const dim = data.dimensions![0]!;
  return leaves(data).map((g) => ({ key: g.keys[0] ?? null, label: labelOf(dim, g.keys[0] ?? null), value: measureOf(g, measureKey) }));
}

export interface Matrix {
  categories: Category[];
  series: Category[];
  /** values[category][series] */
  values: (number | null)[][];
  folded: number;
}

/**
 * Two dimensions: categories along the first, series along the second.
 * Beyond 8 series, the smallest are folded into "Other" (summed: only for
 * counts and sums, which add up).
 */
export function matrix(data: WidgetData, measureKey: string, fn: string): Matrix {
  const [d0, d1] = data.dimensions!;
  const rows = leaves(data);
  const categories: Category[] = [];
  const series: Category[] = [];
  const seen0 = new Map<string, number>();
  const seen1 = new Map<string, number>();
  for (const g of rows) {
    const k0 = g.keys[0] ?? null;
    const k1 = g.keys[1] ?? null;
    if (!seen0.has(keyId(k0))) seen0.set(keyId(k0), categories.push({ key: k0, label: labelOf(d0!, k0) }) - 1);
    if (!seen1.has(keyId(k1))) seen1.set(keyId(k1), series.push({ key: k1, label: labelOf(d1!, k1) }) - 1);
  }
  // Series follow the second column's own order (option order, periods oldest first).
  const ordered = orderKeys(d1!, series);
  series.splice(0, series.length, ...ordered);
  seen1.clear();
  series.forEach((c, j) => seen1.set(keyId(c.key), j));
  const values = categories.map(() => series.map(() => null as number | null));
  for (const g of rows) values[seen0.get(keyId(g.keys[0] ?? null))!]![seen1.get(keyId(g.keys[1] ?? null))!] = measureOf(g, measureKey);

  if (series.length <= MAX_SERIES) return { categories, series, values, folded: 0 };
  const totals = series.map((_, j) => values.reduce((a, row) => a + Math.abs(row[j] ?? 0), 0));
  const keep = totals.map((t, j) => [t, j] as const).sort((a, b) => b[0] - a[0]).slice(0, MAX_SERIES - 1).map(([, j]) => j).sort((a, b) => a - b);
  const additive = fn === 'count' || fn === 'sum';
  const kept = keep.map((j) => series[j]!);
  const keptValues = values.map((row) => {
    const out = keep.map((j) => row[j] ?? null);
    if (additive) out.push(row.reduce<number>((a, v, j) => (keep.includes(j) ? a : a + (v ?? 0)), 0));
    return out;
  });
  return { categories, series: additive ? [...kept, { key: OTHER, label: 'Other' }] : kept, values: keptValues, folded: series.length - keep.length };
}

/** Folds categories beyond `max` into "Other" (pie, donut). Only counts and sums add up. */
export function foldCategories<T extends { key: ReportCell; label: string; value: number | null }>(items: T[], max: number, fn: string) {
  if (items.length <= max) return { items, folded: 0 };
  const sorted = [...items].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const kept = sorted.slice(0, max - 1);
  const rest = sorted.slice(max - 1);
  const order = (x: T) => items.indexOf(x);
  kept.sort((a, b) => order(a) - order(b));
  if (fn !== 'count' && fn !== 'sum') return { items: sorted.slice(0, max), folded: rest.length };
  return { items: [...kept, { key: OTHER, label: 'Other', value: rest.reduce((a, x) => a + (x.value ?? 0), 0) } as T], folded: rest.length };
}

// ---------------------------------------------------------------------------
// Scales and numbers
// ---------------------------------------------------------------------------

/** Round tick values from 0 (or the minimum when negative) to at least `max`. `whole` keeps steps ≥ 1 (counts). */
export function niceTicks(min: number, max: number, count = 4, whole = false): number[] {
  const lo = Math.min(0, min);
  const hi = max <= lo ? lo + 1 : max;
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  if (whole) step = step < 1 ? 1 : Math.ceil(step);
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
/** Axis ticks: in full under 10,000, compact above. */
export const tickLabel = (v: number, max: number) => (Math.abs(max) >= 10_000 ? compact.format(v) : formatNumber(v));
export const valueLabel = (v: number | null) => (v === null ? '—' : formatNumber(v));

/** Path of a bar with 4px rounded data-end and a square baseline. */
export function barPath(x: number, y: number, w: number, h: number, horizontal: boolean, negative = false) {
  const r = Math.max(0, Math.min(4, (horizontal ? h : w) / 2, horizontal ? w : h));
  if (w <= 0 || h <= 0) return '';
  if (!horizontal && !negative) return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  if (!horizontal) return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
  if (!negative) return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
}

/** Width of an element, kept up to date. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width || 480] as const;
}

/** Truncates a label to fit about `max` characters. */
export const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, Math.max(1, max - 1))}…` : s);

// ---------------------------------------------------------------------------
// Tooltip and legend
// ---------------------------------------------------------------------------

export interface Tip { x: number; y: number; title: string; lines: { color?: string; label: string; value: string }[] }

/** A chart area with a hover tooltip positioned inside it. */
export function ChartFrame({ tip, children, label }: { tip: Tip | null; children: ReactNode; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const left = tip ? Math.min(Math.max(tip.x + 12, 0), width - 200) : 0;
  return (
    <Box ref={ref} sx={{ position: 'relative', width: '100%' }} role="img" aria-label={label}>
      {children}
      {tip && (
        <Paper elevation={3} sx={{ position: 'absolute', left, top: Math.max(tip.y - 12, 0), px: 1.25, py: 0.75, pointerEvents: 'none', zIndex: 2, minWidth: 140, maxWidth: 240 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{tip.title}</Typography>
          {tip.lines.map((l, i) => (
            <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              {l.color && <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: l.color, flexShrink: 0 }} />}
              <Typography variant="caption" sx={{ flex: 1 }} noWrap>{l.label}</Typography>
              <Typography variant="caption" sx={{ fontWeight: 600 }}>{l.value}</Typography>
            </Stack>
          ))}
        </Paper>
      )}
    </Box>
  );
}

/** Legend for two or more series: a colour swatch beside text in the text colour. */
export function Legend({ items }: { items: { label: string; color: string }[] }) {
  if (items.length < 2) return null;
  return (
    <Stack direction="row" component="ul" aria-label="Legend" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5, m: 0, mt: 1, p: 0, listStyle: 'none' }}>
      {items.map((i) => (
        <Stack key={i.label} component="li" direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: i.color }} />
          <Typography variant="caption" color="text.secondary">{i.label}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

/** Position of the pointer in the frame, for the tooltip. */
export function pointer(e: React.MouseEvent<SVGElement>) {
  const svg = (e.currentTarget as SVGElement).ownerSVGElement ?? (e.currentTarget as SVGSVGElement);
  const box = svg.getBoundingClientRect();
  return { x: e.clientX - box.left, y: e.clientY - box.top };
}
