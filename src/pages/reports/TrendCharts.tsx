import { useState } from 'react';
import { Box, Card, CardContent, FormControlLabel, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography, useTheme } from '@mui/material';
import type { TrendInterval, TrendPoint, TrendReport } from '../../api/types';

type SeriesKey = Exclude<keyof TrendPoint, 'period'>;

export const SERIES: { key: SeriesKey; label: string }[] = [
  { key: 'leadsCreated', label: 'Leads created' },
  { key: 'opportunitiesWon', label: 'Opportunities won' },
  { key: 'tasksCompleted', label: 'Tasks completed' },
  { key: 'activities', label: 'Activities' },
];

const monthFmt = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' });
const dayFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function periodLabel(period: string, interval: TrendInterval) {
  const d = new Date(`${period}T00:00:00Z`);
  if (interval === 'month') return monthFmt.format(d);
  return interval === 'week' ? `Week of ${dayFmt.format(d)}` : dayFmt.format(d);
}

const W = 320;
const H = 120;
const PAD = { top: 8, right: 4, bottom: 18, left: 28 };

/** Rounds the axis maximum up to a readable number. */
const niceMax = (n: number) => {
  if (n <= 4) return Math.max(1, n);
  const pow = 10 ** Math.floor(Math.log10(n));
  return Math.ceil(n / (pow / 2)) * (pow / 2);
};

/** One series as columns: single hue, thin bars, 2px gaps, rounded data ends, hover tooltip per bar. */
function MiniColumns({ label, points, values, interval }: { label: string; points: TrendPoint[]; values: number[]; interval: TrendInterval }) {
  const theme = useTheme();
  const total = values.reduce((a, b) => a + b, 0);
  const max = niceMax(Math.max(0, ...values));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, values.length);
  const barW = Math.max(2, Math.min(24, slot - 2));
  const r = Math.min(4, barW / 2);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const baseline = PAD.top + innerH;
  const labelEvery = Math.ceil(values.length / 4);

  return (
    <Card variant="outlined">
      <CardContent sx={{ pb: '12px !important' }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="h6" component="p" sx={{ fontWeight: 600 }}>{total}</Typography>
        </Stack>
        <Box component="svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} per ${interval}: ${total} in total`} sx={{ width: '100%', height: 'auto', display: 'block', mt: 1 }}>
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={theme.palette.divider} strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t) + 3} textAnchor="end" fontSize={9} fill={theme.palette.text.secondary}>{Number.isInteger(t) ? t : t.toFixed(1)}</text>
            </g>
          ))}
          {values.map((v, i) => {
            const x = PAD.left + i * slot + (slot - barW) / 2;
            const h = baseline - y(v);
            const top = baseline - h;
            // Rounded top corners only; the bar stays anchored to the baseline.
            const path = h <= 0 ? '' : h < r ? `M${x},${baseline}V${top}H${x + barW}V${baseline}Z` : `M${x},${baseline}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${baseline}Z`;
            return (
              <Tooltip key={points[i]!.period} title={`${periodLabel(points[i]!.period, interval)}: ${v}`} placement="top" arrow>
                <g>
                  {/* Hit target spans the full slot height, larger than the mark. */}
                  <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={innerH} fill="transparent" />
                  {path && <path d={path} fill={theme.palette.primary.main} />}
                </g>
              </Tooltip>
            );
          })}
          <line x1={PAD.left} x2={W - PAD.right} y1={baseline} y2={baseline} stroke={theme.palette.text.disabled} strokeWidth={1} />
          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.period} x={PAD.left + i * slot + slot / 2} y={H - 4} textAnchor="middle" fontSize={9} fill={theme.palette.text.secondary}>
                {interval === 'month' ? monthFmt.format(new Date(`${p.period}T00:00:00Z`)) : dayFmt.format(new Date(`${p.period}T00:00:00Z`))}
              </text>
            ) : null,
          )}
        </Box>
      </CardContent>
    </Card>
  );
}

/** Small multiples (one chart per measure, each with its own scale) plus an accessible table view. */
export function TrendCharts({ report }: { report: TrendReport }) {
  const [asTable, setAsTable] = useState(false);
  const series = SERIES.filter((s) => report.points.some((p) => p[s.key] !== null));
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Trend</Typography>
        <FormControlLabel control={<Switch size="small" checked={asTable} onChange={(e) => setAsTable(e.target.checked)} />} label="Show as table" />
      </Stack>
      {asTable ? (
        <TableContainer component={Card} variant="outlined" sx={{ maxHeight: 360 }}>
          <Table size="small" stickyHeader aria-label="Trend table">
            <TableHead>
              <TableRow>
                <TableCell>Period</TableCell>
                {series.map((s) => <TableCell key={s.key} align="right">{s.label}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {report.points.map((p) => (
                <TableRow key={p.period}>
                  <TableCell>{periodLabel(p.period, report.interval)}</TableCell>
                  {series.map((s) => <TableCell key={s.key} align="right">{p[s.key]}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', xl: 'repeat(4, 1fr)' } }}>
          {series.map((s) => (
            <MiniColumns key={s.key} label={s.label} points={report.points} values={report.points.map((p) => p[s.key] ?? 0)} interval={report.interval} />
          ))}
        </Box>
      )}
    </Box>
  );
}
