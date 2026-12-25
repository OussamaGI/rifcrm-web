/**
 * /settings/wizards/:id: the wizard builder (WIZ-2, WIZ-3, WIZ-12): screens on
 * the left, the selected screen's sections and buttons in the middle, the
 * layout's fields on the right, and a preview.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Checkbox, Chip, Divider, FormControlLabel, IconButton, LinearProgress, Link, List, ListItem, ListItemButton,
  ListItemText, MenuItem, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import AddCircleOutline from '@mui/icons-material/AddCircleOutlineOutlined';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import { errorDetails, errorMessage } from '../../api/client';
import { useLayouts } from '../../api/builder';
import { useFunctions } from '../../api/functions';
import { useRoles } from '../../api/hooks';
import { useModules } from '../../api/records';
import type { FieldDef, ModuleDef, MyWizard, Role, Wizard, WizardScreen } from '../../api/types';
import { useDeleteWizard, useUpdateWizard, useWizard } from '../../api/wizards';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { RecordWizardDialog } from '../../crm/RecordWizardDialog';
import { newSectionId, type LayoutSection } from '../admin/modules/builder';
import { SectionsDesigner } from '../admin/modules/LayoutDesigner';
import { MAX_BUTTONS, ScreenButtons } from './ScreenButtons';

export const MAX_SCREENS = 10;
const MAX_SECTIONS = 10;

type EditScreen = Omit<WizardScreen, 'sections'> & { sections: LayoutSection[] };
interface Draft {
  name: string;
  description: string;
  roleIds: string[];
  allowDrafts: boolean;
  screens: EditScreen[];
}

let seq = 0;
const newScreenId = () => `s${Date.now().toString(36)}${++seq}`;

const toDraft = (w: Wizard): Draft => ({
  name: w.name,
  description: w.description ?? '',
  roleIds: [...w.roleIds],
  allowDrafts: w.allowDrafts,
  screens: w.screens.map((s) => ({ ...s, labels: s.labels ?? {}, buttons: s.buttons ?? [], sections: s.sections.map((sec) => ({ id: newSectionId(), name: sec.name, fields: [...sec.fields] })) })),
});

const toScreens = (screens: EditScreen[]): WizardScreen[] =>
  screens.map((s) => ({
    id: s.id,
    name: s.name.trim(),
    description: s.description?.trim() || null,
    sections: s.sections.filter((sec) => sec.fields.length).map((sec) => ({ name: sec.name.trim(), fields: sec.fields })),
    labels: s.labels,
    buttons: s.buttons.map((b) => ({ ...b, label: b.label.trim() })),
  }));

/** Same comparison for the saved wizard and the editor (section ids don't count). */
const fingerprint = (d: Draft) => JSON.stringify({ ...d, name: d.name.trim(), description: d.description.trim(), screens: toScreens(d.screens) });

/** Problems that block saving (the API would refuse them). */
function saveProblems(d: Draft): string[] {
  const out: string[] = [];
  if (!d.name.trim()) out.push('The wizard needs a name');
  if (!d.screens.length) out.push('Add at least one screen');
  d.screens.forEach((s) => {
    const label = s.name.trim() || 'A screen';
    if (!s.name.trim()) out.push('Every screen needs a name');
    const names = new Set<string>();
    for (const sec of s.sections.filter((x) => x.fields.length)) {
      const k = sec.name.trim().toLowerCase();
      if (!k) out.push(`${label}: every section needs a name`);
      else if (names.has(k)) out.push(`${label}: two sections are named “${sec.name.trim()}”`);
      names.add(k);
    }
    if (s.sections.filter((x) => x.fields.length).length > MAX_SECTIONS) out.push(`${label}: at most ${MAX_SECTIONS} sections`);
    for (const b of s.buttons) {
      if (!b.label.trim()) out.push(`${label}: every button needs a label`);
      if (b.action === 'goto' && !d.screens.some((x) => x.id === b.screenId && x.id !== s.id)) out.push(`${label}: “${b.label}” needs a screen to go to`);
      if (b.action === 'function' && !b.functionId) out.push(`${label}: “${b.label}” needs a function`);
      if (b.action === 'draft' && !d.allowDrafts) out.push(`${label}: “${b.label}” saves a draft, but drafts are off`);
    }
  });
  return [...new Set(out)];
}

