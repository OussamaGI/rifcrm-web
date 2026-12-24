/** /settings/blueprints: every blueprint of the organization (BP-1), and creating one. */
import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Link, ListItemText, MenuItem, Switch, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import { useBlueprints, useCreateBlueprint, useSetBlueprintActive } from '../../api/blueprints';
import { useNotify } from '../../components/Notifier';
import { useLayouts } from '../../api/builder';
import { errorDetails, errorMessage } from '../../api/client';
import { useModules } from '../../api/records';
import { useAuth } from '../../auth/AuthContext';
import { useRoles } from '../../api/hooks';
import { roleList, rolesByLayout } from './layoutUse';
import { PageHeader } from '../../components/PageHeader';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';

function NewBlueprintDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const fullScreen = useFullScreenDialog();
  const modules = useModules();
  const create = useCreateBlueprint();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [layoutId, setLayoutId] = useState('standard');
  const [field, setField] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { can } = useAuth();
  const layouts = useLayouts(moduleName, !!moduleName);
  const roles = useRoles(open && can('roles:read'));
  const byLayout = layouts.data && roles.data ? rolesByLayout(layouts.data, roles.data, moduleName) : null;
  const usedBy = (id: string) => {
    const rs = byLayout?.get(id);
    return rs ? (rs.length ? `New records by ${roleList(rs)}` : 'No role creates records here') : '';
  };
  const module = modules.data?.find((m) => m.name === moduleName);
  // Single-select picklist fields of the chosen layout (BP-1).
  const fields = useMemo(() => {
    const layout = layouts.data?.find((l) => l.id === layoutId);
    const inLayout = new Set(layout?.sections.flatMap((s) => s.fields) ?? []);
    return (module?.fields ?? []).filter((f) => f.type === 'picklist' && inLayout.has(f.name));
  }, [module, layouts.data, layoutId]);

  useEffect(() => {
    if (open) {
      setName(''); setDescription(''); setModuleName(''); setLayoutId('standard'); setField(''); setErrors({});
    }
  }, [open]);

  const submit = async () => {
    setErrors({});
    try {
      const bp = await create.mutateAsync({ name: name.trim(), description: description.trim() || null, module: moduleName, layoutId, field });
      onClose();
      navigate(`/settings/blueprints/${bp.id}`);
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? Object.fromEntries(details.map((d) => [d.path || 'root', d.message])) : { root: errorMessage(err) });
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>New blueprint</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {(errors.root || errors.name) && <Alert severity="error">{errors.root ?? errors.name}</Alert>}
          <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} autoFocus />
          <TextField label="Description" multiline minRows={2} value={description} onChange={(e) => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <TextField select label="Module" required value={moduleName} onChange={(e) => { setModuleName(e.target.value); setLayoutId('standard'); setField(''); }}>
            {(modules.data ?? []).filter((m) => m.isEnabled).map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
          </TextField>
          <TextField select label="Layout" required value={layouts.data?.some((l) => l.id === layoutId) ? layoutId : ''} disabled={!moduleName || !layouts.data}
            onChange={(e) => { setLayoutId(e.target.value); setField(''); }} helperText={usedBy(layoutId) ? `Records of this layout follow the blueprint. ${usedBy(layoutId)}.` : 'Records of this layout follow the blueprint'}
            slotProps={{ select: { renderValue: (v) => layouts.data?.find((l) => l.id === v)?.name ?? '' } }} error={!!errors.layoutId}>
            {(layouts.data ?? []).map((l) => (
              <MenuItem key={l.id} value={l.id}>
                <ListItemText primary={l.name} secondary={usedBy(l.id) || undefined} />
              </MenuItem>
            ))}
            {!layouts.data?.length && <MenuItem disabled value="">Choose a module first</MenuItem>}
          </TextField>
          <TextField select label="Picklist field" required value={fields.some((f) => f.name === field) ? field : ''} disabled={!fields.length} onChange={(e) => setField(e.target.value)}
            error={!!errors.field} helperText={errors.field ?? (moduleName && layouts.data && !fields.length ? 'This layout has no single-select picklist field' : 'Its values become the states. Module, layout and field are fixed after creation.')}>
            {fields.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
            {!fields.length && <MenuItem disabled value="">No picklist fields</MenuItem>}
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!name.trim() || !moduleName || !field} loading={create.isPending} onClick={submit}>Create and design</Button>
      </DialogActions>
    </Dialog>
  );
}

export function BlueprintsPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const blueprints = useBlueprints();
  const setActive = useSetBlueprintActive();
  const notify = useNotify();
  const [creating, setCreating] = useState(false);
  // Why a blueprint couldn't be switched on (activation checks), shown above the list.
  const [problems, setProblems] = useState<{ name: string; items: string[] } | null>(null);
  const toggle = async (id: string, name: string, isActive: boolean) => {
    setProblems(null);
    try {
      await setActive.mutateAsync({ id, isActive });
      notify(isActive ? `${name} switched on` : `${name} switched off`);
    } catch (err) {
      const details = errorDetails(err);
      setProblems({ name, items: details.length ? details.map((d) => d.message) : [errorMessage(err)] });
    }
  };
  const list = blueprints.data ?? [];

  return (
    <>
      <PageHeader
        title="Blueprints"
        subtitle="Guide records step by step through the values of a picklist field: who can move them, what they must fill in and what runs next."
        actions={can('blueprints:create') && <Button variant="contained" startIcon={<Add />} onClick={() => setCreating(true)}>New blueprint</Button>}
      />
      {problems && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setProblems(null)}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{problems.name} can't be switched on yet:</Typography>
          <Box component="ul" sx={{ m: 0, pl: 2 }}>{problems.items.map((p, i) => <li key={i}>{p}</li>)}</Box>
        </Alert>
      )}
      <Card variant="outlined">
        {blueprints.isLoading && <LinearProgress />}
        {blueprints.isError && <Alert severity="error">{errorMessage(blueprints.error)}</Alert>}
        {blueprints.data && !list.length && (
          <Box sx={{ p: 3 }}>
            <Typography sx={{ fontWeight: 600 }}>No blueprints yet</Typography>
            <Typography variant="body2" color="text.secondary">
              A blueprint turns a picklist such as a lead's status into a process: people move records with labelled transitions instead of editing the field.
            </Typography>
          </Box>
        )}
        {!!list.length && (
          <TableContainer>
            <Table aria-label="Blueprints">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Module · layout · field</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">Transitions</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">Records</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {list.map((b) => (
                  <TableRow key={b.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/settings/blueprints/${b.id}`)}>
                    <TableCell>
                      <Link component={RouterLink} to={`/settings/blueprints/${b.id}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 600 }}>{b.name}</Link>
                      <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>{b.module.displayName} · {b.field.label}</Typography>
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{b.module.displayName} · {b.layout.name} · {b.field.label}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">{b.transitionCount}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">{b.recordCount}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()} sx={{ cursor: 'default' }}>
                      {can('blueprints:update') ? (
                        <FormControlLabel
                          control={<Switch checked={b.isActive} disabled={setActive.isPending && setActive.variables?.id === b.id} onChange={(e) => toggle(b.id, b.name, e.target.checked)} slotProps={{ input: { 'aria-label': `${b.name} active` } }} />}
                          label={b.isActive ? 'Active' : 'Off'}
                          sx={{ m: 0 }}
                        />
                      ) : (
                        <Chip size="small" variant="outlined" label={b.isActive ? 'Active' : 'Off'} color={b.isActive ? 'success' : 'default'} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
      <NewBlueprintDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
