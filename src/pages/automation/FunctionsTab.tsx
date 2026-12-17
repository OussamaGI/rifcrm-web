import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Link, MenuItem, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import { useCreateFunction, useFunctions } from '../../api/functions';
import { errorDetails, errorMessage } from '../../api/client';
import type { CrmFunction, FunctionRunStatus, ModuleDef } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { formatDateTime } from '../../crm/fields';

export const RUN_STATUS: Record<FunctionRunStatus, { label: string; color: 'default' | 'success' | 'error' | 'warning' | 'info' }> = {
  running: { label: 'Running', color: 'info' },
  done: { label: 'Done', color: 'success' },
  failed: { label: 'Failed', color: 'error' },
  timed_out: { label: 'Timed out', color: 'error' },
  limited: { label: 'Limit reached', color: 'warning' },
  skipped: { label: 'Skipped', color: 'default' },
};

/** Changing functions needs the Admin role (full access); functions:read only shows them (FN-1). */
export const useIsAdmin = () => useAuth().can('*');

/** "Score leads" → "score_leads". */
export const nameFrom = (label: string) =>
  label
    .normalize('NFKD')
    .replace(/[^\w\s]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/^[^a-z]+/, '')
    .slice(0, 64);

function NewFunctionDialog({ open, modules, onClose }: { open: boolean; modules: ModuleDef[]; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  const navigate = useNavigate();
  const create = useCreateFunction();
  const [label, setLabel] = useState('');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [module, setModule] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const shownName = nameTouched ? name : nameFrom(label);

  const close = () => {
    setLabel('');
    setName('');
    setNameTouched(false);
    setModule('');
    setDescription('');
    setErrors([]);
    onClose();
  };
  const save = async () => {
    const problems = [...(!label.trim() ? ['Enter a label'] : []), ...(!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(shownName) ? ['The name uses letters, digits and underscores, starting with a letter'] : [])];
    setErrors(problems);
    if (problems.length) return;
    try {
      const fn = await create.mutateAsync({ label: label.trim(), name: shownName, module: module || null, description: description.trim() || null });
      close();
      navigate(`/settings/automation/functions/${fn.id}`);
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
    }
  };

  return (
    <Dialog open={open} onClose={create.isPending ? undefined : close} fullScreen={fullScreen} maxWidth="sm" fullWidth aria-labelledby="new-function-title">
      <DialogTitle id="new-function-title">New function</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {!!errors.length && <Alert severity="error">{errors.join(' · ')}</Alert>}
          <TextField label="Label" value={label} onChange={(e) => setLabel(e.target.value)} required autoFocus />
          <TextField label="Name" value={shownName} onChange={(e) => { setNameTouched(true); setName(e.target.value); }} required
            helperText="Used in logs and the audit log. Letters, digits and underscores." slotProps={{ htmlInput: { style: { fontFamily: 'monospace' } } }} />
          <TextField select label="Module" value={module} onChange={(e) => setModule(e.target.value)} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            helperText="Its records are what the function receives. Workflows of this module can run it.">
            <MenuItem value="">No module</MenuItem>
            {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
          </TextField>
          <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} multiline minRows={2} />
          <Typography variant="body2" color="text.secondary">
            Functions run with the Admin role, whoever triggers them. The new function starts as a draft with example code; publish it to use it in workflows.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={create.isPending}>Cancel</Button>
        <Button variant="contained" onClick={save} loading={create.isPending}>Create function</Button>
      </DialogActions>
    </Dialog>
  );
}

function versionChip(f: CrmFunction) {
  if (!f.publishedVersion) return <Chip size="small" variant="outlined" label="Draft only" />;
  return <Chip size="small" variant="outlined" label={`Version ${f.publishedVersion}${f.hasDraftChanges ? ' · draft changed' : ''}`} />;
}

/** Settings → Automation → Functions (FN-1). */
export function FunctionsTab({ modules }: { modules: ModuleDef[] }) {
  const isAdmin = useIsAdmin();
  const fns = useFunctions();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const list = fns.data ?? [];

  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 2 }}>
        <Typography color="text.secondary">JavaScript that workflows run, with the Admin role, to do what other actions can't: calculations, other systems, complex rules.</Typography>
        {isAdmin && <Button variant="contained" startIcon={<Add />} onClick={() => setCreating(true)} sx={{ flexShrink: 0 }}>New function</Button>}
      </Stack>
      <Card variant="outlined">
        {fns.isLoading && <LinearProgress />}
        {fns.isError && <Alert severity="error">{errorMessage(fns.error)}</Alert>}
        <TableContainer>
          <Table size="small" aria-label="Functions">
            <TableHead>
              <TableRow>
                <TableCell>Function</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Module</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Version</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Last run</TableCell>
                <TableCell align="right">Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((f) => (
                <TableRow key={f.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/settings/automation/functions/${f.id}`)}>
                  <TableCell>
                    <Link component={RouterLink} to={`/settings/automation/functions/${f.id}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 600 }}>{f.label}</Link>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: 'monospace' }}>{f.name}</Typography>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{f.moduleLabel ?? '—'}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{versionChip(f)}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, whiteSpace: 'nowrap' }}>
                    {f.lastRun ? (
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Chip size="small" variant="outlined" color={RUN_STATUS[f.lastRun.status].color} label={RUN_STATUS[f.lastRun.status].label} />
                        <Typography variant="body2" color="text.secondary">{formatDateTime(f.lastRun.startedAt)}</Typography>
                      </Stack>
                    ) : <Typography variant="body2" color="text.secondary">Never run</Typography>}
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" useFlexGap sx={{ gap: 0.5, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      {!!f.failedLast24h && <Chip size="small" color="error" label={`${f.failedLast24h} failed in 24 h`} />}
                      <Chip size="small" variant="outlined" color={f.active ? 'success' : 'default'} label={f.active ? 'On' : 'Off'} />
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
              {fns.data && !list.length && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                    No functions yet.{isAdmin ? ' Create one, then run it from a workflow with the “Run a function” action.' : ''}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      <Box sx={{ mt: 1 }}>
        <Typography variant="caption" color="text.secondary">Up to 100 functions. Runs are kept for 90 days.</Typography>
      </Box>
      <NewFunctionDialog open={creating} modules={modules} onClose={() => setCreating(false)} />
    </>
  );
}
