import { Link as RouterLink } from 'react-router';
import { Alert, Box, Card, Link, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, Typography } from '@mui/material';
import type { ReportCell, ReportGroup, ReportResult } from '../../../api/types';
import { formatCell, formatGroupKey, formatNumber, summaryLabel } from './helpers';

interface Props {
  result: ReportResult;
  /** Accessible name prefix for the tables. */
  name: string;
  onPage?: (page: number) => void;
}

const NUMERIC = new Set(['integer', 'decimal', 'currency']);

function CellValue({ type, value }: { type: string; value: ReportCell }) {
  const text = formatCell(type, value);
  if (value && typeof value === 'object' && !Array.isArray(value) && value.module && value.module !== 'users' && value.title) {
    return <Link component={RouterLink} to={`/${value.module}/${value.id}`}>{text}</Link>;
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && value.title === null) {
    return <Typography component="span" variant="body2" color="text.secondary">Restricted record</Typography>;
  }
  return <>{text}</>;
}

/** Groups with subtotals and the grand total. */
function SummaryTable({ result, name }: { result: ReportResult; name: string }) {
  const { groupBy, summaries, child } = result;
  const row = (g: ReportGroup, key: string) => {
    const subtotal = g.level === 0 || g.level < groupBy.length;
    return (
      <TableRow key={key} sx={subtotal ? { '& td': { fontWeight: 600, bgcolor: 'action.hover' } } : undefined}>
        {groupBy.map((gb, i) => (
          <TableCell key={gb.key}>
            {g.level === 0 ? (i === 0 ? 'Total' : '') : i < g.level ? formatGroupKey(gb.type, gb.interval, g.keys[i] ?? null) : i === g.level ? 'Subtotal' : ''}
          </TableCell>
        ))}
        <TableCell align="right">{formatNumber(g.count)}</TableCell>
        {child && <TableCell align="right">{formatNumber(g.primaryCount)}</TableCell>}
        {summaries.map((s) => <TableCell key={s.key} align="right">{formatNumber(g.values[s.key])}</TableCell>)}
      </TableRow>
    );
  };
  return (
    <TableContainer component={Card} variant="outlined">
      <Table size="small" aria-label={`${name} summary`}>
        <TableHead>
          <TableRow>
            {groupBy.map((g) => <TableCell key={g.key}>{g.label}{g.interval ? ` (by ${g.interval})` : ''}</TableCell>)}
            <TableCell align="right">Records</TableCell>
            {child && <TableCell align="right">{child.primaryLabel}</TableCell>}
            {summaries.map((s) => <TableCell key={s.key} align="right">{summaryLabel(s.fn, s.label)}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {result.groups.map((g, i) => row(g, `g${i}`))}
          {row(result.totals, 'total')}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** A report's summary (when grouped or summarized) and its records. */
export function ReportResultView({ result, name, onPage }: Props) {
  const grouped = result.groupBy.length > 0;
  const summarized = grouped || result.summaries.length > 0;
  const showRows = result.columns.length > 0 && (result.rows.length > 0 || !grouped);
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {result.truncated && <Alert severity="warning">This report has too many groups to show them all. Group by a coarser column or add criteria.</Alert>}
      {summarized && <SummaryTable result={result} name={name} />}
      {showRows && (
        <Card variant="outlined">
          <TableContainer>
            <Table size="small" aria-label={`${name} records`}>
              <TableHead>
                <TableRow>
                  {result.columns.map((c) => <TableCell key={c.key} align={NUMERIC.has(c.type) ? 'right' : 'left'}>{c.label}</TableCell>)}
                </TableRow>
              </TableHead>
              <TableBody>
                {result.rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={result.columns.length}>
                      <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>No records match this report.</Typography>
                    </TableCell>
                  </TableRow>
                )}
                {result.rows.map((r, i) => (
                  <TableRow key={`${r.ids.p}-${Object.values(r.ids).join('-')}-${i}`} hover>
                    {result.columns.map((c, j) => {
                      const id = r.ids[c.source];
                      // The first column of each module links to its record.
                      const firstOfSource = result.columns.findIndex((x) => x.source === c.source) === j;
                      const value = r.cells[c.key] ?? null;
                      return (
                        <TableCell key={c.key} align={NUMERIC.has(c.type) ? 'right' : 'left'}>
                          {firstOfSource && id && value !== null && (typeof value !== 'object' || Array.isArray(value)) ? (
                            <Link component={RouterLink} to={`/${c.module}/${id}`}>{formatCell(c.type, value)}</Link>
                          ) : (
                            <CellValue type={c.type} value={value} />
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={result.meta.total}
            page={result.meta.page - 1}
            rowsPerPage={result.meta.limit}
            rowsPerPageOptions={[result.meta.limit]}
            onPageChange={(_, p) => onPage?.(p + 1)}
          />
        </Card>
      )}
    </Box>
  );
}
