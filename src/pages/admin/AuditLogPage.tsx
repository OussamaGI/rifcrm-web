import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert, Card, Chip, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography } from '@mui/material';
import { errorMessage } from '../../api/client';
import { useApiApps } from '../../api/apiApps';
import { useAuditLogs } from '../../api/hooks';
import { useAuth } from '../../auth/AuthContext';
import type { AuditLog } from '../../api/types';
import { PageHeader } from '../../components/PageHeader';
import { fullName } from '../../utils/validation';

const CATEGORIES = [
  { value: '', label: 'All activity' },
  { value: 'auth.', label: 'Sign-in & security' },
  { value: 'user.', label: 'Users' },
  { value: 'role.', label: 'Roles' },
  { value: 'hierarchy.', label: 'Hierarchy' },
  { value: 'organization.', label: 'Organization' },
  { value: 'api_app.', label: 'API apps' },
  { value: 'webhook.', label: 'Webhooks' },
];

const humanize = (action: string) => action.replace(/[._]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

function describeChanges(log: AuditLog): string {
  if (!log.changes || typeof log.changes !== 'object') return '';
  return Object.entries(log.changes)
    .map(([k, v]) => (v && typeof v === 'object' && 'to' in v ? `${k}: ${JSON.stringify((v as { from?: unknown }).from)} → ${JSON.stringify((v as { to: unknown }).to)}` : `${k}: ${JSON.stringify(v)}`))
    .join('; ');
}

export function AuditLogPage() {
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(20);
  const [action, setAction] = useState('');
  const { can } = useAuth();
  const apps = useApiApps(can('api_apps:read'));
  // ?appId= comes from an API app's page ("What this app did").
  const [params, setParams] = useSearchParams();
  const appId = params.get('appId') ?? '';
  const setAppId = (value: string) => {
    setParams(value ? { appId: value } : {}, { replace: true });
    setPage(0);
  };
  const logs = useAuditLogs({ page: page + 1, limit, action, appId });

  return (
    <>
      <PageHeader title="Audit log" subtitle="A record of security and administrative activity in your organization." />
      <Card variant="outlined">
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2 }}>
          <TextField select size="small" label="Category" value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} sx={{ minWidth: 220 }}
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
            {CATEGORIES.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
          </TextField>
          {apps.data && apps.data.length > 0 && (
            <TextField select size="small" label="API app" value={appId} onChange={(e) => setAppId(e.target.value)} sx={{ minWidth: 220 }}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
              <MenuItem value="">Any (people and apps)</MenuItem>
              {apps.data.map((a) => <MenuItem key={a.id} value={a.id}>{a.name}</MenuItem>)}
            </TextField>
          )}
        </Stack>
        {logs.isFetching && <LinearProgress />}
        {logs.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(logs.error)}</Alert>}
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Who</TableCell>
                <TableCell>Action</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Details</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>IP</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {logs.data?.data.map((l) => (
                <TableRow key={l.id} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString()}</TableCell>
                  <TableCell>
                    {l.actor ? fullName(l.actor) : <Typography variant="body2" color="text.secondary" component="span">System</Typography>}
                    {l.app && <Chip size="small" variant="outlined" label={`via ${l.app.name}`} sx={{ ml: 1 }} />}
                  </TableCell>
                  <TableCell>{humanize(l.action)}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={describeChanges(l)}>
                    {describeChanges(l)}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>{l.ip ?? '—'}</TableCell>
                </TableRow>
              ))}
              {logs.data?.data.length === 0 && (
                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 6, color: 'text.secondary' }}>No activity yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination component="div" count={logs.data?.meta.total ?? 0} page={page} rowsPerPage={limit} rowsPerPageOptions={[20, 50, 100]}
          onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setLimit(Number(e.target.value)); setPage(0); }} />
      </Card>
    </>
  );
}
