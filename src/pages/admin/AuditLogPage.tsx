import { useState } from 'react';
import { Alert, Card, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography } from '@mui/material';
import { errorMessage } from '../../api/client';
import { useAuditLogs } from '../../api/hooks';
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
  const logs = useAuditLogs({ page: page + 1, limit, action });

  return (
    <>
      <PageHeader title="Audit log" subtitle="A record of security and administrative activity in your organization." />
      <Card variant="outlined">
        <Stack direction="row" sx={{ p: 2 }}>
          <TextField select size="small" label="Category" value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} sx={{ minWidth: 220 }}>
            {CATEGORIES.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
          </TextField>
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
                  <TableCell>{l.actor ? fullName(l.actor) : <Typography variant="body2" color="text.secondary">System</Typography>}</TableCell>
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
