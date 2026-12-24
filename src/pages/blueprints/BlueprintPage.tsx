/**
 * /settings/blueprints/:id: the blueprint designer (BP-2), its settings
 * (name, description, criteria) and its run history (BP-11).
 */
import { Fragment, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  LinearProgress, MenuItem, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField,
  Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import AutoFixHighOutlined from '@mui/icons-material/AutoFixHighOutlined';
import FilterListOutlined from '@mui/icons-material/FilterListOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import { useLayouts } from '../../api/builder';
import { useBlueprint, useDeleteBlueprint, useUpdateBlueprint, type BlueprintChanges } from '../../api/blueprints';
import { errorDetails, errorMessage } from '../../api/client';
import { useRoles, useUserOptions } from '../../api/hooks';
import { useModules } from '../../api/records';
import type { Blueprint, BlueprintState, BlueprintTransition } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { autoLayout, describeFrom, STATE_DRAG_TYPE, transitionColor } from './flow';
import { BlueprintRuns } from './BlueprintRuns';
import { CriteriaEditor } from './CriteriaEditor';
import { roleList, rolesByLayout } from './layoutUse';
import { describeWho, TransitionPanel } from './TransitionPanel';

const BlueprintCanvas = lazy(() => import('./BlueprintCanvas'));
const MAX_STATES = 50;
const MAX_TRANSITIONS = 100;
/** The canvas fills the screen below the page header (the designer is a full-page view). */
const CANVAS_HEIGHT = 'max(520px, calc(100vh - 250px))';

interface Draft {
  name: string;
  description: string;
  criteria: Blueprint['criteria'];
  states: BlueprintState[];
  transitions: BlueprintTransition[];
}
type Selection = { kind: 'state' | 'transition'; id: string } | null;

const toDraft = (b: Blueprint): Draft => ({ name: b.name, description: b.description ?? '', criteria: b.criteria, states: b.states, transitions: b.transitions });
const newId = () => `t_${Math.random().toString(36).slice(2, 10)}`;
const newTransition = (label: string, from: string[] | null, to: string): BlueprintTransition => ({
  id: newId(), label, from, to, common: from === null,
  before: { owner: false, userIds: [], roleIds: [], criteria: [] },
  during: { fields: [], note: 'off' },
  after: { actions: [] },
});

export function BlueprintPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotify();
  const { can } = useAuth();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('md'));
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'design';
  const bp = useBlueprint(id);
  const modules = useModules();
  const users = useUserOptions();
  const roles = useRoles(can('roles:read'));
  const layouts = useLayouts(bp.data?.module.name ?? '', !!bp.data);
  const update = useUpdateBlueprint(id!);
  const remove = useDeleteBlueprint();
  const editable = can('blueprints:update');

  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [connecting, setConnecting] = useState<{ from: string; to: string; label: string } | null>(null);
  const [removingState, setRemovingState] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingCriteria, setEditingCriteria] = useState(false);
  const fullScreen = useFullScreenDialog();

  useEffect(() => {
    if (bp.data) setDraft(toDraft(bp.data));
  }, [bp.data?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const module = useMemo(() => modules.data?.find((m) => m.name === bp.data?.module.name), [modules.data, bp.data?.module.name]);
  if (bp.isLoading || modules.isLoading || (bp.data && !draft)) return <LinearProgress />;
  if (bp.isError) return <Alert severity="error">{errorMessage(bp.error)}</Alert>;
  if (!bp.data || !draft) return null;
  if (!module) return <Alert severity="warning">The module of this blueprint is not available to you.</Alert>;

  const b = bp.data;
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(b));
  const values = b.field.values;
  const stateValues = draft.states.map((s) => s.value);
  const palette = values.filter((v) => !stateValues.includes(v));
  // Phones get the lists instead of the canvas.
  const listOnly = phone;
  const people = (users.data ?? []).map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}` }));
  const roleNames = (roles.data ?? []).map((r) => ({ id: r.id, name: r.displayName }));

  // UX-24: new records belong to their creator's layout, so say who starts records in this one.
  const byLayout = layouts.data && roles.data ? rolesByLayout(layouts.data, roles.data, b.module.name) : null;
  const creators = byLayout?.get(b.layout.id) ?? [];
  const elsewhere = byLayout ? [...byLayout.entries()].filter(([lid, rs]) => lid !== b.layout.id && rs.length).map(([lid, rs]) => ({ layout: layouts.data!.find((l) => l.id === lid)!.name, roles: rs })) : [];
  const noun = module.displayName.toLowerCase();
  const moveHint = <>Records can be moved to another layout from their page (<em>Record info → Layout → Change</em>).</>;
  const others = elsewhere.map((e) => <Fragment key={e.layout}> {roleList(e.roles)} create theirs in <strong>{e.layout}</strong>.</Fragment>);
  // Warn only when nobody creates records in this layout, so new records never follow the blueprint.
  const layoutNote = byLayout && !creators.length && (
    <Alert severity="warning" sx={{ mb: 2 }} data-testid="layout-note">
      No role creates {noun} in the {b.layout.name.toLowerCase()}, so new {noun} won't follow this blueprint.{others} {moveHint}
    </Alert>
  );
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setTransition = (t: BlueprintTransition) => set({ transitions: draft.transitions.map((x) => (x.id === t.id ? t : x)) });
  const addState = (value: string, x?: number, y?: number) => {
    if (stateValues.includes(value) || draft.states.length >= MAX_STATES) return;
    // Without a drop position: next to the rightmost state, so it shows near the others.
    const last = draft.states.reduce<BlueprintState | null>((m, s) => (!m || s.x > m.x ? s : m), null);
    const pos = x !== undefined ? { x, y: y! } : last ? { x: last.x + 220, y: last.y } : { x: 0, y: 0 };
    set({ states: [...draft.states, { value, start: draft.states.length === 0, ...pos }] });
    setSelected({ kind: 'state', id: value });
  };
  const doRemoveState = (value: string) => {
    set({
      states: draft.states.filter((s) => s.value !== value),
      transitions: draft.transitions
        .filter((t) => t.to !== value)
        .map((t) => (t.from ? { ...t, from: t.from.filter((f) => f !== value) } : t))
        .filter((t) => t.from === null || t.from.length > 0),
    });
    setSelected(null);
    setRemovingState(null);
  };
  const addTransition = (from: string[] | null, to: string, label?: string) => {
    if (draft.transitions.length >= MAX_TRANSITIONS) return notify(`A blueprint has at most ${MAX_TRANSITIONS} transitions`, 'error');
    const t = newTransition(label?.trim() || `Transition ${draft.transitions.length + 1}`, from, to);
    set({ transitions: [...draft.transitions, t] });
    setSelected({ kind: 'transition', id: t.id });
  };
  const affected = (value: string) => draft.transitions.filter((t) => t.to === value || (t.from?.length === 1 && t.from[0] === value));

  const persist = async (changes: BlueprintChanges, done: string) => {
    setProblems([]);
    try {
      await update.mutateAsync(changes);
      notify(done);
      return true;
    } catch (err) {
      const details = errorDetails(err);
      setProblems(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
      return false;
    }
  };
  const saveDraft = () => persist({ name: draft.name.trim(), description: draft.description.trim() || null, criteria: draft.criteria, states: draft.states, transitions: draft.transitions }, 'Blueprint saved');
  const doDelete = async () => {
    try {
      await remove.mutateAsync(b.id);
      notify('Blueprint deleted');
      navigate('/settings/blueprints');
    } catch (err) {
      notify(errorMessage(err), 'error');
      setConfirmDelete(false);
    }
  };

  const selectedState = selected?.kind === 'state' ? draft.states.find((s) => s.value === selected.id) : undefined;
  const selectedTransition = selected?.kind === 'transition' ? draft.transitions.find((t) => t.id === selected.id) : undefined;

  const panel = (
    <Card variant="outlined" component="aside" aria-label="Selection" sx={{ gridArea: 'selection', minWidth: 0, ...(listOnly ? {} : { overflowY: { lg: 'auto' } }) }}>
      <CardContent>
        {selectedTransition ? (
          <>
          <Stack direction="row" sx={{ alignItems: 'center', mb: 1.5 }}>
            <Typography variant="overline" color="text.secondary" sx={{ flex: 1, lineHeight: 1.5 }}>Transition</Typography>
            <Tooltip title="Close, back to the blueprint's details">
              <IconButton size="small" aria-label="Close transition" onClick={() => setSelected(null)}><Close fontSize="small" /></IconButton>
            </Tooltip>
          </Stack>
          <TransitionPanel
            module={module}
            modules={modules.data ?? []}
            field={b.field.name}
            stateValues={stateValues}
            transition={selectedTransition}
            editable={editable}
            onChange={setTransition}
            onDelete={() => { set({ transitions: draft.transitions.filter((t) => t.id !== selectedTransition.id) }); setSelected(null); }}
          />
          </>
        ) : selectedState ? (
          <Stack spacing={2}>
            <Typography variant="h6" component="h2">{selectedState.value}</Typography>
            <Typography variant="body2" color="text.secondary">{b.counts[selectedState.value] ?? 0} record(s) in this state.</Typography>
            <FormControlLabel
              control={<Switch checked={selectedState.start} disabled={!editable} onChange={(e) => set({ states: draft.states.map((s) => (s.value === selectedState.value ? { ...s, start: e.target.checked } : s)) })} />}
              label="Start state: new records may start here"
            />
            {editable && (
              <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
                <Button startIcon={<Add />} disabled={draft.states.length < 2} onClick={() => addTransition([selectedState.value], stateValues.find((v) => v !== selectedState.value)!)}>Transition from here</Button>
                <Button color="error" startIcon={<DeleteOutline />} onClick={() => setRemovingState(selectedState.value)}>Remove state</Button>
              </Stack>
            )}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {listOnly ? 'Choose a state or a transition to see its settings.' : 'Drag values onto the canvas to add states. Draw an arrow from one state to another to add a transition. Click a state or an arrow to see its settings.'}
          </Typography>
        )}
      </CardContent>
    </Card>
  );

  const lists = (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1 }}>States</Typography>
          <TableContainer>
            <Table size="small" aria-label="States">
              <TableHead><TableRow><TableCell>Value</TableCell><TableCell>Start</TableCell><TableCell align="right">Records</TableCell><TableCell /></TableRow></TableHead>
              <TableBody>
                {draft.states.map((s) => (
                  <TableRow key={s.value} hover selected={selected?.kind === 'state' && selected.id === s.value}>
                    <TableCell><Button size="small" onClick={() => setSelected({ kind: 'state', id: s.value })}>{s.value}</Button></TableCell>
                    <TableCell>
                      <Switch size="small" checked={s.start} disabled={!editable} slotProps={{ input: { 'aria-label': `${s.value} is a start state` } }}
                        onChange={(e) => set({ states: draft.states.map((x) => (x.value === s.value ? { ...x, start: e.target.checked } : x)) })} />
                    </TableCell>
                    <TableCell align="right">{b.counts[s.value] ?? 0}</TableCell>
                    <TableCell align="right">
                      {editable && <IconButton size="small" aria-label={`Remove ${s.value}`} onClick={() => setRemovingState(s.value)}><DeleteOutline fontSize="small" /></IconButton>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {editable && palette.length > 0 && (
            <TextField select size="small" label="Add a state" value="" sx={{ mt: 1.5, minWidth: 200 }} onChange={(e) => addState(e.target.value)}>
              {palette.map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
            </TextField>
          )}
        </CardContent>
      </Card>
      <Card variant="outlined">
        <CardContent>
          <Stack direction="row" sx={{ alignItems: 'center', mb: 1 }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, flex: 1 }}>Transitions</Typography>
            {editable && <Button size="small" startIcon={<Add />} disabled={draft.states.length < 2} onClick={() => addTransition([stateValues[0]!], stateValues[1]!)}>Add transition</Button>}
          </Stack>
          <TableContainer>
            <Table size="small" aria-label="Transitions">
              <TableHead><TableRow><TableCell>Label</TableCell><TableCell>From</TableCell><TableCell>To</TableCell><TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Who</TableCell></TableRow></TableHead>
              <TableBody>
                {draft.transitions.map((t) => (
                  <TableRow key={t.id} hover selected={selected?.kind === 'transition' && selected.id === t.id}>
                    <TableCell><Button size="small" startIcon={<Box component="span" aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: transitionColor(t) }} />} onClick={() => setSelected({ kind: 'transition', id: t.id })}>{t.label || '(no label)'}</Button></TableCell>
                    <TableCell>{describeFrom(t)}</TableCell>
                    <TableCell>{t.to}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{describeWho(t, people, roleNames)}</TableCell>
                  </TableRow>
                ))}
                {!draft.transitions.length && <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">No transitions yet.</Typography></TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Stack>
  );

  const runs = tab === 'runs';
  const showTab = (t: 'runs' | null) => setParams(t ? { tab: t } : {}, { replace: true });
  const criteriaCount = draft.criteria.length;

  // Right, top (Figma "Blueprint Details"): name, description, the field's values to add as states, and criteria.
  const details = (
    <Card variant="outlined" component="section" aria-label="Blueprint details" sx={{ gridArea: 'details', minWidth: 0 }}>
      <CardContent sx={{ '&:last-child': { pb: 2 } }}>
        <Stack spacing={1.5} component="fieldset" disabled={!editable} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
          <TextField label="Name" size="small" required value={draft.name} onChange={(e) => set({ name: e.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} />
          <TextField label="Description" size="small" multiline minRows={2} maxRows={4} value={draft.description} onChange={(e) => set({ description: e.target.value })} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <Box component="section" aria-label="Available states" sx={{ bgcolor: 'grey.100', borderRadius: 1, p: 1.5 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Available states</Typography>
            <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
              {palette.map((v) => (
                <Chip
                  key={v}
                  label={v}
                  variant="outlined"
                  size="small"
                  draggable={editable && !listOnly}
                  onDragStart={(e) => e.dataTransfer.setData(STATE_DRAG_TYPE, v)}
                  onDelete={editable ? () => addState(v) : undefined}
                  deleteIcon={<Add aria-label={`Add ${v} as a state`} />}
                  sx={{ bgcolor: 'background.paper', cursor: editable && !listOnly ? 'grab' : 'default' }}
                />
              ))}
              {!palette.length && <Typography variant="caption" color="text.secondary">Every value of {b.field.label} is a state.</Typography>}
            </Stack>
            {editable && palette.length > 0 && (
              <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
                {listOnly ? 'Select + to add a value as a state.' : 'Drag a value onto the canvas, or select +.'}
              </Typography>
            )}
          </Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 0 }}>
              {criteriaCount ? `Records matching ${criteriaCount} criteri${criteriaCount === 1 ? 'on' : 'a'} follow it` : `Every ${module.singularName.toLowerCase()} of the layout follows it`}
            </Typography>
            <Button size="small" startIcon={<FilterListOutlined />} onClick={() => setEditingCriteria(true)}>Criteria</Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );

  return (
    <>
      <PageHeader
        title={b.name}
        subtitle={`${b.module.displayName} · ${b.layout.name} · ${b.field.label}`}
        actions={
          <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            {dirty && <Chip size="small" color="info" variant="outlined" label="Unsaved changes" />}
            <Button variant="outlined" startIcon={runs ? <AccountTreeOutlined /> : <HistoryOutlined />} onClick={() => showTab(runs ? null : 'runs')}>{runs ? 'Designer' : 'Run history'}</Button>
            {/* Switched on and off from the Blueprints list. */}
            <Tooltip title={b.isActive ? 'Changes apply as soon as they are saved. Switch it off in the Blueprints list.' : 'Switch it on in the Blueprints list.'}>
              <Chip label={b.isActive ? 'Active' : 'Off'} color={b.isActive ? 'success' : 'default'} variant="outlined" />
            </Tooltip>
            {editable && <Button variant="contained" disabled={!dirty} loading={update.isPending} onClick={saveDraft}>Save</Button>}
            {can('blueprints:delete') && <Button color="error" startIcon={<DeleteOutline />} onClick={() => setConfirmDelete(true)}>Delete</Button>}
          </Stack>
        }
      />
      {problems.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setProblems([])}>
          <Box component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p, i) => <li key={i}>{p}</li>)}</Box>
        </Alert>
      )}
      {layoutNote}

      {runs ? (
        <BlueprintRuns blueprint={b} />
      ) : (
        <>
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            alignItems: listOnly ? 'start' : 'stretch',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(340px, 400px)' },
            // A selected transition gets the whole right column: the details card steps aside.
            gridTemplateRows: { lg: selectedTransition ? 'minmax(0, 1fr)' : 'auto minmax(0, 1fr)' },
            gridTemplateAreas: selectedTransition
              ? { xs: '"designer" "selection"', lg: '"designer selection"' }
              : { xs: '"details" "designer" "selection"', lg: '"designer details" "designer selection"' },
            // Canvas view: both columns are exactly as tall as the canvas; the selection scrolls.
            ...(listOnly ? {} : { height: { lg: CANVAS_HEIGHT } }),
          }}
        >
          <Box sx={{ gridArea: 'designer', minWidth: 0, position: 'relative' }}>
            {listOnly ? lists : (
              <>
              {/* Over the canvas's top left corner, so the canvas keeps the whole column. */}
              <Stack direction="row" spacing={1} sx={{ position: 'absolute', top: 8, left: 8, zIndex: 5, alignItems: 'center', bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 1, px: 1, py: 0.25 }}>
                {editable && (
                  <Tooltip title="Place states in columns, from the start states">
                    <span><Button size="small" startIcon={<AutoFixHighOutlined />} disabled={!draft.states.length} onClick={() => set({ states: autoLayout(draft.states, draft.transitions) })}>Auto layout</Button></span>
                  </Tooltip>
                )}
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{draft.states.length} states · {draft.transitions.length} transitions</Typography>
              </Stack>
              <Suspense fallback={<Box sx={{ display: 'grid', placeItems: 'center', height: CANVAS_HEIGHT }}><CircularProgress /></Box>}>
                <BlueprintCanvas
                  states={draft.states}
                  transitions={draft.transitions}
                  counts={b.counts}
                  editable={editable}
                  selected={selected}
                  onSelect={setSelected}
                  onMove={(value, x, y) => set({ states: draft.states.map((s) => (s.value === value ? { ...s, x, y } : s)) })}
                  onConnect={(from, to) => setConnecting({ from, to, label: '' })}
                  onDropValue={addState}
                  height={CANVAS_HEIGHT}
                  label={`Flowchart of ${b.name}: ${draft.states.length} states and ${draft.transitions.length} transitions.`}
                />
              </Suspense>
              </>
            )}
          </Box>
          {!selectedTransition && details}
          {panel}
        </Box>
        </>
      )}

      <Dialog open={editingCriteria} onClose={() => setEditingCriteria(false)} fullWidth maxWidth="md" fullScreen={fullScreen}>
        <DialogTitle>Which records follow it</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Records of the {b.layout.name.toLowerCase()} whose {b.field.label} is one of the states and that match every criterion. Other records keep a freely editable {b.field.label}.
          </Typography>
          <Box component="fieldset" disabled={!editable} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
            <CriteriaEditor module={module} value={draft.criteria} onChange={(criteria) => set({ criteria })} exclude={[b.field.name]} empty={`No criteria: every ${module.singularName.toLowerCase()} of the layout follows it.`} />
          </Box>
        </DialogContent>
        <DialogActions><Button variant="contained" onClick={() => setEditingCriteria(false)}>Done</Button></DialogActions>
      </Dialog>
      <Dialog open={!!connecting} onClose={() => setConnecting(null)} fullWidth maxWidth="xs">
        <DialogTitle>New transition</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>From {connecting?.from} to {connecting?.to}</Typography>
          <TextField autoFocus fullWidth label="Label" value={connecting?.label ?? ''} onChange={(e) => setConnecting((c) => (c ? { ...c, label: e.target.value } : c))} slotProps={{ htmlInput: { maxLength: 50 } }} helperText="The button people press, for example Qualify" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConnecting(null)}>Cancel</Button>
          <Button variant="contained" disabled={!connecting?.label.trim()} onClick={() => { addTransition([connecting!.from], connecting!.to, connecting!.label); setConnecting(null); }}>Add</Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={!!removingState}
        destructive
        title={`Remove ${removingState}?`}
        message={
          removingState && affected(removingState).length
            ? `These transitions are removed with it: ${affected(removingState).map((t) => t.label).join(', ')}. Records keep their values.`
            : 'Records keep their values.'
        }
        confirmLabel="Remove"
        onClose={() => setRemovingState(null)}
        onConfirm={() => removingState && doRemoveState(removingState)}
      />
      <ConfirmDialog
        open={confirmDelete}
        destructive
        loading={remove.isPending}
        title={`Delete ${b.name}?`}
        message={`The ${b.field.label} field becomes freely editable again; records keep their values and their history.`}
        confirmLabel="Delete"
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      />
    </>
  );
}
