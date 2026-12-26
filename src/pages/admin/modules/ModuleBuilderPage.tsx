import { useEffect, useState } from 'react';
import { assignmentNote, useAssignmentUsage } from '../../../api/assignment';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel, IconButton,
  LinearProgress, ListItemText, MenuItem, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import OpenInNew from '@mui/icons-material/OpenInNew';
import { errorMessage } from '../../../api/client';
import { useBuilderModule, useDeleteField, useDeleteModule, useSaveModule } from '../../../api/builder';
import type { FieldDef, ModuleDef } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useNotify } from '../../../components/Notifier';
import { ModuleIcon } from '../../../crm/ModuleIcon';
import { FieldDialog } from './FieldDialog';
import { IconPicker } from './IconPicker';
import { LayoutsTab } from './LayoutsTab';
import { TITLE_TYPES, TYPE_LABEL, describeRules } from './builder';

const TABS = ['fields', 'layout', 'settings'] as const;
type TabName = (typeof TABS)[number];

function FieldsTab({ module, editable }: { module: ModuleDef; editable: boolean }) {
  const [editing, setEditing] = useState<{ field: FieldDef | null } | null>(null);
  const [deleting, setDeleting] = useState<FieldDef | null>(null);
  const { can } = useAuth();
  const usage = useAssignmentUsage({ module: module.name, field: deleting?.name }, !!deleting && can('automation:read'));
  const remove = useDeleteField(module.name);
  const notify = useNotify();
  const byName = new Map(module.fields.map((f) => [f.name, f]));

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography color="text.secondary">{module.fields.length} fields in {module.sections.length} section{module.sections.length === 1 ? '' : 's'}</Typography>
        {editable && <Button variant="contained" startIcon={<Add />} onClick={() => setEditing({ field: null })}>Add field</Button>}
      </Stack>
      <Card variant="outlined">
        <TableContainer>
          <Table size="small" aria-label={`${module.displayName} fields`}>
            <TableHead>
              <TableRow>
                <TableCell>Field</TableCell>
                <TableCell>Type</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Rules</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Flags</TableCell>
                <TableCell align="right"><span className="sr-only">Actions</span></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {module.sections.map((s) => [
                <TableRow key={`s-${s.name}`}>
                  <TableCell colSpan={5} sx={{ bgcolor: 'action.hover' }}><Typography variant="overline">{s.name}</Typography></TableCell>
                </TableRow>,
                ...s.fields.map((n) => byName.get(n)).filter((f) => !!f).map((f) => (
                  <TableRow key={f.name} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{f.label}</Typography>
                        {f.isSystem && <Chip size="small" variant="outlined" label="Standard" />}
                        {module.titleFields.includes(f.name) && <Chip size="small" variant="outlined" color="primary" label="Title" />}
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{f.name}</Typography>
                    </TableCell>
                    <TableCell>{TYPE_LABEL[f.type]}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, color: 'text.secondary' }}>{describeRules(f) || '—'}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                      <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                        {f.required && <Chip size="small" label="Required" />}
                        {f.isUnique && <Chip size="small" label="Unique" />}
                        {f.readOnly && <Chip size="small" label="Read-only" />}
                        {f.showInList && <Chip size="small" label="In list" />}
                      </Stack>
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {editable && (
                        <Tooltip title="Edit">
                          <IconButton size="small" aria-label={`Edit ${f.label}`} onClick={() => setEditing({ field: f })}><EditOutlined fontSize="small" /></IconButton>
                        </Tooltip>
                      )}
                      {editable && !f.isSystem && (
                        <Tooltip title={module.titleFields.includes(f.name) ? 'Used in the record title; change the title fields first' : 'Delete'}>
                          <span>
                            <IconButton size="small" aria-label={`Delete ${f.label}`} disabled={module.titleFields.includes(f.name)} onClick={() => setDeleting(f)}>
                              <DeleteOutline fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                )),
              ])}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <FieldDialog module={module} field={editing?.field ?? null} open={!!editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        destructive
        title={`Delete the “${deleting?.label}” field?`}
        message={`Its values are removed from every ${module.singularName.toLowerCase()} record, and it is removed from layouts, views, reports, dashboards and webhooks. Layout and validation rules about it are deleted; workflows and rules that use it otherwise are switched off for you to review.${assignmentNote(usage.data, 'their conditions on it are removed and they are switched off')} This cannot be undone.`}
        confirmLabel="Delete field"
        loading={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            const res = await remove.mutateAsync(deleting!.name);
            const cleared = res.valuesCleared ? ` (${res.valuesCleared} value${res.valuesCleared === 1 ? '' : 's'} cleared)` : '';
            const off = res.workflowsSwitchedOff ?? [];
            const rulesGone = res.rulesDeleted ?? [];
            const rulesOff = res.rulesSwitchedOff ?? [];
            if (rulesGone.length || rulesOff.length) {
              notify([
                `Field deleted${cleared}.`,
                off.length ? `Workflows switched off: ${off.map((w) => w.name).join(', ')}.` : '',
                rulesGone.length ? `Rules deleted: ${rulesGone.join(', ')}.` : '',
                rulesOff.length ? `Rules switched off for review under Settings → Customization: ${rulesOff.join(', ')}.` : '',
              ].filter(Boolean).join(' '), 'warning');
            } else if (off.length) {
              notify(`Field deleted${cleared}. Switched off ${off.length === 1 ? 'the workflow' : `${off.length} workflows`} that used it: ${off.map((w) => w.name).join(', ')}. Review ${off.length === 1 ? 'it' : 'them'} under Settings → Automation.`, 'warning');
            } else {
              notify(`Field deleted${cleared}`);
            }
          } catch (err) {
            notify(errorMessage(err), 'error');
          }
          setDeleting(null);
        }}
      />
    </>
  );
}

