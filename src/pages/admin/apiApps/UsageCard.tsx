import { useState } from 'react';
import {
  Alert, Box, Card, CardContent, CardHeader, Chip, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { useAppUsage } from '../../../api/apiApps';
import { errorMessage } from '../../../api/client';
import type { ApiUsage } from '../../../api/types';
import { AXIS_TEXT, barPath, ChartFrame, GRID, Legend, niceTicks, pointer, SERIES, tickLabel, useWidth, type Tip } from '../../dashboards/charts/shared';

const OK_COLOR = SERIES[0]!;
const ERROR_COLOR = SERIES[1]!;
const pct = (r: number | null) => (r === null ? '—' : `${(r * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Requests per day as stacked bars: successful below, errors on top. */
function UsageChart({ days }: { days: ApiUsage['days'] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const height = 180;
  const pad = { top: 8, right: 8, bottom: 24, left: 40 };
  const max = Math.max(...days.map((d) => d.requests), 1);
  const ticks = niceTicks(0, max, 4, true);
  const top = ticks.at(-1)!;
  const plotW = Math.max(width - pad.left - pad.right, 60);
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / days.length;
  const barW = Math.max(Math.min(slot - 2, 18), 2);
  const y = (v: number) => pad.top + plotH - (v / top) * plotH;
  // About one date label per 60px.
  const every = Math.max(1, Math.ceil(days.length / Math.max(1, Math.floor(plotW / 60))));

  return (
    <Box ref={ref}>
      <ChartFrame tip={tip} label={`Requests per day over the last ${days.length} days`}>
        <svg width={width} height={height} style={{ display: 'block' }} onMouseLeave={() => setTip(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={pad.left + plotW} y1={y(t)} y2={y(t)} stroke={GRID} />
              <text x={pad.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={AXIS_TEXT}>{tickLabel(t, top)}</text>
            </g>
          ))}
          {days.map((d, i) => {
            const x = pad.left + i * slot + (slot - barW) / 2;
            const ok = d.requests - d.errors;
            const okTop = y(ok);
            const errTop = y(d.requests);
            const show = (e: React.MouseEvent<SVGElement>) =>
              setTip({
                ...pointer(e),
                title: `${day(d.date)} (UTC)`,
                lines: [
                  { color: OK_COLOR, label: 'Successful', value: ok.toLocaleString() },
                  { color: ERROR_COLOR, label: 'Errors', value: d.errors.toLocaleString() },
                  { label: 'Error rate', value: pct(d.requests ? d.errors / d.requests : null) },
                ],
              });
            return (
              <g key={d.date}>
                {/* The hover target is the whole day column, larger than the bar. */}
                <rect x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} fill="transparent" onMouseMove={show} />
                {/* Only the top of the stack has rounded corners. */}
                {ok > 0 && (d.errors > 0
                  ? <rect x={x} y={okTop} width={barW} height={y(0) - okTop} fill={OK_COLOR} pointerEvents="none" />
                  : <path d={barPath(x, okTop, barW, y(0) - okTop, false)} fill={OK_COLOR} pointerEvents="none" />)}
                {d.errors > 0 && (
                  // A 2px surface gap separates the stacked segments.
                  <path d={barPath(x, errTop, barW, Math.max(okTop - errTop - (ok > 0 ? 2 : 0), 1), false)} fill={ERROR_COLOR} pointerEvents="none" />
                )}
                {i % every === 0 && (
                  <text x={x + barW / 2} y={height - 6} textAnchor="middle" fontSize={11} fill={AXIS_TEXT}>{day(d.date)}</text>
                )}
              </g>
            );
          })}
          <line x1={pad.left} x2={pad.left + plotW} y1={y(0)} y2={y(0)} stroke={AXIS_TEXT} />
        </svg>
      </ChartFrame>
      <Legend items={[{ label: 'Successful', color: OK_COLOR }, { label: 'Errors (status 400 or more)', color: ERROR_COLOR }]} />
    </Box>
  );
}

function UsageTable({ days }: { days: ApiUsage['days'] }) {
  return (
    <TableContainer sx={{ maxHeight: 320 }}>
      <Table size="small" stickyHeader aria-label="Requests per day">
        <TableHead>
          <TableRow>
            <TableCell>Day (UTC)</TableCell>
            <TableCell align="right">Requests</TableCell>
            <TableCell align="right">Errors</TableCell>
            <TableCell align="right">Error rate</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {[...days].reverse().map((d) => (
            <TableRow key={d.date}>
              <TableCell>{day(d.date)}</TableCell>
              <TableCell align="right">{d.requests.toLocaleString()}</TableCell>
              <TableCell align="right">{d.errors.toLocaleString()}</TableCell>
              <TableCell align="right">{pct(d.requests ? d.errors / d.requests : null)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="h6" component="p">{value}</Typography>
  </Box>
);

/** Usage of one app over the last 30 days (API-15). */
export function UsageCard({ appId }: { appId: string }) {
  const usage = useAppUsage(appId);
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const u = usage.data;
  return (
    <Card variant="outlined">
      <CardHeader title="Usage" subheader="Calls made with this app's tokens over the last 30 days, by UTC day. Bodies and query strings are not kept."
        slotProps={{ title: { variant: 'h6', component: 'h2' } }} sx={{ '& .MuiCardHeader-subheader': { typography: 'body2' } }}
        action={u && u.total > 0 && (
          <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)} aria-label="Show usage as">
            <ToggleButton value="chart">Chart</ToggleButton>
            <ToggleButton value="table">Table</ToggleButton>
          </ToggleButtonGroup>
        )} />
      <CardContent sx={{ pt: 0 }}>
        {usage.isLoading && <LinearProgress />}
        {usage.isError && <Alert severity="error">{errorMessage(usage.error)}</Alert>}
        {u && (
          <Stack spacing={2}>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' } }}>
              <Stat label="Requests" value={u.total.toLocaleString()} />
              <Stat label="Errors" value={u.errors.toLocaleString()} />
              <Stat label="Error rate" value={pct(u.errorRate)} />
              <Stat label="Last used" value={u.lastUsedAt ? new Date(u.lastUsedAt).toLocaleDateString() : 'Never'} />
            </Box>
            {u.total === 0 ? (
              <Typography color="text.secondary">No calls in the last 30 days.</Typography>
            ) : view === 'chart' ? (
              <UsageChart days={u.days} />
            ) : (
              <UsageTable days={u.days} />
            )}
            {u.recent.length > 0 && (
              <Box>
                <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Last calls</Typography>
                <TableContainer sx={{ maxHeight: 360 }}>
                  <Table size="small" stickyHeader aria-label="Last calls">
                    <TableHead>
                      <TableRow>
                        <TableCell>When</TableCell>
                        <TableCell>Request</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Time</TableCell>
                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Acting as</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {u.recent.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {new Date(r.createdAt).toLocaleDateString()}
                            <Box component="span" sx={{ display: { xs: 'block', sm: 'inline' } }}>{' '}{new Date(r.createdAt).toLocaleTimeString()}</Box>
                          </TableCell>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: 13, overflowWrap: 'anywhere' }}>
                            <Box component="span" sx={{ display: { xs: 'block', sm: 'inline' } }}>{r.method}</Box>{' '}{r.path}
                          </TableCell>
                          <TableCell>
                            <Chip size="small" variant="outlined" label={r.status} color={r.status >= 500 ? 'error' : r.status >= 400 ? 'warning' : 'success'} />
                          </TableCell>
                          <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}>{r.durationMs} ms</TableCell>
                          <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{r.user ? `${r.user.firstName} ${r.user.lastName}` : '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
