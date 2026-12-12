/**
 * Dashboard charts (RPT-12) as SVG. Marks follow the data-viz specs: bars at
 * most 24px thick with a 4px rounded end and a 2px surface gap, 2px lines,
 * 8px markers with a surface ring, hairline grid, a legend for two or more
 * series and a hover tooltip on every mark. Clicking a mark drills down.
 */
import { useState } from 'react';
import { Box, Typography } from '@mui/material';
import type { ReportCell, Widget, WidgetData } from '../../../api/types';
import {
  AXIS_TEXT, ChartFrame, GRID, Legend, MAX_SERIES, ORDINAL, OTHER, OTHER_COLOR, SEQUENTIAL, SERIES, SURFACE, barPath, categorySeries, clip, foldCategories,
  labelOf, leaves, matrix, measureOf, niceTicks, orderKeys, pointer, tickLabel, useWidth, valueLabel, type Tip,
} from './shared';

export interface ChartProps {
  data: WidgetData;
  widget: Widget;
  label: string;
  /** Drill-down: the keys of the clicked group. */
  onSelect?: (keys: ReportCell[]) => void;
}

const font = { fontSize: 11, fill: AXIS_TEXT } as const;
const colorOf = (key: ReportCell, i: number) => (key === OTHER ? OTHER_COLOR : SERIES[i % MAX_SERIES]!);
const measure = (data: WidgetData, i = 0) => data.measures![i]!;

