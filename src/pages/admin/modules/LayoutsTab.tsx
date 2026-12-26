import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, LinearProgress, List, ListItem,
  ListItemText, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import AddCircleOutline from '@mui/icons-material/AddCircleOutlineOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import { errorDetails, errorMessage } from '../../../api/client';
import { useDeleteLayoutDef, useLayouts, useSaveLayoutDef } from '../../../api/builder';
import { useLayoutRules } from '../../../api/rules';
import { useBlueprints } from '../../../api/blueprints';
import { useWizards } from '../../../api/wizards';
import { useRoles } from '../../../api/hooks';
import type { LayoutDef, LayoutSectionDef, ModuleDef, Role } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useFullScreenDialog } from '../../../components/useFullScreenDialog';
import { useNotify } from '../../../components/Notifier';
import { TYPE_LABEL, layoutPayload, layoutProblems, newSectionId, toLayout, type LayoutSection } from './builder';
import { FieldDialog } from './FieldDialog';
import { LayoutDesigner, Preview, SectionsDesigner } from './LayoutDesigner';

const STANDARD = 'standard';

/** Fields a user must be able to fill in: required and not read-only. They must be in every layout. */
const requiredNames = (module: ModuleDef) => module.fields.filter((f) => f.required && !f.readOnly).map((f) => f.name);

/** Sections for the editor, with at least one (empty) section to drop fields into. */
const editorSections = (sections: LayoutSectionDef[]): LayoutSection[] => {
  const out = toLayout({ sections });
  return out.length ? out : [{ id: newSectionId(), name: 'Details', fields: [] }];
};

const roleNames = (roles: Role[] | undefined, ids: string[]) => ids.map((id) => roles?.find((r) => r.id === id)?.displayName ?? 'Role');

