/**
 * Settings → Automation → Assignment rules (AUT-21 … AUT-28): give new records
 * an owner in turn (round robin). One active rule per module.
 */
import { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, FormControlLabel, IconButton, InputAdornment, LinearProgress, Link, Menu, MenuItem, Stack, Switch, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import MoreVert from '@mui/icons-material/MoreVert';
import Search from '@mui/icons-material/Search';
import { useAssignmentRules, useDeleteAssignmentRule, useDuplicateAssignmentRule, useSaveAssignmentRule } from '../../api/assignment';
import { errorDetails, errorMessage } from '../../api/client';
import type { AssignmentRule, ModuleDef } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';

/** Switching a rule on switches off the module's active rule: ask first (AUT-21). */
export function useActivation(rules: AssignmentRule[]) {
  const save = useSaveAssignmentRule();
  const notify = useNotify();
  const [asking, setAsking] = useState<{ rule: AssignmentRule; other: AssignmentRule } | null>(null);
  const apply = (r: AssignmentRule, isActive: boolean) =>
    save.mutateAsync({ id: r.id, isActive }).then(
      (saved) => notify(isActive ? `${r.name} switched on${saved.switchedOff?.length ? `; ${saved.switchedOff.join(', ')} switched off` : ''}` : `${r.name} switched off`),
      (e) => notify(errorDetails(e)[0]?.message ?? errorMessage(e), 'error'),
    );
  const toggle = (r: AssignmentRule, isActive: boolean) => {
    const other = isActive ? rules.find((x) => x.isActive && x.id !== r.id && x.module.name === r.module.name) : undefined;
    if (other) setAsking({ rule: r, other });
    else void apply(r, isActive);
  };
  const dialog = (
    <ConfirmDialog
      open={!!asking}
      loading={save.isPending}
      title={`Switch on “${asking?.rule.name}”?`}
      message={`${asking?.rule.module.displayName} can have one active assignment rule: “${asking?.other.name}” will be switched off.`}
      confirmLabel="Switch on"
      onClose={() => setAsking(null)}
      onConfirm={() => apply(asking!.rule, true).finally(() => setAsking(null))}
    />
  );
  return { toggle, dialog, pending: save.isPending };
}

export function AssignmentRulesTab({ modules }: { modules: ModuleDef[] }) {
  const { can } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const moduleFilter = params.get('module') ?? '';
  const [search, setSearch] = useState('');
  const rules = useAssignmentRules(moduleFilter ? { module: moduleFilter } : {});
  const all = useAssignmentRules();
  const duplicate = useDuplicateAssignmentRule();
  const remove = useDeleteAssignmentRule();
  const { toggle, dialog, pending } = useActivation(all.data ?? []);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; rule: AssignmentRule } | null>(null);
  const [deleting, setDeleting] = useState<AssignmentRule | null>(null);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rules.data ?? []).filter((r) => !q || [r.name, r.description ?? '', ...r.entries.map((e) => e.summary)].some((t) => t.toLowerCase().includes(q)));
  }, [rules.data, search]);

  return (
    <>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: { md: 'center' }, mb: 2 }}>
        <Typography color="text.secondary">Assignment rules give new records an owner in turn: the first entry that matches assigns the record to the next person of its pool.</Typography>
        {can('automation:create') && <Button variant="contained" startIcon={<Add />} sx={{ flexShrink: 0 }} onClick={() => navigate(`/settings/automation/assignment-rules/new${moduleFilter ? `?module=${moduleFilter}` : ''}`)}>New assignment rule</Button>}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField size="small" placeholder="Search assignment rules" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: { sm: 280 } }}
          slotProps={{ htmlInput: { 'aria-label': 'Search assignment rules' }, input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} />
        <TextField select size="small" label="Module" value={moduleFilter} sx={{ minWidth: 200 }}
          onChange={(e) => setParams((p) => { const n = new URLSearchParams(p); if (e.target.value) n.set('module', e.target.value); else n.delete('module'); return n; }, { replace: true })}>
          <MenuItem value="">All modules</MenuItem>
          {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
        </TextField>
      </Stack>
      <Card variant="outlined">
        {rules.isLoading && <LinearProgress />}
        {rules.isError && <Alert severity="error">{errorMessage(rules.error)}</Alert>}
        {rules.data && !list.length && (
          <Box sx={{ p: 3 }}>
            <Typography sx={{ fontWeight: 600 }}>{rules.data.length ? 'No assignment rules match' : 'No assignment rules yet'}</Typography>
            <Typography variant="body2" color="text.secondary">For example: website leads from France go to Ana and Marc in turn, every other lead to the Sales Rep role.</Typography>
          </Box>
        )}
        {!!list.length && (
          <TableContainer>
            <Table aria-label="Assignment rules">
              <TableHead>
                <TableRow>
                  <TableCell>Rule</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Module</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">Last 30 days</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right"><Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</Box></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {list.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell sx={{ maxWidth: 520 }}>
                      <Link component={RouterLink} to={`/settings/automation/assignment-rules/${r.id}`} sx={{ fontWeight: 600 }}>{r.name}</Link>
                      {r.description && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{r.description}</Typography>}
                      {r.entries.map((e, i) => (
                        <Typography key={e.id} variant="caption" color="text.secondary" sx={{ display: 'block' }}>{i + 1}. {e.summary}</Typography>
                      ))}
                      <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>{r.module.displayName} · {r.assignedLast30Days} assigned in 30 days</Typography>
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{r.module.displayName}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">{r.assignedLast30Days}</TableCell>
                    <TableCell>
                      {can('automation:update') ? (
                        <FormControlLabel control={<Switch checked={r.isActive} disabled={pending} onChange={(e) => toggle(r, e.target.checked)} slotProps={{ input: { 'aria-label': `${r.name} active` } }} />} label={r.isActive ? 'Active' : 'Off'} sx={{ m: 0 }} />
                      ) : (
                        <Chip size="small" variant="outlined" label={r.isActive ? 'Active' : 'Off'} color={r.isActive ? 'success' : 'default'} />
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {(can('automation:create') || can('automation:delete')) && (
                        <IconButton aria-label={`More actions for ${r.name}`} onClick={(e) => setMenu({ anchor: e.currentTarget, rule: r })}><MoreVert /></IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        {can('automation:create') && (
          <MenuItem onClick={() => { const r = menu!.rule; setMenu(null); duplicate.mutate(r.id, { onSuccess: (c) => notify(`${c.name} created (off)`), onError: (e) => notify(errorMessage(e), 'error') }); }}>Duplicate</MenuItem>
        )}
        {can('automation:delete') && <MenuItem onClick={() => { setDeleting(menu!.rule); setMenu(null); }}>Delete</MenuItem>}
      </Menu>
      {dialog}
      <ConfirmDialog
        open={!!deleting}
        destructive
        loading={remove.isPending}
        title={`Delete the assignment rule “${deleting?.name}”?`}
        message={`${deleting?.isActive ? `New ${deleting.module.displayName.toLowerCase()} will keep their creator as owner. ` : ''}Its assignment history is deleted with it.`}
        confirmLabel="Delete rule"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutate(deleting!.id, { onSuccess: () => { notify('Assignment rule deleted'); setDeleting(null); }, onError: (e) => notify(errorMessage(e), 'error') })}
      />
    </>
  );
}