/** Bars and columns: one series, or grouped / stacked by a second column. */
export function BarChart({ data, widget, label, onSelect }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const m = measure(data);
  const two = (data.dimensions?.length ?? 0) === 2;
  const mx = two ? matrix(data, m.key, m.fn) : null;
  const categories = mx ? mx.categories : categorySeries(data, m.key).map(({ key, label }) => ({ key, label }));
  const series = mx ? mx.series : [{ key: null as ReportCell, label: m.label }];
  const values = mx ? mx.values : categorySeries(data, m.key).map((c) => [c.value]);
  const stacked = two && !!widget.options.stacked;
  const horizontal = !!widget.options.horizontal;

  const totals = values.map((row) => (stacked ? row.reduce<number>((a, v) => a + Math.max(0, v ?? 0), 0) : Math.max(0, ...row.map((v) => v ?? 0))));
  const mins = values.map((row) => Math.min(0, ...row.map((v) => v ?? 0)));
  const ticks = niceTicks(Math.min(0, ...mins), Math.max(0, ...totals), 4, m.fn === 'count');
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;

  if (!categories.length) return <Empty />;
  const pad = { top: 12, right: 16, bottom: horizontal ? 24 : 34, left: horizontal ? Math.min(140, Math.max(64, width * 0.28)) : 48 };
  const n = categories.length;
  const band = horizontal ? Math.max(26, Math.min(40, 260 / n)) : 0;
  const height = horizontal ? pad.top + pad.bottom + band * n : 240;
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const scale = (v: number) => ((v - lo) / (hi - lo || 1)) * (horizontal ? plotW : plotH);
  const zero = scale(0);
  const step = horizontal ? band : plotW / n;
  const groupW = Math.min(stacked || series.length === 1 ? 24 : 24 * series.length + 2 * (series.length - 1), step * 0.72);
  const barW = stacked || series.length === 1 ? groupW : Math.max(2, (groupW - 2 * (series.length - 1)) / series.length);
  const labelEvery = horizontal ? 1 : Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 64))));
  const maxChars = horizontal ? Math.floor(pad.left / 6.5) : Math.max(3, Math.floor((step * labelEvery) / 6.5));

  const show = (e: React.MouseEvent<SVGElement>, i: number, j: number | null) => {
    const p = pointer(e);
    const lines = j === null ? series.map((s, k) => ({ color: colorOf(s.key, k), label: s.label, value: valueLabel(values[i]![k] ?? null) })) : [{ color: colorOf(series[j]!.key, j), label: series[j]!.label, value: valueLabel(values[i]![j] ?? null) }];
    setTip({ ...p, title: categories[i]!.label, lines });
  };
  const select = (i: number, j: number) => {
    if (!onSelect || categories[i]!.key === OTHER || series[j]!.key === OTHER) return;
    onSelect(two ? [categories[i]!.key, series[j]!.key] : [categories[i]!.key]);
  };

  const marks: React.ReactNode[] = [];
  values.forEach((row, i) => {
    const start = i * step + (step - groupW) / 2;
    let acc = 0;
    row.forEach((raw, j) => {
      const v = stacked ? Math.max(0, raw ?? 0) : (raw ?? 0);
      if (!v) return;
      const from = stacked ? scale(acc) : v < 0 ? scale(v) : zero;
      const len = Math.abs(scale(stacked ? acc + v : v) - (stacked ? scale(acc) : zero));
      acc += stacked ? v : 0;
      const gap = stacked && acc > v ? 2 : 0; // 2px surface gap between stacked segments
      const off = stacked ? 0 : j * (barW + 2);
      const len2 = Math.max(0, len - gap);
      const d = horizontal
        ? barPath(pad.left + from + gap, pad.top + start + off, len2, barW, true, v < 0)
        : barPath(pad.left + start + off, pad.top + plotH - from - len, barW, len2, false, v < 0);
      marks.push(
        <path key={`${i}-${j}`} d={d} fill={colorOf(series[j]!.key, j)} style={{ cursor: onSelect ? 'pointer' : undefined }}
          onMouseMove={(e) => show(e, i, stacked || series.length > 1 ? j : null)} onMouseLeave={() => setTip(null)} onClick={() => select(i, j)} />,
      );
    });
  });

  return (
    <Box ref={ref}>
      <ChartFrame tip={tip} label={label}>
        <svg width={width} height={height} style={{ display: 'block' }}>
          {ticks.map((t) => {
            const p = scale(t);
            return horizontal ? (
              <g key={t}>
                <line x1={pad.left + p} x2={pad.left + p} y1={pad.top} y2={pad.top + plotH} stroke={GRID} />
                <text x={pad.left + p} y={height - 6} textAnchor="middle" {...font}>{tickLabel(t, hi)}</text>
              </g>
            ) : (
              <g key={t}>
                <line x1={pad.left} x2={pad.left + plotW} y1={pad.top + plotH - p} y2={pad.top + plotH - p} stroke={GRID} />
                <text x={pad.left - 6} y={pad.top + plotH - p + 4} textAnchor="end" {...font}>{tickLabel(t, hi)}</text>
              </g>
            );
          })}
          {marks}
          {categories.map((c, i) =>
            i % labelEvery ? null : horizontal ? (
              <text key={i} x={pad.left - 8} y={pad.top + i * step + step / 2 + 4} textAnchor="end" {...font}><title>{c.label}</title>{clip(c.label, maxChars)}</text>
            ) : (
              <text key={i} x={pad.left + i * step + step / 2} y={height - 14} textAnchor="middle" {...font}><title>{c.label}</title>{clip(c.label, maxChars)}</text>
            ),
          )}
        </svg>
      </ChartFrame>
      <Legend items={series.length > 1 ? series.map((s, j) => ({ label: s.label, color: colorOf(s.key, j) })) : []} />
    </Box>
  );
}