function SettingsTab({ module, editable, canDelete }: { module: ModuleDef; editable: boolean; canDelete: boolean }) {
  const save = useSaveModule();
  const remove = useDeleteModule();
  const notify = useNotify();
  const navigate = useNavigate();
  const [values, setValues] = useState({ displayName: '', singularName: '', description: '', icon: 'folder', titleFields: [] as string[], isEnabled: true });
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    setValues({ displayName: module.displayName, singularName: module.singularName, description: module.description ?? '', icon: module.icon, titleFields: module.titleFields, isEnabled: module.isEnabled });
  }, [module]);

  const titleOptions = module.fields.filter((f) => TITLE_TYPES.has(f.type));
  const set = <K extends keyof typeof values>(k: K, v: (typeof values)[K]) => setValues((s) => ({ ...s, [k]: v }));

  const onSave = async () => {
    setError(null);
    if (!values.displayName.trim() || !values.singularName.trim()) return setError('Enter both names');
    try {
      await save.mutateAsync({
        name: module.name,
        payload: {
          displayName: values.displayName.trim(),
          singularName: values.singularName.trim(),
          description: values.description.trim() || null,
          icon: values.icon,
          ...(module.isSystem ? {} : { titleFields: values.titleFields, isEnabled: values.isEnabled }),
        },
      });
      notify('Module settings saved');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Stack spacing={3}>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2} sx={{ maxWidth: 720 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Name (plural)" required fullWidth value={values.displayName} onChange={(e) => set('displayName', e.target.value)} disabled={!editable} />
              <TextField label="Singular name" required fullWidth value={values.singularName} onChange={(e) => set('singularName', e.target.value)} disabled={!editable} />
            </Stack>
            <TextField label="API name" value={module.name} disabled helperText="Used in URLs and permissions; cannot be changed" slotProps={{ htmlInput: { style: { fontFamily: 'monospace' } } }} />
            <TextField label="Description" multiline minRows={2} value={values.description} onChange={(e) => set('description', e.target.value)} disabled={!editable} />
            <IconPicker value={values.icon} onChange={(icon) => set('icon', icon)} disabled={!editable} />
            <TextField
              select
              label="Record title"
              value={values.titleFields}
              onChange={(e) => set('titleFields', (typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value).slice(0, 3))}
              disabled={!editable || module.isSystem}
              helperText={module.isSystem ? 'Fixed for standard modules' : 'Up to 3 fields joined to name each record, e.g. “Code Name”'}
              slotProps={{ select: { multiple: true, renderValue: (v) => (v as string[]).map((n) => module.fields.find((f) => f.name === n)?.label ?? n).join(' + ') } }}
            >
              {titleOptions.map((f) => (
                <MenuItem key={f.name} value={f.name}>
                  <Checkbox size="small" checked={values.titleFields.includes(f.name)} />
                  <ListItemText primary={f.label} />
                </MenuItem>
              ))}
            </TextField>
            {!module.isSystem && (
              <FormControlLabel control={<Checkbox checked={values.isEnabled} onChange={(e) => set('isEnabled', e.target.checked)} disabled={!editable} />}
                label="Enabled (disabled modules are hidden from navigation and their records cannot be opened)" />
            )}
            <Typography variant="caption" color="text.secondary">Version {module.version} · last changed {new Date(module.updatedAt).toLocaleString()}</Typography>
            {editable && <Box><Button variant="contained" onClick={onSave} loading={save.isPending} disabled={!values.titleFields.length}>Save settings</Button></Box>}
          </Stack>
        </CardContent>
      </Card>

      {canDelete && !module.isSystem && (
        <Card variant="outlined" sx={{ borderColor: 'error.main' }}>
          <CardContent>
            <Typography variant="h6" color="error" gutterBottom>Delete module</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Permanently deletes {module.displayName} with all its records and fields, and removes it from every role.
            </Typography>
            <Button color="error" variant="outlined" startIcon={<DeleteOutline />} onClick={() => { setTyped(''); setConfirmDelete(true); }}>Delete {module.displayName}</Button>
          </CardContent>
        </Card>
      )}

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Delete {module.displayName}?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>All of its records are deleted too. This cannot be undone. Type <strong>{module.name}</strong> to confirm.</DialogContentText>
          <TextField autoFocus fullWidth label="Module API name" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={typed !== module.name}
            loading={remove.isPending}
            onClick={async () => {
              try {
                const res = await remove.mutateAsync(module.name);
                notify(`${module.displayName} deleted${res.records ? ` with ${res.records} record${res.records === 1 ? '' : 's'}` : ''}`);
                navigate('/settings/modules');
              } catch (err) {
                notify(errorMessage(err), 'error');
                setConfirmDelete(false);
              }
            }}
          >
            Delete module
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

/** Module builder for one module: fields, layout designer and settings. */
export function ModuleBuilderPage() {
  const { name } = useParams();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab: TabName = TABS.includes(params.get('tab') as TabName) ? (params.get('tab') as TabName) : 'fields';
  const module = useBuilderModule(name);
  const editable = can('modules:update');

  return (
    <>
      {module.isLoading && <LinearProgress />}
      {module.isError && <Alert severity="error">{errorMessage(module.error)}</Alert>}
      {module.data && (
        <>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 2 }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <ModuleIcon name={module.data.icon} color="primary" sx={{ fontSize: 36 }} />
              <div>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography variant="h5" component="h1">{module.data.displayName}</Typography>
                  <Chip size="small" variant="outlined" label={module.data.isSystem ? 'Standard' : 'Custom'} />
                  {!module.data.isEnabled && <Chip size="small" color="warning" label="Disabled" />}
                </Stack>
                {module.data.description && <Typography color="text.secondary">{module.data.description}</Typography>}
              </div>
            </Stack>
            {module.data.isEnabled && (
              <Button component={RouterLink} to={`/${module.data.name}`} endIcon={<OpenInNew />}>Open {module.data.displayName}</Button>
            )}
          </Stack>
          <Tabs value={tab} onChange={(_, v: TabName) => setParams(v === 'fields' ? {} : { tab: v }, { replace: true })} sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}>
            <Tab value="fields" label="Fields" />
            <Tab value="layout" label="Layout" />
            <Tab value="settings" label="Settings" />
          </Tabs>
          {tab === 'fields' && <FieldsTab module={module.data} editable={editable} />}
          {tab === 'layout' && <LayoutsTab module={module.data} editable={editable} />}
          {tab === 'settings' && <SettingsTab module={module.data} editable={editable} canDelete={can('modules:delete')} />}
        </>
      )}
    </>
  );
}
