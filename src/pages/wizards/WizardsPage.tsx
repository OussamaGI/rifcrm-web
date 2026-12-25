/** /settings/wizards: every wizard of the organization (WIZ-1), and creating one. */
import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, InputAdornment, LinearProgress, Link, ListItemText,
  Menu, MenuItem, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import MoreVert from '@mui/icons-material/MoreVert';
import Search from '@mui/icons-material/Search';
import { useLayouts } from '../../api/builder';
import { errorDetails, errorMessage } from '../../api/client';
import { useRoles } from '../../api/hooks';
import { useModules } from '../../api/records';
import type { Role, WizardSummary } from '../../api/types';
import { useCreateWizard, useDeleteWizard, useDuplicateWizard, useUpdateWizard, useWizards } from '../../api/wizards';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { roleList, rolesByLayout } from '../blueprints/layoutUse';

function NewWizardDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const fullScreen = useFullScreenDialog();
  const { can } = useAuth();
  const modules = useModules();
  const create = useCreateWizard();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [layoutId, setLayoutId] = useState('standard');
  const [roles, setRoles] = useState<Role[]>([]);
  const [error, setError] = useState<string | null>(null);
  const layouts = useLayouts(moduleName, !!moduleName);
  const allRoles = useRoles(open && can('roles:read'));
  const byLayout = layouts.data && allRoles.data ? rolesByLayout(layouts.data, allRoles.data, moduleName) : null;
  const usedBy = (id: string) => {
    const rs = byLayout?.get(id);
    return rs ? (rs.length ? `Used by ${roleList(rs)}` : 'No role uses this layout to create records') : '';
  };

  useEffect(() => {
    if (open) {
      setName(''); setDescription(''); setModuleName(''); setLayoutId('standard'); setRoles([]); setError(null);
    }
  }, [open]);

  // The roles of the layout are a good start: the wizard is for people who use it.
  const pickLayout = (id: string) => {
    setLayoutId(id);
    setRoles(byLayout?.get(id) ?? []);
  };

  const submit = async () => {
    setError(null);
    try {
      const w = await create.mutateAsync({ name: name.trim(), description: description.trim() || null, module: moduleName, layoutId, roleIds: roles.map((r) => r.id) });
      onClose();
      navigate(`/settings/wizards/${w.id}`);
    } catch (err) {
      const details = errorDetails(err);
      setError(details.length ? details.map((d) => d.message).join('. ') : errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>New wizard</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} autoFocus />
          <TextField label="Description" multiline minRows={2} value={description} onChange={(e) => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <TextField select label="Module" required value={moduleName} onChange={(e) => { setModuleName(e.target.value); setLayoutId('standard'); setRoles([]); }}>
            {(modules.data ?? []).filter((m) => m.isEnabled).map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
          </TextField>
          <TextField select label="Layout" required value={layouts.data?.some((l) => l.id === layoutId) ? layoutId : ''} disabled={!moduleName || !layouts.data}
            onChange={(e) => pickLayout(e.target.value)} helperText="The wizard's screens use this layout's fields. Module and layout are fixed after creation."
            slotProps={{ select: { renderValue: (v) => layouts.data?.find((l) => l.id === v)?.name ?? '' } }}>
            {(layouts.data ?? []).map((l) => (
              <MenuItem key={l.id} value={l.id}><ListItemText primary={l.name} secondary={usedBy(l.id) || undefined} /></MenuItem>
            ))}
            {!layouts.data?.length && <MenuItem disabled value="">Choose a module first</MenuItem>}
          </TextField>
          {can('roles:read') && (
            <Autocomplete multiple disableCloseOnSelect options={allRoles.data ?? []} value={roles} onChange={(_, v) => setRoles(v)} getOptionLabel={(r) => r.displayName}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderOption={(props, r, { selected }) => <li {...props} key={r.id}><Checkbox size="small" checked={selected} sx={{ mr: 1 }} />{r.displayName}</li>}
              renderInput={(p) => <TextField {...p} label="Roles" helperText="People with these roles, on this layout, fill in records with the wizard. You can change them later." />} />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!name.trim() || !moduleName} loading={create.isPending} onClick={submit}>Create and build</Button>
      </DialogActions>
    </Dialog>
  );
}

export function WizardsPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const moduleFilter = params.get('module') ?? '';
  const [search, setSearch] = useState('');
  const modules = useModules();
  const wizards = useWizards(moduleFilter ? { module: moduleFilter } : {});
  const roles = useRoles(can('roles:read'));
  const update = useUpdateWizard();
  const duplicate = useDuplicateWizard();
  const remove = useDeleteWizard();
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; wizard: WizardSummary } | null>(null);
  const [deleting, setDeleting] = useState<WizardSummary | null>(null);
  const [problems, setProblems] = useState<{ name: string; items: string[] } | null>(null);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (wizards.data ?? []).filter((w) => !q || w.name.toLowerCase().includes(q) || (w.description ?? '').toLowerCase().includes(q));
  }, [wizards.data, search]);
  const roleNames = (ids: string[]) => ids.map((id) => roles.data?.find((r) => r.id === id)?.displayName).filter(Boolean).join(', ');

  const toggle = async (w: WizardSummary, isActive: boolean) => {
    setProblems(null);
    try {
      await update.mutateAsync({ id: w.id, isActive });
      notify(isActive ? `${w.name} switched on` : `${w.name} switched off`);
    } catch (err) {
      const details = errorDetails(err);
      setProblems({ name: w.name, items: details.length ? details.map((d) => d.message) : [errorMessage(err)] });
    }
  };

  const copy = async (w: WizardSummary) => {
    setMenu(null);
    try {
      const c = await duplicate.mutateAsync(w.id);
      notify(`${c.name} created (off)`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="Wizards"
        subtitle="Break a module's record form into screens that people fill in one after another, with a progress indicator, drafts and buttons of your own."
        actions={can('wizards:create') && <Button variant="contained" startIcon={<Add />} onClick={() => setCreating(true)}>New wizard</Button>}
      />
      {problems && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setProblems(null)}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{problems.name} can't be switched on yet:</Typography>
          <Box component="ul" sx={{ m: 0, pl: 2 }}>{problems.items.map((p, i) => <li key={i}>{p}</li>)}</Box>
        </Alert>
      )}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField size="small" placeholder="Search wizards" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: { sm: 280 } }}
          slotProps={{ htmlInput: { 'aria-label': 'Search wizards' }, input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} />
        <TextField select size="small" label="Module" value={moduleFilter} sx={{ minWidth: 200 }}
          onChange={(e) => setParams((p) => { const n = new URLSearchParams(p); if (e.target.value) n.set('module', e.target.value); else n.delete('module'); return n; }, { replace: true })}>
          <MenuItem value="">All modules</MenuItem>
          {(modules.data ?? []).map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
        </TextField>
      </Stack>
      <Card variant="outlined">
        {wizards.isLoading && <LinearProgress />}
        {wizards.isError && <Alert severity="error">{errorMessage(wizards.error)}</Alert>}
        {wizards.data && !list.length && (
          <Box sx={{ p: 3 }}>
            <Typography sx={{ fontWeight: 600 }}>{wizards.data.length ? 'No wizards match' : 'No wizards yet'}</Typography>
            <Typography variant="body2" color="text.secondary">
              A wizard shows a long form one screen at a time, for example a lead's contact details, then their company, then qualification.
            </Typography>
          </Box>
        )}
        {!!list.length && (
          <TableContainer>
            <Table aria-label="Wizards">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Module · layout</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">Screens</TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Roles</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell padding="checkbox"><Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</Box></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {list.map((w) => (
                  <TableRow key={w.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/settings/wizards/${w.id}`)}>
                    <TableCell>
                      <Link component={RouterLink} to={`/settings/wizards/${w.id}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 600 }}>{w.name}</Link>
                      {w.description && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} noWrap>{w.description}</Typography>}
                      <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>{w.module.displayName} · {w.layout.name}</Typography>
                      {!w.isActive && w.problems.length > 0 && (
                        <Tooltip title={w.problems.join('. ')}>
                          <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>Not ready: {w.problems[0]}{w.problems.length > 1 ? ` (+${w.problems.length - 1})` : ''}</Typography>
                        </Tooltip>
                      )}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{w.module.displayName} · {w.layout.name}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">{w.screenCount}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>{roleNames(w.roleIds) || <Typography variant="body2" color="text.secondary">No roles</Typography>}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()} sx={{ cursor: 'default' }}>
                      {can('wizards:update') ? (
                        <FormControlLabel
                          control={<Switch checked={w.isActive} disabled={update.isPending && update.variables?.id === w.id} onChange={(e) => toggle(w, e.target.checked)} slotProps={{ input: { 'aria-label': `${w.name} active` } }} />}
                          label={w.isActive ? 'Active' : 'Off'}
                          sx={{ m: 0 }}
                        />
                      ) : (
                        <Chip size="small" variant="outlined" label={w.isActive ? 'Active' : 'Off'} color={w.isActive ? 'success' : 'default'} />
                      )}
                    </TableCell>
                    <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                      {(can('wizards:create') || can('wizards:delete')) && (
                        <IconButton aria-label={`More actions for ${w.name}`} onClick={(e) => setMenu({ anchor: e.currentTarget, wizard: w })}><MoreVert /></IconButton>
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
        {can('wizards:create') && <MenuItem onClick={() => menu && copy(menu.wizard)}>Duplicate</MenuItem>}
        {can('wizards:delete') && <MenuItem onClick={() => { setDeleting(menu!.wizard); setMenu(null); }} sx={{ color: 'error.main' }}>Delete</MenuItem>}
      </Menu>
      <ConfirmDialog
        open={!!deleting}
        destructive
        loading={remove.isPending}
        title={`Delete the wizard “${deleting?.name}”?`}
        message={`${deleting?.isActive ? 'People using it get the one-page form again. ' : ''}Drafts saved with it stay, and open in the one-page form. Records are not changed.`}
        confirmLabel="Delete wizard"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutate(deleting!.id, { onSuccess: () => { notify('Wizard deleted'); setDeleting(null); }, onError: (e) => notify(errorMessage(e), 'error') })}
      />
      <NewWizardDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