/** Lines (or areas) over the first column, one per value of the second. */
export function LineChart({ data, widget, label, onSelect, area }: ChartProps & { area?: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const m = measure(data);
  const two = (data.dimensions?.length ?? 0) === 2;
  const mx = two ? matrix(data, m.key, m.fn) : null;
  const categories = mx ? mx.categories : categorySeries(data, m.key).map(({ key, label }) => ({ key, label }));
  const series = mx ? mx.series : [{ key: null as ReportCell, label: m.label }];
  const raw = mx ? mx.values : categorySeries(data, m.key).map((c) => [c.value]);
  const stacked = area && two && !!widget.options.stacked;
  // Stacked areas plot cumulative values.
  const plotted = raw.map((row) => {
    let acc = 0;
    return row.map((v) => (stacked ? (acc += v ?? 0) : v));
  });
  if (!categories.length) return <Empty />;
  const all = plotted.flat().filter((v): v is number => v !== null);
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all), 4, m.fn === 'count' && !stacked);
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const height = 240;
  const pad = { top: 12, right: 16, bottom: 34, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const n = categories.length;
  const x = (i: number) => pad.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => pad.top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 72))));
  const markers = n <= 24;

  const pathOf = (j: number) => {
    let d = '';
    let open = false;
    plotted.forEach((row, i) => {
      const v = row[j];
      if (v === null || v === undefined) return void (open = false);
      d += `${open ? 'L' : 'M'}${x(i)},${y(v)}`;
      open = true;
    });
    return d;
  };
  const areaOf = (j: number) => {
    const pts = plotted.map((row, i) => [x(i), y(row[j] ?? 0)] as const);
    const base = plotted.map((row, i) => [x(i), y(stacked && j > 0 ? (row[j - 1] ?? 0) : Math.max(lo, 0))] as const).reverse();
    return `M${[...pts, ...base].map((p) => p.join(',')).join('L')}Z`;
  };
  const step = n === 1 ? plotW : plotW / (n - 1);

  return (
    <Box ref={ref}>
      <ChartFrame tip={tip} label={label}>
        <svg width={width} height={height} style={{ display: 'block' }} onMouseLeave={() => { setHover(null); setTip(null); }}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={pad.left + plotW} y1={y(t)} y2={y(t)} stroke={GRID} />
              <text x={pad.left - 6} y={y(t) + 4} textAnchor="end" {...font}>{tickLabel(t, hi)}</text>
            </g>
          ))}
          {area && series.map((s, j) => <path key={`a${j}`} d={areaOf(j)} fill={colorOf(s.key, j)} opacity={0.1} />)}
          {series.map((s, j) => <path key={`l${j}`} d={pathOf(j)} fill="none" stroke={colorOf(s.key, j)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + plotH} stroke={AXIS_TEXT} strokeWidth={1} />}
          {series.map((s, j) =>
            plotted.map((row, i) =>
              row[j] === null || row[j] === undefined || (!markers && hover !== i) ? null : (
                <circle key={`${i}-${j}`} cx={x(i)} cy={y(row[j]!)} r={4} fill={colorOf(s.key, j)} stroke={SURFACE} strokeWidth={2} />
              ),
            ),
          )}
          {categories.map((c, i) => (
            <g key={i}>
              {i % labelEvery === 0 && <text x={x(i)} y={height - 14} textAnchor={n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle'} {...font}><title>{c.label}</title>{clip(c.label, Math.floor((step * labelEvery) / 6.5) || 3)}</text>}
              <rect x={x(i) - step / 2} y={pad.top} width={Math.max(step, 8)} height={plotH} fill="transparent" style={{ cursor: onSelect ? 'pointer' : undefined }}
                onMouseMove={(e) => {
                  setHover(i);
                  setTip({ ...pointer(e), title: c.label, lines: series.map((s, j) => ({ color: colorOf(s.key, j), label: s.label, value: valueLabel(raw[i]![j] ?? null) })) });
                }}
                onClick={() => onSelect && c.key !== OTHER && onSelect([c.key])} />
            </g>
          ))}
        </svg>
      </ChartFrame>
      <Legend items={series.length > 1 ? series.map((s, j) => ({ label: s.label, color: colorOf(s.key, j) })) : []} />
    </Box>
  );
}

/** Pie or donut: slices with a 2px surface gap; beyond 8 the rest are "Other". */
export function PieChart({ data, label, onSelect, donut }: ChartProps & { donut?: boolean }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const m = measure(data);
  const { items } = foldCategories(categorySeries(data, m.key).filter((c) => (c.value ?? 0) > 0), MAX_SERIES, m.fn);
  const total = items.reduce((a, c) => a + (c.value ?? 0), 0);
  if (!items.length || !total) return <Empty />;
  const size = 200;
  const r = size / 2 - 4;
  const inner = donut ? r * 0.6 : 0;
  let angle = -Math.PI / 2;
  const arc = (a0: number, a1: number) => {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad: number, a: number) => `${size / 2 + rad * Math.cos(a)},${size / 2 + rad * Math.sin(a)}`;
    if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-4;
    return donut
      ? `M${p(r, a0)}A${r},${r} 0 ${large} 1 ${p(r, a1)}L${p(inner, a1)}A${inner},${inner} 0 ${large} 0 ${p(inner, a0)}Z`
      : `M${size / 2},${size / 2}L${p(r, a0)}A${r},${r} 0 ${large} 1 ${p(r, a1)}Z`;
  };
  const pct = (v: number | null) => `${(((v ?? 0) / total) * 100).toFixed(((v ?? 0) / total) * 100 < 10 ? 1 : 0)}%`;
  return (
    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
      <Box sx={{ width: size, flexShrink: 0 }}>
        <ChartFrame tip={tip} label={label}>
          <svg width={size} height={size} style={{ display: 'block' }}>
            {items.map((c, i) => {
              const a0 = angle;
              angle += ((c.value ?? 0) / total) * Math.PI * 2;
              return (
                <path key={i} d={arc(a0, angle)} fill={colorOf(c.key, i)} stroke={SURFACE} strokeWidth={2} style={{ cursor: onSelect && c.key !== OTHER ? 'pointer' : undefined }}
                  onMouseMove={(e) => setTip({ ...pointer(e), title: c.label, lines: [{ color: colorOf(c.key, i), label: m.label, value: `${valueLabel(c.value)} (${pct(c.value)})` }] })}
                  onMouseLeave={() => setTip(null)} onClick={() => onSelect && c.key !== OTHER && onSelect([c.key])} />
              );
            })}
            {donut && (
              <>
                <text x={size / 2} y={size / 2 - 2} textAnchor="middle" style={{ fontSize: 18, fontWeight: 600, fill: '#191919' }}>{tickLabel(total, total)}</text>
                <text x={size / 2} y={size / 2 + 16} textAnchor="middle" {...font}>Total</text>
              </>
            )}
          </svg>
        </ChartFrame>
      </Box>
      <Box component="ul" aria-label="Legend" sx={{ listStyle: 'none', m: 0, p: 0, flex: 1, minWidth: 140, display: 'grid', gap: 0.5 }}>
        {items.map((c, i) => (
          <Box component="li" key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: colorOf(c.key, i), flexShrink: 0 }} />
            <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }} title={c.label}>{c.label}</Typography>
            <Typography variant="body2" color="text.secondary">{pct(c.value)}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** Funnel: one bar per value of the column, in its order, as a share of the first. */
export function FunnelChart({ data, label, onSelect }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const m = measure(data);
  const items = categorySeries(data, m.key);
  if (!items.length) return <Empty />;
  const max = Math.max(...items.map((c) => c.value ?? 0)) || 1;
  const first = items[0]!.value ?? 0;
  const labelW = Math.min(150, width * 0.3);
  const valueW = 96;
  const plotW = Math.max(40, width - labelW - valueW);
  const row = 30;
  const height = items.length * row;
  return (
    <Box ref={ref}>
      <ChartFrame tip={tip} label={label}>
        <svg width={width} height={height} style={{ display: 'block' }}>
          {items.map((c, i) => {
            const w = Math.max(2, ((c.value ?? 0) / max) * plotW);
            const color = ORDINAL[Math.min(ORDINAL.length - 1, Math.floor((i * ORDINAL.length) / items.length))]!;
            const share = first ? `${Math.round(((c.value ?? 0) / first) * 100)}%` : '';
            return (
              <g key={i}>
                <text x={labelW - 8} y={i * row + row / 2 + 4} textAnchor="end" {...font}><title>{c.label}</title>{clip(c.label, Math.floor(labelW / 6.5))}</text>
                <rect x={labelW + (plotW - w) / 2} y={i * row + 3} width={w} height={row - 6} rx={4} fill={color} style={{ cursor: onSelect ? 'pointer' : undefined }}
                  onMouseMove={(e) => setTip({ ...pointer(e), title: c.label, lines: [{ color, label: m.label, value: `${valueLabel(c.value)}${share ? ` · ${share} of first` : ''}` }] })}
                  onMouseLeave={() => setTip(null)} onClick={() => onSelect?.([c.key])} />
                <text x={labelW + plotW + 8} y={i * row + row / 2 + 4} {...font}>{valueLabel(c.value)}{i > 0 && share ? ` · ${share}` : ''}</text>
              </g>
            );
          })}
        </svg>
      </ChartFrame>
    </Box>
  );
}

/** Heat map: rows by the first column, columns by the second, cell colour by the measure. */
export function HeatmapChart({ data, label, onSelect }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const m = measure(data);
  const [d0, d1] = data.dimensions!;
  const groups = leaves(data);
  const rows: ReportCell[] = [];
  const cols: ReportCell[] = [];
  const id = (k: ReportCell) => JSON.stringify(k && typeof k === 'object' && !Array.isArray(k) ? k.id : k);
  for (const g of groups) {
    if (!rows.some((r) => id(r) === id(g.keys[0] ?? null))) rows.push(g.keys[0] ?? null);
    if (!cols.some((c) => id(c) === id(g.keys[1] ?? null))) cols.push(g.keys[1] ?? null);
  }
  if (!groups.length) return <Empty />;
  rows.splice(0, rows.length, ...orderKeys(d0!, rows.map((key) => ({ key }))).map((x) => x.key));
  cols.splice(0, cols.length, ...orderKeys(d1!, cols.map((key) => ({ key }))).map((x) => x.key));
  const cell = new Map(groups.map((g) => [`${id(g.keys[0] ?? null)}|${id(g.keys[1] ?? null)}`, measureOf(g, m.key)]));
  const vals = [...cell.values()].filter((v): v is number => v !== null);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const colorFor = (v: number | null) => (v === null ? '#f3f3f3' : SEQUENTIAL[max === min ? 3 : Math.round(((v - min) / (max - min)) * (SEQUENTIAL.length - 1))]!);
  const labelW = Math.min(140, width * 0.28);
  const top = 28;
  const cw = Math.max(16, (width - labelW) / cols.length);
  const ch = 28;
  const height = top + rows.length * ch;
  return (
    <Box ref={ref} sx={{ overflowX: 'auto' }}>
      <ChartFrame tip={tip} label={label}>
        <svg width={Math.max(width, labelW + cols.length * 16)} height={height} style={{ display: 'block' }}>
          {cols.map((c, j) => (
            <text key={j} x={labelW + j * cw + cw / 2} y={top - 10} textAnchor="middle" {...font}><title>{labelOf(d1!, c)}</title>{clip(labelOf(d1!, c), Math.floor(cw / 6.5))}</text>
          ))}
          {rows.map((r, i) => (
            <g key={i}>
              <text x={labelW - 8} y={top + i * ch + ch / 2 + 4} textAnchor="end" {...font}><title>{labelOf(d0!, r)}</title>{clip(labelOf(d0!, r), Math.floor(labelW / 6.5))}</text>
              {cols.map((c, j) => {
                const v = cell.get(`${id(r)}|${id(c)}`) ?? null;
                return (
                  <rect key={j} x={labelW + j * cw + 1} y={top + i * ch + 1} width={cw - 2} height={ch - 2} rx={2} fill={colorFor(v)} style={{ cursor: onSelect && v !== null ? 'pointer' : undefined }}
                    onMouseMove={(e) => setTip({ ...pointer(e), title: `${labelOf(d0!, r)} · ${labelOf(d1!, c)}`, lines: [{ label: m.label, value: valueLabel(v) }] })}
                    onMouseLeave={() => setTip(null)} onClick={() => onSelect && v !== null && onSelect([r, c])} />
                );
              })}
            </g>
          ))}
        </svg>
      </ChartFrame>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }} aria-hidden>
        <Typography variant="caption" color="text.secondary">{valueLabel(min)}</Typography>
        <Box sx={{ display: 'flex', borderRadius: 1, overflow: 'hidden' }}>{SEQUENTIAL.map((c) => <Box key={c} sx={{ width: 18, height: 10, bgcolor: c }} />)}</Box>
        <Typography variant="caption" color="text.secondary">{valueLabel(max)}</Typography>
      </Box>
    </Box>
  );
}