/** What keeps the wizard from being switched on (mirrors the API's activation checks). */
function activationProblems(d: Draft, module: ModuleDef, layoutFields: Set<string>): string[] {
  const out: string[] = [];
  const placed = new Set(d.screens.flatMap((s) => s.sections.flatMap((sec) => sec.fields)));
  const missing = module.fields.filter((f) => f.required && !f.readOnly && layoutFields.has(f.name) && !placed.has(f.name));
  if (missing.length) out.push(`Place every required field on a screen: ${missing.map((f) => f.label).join(', ')}`);
  for (const s of d.screens) if (!s.sections.some((sec) => sec.fields.length)) out.push(`The screen “${s.name || 'Untitled'}” has no fields`);
  if (!d.roleIds.length) out.push('Assign the wizard to at least one role');
  return out;
}

/** The layout's fields: those not on a screen yet, and those on other screens (to bring here). */
function FieldsPanel({ fields, draft, current, onAdd, readOnly }: { fields: FieldDef[]; draft: Draft; current: number; onAdd: (name: string, sectionId: string) => void; readOnly?: boolean }) {
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState('');
  const screen = draft.screens[current];
  const where = new Map<string, number>();
  draft.screens.forEach((s, i) => s.sections.forEach((sec) => sec.fields.forEach((f) => where.set(f, i))));
  const q = search.trim().toLowerCase();
  const shown = fields.filter((f) => !q || f.label.toLowerCase().includes(q));
  const unplaced = shown.filter((f) => !where.has(f.name));
  const elsewhere = shown.filter((f) => where.has(f.name) && where.get(f.name) !== current);
  const targetId = screen?.sections.some((s) => s.id === target) ? target : (screen?.sections.at(-1)?.id ?? '');
  const row = (f: FieldDef, hint: string, action: string) => (
    <ListItem key={f.name} divider secondaryAction={!readOnly && screen && (
      <Tooltip title={action}>
        <IconButton edge="end" size="small" aria-label={`${action}: ${f.label}`} onClick={() => onAdd(f.name, targetId)}><AddCircleOutline fontSize="small" /></IconButton>
      </Tooltip>
    )}>
      <ListItemText primary={<>{f.label}{f.required && !f.readOnly && <Box component="span" sx={{ color: 'error.main' }}> *</Box>}</>} secondary={hint} slotProps={{ primary: { noWrap: true } }} />
    </ListItem>
  );
  return (
    <Card variant="outlined" component="section" aria-labelledby="wizard-fields-title">
      <CardHeader id="wizard-fields-title" title="Fields of the layout" subheader="A field is on one screen at most. Required fields are marked *." slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
      <Divider />
      <CardContent>
        <Stack spacing={2}>
          <TextField size="small" label="Search fields" value={search} onChange={(e) => setSearch(e.target.value)} />
          {screen && screen.sections.length > 1 && (
            <TextField select size="small" label="Add to section" value={targetId} onChange={(e) => setTarget(e.target.value)} disabled={readOnly}>
              {screen.sections.map((s) => <MenuItem key={s.id} value={s.id}>{s.name || 'Untitled section'}</MenuItem>)}
            </TextField>
          )}
          <Box>
            <Typography variant="overline" color="text.secondary">Not on a screen ({unplaced.length})</Typography>
            {unplaced.length ? (
              <List dense disablePadding aria-label="Fields not on a screen" sx={{ maxHeight: 320, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
                {unplaced.map((f) => row(f, f.required && !f.readOnly ? 'Required: place it on a screen' : 'Not shown in the wizard', 'Add to this screen'))}
              </List>
            ) : (
              <Typography variant="body2" color="text.secondary">Every field is on a screen.</Typography>
            )}
          </Box>
          {!!elsewhere.length && (
            <Box>
              <Typography variant="overline" color="text.secondary">On other screens</Typography>
              <List dense disablePadding aria-label="Fields on other screens" sx={{ maxHeight: 240, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
                {elsewhere.map((f) => row(f, `On “${draft.screens[where.get(f.name)!]!.name || 'Untitled'}”`, 'Move to this screen'))}
              </List>
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

export function WizardPage() {
  const { id = '' } = useParams();
  const wizard = useWizard(id);
  const modules = useModules();
  if (wizard.isLoading || modules.isLoading) return <LinearProgress />;
  if (wizard.isError) return <Alert severity="error">{errorMessage(wizard.error)}</Alert>;
  const module = modules.data?.find((m) => m.name === wizard.data?.module.name);
  if (!wizard.data || !module) return <Alert severity="error">This wizard's module is not available.</Alert>;
  return <Builder key={wizard.data.id} wizard={wizard.data} module={module} />;
}

function Builder({ wizard, module }: { wizard: Wizard; module: ModuleDef }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const editable = can('wizards:update');
  const update = useUpdateWizard();
  const remove = useDeleteWizard();
  const roles = useRoles(can('roles:read'));
  const functions = useFunctions(can('functions:read'));
  const layouts = useLayouts(module.name, can('modules:read'));
  const [draft, setDraft] = useState<Draft>(() => toDraft(wizard));
  const [current, setCurrent] = useState(0);
  const [serverProblems, setServerProblems] = useState<string[]>([]);
  const [previewing, setPreviewing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const saved = useMemo(() => fingerprint(toDraft(wizard)), [wizard]);
  const dirty = fingerprint(draft) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const layoutFieldNames = useMemo(() => new Set(wizard.layoutSections.flatMap((s) => s.fields)), [wizard.layoutSections]);
  const layoutFields = useMemo(() => wizard.layoutSections.flatMap((s) => s.fields).map((n) => module.fields.find((f) => f.name === n)).filter((f): f is FieldDef => !!f), [wizard.layoutSections, module.fields]);
  const fns = (functions.data ?? []).filter((f) => f.category === 'automation' && f.module === module.name);
  const blocking = saveProblems(draft);
  const activation = activationProblems(draft, module, layoutFieldNames);
  const screen = draft.screens[current];

  const set = (changes: Partial<Draft>) => setDraft((d) => ({ ...d, ...changes }));
  const setScreen = (i: number, changes: Partial<EditScreen>) => setDraft((d) => ({ ...d, screens: d.screens.map((s, j) => (j === i ? { ...s, ...changes } : s)) }));
  const addScreen = () => {
    setDraft((d) => ({ ...d, screens: [...d.screens, { id: newScreenId(), name: `Screen ${d.screens.length + 1}`, description: null, sections: [{ id: newSectionId(), name: 'Details', fields: [] }], labels: {}, buttons: [] }] }));
    setCurrent(draft.screens.length);
  };
  const moveScreen = (i: number, dir: -1 | 1) => {
    setDraft((d) => {
      const screens = [...d.screens];
      [screens[i], screens[i + dir]] = [screens[i + dir]!, screens[i]!];
      return { ...d, screens };
    });
    setCurrent(i + dir);
  };
  const usedAsTarget = (sid: string) => draft.screens.filter((s) => s.buttons.some((b) => b.action === 'goto' && b.screenId === sid)).map((s) => s.name);
  const removeScreen = (i: number) => {
    const s = draft.screens[i]!;
    const users = usedAsTarget(s.id);
    if (users.length) {
      notify(`Change the buttons that go to “${s.name}” first (on ${users.join(', ')})`, 'error');
      return;
    }
    setDraft((d) => ({ ...d, screens: d.screens.filter((_, j) => j !== i) }));
    setCurrent(Math.max(0, Math.min(current, draft.screens.length - 2)));
  };
  /** Puts a field on the current screen, taking it off any other. */
  const addField = (name: string, sectionId: string) => {
    setDraft((d) => ({
      ...d,
      screens: d.screens.map((s, i) => {
        const sections = s.sections.map((sec) => ({ ...sec, fields: sec.fields.filter((f) => f !== name) }));
        if (i !== current) return { ...s, sections };
        const target = sections.find((sec) => sec.id === sectionId) ?? sections.at(-1);
        if (!target) return { ...s, sections: [{ id: newSectionId(), name: 'Details', fields: [name] }] };
        return { ...s, sections: sections.map((sec) => (sec.id === target.id ? { ...sec, fields: [...sec.fields, name] } : sec)) };
      }),
    }));
  };

  const onSave = async () => {
    setServerProblems([]);
    try {
      const w = await update.mutateAsync({ id: wizard.id, name: draft.name.trim(), description: draft.description.trim() || null, roleIds: draft.roleIds, allowDrafts: draft.allowDrafts, screens: toScreens(draft.screens) });
      setDraft(toDraft(w));
      notify('Wizard saved');
    } catch (err) {
      const details = errorDetails(err);
      setServerProblems(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
    }
  };

  const previewWizard: MyWizard = {
    id: wizard.id, name: draft.name, description: draft.description, layout: wizard.layout, allowDrafts: draft.allowDrafts,
    screens: toScreens(draft.screens).filter((s) => s.sections.length).map((s) => ({ ...s, buttons: s.buttons.map((b) => ({ ...b, functionLabel: fns.find((f) => f.id === b.functionId)?.label ?? null })) })),
  };
  const selectedRoles = (roles.data ?? []).filter((r) => draft.roleIds.includes(r.id));
  // People get the wizard of their own layout (WIZ-4): roles that use another layout won't see this one.
  const otherLayout = layouts.data
    ? selectedRoles.flatMap((r) => {
        const own = layouts.data.find((l) => !l.isStandard && l.roleIds.includes(r.id));
        const ownId = own?.id ?? 'standard';
        return ownId === wizard.layout.id ? [] : [{ role: r.displayName, layout: own?.name ?? 'Standard layout' }];
      })
    : [];

  return (
    <Box>
      <Link component={RouterLink} to="/settings/wizards" onClick={(e) => { if (dirty) { e.preventDefault(); setLeaving(true); } }} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
        <ArrowBack fontSize="small" /> Wizards
      </Link>
      <PageHeader
        title={draft.name || 'Untitled wizard'}
        subtitle={`${wizard.module.displayName} · ${wizard.layout.name}`}
        actions={
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            {dirty && <Chip size="small" color="info" variant="outlined" label="Unsaved changes" />}
            <Tooltip title={wizard.isActive ? 'People with its roles use it. Switch it off from the list of wizards.' : 'Switch it on from the list of wizards.'}>
              <Chip size="small" variant="outlined" color={wizard.isActive ? 'success' : 'default'} label={wizard.isActive ? 'Active' : 'Off'} />
            </Tooltip>
            <Button onClick={() => setPreviewing(true)} disabled={!previewWizard.screens.length}>Preview</Button>
            {editable && <Button variant="contained" disabled={!dirty || blocking.length > 0} loading={update.isPending} onClick={onSave}>Save</Button>}
            {can('wizards:delete') && (
              <Tooltip title="Delete wizard"><IconButton aria-label="Delete wizard" onClick={() => setConfirmDelete(true)}><DeleteOutline /></IconButton></Tooltip>
            )}
          </Stack>
        }
      />
      <Stack spacing={1} sx={{ mb: 2 }}>
        {serverProblems.length > 0 && (
          <Alert severity="error" onClose={() => setServerProblems([])}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>The wizard wasn't saved:</Typography>
            <Box component="ul" sx={{ m: 0, pl: 2 }}>{serverProblems.map((p, i) => <li key={i}>{p}</li>)}</Box>
          </Alert>
        )}
        {blocking.length > 0 && <Alert severity="error">{blocking.join('. ')}.</Alert>}
        {otherLayout.length > 0 && (
          <Alert severity="info" data-testid="other-layout">
            {otherLayout.map((o) => `${o.role} uses the layout “${o.layout}”`).join('; ')} for {module.displayName}, so people with {otherLayout.length === 1 ? 'that role' : 'those roles'} don't get this wizard, which is built on “{wizard.layout.name}”.
          </Alert>
        )}
        {activation.length > 0 && (
          <Alert severity={wizard.isActive ? 'error' : 'warning'} data-testid="activation-problems">
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{wizard.isActive ? 'An active wizard must be ready: fix these to save' : 'Before switching it on'}:</Typography>
            <Box component="ul" sx={{ m: 0, pl: 2 }}>{activation.map((p, i) => <li key={i}>{p}</li>)}</Box>
          </Alert>
        )}
      </Stack>

      <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '260px minmax(0, 1fr)', lg: '260px minmax(0, 1fr) 320px' } }}>
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Card variant="outlined" component="section" aria-labelledby="wizard-screens-title">
            <CardHeader id="wizard-screens-title" title="Screens" subheader={`${draft.screens.length} of ${MAX_SCREENS}`} slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
            <Divider />
            <List dense aria-label="Screens" disablePadding>
              {draft.screens.map((s, i) => (
                <ListItem key={s.id} disablePadding divider secondaryAction={editable && (
                  <Stack direction="row">
                    <IconButton size="small" aria-label={`Move ${s.name || 'screen'} up`} disabled={i === 0} onClick={() => moveScreen(i, -1)}><ArrowUpward fontSize="inherit" /></IconButton>
                    <IconButton size="small" aria-label={`Move ${s.name || 'screen'} down`} disabled={i === draft.screens.length - 1} onClick={() => moveScreen(i, 1)}><ArrowDownward fontSize="inherit" /></IconButton>
                    <IconButton size="small" aria-label={`Delete screen ${s.name || i + 1}`} disabled={draft.screens.length === 1} onClick={() => removeScreen(i)}><DeleteOutline fontSize="inherit" /></IconButton>
                  </Stack>
                )}>
                  <ListItemButton selected={i === current} onClick={() => setCurrent(i)} sx={{ pr: editable ? 13 : 2 }}>
                    <ListItemText primary={`${i + 1}. ${s.name || 'Untitled'}`} secondary={`${s.sections.reduce((n, sec) => n + sec.fields.length, 0)} fields${s.buttons.length ? ` · ${s.buttons.length} button${s.buttons.length === 1 ? '' : 's'}` : ''}`}
                      slotProps={{ primary: { noWrap: true } }} />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
            {editable && <Box sx={{ p: 1 }}><Button startIcon={<Add />} onClick={addScreen} disabled={draft.screens.length >= MAX_SCREENS}>Add screen</Button></Box>}
          </Card>
          <Card variant="outlined" component="section" aria-labelledby="wizard-details-title">
            <CardHeader id="wizard-details-title" title="Wizard details" slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
            <Divider />
            <CardContent>
              <Stack spacing={2}>
                <TextField size="small" label="Name" required value={draft.name} disabled={!editable} onChange={(e) => set({ name: e.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} />
                <TextField size="small" label="Description" multiline minRows={2} value={draft.description} disabled={!editable} onChange={(e) => set({ description: e.target.value })} slotProps={{ htmlInput: { maxLength: 500 } }} />
                {can('roles:read') && (
                  <Autocomplete multiple size="small" disableCloseOnSelect disabled={!editable} options={roles.data ?? []} value={selectedRoles} getOptionLabel={(r: Role) => r.displayName}
                    isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, v) => set({ roleIds: v.map((r) => r.id) })}
                    renderOption={(props, r, { selected }) => <li {...props} key={r.id}><Checkbox size="small" checked={selected} sx={{ mr: 1 }} />{r.displayName}</li>}
                    renderInput={(p) => <TextField {...p} label="Roles" helperText={`People with these roles who use the ${wizard.layout.name.toLowerCase().startsWith('standard') ? 'standard layout' : `layout “${wizard.layout.name}”`} get the wizard.`} />} />
                )}
                <FormControlLabel control={<Switch checked={draft.allowDrafts} disabled={!editable} onChange={(e) => set({ allowDrafts: e.target.checked })} />} label="People can save drafts" />
              </Stack>
            </CardContent>
          </Card>
        </Stack>

        {screen ? (
          <Stack spacing={2} sx={{ minWidth: 0 }}>
            <Card variant="outlined" component="section" aria-label={`Screen ${current + 1}`}>
              <CardContent>
                <Stack spacing={2}>
                  <Typography variant="overline" color="text.secondary">Screen {current + 1} of {draft.screens.length}</Typography>
                  <TextField label="Screen name" required value={screen.name} disabled={!editable} error={!screen.name.trim()} onChange={(e) => setScreen(current, { name: e.target.value })}
                    helperText="Shown in the progress indicator" slotProps={{ htmlInput: { maxLength: 60 } }} />
                  <TextField label="Description" value={screen.description ?? ''} disabled={!editable} onChange={(e) => setScreen(current, { description: e.target.value || null })}
                    helperText="Shown under the screen's title (optional)" slotProps={{ htmlInput: { maxLength: 300 } }} />
                  <SectionsDesigner module={module} sections={screen.sections} onChange={(sections) => setScreen(current, { sections })} readOnly={!editable}
                    removable removeRequired removeText="Remove from screen" />
                </Stack>
              </CardContent>
            </Card>
            <Box sx={{ display: { xs: 'block', lg: 'none' } }}>
              <FieldsPanel fields={layoutFields} draft={draft} current={current} onAdd={addField} readOnly={!editable} />
            </Box>
            <ScreenButtons screen={{ ...screen, sections: [] }} screens={toScreens(draft.screens)} functions={fns} allowDrafts={draft.allowDrafts} readOnly={!editable}
              onChange={(changes) => setScreen(current, { ...('labels' in changes ? { labels: changes.labels! } : {}), ...('buttons' in changes ? { buttons: changes.buttons!.slice(0, MAX_BUTTONS) } : {}) })} />
          </Stack>
        ) : (
          <Alert severity="info">Add a screen to start.</Alert>
        )}

        <Box sx={{ display: { xs: 'none', lg: 'block' }, minWidth: 0 }}>
          <FieldsPanel fields={layoutFields} draft={draft} current={current} onAdd={addField} readOnly={!editable} />
        </Box>
      </Box>

      {previewing && (
        <RecordWizardDialog module={{ ...module, sections: wizard.layoutSections }} wizard={previewWizard} open preview onClose={() => setPreviewing(false)} />
      )}
      <ConfirmDialog
        open={confirmDelete}
        destructive
        loading={remove.isPending}
        title={`Delete the wizard “${wizard.name}”?`}
        message={`${wizard.isActive ? 'People using it get the one-page form again. ' : ''}Drafts saved with it stay, and open in the one-page form.`}
        confirmLabel="Delete wizard"
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate(wizard.id, { onSuccess: () => { notify('Wizard deleted'); navigate('/settings/wizards'); }, onError: (e) => notify(errorMessage(e), 'error') })}
      />
      <ConfirmDialog
        open={leaving}
        destructive
        title="Leave without saving?"
        message="Your changes to this wizard will be lost."
        confirmLabel="Discard changes"
        onClose={() => setLeaving(false)}
        onConfirm={() => navigate('/settings/wizards')}
      />
    </Box>
  );
}
