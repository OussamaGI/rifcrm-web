/** Table-like widgets (pivot table, summary view, report rows) and the table view of every chart. */
import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import type { ReportCell, Widget, WidgetData } from '../../../api/types';
import { formatCell, formatNumber } from '../../reports/custom/helpers';
import { Empty } from './Charts';
import { labelOf, leaves, measureOf, orderKeys, valueLabel } from './shared';

const NUMERIC = new Set(['integer', 'decimal', 'currency']);
const sx = { '& td, & th': { whiteSpace: 'nowrap' } } as const;
const idOf = (k: ReportCell) => JSON.stringify(k && typeof k === 'object' && !Array.isArray(k) ? k.id : k);

/** Pivot table: rows by the first column, columns by the second, with row and column totals. */
export function PivotTable({ data, label, onSelect }: { data: WidgetData; label: string; onSelect?: (keys: ReportCell[]) => void }) {
  const m = data.measures![0]!;
  const [d0, d1] = data.dimensions!;
  const groups = data.groups ?? [];
  if (!groups.length) return <Empty />;
  if (!d1) {
    return (
      <TableContainer sx={{ maxHeight: 360 }}>
        <Table size="small" stickyHeader aria-label={label} sx={sx}>
          <TableHead><TableRow><TableCell>{d0!.label}</TableCell><TableCell align="right">{m.label}</TableCell></TableRow></TableHead>
          <TableBody>
            {leaves(data).map((g, i) => (
              <TableRow key={i} hover onClick={() => onSelect?.([g.keys[0] ?? null])} sx={{ cursor: onSelect ? 'pointer' : undefined }}>
                <TableCell>{labelOf(d0!, g.keys[0] ?? null)}</TableCell>
                <TableCell align="right">{valueLabel(measureOf(g, m.key))}</TableCell>
              </TableRow>
            ))}
            <TableRow sx={{ '& td': { fontWeight: 600 } }}><TableCell>Total</TableCell><TableCell align="right">{valueLabel(data.totals ? measureOf(data.totals, m.key) : null)}</TableCell></TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    );
  }
  const rows: ReportCell[] = [];
  const cols: ReportCell[] = [];
  for (const g of groups.filter((x) => x.level === 2)) {
    if (!rows.some((r) => idOf(r) === idOf(g.keys[0] ?? null))) rows.push(g.keys[0] ?? null);
    if (!cols.some((c) => idOf(c) === idOf(g.keys[1] ?? null))) cols.push(g.keys[1] ?? null);
  }
  cols.splice(0, cols.length, ...orderKeys(d1, cols.map((key) => ({ key }))).map((x) => x.key));
  const cell = new Map(groups.filter((x) => x.level === 2).map((g) => [`${idOf(g.keys[0] ?? null)}|${idOf(g.keys[1] ?? null)}`, measureOf(g, m.key)]));
  const rowTotal = new Map(groups.filter((x) => x.level === 1).map((g) => [idOf(g.keys[0] ?? null), measureOf(g, m.key)]));
  // Column totals add up for counts and sums only; averages, minimums and maximums would need their own query.
  const additive = m.fn === 'count' || m.fn === 'sum';
  const colTotal = (c: ReportCell): number | null => (additive ? rows.reduce<number>((a, r) => a + (cell.get(`${idOf(r)}|${idOf(c)}`) ?? 0), 0) : null);
  return (
    <TableContainer sx={{ maxHeight: 400 }}>
      <Table size="small" stickyHeader aria-label={label} sx={sx}>
        <TableHead>
          <TableRow>
            <TableCell>{d0!.label} / {d1.label}</TableCell>
            {cols.map((c, j) => <TableCell key={j} align="right">{labelOf(d1, c)}</TableCell>)}
            <TableCell align="right">Total</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i} hover>
              <TableCell component="th" scope="row">{labelOf(d0!, r)}</TableCell>
              {cols.map((c, j) => {
                const v = cell.get(`${idOf(r)}|${idOf(c)}`) ?? null;
                return (
                  <TableCell key={j} align="right" onClick={() => onSelect && v !== null && onSelect([r, c])} sx={{ cursor: onSelect && v !== null ? 'pointer' : undefined }}>
                    {v === null ? '' : formatNumber(v)}
                  </TableCell>
                );
              })}
              <TableCell align="right" sx={{ fontWeight: 600 }}>{valueLabel(rowTotal.get(idOf(r)) ?? null)}</TableCell>
            </TableRow>
          ))}
          <TableRow sx={{ '& td, & th': { fontWeight: 600, bgcolor: 'action.hover' } }}>
            <TableCell component="th" scope="row">Total</TableCell>
            {cols.map((c, j) => <TableCell key={j} align="right">{additive ? formatNumber(colTotal(c)) : ''}</TableCell>)}
            <TableCell align="right">{valueLabel(data.totals ? measureOf(data.totals, m.key) : null)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  );
}