/** Bubbles: x, y and size are the three measures of each group (one colour, labelled when large). */
export function BubbleChart({ data, label, onSelect }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const [mx, my, ms] = data.measures!;
  const dim = data.dimensions![0]!;
  const points = leaves(data).map((g) => ({ key: g.keys[0] ?? null, label: labelOf(dim, g.keys[0] ?? null), x: measureOf(g, mx!.key), y: measureOf(g, my!.key), s: measureOf(g, ms!.key) }))
    .filter((p) => p.x !== null && p.y !== null);
  if (!points.length) return <Empty />;
  const height = 260;
  const pad = { top: 36, right: 32, bottom: 40, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  // Counts are whole numbers: no 0.25 ticks.
  const ticksFor = (vals: number[], whole: boolean) => niceTicks(Math.min(0, ...vals), Math.max(...vals), 4, whole);
  const xt = ticksFor(points.map((p) => p.x!), mx!.fn === 'count');
  const yt = ticksFor(points.map((p) => p.y!), my!.fn === 'count');
  const sx = (v: number) => pad.left + ((v - xt[0]!) / (xt[xt.length - 1]! - xt[0]! || 1)) * plotW;
  const sy = (v: number) => pad.top + plotH - ((v - yt[0]!) / (yt[yt.length - 1]! - yt[0]! || 1)) * plotH;
  const smax = Math.max(...points.map((p) => Math.abs(p.s ?? 0))) || 1;
  const radius = (s: number | null) => 5 + Math.sqrt(Math.abs(s ?? 0) / smax) * 20;
  // Label the largest bubbles, skipping any label that would collide with one already placed.
  const placed: { x: number; y: number }[] = [];
  const labelled = new Set<string>();
  for (const p of [...points].sort((a, b) => Math.abs(b.s ?? 0) - Math.abs(a.s ?? 0))) {
    if (labelled.size >= 5) break;
    const at = { x: sx(p.x!), y: sy(p.y!) - radius(p.s) - 4 };
    if (placed.some((q) => Math.abs(q.x - at.x) < 90 && Math.abs(q.y - at.y) < 14)) continue;
    placed.push(at);
    labelled.add(p.label);
  }
  return (
    <Box ref={ref}>
      <ChartFrame tip={tip} label={label}>
        <svg width={width} height={height} style={{ display: 'block' }}>
          {yt.map((t) => (
            <g key={`y${t}`}>
              <line x1={pad.left} x2={pad.left + plotW} y1={sy(t)} y2={sy(t)} stroke={GRID} />
              <text x={pad.left - 6} y={sy(t) + 4} textAnchor="end" {...font}>{tickLabel(t, yt[yt.length - 1]!)}</text>
            </g>
          ))}
          {xt.map((t) => <text key={`x${t}`} x={sx(t)} y={pad.top + plotH + 16} textAnchor="middle" {...font}>{tickLabel(t, xt[xt.length - 1]!)}</text>)}
          <text x={pad.left + plotW} y={height - 4} textAnchor="end" {...font}>{mx!.label} →</text>
          <text x={4} y={14} {...font}>↑ {my!.label}</text>
          {[...points].sort((a, b) => Math.abs(b.s ?? 0) - Math.abs(a.s ?? 0)).map((p, i) => (
            <circle key={i} cx={sx(p.x!)} cy={sy(p.y!)} r={radius(p.s)} fill={SERIES[0]} fillOpacity={0.7} stroke={SURFACE} strokeWidth={2} style={{ cursor: onSelect ? 'pointer' : undefined }}
              onMouseMove={(e) => setTip({ ...pointer(e), title: p.label, lines: [{ label: mx!.label, value: valueLabel(p.x) }, { label: my!.label, value: valueLabel(p.y) }, { label: ms!.label, value: valueLabel(p.s) }] })}
              onMouseLeave={() => setTip(null)} onClick={() => onSelect?.([p.key])} />
          ))}
          {points.filter((p) => labelled.has(p.label)).map((p, i) => (
            <text key={`l${i}`} x={Math.min(Math.max(sx(p.x!), pad.left + 40), width - 8)} y={sy(p.y!) - radius(p.s) - 4} textAnchor={sx(p.x!) > width - 60 ? 'end' : 'middle'} {...font} style={{ pointerEvents: 'none' }}>{clip(p.label, 18)}</text>
          ))}
        </svg>
      </ChartFrame>
      <Typography variant="caption" color="text.secondary">Bubble size: {ms!.label}</Typography>
    </Box>
  );
}

export function Empty() {
  return <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>No records match this widget.</Typography>;
}
