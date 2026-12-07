/** Saved field updates and email notifications (AUT-10): reusable by every workflow of their module. */
import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, LinearProgress, Link, MenuItem, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { useDeleteSavedAction, useEmailTemplates, useSaveSavedAction, useSavedActions } from '../../api/automation';
import { errorDetails, errorMessage } from '../../api/client';
import type { EmailConfig, FieldUpdateConfig, ModuleDef, SavedAction, SavedActionType } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { useNotify } from '../../components/Notifier';
import { EmailEditor, FieldUpdateEditor } from './ActionEditors';
import { SAVED_LABELS, summarizeSaved } from './helpers';

const emptyConfig = (type: SavedActionType): FieldUpdateConfig | EmailConfig =>
  type === 'field_update' ? { updates: [{ field: '', mode: 'value' }] } : { templateId: '', recipientFields: [], toOwner: false };

interface DialogProps {
  open: boolean;
  type: SavedActionType;
  /** Editing this action; null creates one. */
  action: SavedAction | null;
  modules: ModuleDef[];
  /** Creating from a workflow: the module is fixed. */
  module?: string;
  onClose: () => void;
  onSaved?: (a: SavedAction) => void;
}

/** Create or edit a saved field update or email notification. */
export function SavedActionDialog({ open, type, action, modules, module: fixedModule, onClose, onSaved }: DialogProps) {
  const fullScreen = useFullScreenDialog();
  const save = useSaveSavedAction();
  const templates = useEmailTemplates();
  const notify = useNotify();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [config, setConfig] = useState<FieldUpdateConfig | EmailConfig>(emptyConfig(type));
  const [errors, setErrors] = useState<string[]>([]);
  const noun = SAVED_LABELS[type].one;

  useEffect(() => {
    if (!open) return;
    setName(action?.name ?? '');
    setDescription(action?.description ?? '');
    setModuleName(action?.module ?? fixedModule ?? modules[0]?.name ?? '');
    setConfig(action ? structuredClone(action.config) : emptyConfig(type));
    setErrors([]);
  }, [open, action?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const module = modules.find((m) => m.name === moduleName);
  const onSave = async () => {
    const problems = [
      ...(!name.trim() ? [`Name the ${noun}`] : []),
      ...('updates' in config && config.updates.some((u) => !u.field) ? ['Choose a field for each update'] : []),
      ...('templateId' in config && !config.templateId ? ['Choose an email template'] : []),
      ...('templateId' in config && !config.recipientFields.length && !config.toOwner ? ['Choose at least one recipient'] : []),
    ];
    setErrors(problems);
    if (problems.length) return;
    try {
      const saved = await save.mutateAsync({
        id: action?.id,
        payload: action ? { name: name.trim(), description: description.trim() || null, config } : { module: moduleName, type, name: name.trim(), description: description.trim() || null, config },
      });
      notify(action ? `${saved.name} saved` : `${saved.name} created`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
    }
  };

  // Changing the module invalidates the chosen fields and template.
  const pickModule = (m: string) => {
    setModuleName(m);
    setConfig(emptyConfig(type));
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen}>
      <DialogTitle>{action ? `Edit ${noun} “${action.name}”` : `New ${noun}`}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {action && action.usedBy.length > 0 && (
            <Alert severity="info">
              Used by {action.usedBy.length === 1 ? 'the workflow' : `${action.usedBy.length} workflows:`} {action.usedBy.map((w) => `“${w.name}”`).join(', ')}. Changes apply to {action.usedBy.length === 1 ? 'it' : 'all of them'} from their next run.
            </Alert>
          )}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} sx={{ flex: 1 }} slotProps={{ htmlInput: { maxLength: 100 } }} />
            <TextField select label="Module" value={moduleName} disabled={!!action || !!fixedModule} onChange={(e) => pickModule(e.target.value)} sx={{ minWidth: 180 }}>
              {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
            </TextField>
          </Stack>
          <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <Divider />
          {module && 'updates' in config && <FieldUpdateEditor module={module} action={config} onChange={setConfig} />}
          {module && 'templateId' in config && <EmailEditor module={module} action={config} templates={templates.data ?? []} onChange={setConfig} />}
          {errors.length > 0 && <Alert severity="error"><Box component="ul" sx={{ m: 0, pl: 2 }}>{errors.map((e) => <li key={e}>{e}</li>)}</Box></Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" loading={save.isPending} onClick={onSave}>{action ? 'Save' : 'Create'}</Button>
      </DialogActions>
    </Dialog>
  );
}

const NEW = '__new__';

/** Workflow step: choose a saved action of the module, create one, or edit the chosen one. */
export function SavedActionPicker({ type, module, modules, value, onChange }: { type: SavedActionType; module: ModuleDef; modules: ModuleDef[]; value: string; onChange: (id: string) => void }) {
  const { can } = useAuth();
  const saved = useSavedActions();
  const templates = useEmailTemplates();
  const [dialog, setDialog] = useState<{ action: SavedAction | null } | null>(null);
  const options = (saved.data ?? []).filter((a) => a.module === module.name && a.type === type);
  const current = options.find((a) => a.id === value);
  const noun = SAVED_LABELS[type].one;
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <TextField select size="small" label={noun[0]!.toUpperCase() + noun.slice(1)} value={current ? value : ''} sx={{ flex: 1, minWidth: 0 }}
          onChange={(e) => (e.target.value === NEW ? setDialog({ action: null }) : onChange(e.target.value))}
          helperText={value && !current && saved.isSuccess ? `This ${noun} no longer exists; choose another.` : undefined} error={!!value && !current && saved.isSuccess}>
          {options.map((a) => <MenuItem key={a.id} value={a.id}>{a.name}</MenuItem>)}
          {can('automation:create') && <MenuItem value={NEW} sx={{ color: 'primary.main' }}><Add fontSize="small" sx={{ mr: 1 }} />New {noun}…</MenuItem>}
        </TextField>
        {current && can('automation:update') && (
          <Tooltip title={`Edit ${noun}`}>
            <IconButton aria-label={`Edit ${current.name}`} onClick={() => setDialog({ action: current })}><EditOutlined /></IconButton>
          </Tooltip>
        )}
      </Stack>
      {current && (
        <Typography variant="body2" color="text.secondary">
          {summarizeSaved(current, module, templates.data ?? [])}
          {current.usedBy.length > 1 && ` · shared by ${current.usedBy.length} workflows`}
        </Typography>
      )}
      {!options.length && saved.isSuccess && <Typography variant="body2" color="text.secondary">{module.displayName} has no saved {noun} yet. Choose “New {noun}…” to create one.</Typography>}
      <SavedActionDialog open={!!dialog} type={type} action={dialog?.action ?? null} modules={modules} module={module.name} onClose={() => setDialog(null)} onSaved={(a) => onChange(a.id)} />
    </Stack>
  );
}

/** Automation page tab listing one kind of saved action. */
export function SavedActionsTab({ type, modules }: { type: SavedActionType; modules: ModuleDef[] }) {
  const { can } = useAuth();
  const saved = useSavedActions();
  const templates = useEmailTemplates();
  const remove = useDeleteSavedAction();
  const notify = useNotify();
  const [editing, setEditing] = useState<{ action: SavedAction | null } | null>(null);
  const [deleting, setDeleting] = useState<SavedAction | null>(null);
  const rows = (saved.data ?? []).filter((a) => a.type === type);
  const { one, many } = SAVED_LABELS[type];
  return (
    <>
      <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography color="text.secondary">
          {type === 'field_update' ? 'Field updates set fields of the record that fired a workflow.' : 'Email notifications send a template to the record’s email addresses or its owner.'} Save one once and use it in any workflow of its module.
        </Typography>
        {can('automation:create') && <Button variant="contained" startIcon={<Add />} sx={{ flexShrink: 0 }} onClick={() => setEditing({ action: null })}>New {one}</Button>}
      </Stack>
      <Card variant="outlined">
        {saved.isLoading && <LinearProgress />}
        {saved.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(saved.error)}</Alert>}
        <TableContainer>
          <Table size="small" aria-label={many}>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>What it does</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Used by</TableCell>
                <TableCell align="right"><span className="sr-only">Actions</span></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id} hover>
                  <TableCell>
                    <Link component="button" onClick={() => setEditing({ action: a })} sx={{ fontWeight: 600, textAlign: 'left' }}>{a.name}</Link>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{a.moduleName}{a.description ? ` · ${a.description}` : ''}</Typography>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{summarizeSaved(a, modules.find((m) => m.name === a.module), templates.data ?? [])}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                    {a.usedBy.length
                      ? a.usedBy.map((w, i) => <span key={w.id}>{i > 0 && ', '}<Link component={RouterLink} to={`/settings/automation/workflows/${w.id}`}>{w.name}</Link></span>)
                      : '—'}
                  </TableCell>
                  <TableCell align="right">
                    {can('automation:delete') && (
                      <Tooltip title={a.usedBy.length ? 'Used by a workflow' : 'Delete'}>
                        <span><IconButton size="small" aria-label={`Delete ${a.name}`} disabled={a.usedBy.length > 0} onClick={() => setDeleting(a)}><DeleteOutline fontSize="small" /></IconButton></span>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {saved.isSuccess && !rows.length && (
                <TableRow><TableCell colSpan={4} align="center" sx={{ py: 6, color: 'text.secondary' }}>No {many.toLowerCase()} yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      <SavedActionDialog open={!!editing} type={type} action={editing?.action ?? null} modules={modules} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        destructive
        loading={remove.isPending}
        title={`Delete the ${one} “${deleting?.name}”?`}
        message="This cannot be undone."
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutateAsync(deleting!.id).then(() => notify(`${deleting!.name} deleted`), (e) => notify(errorMessage(e), 'error')).finally(() => setDeleting(null))}
      />
    </>
  );
}