/** Create a custom layout: blank (required fields only) or as a copy of another layout. */
function NewLayoutDialog({ module, layouts, open, onClose, onCreated }: { module: ModuleDef; layouts: LayoutDef[]; open: boolean; onClose: () => void; onCreated: (l: LayoutDef) => void }) {
  const fullScreen = useFullScreenDialog();
  const save = useSaveLayoutDef(module.name);
  const notify = useNotify();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [source, setSource] = useState('blank');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setDescription('');
    setSource('blank');
    setError(null);
  }, [open]);

  const onCreate = async () => {
    const from = layouts.find((l) => l.id === source);
    const sections = from ? from.sections : [{ name: 'Details', fields: requiredNames(module) }];
    try {
      const created = await save.mutateAsync({ payload: { name: name.trim(), description: description.trim() || null, sections } });
      notify(`Layout “${created.name}” created`);
      onCreated(created);
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      setError(details.length ? details.map((d) => d.message).join('. ') : errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>New layout for {module.displayName}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Layout name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 60 } }} />
          <TextField label="Description" multiline minRows={2} value={description} onChange={(e) => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }}
            helperText="Who the layout is for, for example “Short form for field sales”." />
          <TextField select label="Start from" value={source} onChange={(e) => setSource(e.target.value)}
            helperText="You can add, remove and rearrange fields afterwards, and create new ones.">
            <MenuItem value="blank">Required fields only</MenuItem>
            {layouts.map((l) => <MenuItem key={l.id} value={l.id}>A copy of “{l.name}”</MenuItem>)}
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!name.trim()} loading={save.isPending} onClick={onCreate}>Create layout</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Field palette: fields of the module or of another layout that this layout does not have yet. */
function FieldPalette({ module, layouts, layoutId, sections, onAdd, onNewField, readOnly }: {
  module: ModuleDef;
  layouts: LayoutDef[];
  layoutId: string;
  sections: LayoutSection[];
  onAdd: (fields: string[], sectionId: string) => void;
  onNewField: (sectionId: string) => void;
  readOnly?: boolean;
}) {
  const [source, setSource] = useState('all');
  const [target, setTarget] = useState('');
  const placed = new Set(sections.flatMap((s) => s.fields));
  const byName = new Map(module.fields.map((f) => [f.name, f]));
  const others = layouts.filter((l) => l.id !== layoutId);
  const sourceLayout = others.find((l) => l.id === source);
  const names = sourceLayout ? sourceLayout.sections.flatMap((s) => s.fields) : module.sections.flatMap((s) => s.fields);
  const available = names.filter((n) => byName.has(n) && !placed.has(n));
  const targetId = sections.some((s) => s.id === target) ? target : (sections.at(-1)?.id ?? '');

  return (
    <Card variant="outlined" component="section" aria-labelledby="palette-title">
      <CardHeader id="palette-title" title="Add fields" slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
      <Divider />
      <CardContent>
        <Stack spacing={2}>
          <TextField select size="small" label="Fields from" value={source} onChange={(e) => setSource(e.target.value)}>
            <MenuItem value="all">All fields of the module</MenuItem>
            {others.map((l) => <MenuItem key={l.id} value={l.id}>{l.name}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Add to section" value={targetId} onChange={(e) => setTarget(e.target.value)} disabled={readOnly}>
            {sections.map((s) => <MenuItem key={s.id} value={s.id}>{s.name || 'Untitled section'}</MenuItem>)}
          </TextField>
          {available.length === 0 ? (
            <Typography variant="body2" color="text.secondary">{sourceLayout ? `Every field of “${sourceLayout.name}” is already in this layout.` : 'Every field of the module is already in this layout.'}</Typography>
          ) : (
            <>
              <List dense disablePadding aria-label="Available fields" sx={{ maxHeight: 360, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
                {available.map((n) => {
                  const f = byName.get(n)!;
                  return (
                    <ListItem key={n} divider secondaryAction={!readOnly && (
                      <Tooltip title="Add to layout">
                        <IconButton edge="end" size="small" aria-label={`Add ${f.label}`} onClick={() => onAdd([n], targetId)}><AddCircleOutline fontSize="small" /></IconButton>
                      </Tooltip>
                    )}>
                      <ListItemText primary={f.label} secondary={TYPE_LABEL[f.type]} slotProps={{ primary: { noWrap: true } }} />
                    </ListItem>
                  );
                })}
              </List>
              {!readOnly && <Button size="small" onClick={() => onAdd(available, targetId)}>Add all {available.length}</Button>}
            </>
          )}
          {!readOnly && (
            <>
              <Divider />
              <Button variant="outlined" startIcon={<Add />} onClick={() => onNewField(targetId)}>New field</Button>
              <Typography variant="caption" color="text.secondary">New fields are added to this layout and to the end of the standard layout.</Typography>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Editor for one custom layout: details, roles, sections, a field palette and a preview. */
function CustomLayoutEditor({ module, layout, layouts, readOnly, onDeleted }: { module: ModuleDef; layout: LayoutDef; layouts: LayoutDef[]; readOnly: boolean; onDeleted: () => void }) {
  const { can } = useAuth();
  const notify = useNotify();
  const save = useSaveLayoutDef(module.name);
  const remove = useDeleteLayoutDef(module.name);
  const canReadRoles = can('roles:read');
  const roles = useRoles(canReadRoles);
  const [name, setName] = useState(layout.name);
  const [description, setDescription] = useState(layout.description ?? '');
  const [roleIds, setRoleIds] = useState(layout.roleIds);
  const [sections, setSections] = useState(() => editorSections(layout.sections));
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<'design' | 'preview'>('design');
  const [newFieldIn, setNewFieldIn] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // UX-24: deleting a layout moves its records to the standard layout and deletes its blueprints.
  const layoutBlueprints = useBlueprints({ module: module.name, layoutId: layout.id }, confirmDelete && can('blueprints:read'));
  const moduleWizards = useWizards({ module: module.name }, confirmDelete && can('wizards:read'));
  const layoutWizards = (moduleWizards.data ?? []).filter((w) => w.layout.id === layout.id);
  const layoutRules = useLayoutRules({ module: module.name, layoutId: layout.id }, confirmDelete && can('automation:read'));

  const reset = () => {
    setName(layout.name);
    setDescription(layout.description ?? '');
    setRoleIds(layout.roleIds);
    setSections(editorSections(layout.sections));
    setDirty(false);
    setError(null);
  };
  // Reload after a save or a change elsewhere, unless there are unsaved edits.
  useEffect(() => {
    if (!dirty) reset();
  }, [layout.updatedAt, layout.roleIds.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
  };
  const changeSections = edit(setSections);
  const addFields = (fields: string[], sectionId: string) =>
    changeSections(sections.map((s) => (s.id === sectionId ? { ...s, fields: [...s.fields, ...fields.filter((f) => !s.fields.includes(f))] } : s)));

  const placed = new Set(sections.flatMap((s) => s.fields));
  const missingRequired = module.fields.filter((f) => f.required && !f.readOnly && !placed.has(f.name));
  const problems = [
    ...layoutProblems(sections),
    ...(missingRequired.length ? [`Required fields must be in the layout: ${missingRequired.map((f) => f.label).join(', ')}`] : []),
    ...(name.trim() ? [] : ['Name the layout']),
  ];
  /** Roles currently using another custom layout of this module (assigning them here moves them). */
  const elsewhere = useMemo(() => new Map(layouts.filter((l) => !l.isStandard && l.id !== layout.id).flatMap((l) => l.roleIds.map((r) => [r, l.name] as const))), [layouts, layout.id]);

  const onSave = async () => {
    setError(null);
    try {
      await save.mutateAsync({
        id: layout.id,
        payload: { name: name.trim(), description: description.trim() || null, sections: layoutPayload(sections).sections, ...(canReadRoles ? { roleIds } : {}) },
      });
      setDirty(false);
      notify('Layout saved');
    } catch (err) {
      const details = errorDetails(err);
      setError(details.length ? details.map((d) => d.message).join('. ') : errorMessage(err));
    }
  };

  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Layout name" required value={name} onChange={(e) => edit(setName)(e.target.value)} disabled={readOnly} slotProps={{ htmlInput: { maxLength: 60 } }} sx={{ flex: 1 }} />
              <TextField label="Description" value={description} onChange={(e) => edit(setDescription)(e.target.value)} disabled={readOnly} slotProps={{ htmlInput: { maxLength: 300 } }} sx={{ flex: 2 }} />
            </Stack>
            {canReadRoles ? (
              <Autocomplete
                multiple
                options={(roles.data ?? []).map((r) => r.id)}
                value={roleIds}
                disabled={readOnly}
                onChange={(_, v) => edit(setRoleIds)(v)}
                getOptionLabel={(id) => roleNames(roles.data, [id])[0]!}
                renderOption={(props, id) => {
                  const { key, ...rest } = props as typeof props & { key: string };
                  return (
                    <li key={key} {...rest}>
                      <ListItemText primary={roleNames(roles.data, [id])[0]} secondary={elsewhere.has(id) ? `Uses “${elsewhere.get(id)}” now; assigning moves it here` : undefined} />
                    </li>
                  );
                }}
                renderInput={(params) => <TextField {...params} label="Assigned to roles" helperText="Users with these roles see this layout on forms and record pages. Roles without a custom layout use the standard layout." />}
              />
            ) : (
              <Typography variant="body2" color="text.secondary">Assigned to {layout.roleIds.length} role(s).</Typography>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <ToggleButtonGroup exclusive size="small" value={view} onChange={(_, v) => v && setView(v)} aria-label="Layout view">
          <ToggleButton value="design">Design</ToggleButton>
          <ToggleButton value="preview">Preview</ToggleButton>
        </ToggleButtonGroup>
        {!readOnly && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
            {dirty && <Chip size="small" color="warning" variant="outlined" label="Unsaved changes" />}
            <Button color="error" startIcon={<DeleteOutline />} onClick={() => setConfirmDelete(true)}>Delete</Button>
            <Button disabled={!dirty} onClick={reset}>Discard</Button>
            <Button variant="contained" disabled={!dirty || problems.length > 0} loading={save.isPending} onClick={onSave}>Save layout</Button>
          </Stack>
        )}
      </Stack>
      {problems.length > 0 && <Alert severity="warning">{problems.join('. ')}</Alert>}

      {view === 'preview' ? (
        <Card variant="outlined"><CardContent><Preview module={module} sections={sections} /></CardContent></Card>
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 320px' }, alignItems: 'start' }}>
          <Stack spacing={2} sx={{ minWidth: 0 }}>
            <SectionsDesigner module={module} sections={sections} onChange={changeSections} readOnly={readOnly} removable />
          </Stack>
          <FieldPalette module={module} layouts={layouts} layoutId={layout.id} sections={sections} onAdd={addFields} onNewField={setNewFieldIn} readOnly={readOnly} />
        </Box>
      )}

      <FieldDialog
        module={module}
        field={null}
        open={newFieldIn !== null}
        onClose={() => setNewFieldIn(null)}
        onSaved={(f) => newFieldIn && addFields([f.name], newFieldIn)}
      />
      <ConfirmDialog
        open={confirmDelete}
        destructive
        loading={remove.isPending}
        title={`Delete the layout “${layout.name}”?`}
        message={[
          layout.roleIds.length ? `${roleNames(roles.data, layout.roleIds).join(', ')} will use the standard layout.` : '',
          'Its records move to the standard layout. No fields or data are deleted.',
          layoutBlueprints.data?.length ? `Its blueprints are deleted too: ${layoutBlueprints.data.map((b) => `${b.name}${b.isActive ? ' (active)' : ''}`).join(', ')}.` : '',
          layoutWizards.length ? `Its wizards are deleted too: ${layoutWizards.map((w) => `${w.name}${w.isActive ? ' (active)' : ''}`).join(', ')}.` : '',
          layoutRules.data?.length ? `Its layout rules are deleted too: ${layoutRules.data.map((r) => `${r.name}${r.isActive ? ' (active)' : ''}`).join(', ')}.` : '',
        ].filter(Boolean).join(' ')}
        confirmLabel="Delete layout"
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          remove
            .mutateAsync(layout.id)
            .then(() => { notify('Layout deleted'); onDeleted(); }, (e) => notify(errorMessage(e), 'error'))
            .finally(() => setConfirmDelete(false))
        }
      />
    </Stack>
  );
}

/** Layout tab of the module builder: the standard layout plus custom layouts per role (UX-17). */
export function LayoutsTab({ module, editable }: { module: ModuleDef; editable: boolean }) {
  const [params, setParams] = useSearchParams();
  const { can } = useAuth();
  const layouts = useLayouts(module.name);
  const roles = useRoles(can('roles:read'));
  const [createOpen, setCreateOpen] = useState(false);
  const selectedId = params.get('layout') ?? STANDARD;
  const selected = layouts.data?.find((l) => l.id === selectedId) ?? layouts.data?.[0];

  const select = (id: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id === STANDARD) next.delete('layout');
      else next.set('layout', id);
      return next;
    }, { replace: true });

  if (layouts.isLoading) return <LinearProgress />;
  if (layouts.isError || !selected) return <Alert severity="error">{errorMessage(layouts.error)}</Alert>;

  const assigned = selected.isStandard ? 'Roles without a custom layout' : selected.roleIds.length ? roleNames(roles.data, selected.roleIds).join(', ') : 'No roles yet';

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <TextField select size="small" label="Layout" value={selected.id} onChange={(e) => select(e.target.value)} sx={{ minWidth: 260 }}>
          {layouts.data!.map((l) => (
            <MenuItem key={l.id} value={l.id}>{l.name}{!l.isStandard && ` (${l.roleIds.length} role${l.roleIds.length === 1 ? '' : 's'})`}</MenuItem>
          ))}
        </TextField>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          <strong>Used by:</strong> {assigned}
          {selected.description ? ` · ${selected.description}` : ''}
        </Typography>
        {editable && <Button variant="contained" startIcon={<Add />} onClick={() => setCreateOpen(true)}>New layout</Button>}
      </Stack>

      {selected.isStandard ? (
        <LayoutDesigner module={module} readOnly={!editable} />
      ) : (
        <CustomLayoutEditor key={selected.id} module={module} layout={selected} layouts={layouts.data!} readOnly={!editable} onDeleted={() => select(STANDARD)} />
      )}

      <NewLayoutDialog module={module} layouts={layouts.data!} open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(l) => select(l.id)} />
    </Stack>
  );
}