const PERIOD = { week: 'last week', month: 'last month', quarter: 'last quarter', year: 'last year' } as const;

/** One headline figure, optionally against the previous period. */
export function SummaryTile({ data }: { data: WidgetData }) {
  const m = data.measures![0]!;
  const c = data.comparison;
  const raw = c ? c.current : data.totals ? measureOf(data.totals, m.key) : null;
  // A count or a sum over no records is 0; an average or extreme of nothing stays empty.
  const value = raw === null && (m.fn === 'count' || m.fn === 'sum') ? 0 : raw;
  return (
    <Box sx={{ py: 1 }}>
      <Typography sx={{ fontSize: 36, fontWeight: 600, lineHeight: 1.1 }}>{valueLabel(value)}</Typography>
      <Typography variant="body2" color="text.secondary">{m.fn === 'count' ? 'Records' : `${m.fn === 'sum' ? 'Total' : m.fn === 'avg' ? 'Average' : m.fn === 'min' ? 'Minimum' : 'Maximum'} ${m.label.toLowerCase()}`}{c ? ` this ${c.period}` : ''}</Typography>
      {c && (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 1 }}>
          {c.change !== null && c.change !== 0 && (c.change > 0 ? <ArrowUpward fontSize="small" color="action" /> : <ArrowDownward fontSize="small" color="action" />)}
          <Typography variant="body2" color="text.secondary">
            {c.change === null ? `Nothing to compare with ${PERIOD[c.period]}` : `${c.change > 0 ? '+' : ''}${c.change.toFixed(1)}% vs ${PERIOD[c.period]} (${valueLabel(c.previous)})`}
          </Typography>
        </Stack>
      )}
    </Box>
  );
}

/** The first rows of a report. */
export function RowsTable({ data, label }: { data: WidgetData; label: string }) {
  const columns = data.columns ?? [];
  const rows = data.rows ?? [];
  if (!rows.length) return <Empty />;
  return (
    <>
      <TableContainer sx={{ maxHeight: 400 }}>
        <Table size="small" stickyHeader aria-label={label} sx={sx}>
          <TableHead><TableRow>{columns.map((c) => <TableCell key={c.key} align={NUMERIC.has(c.type) ? 'right' : 'left'}>{c.label}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={i} hover>
                {columns.map((c, j) => {
                  const v = r.cells[c.key] ?? null;
                  const id = r.ids[c.source];
                  const first = columns.findIndex((x) => x.source === c.source) === j;
                  return (
                    <TableCell key={c.key} align={NUMERIC.has(c.type) ? 'right' : 'left'}>
                      {first && id ? <Link component={RouterLink} to={`/${c.module}/${id}`}>{formatCell(c.type, v) || '—'}</Link> : formatCell(c.type, v)}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {data.total !== undefined && data.total > rows.length && (
        <Typography variant="caption" color="text.secondary">Showing {rows.length} of {data.total.toLocaleString()} rows.</Typography>
      )}
    </>
  );
}

/** Table view of a chart's figures (the accessible alternative to the marks). */
export function ChartTable({ data, widget, label }: { data: WidgetData; widget: Widget; label: string }) {
  const dims = data.dimensions ?? [];
  const measures = data.measures ?? [];
  const rows = leaves(data);
  if (!rows.length) return <Empty />;
  return (
    <TableContainer sx={{ maxHeight: 360 }}>
      <Table size="small" stickyHeader aria-label={`${label} (table)`} sx={sx}>
        <TableHead>
          <TableRow>
            {dims.map((d) => <TableCell key={d.key}>{d.label}</TableCell>)}
            {measures.map((m, i) => <TableCell key={`${m.key}-${i}`} align="right">{widget.type === 'bubble' ? ['X: ', 'Y: ', 'Size: '][i] : ''}{m.label}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((g, i) => (
            <TableRow key={i}>
              {dims.map((d, j) => <TableCell key={d.key}>{labelOf(d, g.keys[j] ?? null)}</TableCell>)}
              {measures.map((m, j) => <TableCell key={`${m.key}-${j}`} align="right">{valueLabel(measureOf(g, m.key))}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
