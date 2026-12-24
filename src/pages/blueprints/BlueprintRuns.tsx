import { Fragment, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  Alert, Box, Card, Chip, Collapse, IconButton, LinearProgress, Link, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { useBlueprintRuns } from '../../api/blueprints';
import { errorMessage } from '../../api/client';
import type { Blueprint, BlueprintMove } from '../../api/types';
import { formatDateTime } from '../../crm/fields';
import { RESULT_LABELS, STATUS_COLOR, STATUS_LABEL } from '../automation/helpers';

const statusChip = (m: BlueprintMove) =>
  m.status === 'none'
    ? <Chip size="small" variant="outlined" label="No actions" />
    : <Chip size="small" variant="outlined" color={STATUS_COLOR[m.status]} label={STATUS_LABEL[m.status]} />;

/** Run history (BP-11): moves made with the blueprint's transitions in the last 90 days, with each action's outcome. */
export function BlueprintRuns({ blueprint }: { blueprint: Blueprint }) {
  const [page, setPage] = useState(1);
  const [transitionId, setTransitionId] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const runs = useBlueprintRuns(blueprint.id, { page, transitionId: transitionId || undefined });
  return (
    <Card variant="outlined">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2, alignItems: { sm: 'center' } }}>
        <TextField select size="small" label="Transition" value={transitionId} onChange={(e) => { setTransitionId(e.target.value); setPage(1); }} sx={{ minWidth: 220 }}>
          <MenuItem value="">All transitions</MenuItem>
          {blueprint.transitions.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}
        </TextField>
        <Typography variant="body2" color="text.secondary">Kept for 90 days.</Typography>
      </Stack>
      {runs.isLoading && <LinearProgress />}
      {runs.isError && <Alert severity="error">{errorMessage(runs.error)}</Alert>}
      {runs.data && !runs.data.data.length && <Box sx={{ px: 2, pb: 2 }}><Typography variant="body2" color="text.secondary">No moves yet.</Typography></Box>}
      {!!runs.data?.data.length && (
        <>
          <TableContainer>
            <Table size="small" aria-label="Run history">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" />
                  <TableCell>When</TableCell>
                  <TableCell>Record</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Transition</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>User</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {runs.data.data.map((m) => (
                  <Fragment key={m.id}>
                    <TableRow hover>
                      <TableCell padding="checkbox">
                        <IconButton size="small" aria-label={open === m.id ? 'Hide details' : 'Show details'} aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? null : m.id)}
                          sx={{ transform: open === m.id ? 'rotate(180deg)' : undefined }}>
                          <ExpandMore fontSize="small" />
                        </IconButton>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(m.createdAt)}</TableCell>
                      <TableCell><Link component={RouterLink} to={`/${blueprint.module.name}/${m.record.id}`}>{m.record.title}</Link></TableCell>
                      <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{m.transition?.label} <Typography component="span" variant="caption" color="text.secondary">({m.from} → {m.to})</Typography></TableCell>
                      <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{m.user ? `${m.user.firstName} ${m.user.lastName}` : '—'}</TableCell>
                      <TableCell>{statusChip(m)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={6} sx={{ py: 0, borderBottom: open === m.id ? undefined : 0 }}>
                        <Collapse in={open === m.id} unmountOnExit>
                          <Stack spacing={0.5} sx={{ py: 1.5 }}>
                            {m.message && <Typography variant="body2" sx={{ fontWeight: 500 }}>{m.message}</Typography>}
                            {m.results.map((a) => (
                              <Typography key={a.index} variant="body2" component="div">
                                <Chip size="small" variant="outlined" color={STATUS_COLOR[a.status]} label={STATUS_LABEL[a.status]} sx={{ mr: 1 }} />
                                {RESULT_LABELS[a.type]}{a.name ? ` “${a.name}”` : ''}: {a.message}
                                {a.recordId && a.module && <> · <Link component={RouterLink} to={`/${a.module}/${a.recordId}`}>open</Link></>}
                              </Typography>
                            ))}
                            {!m.results.length && m.status !== 'pending' && m.status !== 'running' && <Typography variant="body2" color="text.secondary">No action results.</Typography>}
                            {m.note && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>Note: {m.note.body}</Typography>}
                          </Stack>
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination component="div" count={runs.data.meta.total} page={page - 1} rowsPerPage={20} rowsPerPageOptions={[20]} onPageChange={(_e, p) => setPage(p + 1)} />
        </>
      )}
    </Card>
  );
}
