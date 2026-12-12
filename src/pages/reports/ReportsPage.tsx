import { useMemo, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import {
  Alert, Box, Breadcrumbs, Button, Card, CardContent, Chip, LinearProgress, Link, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead,
  TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import { errorMessage } from '../../api/client';
import { downloadTeamReport, useTeamReport, useTrendReport } from '../../api/reports';
import type { ReportFigures, ReportScope, TrendInterval } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { PageHeader } from '../../components/PageHeader';
import { useNotify } from '../../components/Notifier';
import { UserAvatar } from '../../components/UserAvatar';
import { formatMoneyMap } from '../../utils/money';
import { PRESETS, intervalFor, presetRange, type RangePreset } from './ranges';
import { TrendCharts } from './TrendCharts';

/** The organization view needs view_all on every module the report covers (enforced by the API too). */
export const ORG_SCOPE_PERMISSIONS = ['leads:view_all', 'opportunities:view_all', 'tasks:view_all', 'activities:view_all'];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function Kpi({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: 'error' }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h5" component="p" sx={{ fontWeight: 600, mt: 0.5, color: tone === 'error' ? 'error.main' : undefined, wordBreak: 'break-word' }}>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </CardContent>
    </Card>
  );
}

const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n}%`);
const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n);

function FigureCells({ f }: { f: ReportFigures }) {
  return (
    <>
      <TableCell align="right">{num(f.leads?.created)}</TableCell>
      <TableCell align="right">{num(f.leads?.converted)}</TableCell>
      <TableCell align="right">{num(f.opportunities?.open)}</TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{f.opportunities ? formatMoneyMap(f.opportunities.openAmount) : '—'}</TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{f.opportunities ? `${f.opportunities.won} · ${formatMoneyMap(f.opportunities.wonAmount)}` : '—'}</TableCell>
      <TableCell align="right">{pct(f.opportunities?.winRate)}</TableCell>
      <TableCell align="right">{num(f.tasks?.completed)}</TableCell>
      <TableCell align="right" sx={{ color: f.tasks?.overdue ? 'error.main' : undefined }}>{num(f.tasks?.overdue)}</TableCell>
      <TableCell align="right">{num(f.activities?.total)}</TableCell>
    </>
  );
}

export function ReportsPage() {
  const { can } = useAuth();
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const preset = (params.get('range') as RangePreset | null) ?? 'this_month';
  const canOrg = ORG_SCOPE_PERMISSIONS.every((p) => can(p));
  const scope: ReportScope = params.get('scope') === 'org' && canOrg ? 'org' : 'team';

  const range = useMemo(() => {
    if (preset !== 'custom') return presetRange(preset);
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    return DAY_RE.test(from) && DAY_RE.test(to) && from <= to ? { from, to } : presetRange('this_month');
  }, [preset, params]);
  const interval = (params.get('interval') as TrendInterval | null) ?? intervalFor(range.from, range.to);

  const update = (changes: Record<string, string | null>) =>
    setParams((p) => {
      for (const [k, v] of Object.entries(changes)) (v === null ? p.delete(k) : p.set(k, v));
      return p;
    }, { replace: true });

  const team = useTeamReport({ ...range, scope });
  const trend = useTrendReport({ ...range, scope, interval });
  const [exporting, setExporting] = useState(false);
  const t = team.data?.totals;
  const error = team.error ?? trend.error;

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadTeamReport({ ...range, scope });
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Breadcrumbs aria-label="Breadcrumb" sx={{ mb: 1.5 }}>
        <Link component={RouterLink} to="/reports" underline="hover" color="inherit">Reports</Link>
        <Typography color="text.primary" aria-current="page">Team performance</Typography>
      </Breadcrumbs>
      <PageHeader
        title="Team performance"
        subtitle={scope === 'team' ? 'You and everyone who reports to you, directly or indirectly.' : 'Everyone in the organization.'}
        actions={can('reports:export') ? <Button variant="outlined" startIcon={<FileDownloadOutlined />} onClick={exportCsv} loading={exporting}>Export CSV</Button> : undefined}
      />

      <Stack direction="row" useFlexGap spacing={1.5} sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 3 }} role="group" aria-label="Report filters">
        <TextField select size="small" label="Period" value={preset} onChange={(e) => update({ range: e.target.value, ...(e.target.value === 'custom' ? range : { from: null, to: null }), interval: null })} sx={{ minWidth: 160 }}>
          {PRESETS.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
        </TextField>
        {preset === 'custom' && (
          <>
            <TextField size="small" type="date" label="From" value={range.from} onChange={(e) => update({ from: e.target.value, interval: null })} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: range.to } }} />
            <TextField size="small" type="date" label="To" value={range.to} onChange={(e) => update({ to: e.target.value, interval: null })} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: range.from } }} />
          </>
        )}
        <TextField select size="small" label="Group by" value={interval} onChange={(e) => update({ interval: e.target.value })} sx={{ minWidth: 120 }}>
          <MenuItem value="day">Day</MenuItem>
          <MenuItem value="week">Week</MenuItem>
          <MenuItem value="month">Month</MenuItem>
        </TextField>
        {canOrg && (
          <ToggleButtonGroup size="small" exclusive value={scope} onChange={(_, v) => v && update({ scope: v === 'team' ? null : v })} aria-label="Report scope">
            <ToggleButton value="team">My team</ToggleButton>
            <ToggleButton value="org">Organization</ToggleButton>
          </ToggleButtonGroup>
        )}
        <Chip size="small" variant="outlined" label={`${range.from} → ${range.to} (UTC)`} />
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage(error)}</Alert>}
      {(team.isFetching || trend.isFetching) && <LinearProgress sx={{ mb: 2 }} aria-label="Loading report" />}

      {t && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, 1fr)' }, mb: 3 }}>
          {t.opportunities && <Kpi label="Won" value={formatMoneyMap(t.opportunities.wonAmount)} hint={`${t.opportunities.won} opportunit${t.opportunities.won === 1 ? 'y' : 'ies'} closed won`} />}
          {t.opportunities && <Kpi label="Win rate" value={pct(t.opportunities.winRate)} hint={`${t.opportunities.won} won · ${t.opportunities.lost} lost`} />}
          {t.opportunities && <Kpi label="Open pipeline" value={formatMoneyMap(t.opportunities.openAmount)} hint={`${t.opportunities.open} open now`} />}
          {t.leads && <Kpi label="Leads created" value={t.leads.created} hint={`${t.leads.converted} converted`} />}
          {t.tasks && <Kpi label="Tasks completed" value={t.tasks.completed} hint={`${t.tasks.open} open now`} />}
          {t.tasks && <Kpi label="Overdue tasks" value={t.tasks.overdue} hint="Open and past due, as of today" tone={t.tasks.overdue ? 'error' : undefined} />}
          {t.activities && <Kpi label="Activities" value={t.activities.total} hint={Object.entries(t.activities.byType).map(([k, v]) => `${v} ${k.toLowerCase()}${v === 1 ? '' : 's'}`).join(' · ') || 'None in this period'} />}
          {t.activities && <Kpi label="Activities completed" value={t.activities.completed} />}
        </Box>
      )}

      {trend.data && <Box sx={{ mb: 3 }}><TrendCharts report={trend.data} /></Box>}

      {team.data && (
        <>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>{scope === 'team' ? 'Team performance' : 'Performance by user'}</Typography>
          <TableContainer component={Card} variant="outlined">
            <Table size="small" aria-label="Team performance">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ minWidth: 200 }}>User</TableCell>
                  <TableCell align="right">Leads</TableCell>
                  <TableCell align="right">Converted</TableCell>
                  <TableCell align="right">Open opps</TableCell>
                  <TableCell align="right">Pipeline</TableCell>
                  <TableCell align="right">Won</TableCell>
                  <TableCell align="right">Win rate</TableCell>
                  <TableCell align="right">Tasks done</TableCell>
                  <TableCell align="right">Overdue</TableCell>
                  <TableCell align="right">Activities</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {team.data.members.map((m) => (
                  <TableRow key={m.user.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', pl: Math.min(m.depth, 6) * 2.5 }}>
                        <UserAvatar user={m.user} size={28} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" noWrap>{m.user.firstName} {m.user.lastName}</Typography>
                          {m.user.jobTitle && <Typography variant="caption" color="text.secondary" noWrap component="p">{m.user.jobTitle}</Typography>}
                        </Box>
                      </Stack>
                    </TableCell>
                    <FigureCells f={m} />
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow sx={{ '& td': { fontWeight: 600, color: 'text.primary' } }}>
                  <TableCell>Total</TableCell>
                  <FigureCells f={team.data.totals} />
                </TableRow>
              </TableFooter>
            </Table>
          </TableContainer>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Leads count by creation date, won/lost by expected close date, tasks by completion time and activities by start time. Open, pipeline and overdue figures are as of today.
          </Typography>
        </>
      )}
    </>
  );
}
