import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Checkbox, Chip, Collapse, Divider, FormControlLabel, IconButton, LinearProgress, Link, ListItemIcon, Menu,
  MenuItem, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import AssignmentIndOutlined from '@mui/icons-material/AssignmentIndOutlined';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import ExpandMore from '@mui/icons-material/ExpandMore';
import MailOutline from '@mui/icons-material/MailOutlined';
import PostAddOutlined from '@mui/icons-material/PostAddOutlined';
import CodeOutlined from '@mui/icons-material/CodeOutlined';
import { testWorkflow, useDeleteWorkflow, useSaveWorkflow, useWorkflow, useWorkflowRuns } from '../../api/automation';
import { errorDetails, errorMessage } from '../../api/client';
import { useModules } from '../../api/records';
import type { ModuleDef, RecordEvent, RecordRef, ViewFilter, Workflow, WorkflowAction, WorkflowTestResult, WorkflowTrigger } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { FilterFields } from '../../crm/FilterFields';
import { draftToFilter, emptyDraft, filterToDraft, type FilterDraft } from '../../crm/filters';
import { formatDateTime } from '../../crm/fields';
import { ReferenceInput } from '../../crm/ReferenceInput';
import { CreateRecordEditor } from './ActionEditors';
import { FunctionActionEditor } from './FunctionActionEditor';
import { SavedActionPicker } from './SavedActions';
import { ACTION_LABELS, DATE_TYPES, RESULT_LABELS, SAVED_LABELS, STATUS_COLOR, STATUS_LABEL, describeTrigger } from './helpers';

const MAX_ACTIONS = 10;
const EVENTS: { value: RecordEvent; label: string }[] = [
  { value: 'create', label: 'Created' },
  { value: 'update', label: 'Updated' },
  { value: 'delete', label: 'Deleted' },
];
const ACTION_ICONS = { field_update: <EditNoteOutlined fontSize="small" />, email: <MailOutline fontSize="small" />, create_record: <PostAddOutlined fontSize="small" />, function: <CodeOutlined fontSize="small" />, assign: <AssignmentIndOutlined fontSize="small" /> };

interface Draft {
  name: string;
  description: string;
  module: string;
  isActive: boolean;
  trigger: WorkflowTrigger;
  criteria: (FilterDraft & { key: number })[];
  actions: (WorkflowAction & { key: number })[];
}
let seq = 0;

function toDraft(w: Workflow | undefined, modules: ModuleDef[]): Draft {
  const module = w ? modules.find((m) => m.name === w.module) : undefined;
  return {
    name: w?.name ?? '',
    description: w?.description ?? '',
    module: w?.module ?? '',
    isActive: w?.isActive ?? false,
    trigger: w?.trigger ?? { type: 'record', events: ['create'] },
    criteria: w && module ? w.criteria.map((c) => ({ ...filterToDraft(module, c), key: ++seq })) : [],
    actions: (w?.actions ?? []).map((a) => ({ ...a, key: ++seq })),
  };
}

function newAction(type: WorkflowAction['type']): WorkflowAction & { key: number } {
  if (type === 'function') return { type, functionId: '', applyUpdates: true, key: ++seq };
  if (type === 'assign') return { type, key: ++seq };
  if (type !== 'create_record') return { type, actionId: '', key: ++seq };
  return { type, module: '', mappings: [], owner: { mode: 'record_owner' }, linkField: null, key: ++seq };
}

/** Trigger editor: record changes or a date on the record (AUT-2, AUT-3). */
function TriggerEditor({ module, trigger, onChange }: { module: ModuleDef; trigger: WorkflowTrigger; onChange: (t: WorkflowTrigger) => void }) {
  const dateFields = module.fields.filter((f) => DATE_TYPES.has(f.type));
  const changeOptions = [...module.fields.map((f) => f.name), 'ownerId'];
  const labelOf = (n: string) => (n === 'ownerId' ? 'Owner' : (module.fields.find((f) => f.name === n)?.label ?? n));
  return (
    <Stack spacing={2}>
      <ToggleButtonGroup exclusive size="small" value={trigger.type} aria-label="Trigger type"
        onChange={(_, v) => v && onChange(v === 'record' ? { type: 'record', events: ['create'] } : { type: 'date', field: dateFields[0]?.name ?? '', amount: 1, unit: 'days', direction: 'before', time: '09:00' })}>
        <ToggleButton value="record">A record changes</ToggleButton>
        <ToggleButton value="date" disabled={!dateFields.length}>A date is reached</ToggleButton>
      </ToggleButtonGroup>
      {trigger.type === 'record' ? (
        <>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 2 }} role="group" aria-label="Record events">
            {EVENTS.map((e) => (
              <FormControlLabel key={e.value} label={e.label} control={
                <Checkbox checked={trigger.events.includes(e.value)} onChange={(ev) => {
                  const events = ev.target.checked ? [...trigger.events, e.value] : trigger.events.filter((x) => x !== e.value);
                  onChange({ ...trigger, events, fields: events.includes('update') ? trigger.fields : undefined });
                }} />
              } />
            ))}
          </Stack>
          {trigger.events.includes('update') && (
            <Autocomplete multiple size="small" options={changeOptions} value={trigger.fields ?? []} getOptionLabel={labelOf}
              onChange={(_, v) => onChange({ ...trigger, fields: v.length ? v : undefined })}
              renderInput={(p) => <TextField {...p} label="Only when these fields change" helperText="Leave empty to run on any change." />} />
          )}
        </>
      ) : (
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '110px 130px 130px minmax(0, 1fr) 140px' }, alignItems: 'start' }}>
          <TextField size="small" type="number" label="Amount" value={trigger.amount} onChange={(e) => onChange({ ...trigger, amount: Math.max(0, Number(e.target.value)) })} />
          <TextField select size="small" label="Unit" value={trigger.unit} onChange={(e) => onChange({ ...trigger, unit: e.target.value as 'days' })}>
            <MenuItem value="minutes">minutes</MenuItem>
            <MenuItem value="hours">hours</MenuItem>
            <MenuItem value="days">days</MenuItem>
          </TextField>
          <TextField select size="small" label="When" value={trigger.direction} onChange={(e) => onChange({ ...trigger, direction: e.target.value as 'before' })}>
            <MenuItem value="before">before</MenuItem>
            <MenuItem value="after">after</MenuItem>
          </TextField>
          <TextField select size="small" label="Date field" value={trigger.field} onChange={(e) => onChange({ ...trigger, field: e.target.value })}>
            {dateFields.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
          </TextField>
          {module.fields.find((f) => f.name === trigger.field)?.type === 'date' && (
            <TextField size="small" type="time" label="At" value={trigger.time ?? '09:00'} onChange={(e) => onChange({ ...trigger, time: e.target.value })}
              helperText="Owner's time zone" slotProps={{ inputLabel: { shrink: true } }} />
          )}
        </Box>
      )}
      <Typography variant="body2" color="text.secondary">{describeTrigger(trigger, module)}.{trigger.type === 'date' && ' Each record fires once per date; dates already past when you switch the workflow on are skipped.'}</Typography>
    </Stack>
  );
}

/** Run history (AUT-8), newest first, with each action's outcome. */
function RunHistory({ workflow }: { workflow: Workflow }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const runs = useWorkflowRuns(workflow.id, page, status || undefined);
  const { can } = useAuth();
  // The function a step ran, to link to its run.
  const functionOf = (index: number) => {
    const step = workflow.actions[index];
    return step?.type === 'function' ? step.functionId : null;
  };
  return (
    <Card variant="outlined">
      <Stack direction="row" spacing={2} sx={{ p: 2, alignItems: 'center' }}>
        <TextField select size="small" label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} sx={{ minWidth: 160 }}>
          <MenuItem value="">All</MenuItem>
          {(['done', 'failed', 'skipped', 'pending'] as const).map((s) => <MenuItem key={s} value={s}>{STATUS_LABEL[s]}</MenuItem>)}
        </TextField>
        <Typography variant="body2" color="text.secondary">Runs are kept for 90 days.</Typography>
      </Stack>
      {runs.isFetching && <LinearProgress />}
      <TableContainer>
        <Table size="small" aria-label="Run history">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox" />
              <TableCell>When</TableCell>
              <TableCell>Record</TableCell>
              <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Trigger</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(runs.data?.data ?? []).map((r) => (
              <Fragment key={r.id}>
                <TableRow hover onClick={() => setOpen(open === r.id ? null : r.id)} sx={{ cursor: 'pointer', '& > td': { borderBottom: open === r.id ? 0 : undefined } }}>
                  <TableCell padding="checkbox">
                    <IconButton size="small" aria-label={open === r.id ? 'Hide details' : 'Show details'} aria-expanded={open === r.id}>
                      <ExpandMore fontSize="small" sx={{ transform: open === r.id ? 'rotate(180deg)' : undefined, transition: 'transform 150ms' }} />
                    </IconButton>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(r.createdAt)}</TableCell>
                  <TableCell>
                    {r.event === 'delete' ? r.recordTitle : <Link component={RouterLink} to={`/${workflow.module}/${r.recordId}`} onClick={(e) => e.stopPropagation()}>{r.recordTitle}</Link>}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{r.event === 'date' ? 'Date' : EVENTS.find((e) => e.value === r.event)?.label}</TableCell>
                  <TableCell><Chip size="small" color={STATUS_COLOR[r.status]} label={STATUS_LABEL[r.status]} /></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={5} sx={{ py: 0, bgcolor: 'action.hover' }}>
                    <Collapse in={open === r.id} unmountOnExit>
                      <Stack spacing={0.5} sx={{ py: 1.5 }}>
                        {r.message && <Typography variant="body2" sx={{ fontWeight: 500 }}>{r.message}</Typography>}
                        {r.results.map((a) => (
                          <Typography key={a.index} variant="body2" component="div">
                            <Chip size="small" variant="outlined" color={STATUS_COLOR[a.status]} label={STATUS_LABEL[a.status]} sx={{ mr: 1 }} />
                            {RESULT_LABELS[a.type]}{a.name ? ` “${a.name}”` : ''}: {a.message}
                            {a.recordId && a.module && <> · <Link component={RouterLink} to={`/${a.module}/${a.recordId}`}>open</Link></>}
                            {a.functionRunId && functionOf(a.index) && can('functions:read') && (
                              <> · <Link component={RouterLink} to={`/settings/functions/${functionOf(a.index)}?tab=runs&run=${a.functionRunId}`}>function run</Link></>
                            )}
                          </Typography>
                        ))}
                        {!r.results.length && !r.message && <Typography variant="body2" color="text.secondary">Waiting to run.</Typography>}
                      </Stack>
                    </Collapse>
                  </TableCell>
                </TableRow>
              </Fragment>
            ))}
            {runs.isSuccess && !runs.data.data.length && (
              <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, color: 'text.secondary' }}>No runs yet.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination component="div" count={runs.data?.meta.total ?? 0} page={page - 1} rowsPerPage={20} rowsPerPageOptions={[20]} onPageChange={(_, p) => setPage(p + 1)} />
    </Card>
  );
}

/** Dry run on a chosen record: nothing is saved or sent. */
function TestPanel({ workflow, module }: { workflow: Workflow; module: ModuleDef }) {
  const [record, setRecord] = useState<RecordRef | null>(null);
  const [result, setResult] = useState<WorkflowTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const show = (v: unknown) => (v === null || v === undefined || v === '' ? '(empty)' : Array.isArray(v) ? v.join(', ') : String(v));
  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(await testWorkflow(workflow.id, record!.id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Stack spacing={2}>
      <Alert severity="info">Pick a {module.singularName.toLowerCase()} to see what this workflow would do to it, as saved. Nothing is changed or sent.</Alert>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
        <Box sx={{ flex: 1 }}><ReferenceInput label={`${module.singularName} to test with`} targets={[module.name]} value={record} onChange={setRecord} /></Box>
        <Button variant="contained" disabled={!record} loading={loading} onClick={run}>Run test</Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {result && (
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <Alert severity={result.matches ? 'success' : 'warning'}>
                {result.matches ? `“${result.record.title}” matches the criteria.` : `“${result.record.title}” does not match the criteria, so the workflow would not run. The actions below show what would happen if it did.`}
              </Alert>
              {result.actions.map((a) => (
                <Box key={a.index}>
                  <Typography variant="subtitle2">{a.index + 1}. {ACTION_LABELS[a.type]}{a.name ? ` “${a.name}”` : ''}</Typography>
                  {a.error && <Typography color="error" variant="body2">{a.error}</Typography>}
                  {a.message && <Typography variant="body2" color="text.secondary">{a.message}</Typography>}
                  {a.changes?.map((c) => <Typography key={c.field} variant="body2">{c.label}: {show(c.from)} → <strong>{show(c.to)}</strong></Typography>)}
                  {a.email && (
                    <Box>
                      <Typography variant="body2">To: {a.email.to.length ? a.email.to.join(', ') : '(no valid address)'}{a.email.skipped ? ` · ${a.email.skipped} skipped` : ''}</Typography>
                      <Typography variant="body2">Subject: <strong>{a.email.subject}</strong></Typography>
                      <Box component="iframe" title={`Email preview ${a.index + 1}`} sandbox="" srcDoc={a.email.html} sx={{ mt: 1, width: '100%', height: 200, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: '#fff' }} />
                    </Box>
                  )}
                  {a.values && (
                    <Box>
                      <Typography variant="body2" color="text.secondary">New record in {a.moduleName}:</Typography>
                      {a.values.map((v) => <Typography key={v.field} variant="body2">{v.label}: {show(v.value)}</Typography>)}
                    </Box>
                  )}
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}

/** Create or edit a workflow; existing ones also show their run history and a test panel. */
export function WorkflowEditorPage() {
  const { id } = useParams();
  const creating = !id || id === 'new';
  const navigate = useNavigate();
  const notify = useNotify();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'definition';
  const modules = useModules();
  const workflow = useWorkflow(creating ? undefined : id);
  const save = useSaveWorkflow();
  const remove = useDeleteWorkflow();
  const editable = can(creating ? 'automation:create' : 'automation:update');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [addMenu, setAddMenu] = useState<HTMLElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (modules.data && (creating || workflow.data)) setDraft(toDraft(workflow.data, modules.data));
  }, [modules.data, workflow.data?.updatedAt, creating]); // eslint-disable-line react-hooks/exhaustive-deps

  const module = useMemo(() => modules.data?.find((m) => m.name === draft?.module), [modules.data, draft?.module]);
  if (modules.isLoading || (!creating && workflow.isLoading) || !draft) return <LinearProgress />;
  if (workflow.isError) return <Alert severity="error">{errorMessage(workflow.error)}</Alert>;

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setAction = (key: number, a: WorkflowAction) => set({ actions: draft.actions.map((x) => (x.key === key ? { ...a, key } : x)) });
  const moveAction = (i: number, dir: -1 | 1) => {
    const next = [...draft.actions];
    [next[i], next[i + dir]] = [next[i + dir]!, next[i]!];
    set({ actions: next });
  };
  const filters = module ? draft.criteria.map((c) => draftToFilter(module, c)) : [];

  const onSave = async () => {
    const problems = [
      ...(!draft.name.trim() ? ['Name the workflow'] : []),
      ...(!draft.module ? ['Choose a module'] : []),
      ...(filters.some((f) => !f) ? ['Complete or remove each criterion'] : []),
      ...(!draft.actions.length ? ['Add at least one action'] : []),
      ...draft.actions.flatMap((a, i) => (a.type === 'function' ? (a.functionId ? [] : [`Action ${i + 1}: choose a function`]) : a.type !== 'create_record' && a.type !== 'assign' && !a.actionId ? [`Action ${i + 1}: choose a ${SAVED_LABELS[a.type].one}`] : [])),
    ];
    setErrors(problems);
    if (problems.length) return;
    try {
      const saved = await save.mutateAsync({
        id: creating ? undefined : id,
        payload: {
          ...(creating ? { module: draft.module } : {}),
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          isActive: draft.isActive,
          trigger: draft.trigger,
          criteria: filters as ViewFilter[],
          actions: draft.actions.map(({ key: _k, ...a }) => a as WorkflowAction),
        },
      });
      notify(creating ? 'Workflow created' : 'Workflow saved');
      if (creating) navigate(`/settings/automation/workflows/${saved.id}`, { replace: true });
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? details.map((d) => (d.path.startsWith('actions.') ? `Action ${Number(d.path.split('.')[1]) + 1}: ${d.message}` : d.message)) : [errorMessage(err)]);
    }
  };

  const definition = (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Workflow name" required value={draft.name} onChange={(e) => set({ name: e.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} sx={{ flex: 1 }} />
              <TextField select label="Module" required value={draft.module} disabled={!creating}
                onChange={(e) => set({ module: e.target.value, trigger: { type: 'record', events: ['create'] }, criteria: [], actions: [] })}
                helperText={creating ? 'Fixed once the workflow is created' : undefined} sx={{ minWidth: 220 }}>
                {(modules.data ?? []).map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
              </TextField>
            </Stack>
            <TextField label="Description" value={draft.description} onChange={(e) => set({ description: e.target.value })} multiline minRows={1} slotProps={{ htmlInput: { maxLength: 500 } }} />
            <FormControlLabel control={<Switch checked={draft.isActive} onChange={(e) => set({ isActive: e.target.checked })} />}
              label={draft.isActive ? 'Active: runs automatically' : 'Inactive: saved but does not run'} />
          </Stack>
        </CardContent>
      </Card>

      {module && (
        <>
          <Card variant="outlined">
            <CardHeader title="When" subheader="What starts the workflow" slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
            <Divider />
            <CardContent><TriggerEditor module={module} trigger={draft.trigger} onChange={(trigger) => set({ trigger })} /></CardContent>
          </Card>

          <Card variant="outlined">
            <CardHeader title="Only if" subheader="Optional: the record must match every criterion" slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
            <Divider />
            <CardContent>
              <Stack spacing={2}>
                {draft.criteria.map((c, i) => (
                  <Stack key={c.key} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <FilterFields module={module} name={`Criterion ${i + 1}`} allowMe={false} draft={c} onChange={(d) => set({ criteria: draft.criteria.map((x) => (x.key === c.key ? { ...d, key: c.key } : x)) })} />
                    </Box>
                    <Tooltip title="Remove criterion">
                      <IconButton aria-label={`Remove criterion ${i + 1}`} onClick={() => set({ criteria: draft.criteria.filter((x) => x.key !== c.key) })}><Close /></IconButton>
                    </Tooltip>
                  </Stack>
                ))}
                {!draft.criteria.length && <Typography variant="body2" color="text.secondary">No criteria: every {module.singularName.toLowerCase()} qualifies.</Typography>}
                <Box><Button startIcon={<Add />} onClick={() => set({ criteria: [...draft.criteria, { ...emptyDraft(), key: ++seq }] })}>Add criterion</Button></Box>
              </Stack>
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardHeader title="Then" subheader={`Actions run in order, after the change is saved (up to ${MAX_ACTIONS})`} slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
            <Divider />
            <CardContent>
              <Stack spacing={2}>
                {draft.actions.map((a, i) => (
                  <Card key={a.key} variant="outlined" component="section" aria-label={`Action ${i + 1}: ${ACTION_LABELS[a.type]}`}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, py: 1, bgcolor: 'action.hover' }}>
                      {ACTION_ICONS[a.type]}
                      <Typography variant="subtitle2" sx={{ flex: 1 }}>{i + 1}. {ACTION_LABELS[a.type]}</Typography>
                      <IconButton size="small" aria-label={`Move action ${i + 1} up`} disabled={i === 0} onClick={() => moveAction(i, -1)}><ArrowUpward fontSize="small" /></IconButton>
                      <IconButton size="small" aria-label={`Move action ${i + 1} down`} disabled={i === draft.actions.length - 1} onClick={() => moveAction(i, 1)}><ArrowDownward fontSize="small" /></IconButton>
                      <IconButton size="small" aria-label={`Remove action ${i + 1}`} onClick={() => set({ actions: draft.actions.filter((x) => x.key !== a.key) })}><DeleteOutline fontSize="small" /></IconButton>
                    </Stack>
                    <CardContent>
                      {a.type === 'function' && (
                        <FunctionActionEditor n={i + 1} module={module} action={a} onChange={(x) => setAction(a.key, x)}
                          deleteOnly={draft.trigger.type === 'record' && draft.trigger.events.length === 1 && draft.trigger.events[0] === 'delete'} />
                      )}
                      {a.type === 'assign' && (
                        <Typography variant="body2" color="text.secondary">
                          Gives the record an owner with {module.displayName}'s active assignment rule, as if it were new: the first entry that matches assigns it to the next person of its pool. Records that match no entry keep their owner.
                        </Typography>
                      )}
                      {a.type !== 'create_record' && a.type !== 'function' && a.type !== 'assign' && (
                        <SavedActionPicker type={a.type} module={module} modules={modules.data ?? []} value={a.actionId} onChange={(actionId) => setAction(a.key, { type: a.type, actionId })} />
                      )}
                      {a.type === 'create_record' && <CreateRecordEditor n={i + 1} module={module} modules={modules.data ?? []} action={a} onChange={(x) => setAction(a.key, x)} />}
                      {a.type === 'field_update' && draft.trigger.type === 'record' && draft.trigger.events.includes('delete') && (
                        <Typography variant="caption" color="text.secondary">Skipped when the record is deleted.</Typography>
                      )}
                    </CardContent>
                  </Card>
                ))}
                <Box>
                  <Button variant="outlined" startIcon={<Add />} disabled={draft.actions.length >= MAX_ACTIONS} onClick={(e) => setAddMenu(e.currentTarget)}>Add action</Button>
                  <Menu anchorEl={addMenu} open={!!addMenu} onClose={() => setAddMenu(null)}>
                    {(Object.keys(ACTION_LABELS) as WorkflowAction['type'][]).filter((t) => t !== 'function' || can('functions:read')).map((t) => (
                      <MenuItem key={t} disabled={(t === 'field_update' || t === 'assign') && draft.trigger.type === 'record' && draft.trigger.events.length === 1 && draft.trigger.events[0] === 'delete'}
                        onClick={() => { set({ actions: [...draft.actions, newAction(t)] }); setAddMenu(null); }}>
                        <ListItemIcon>{ACTION_ICONS[t]}</ListItemIcon>{ACTION_LABELS[t]}
                      </MenuItem>
                    ))}
                  </Menu>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </>
      )}

      {errors.length > 0 && (
        <Alert severity="error"><Box component="ul" sx={{ m: 0, pl: 2 }}>{errors.map((e) => <li key={e}>{e}</li>)}</Box></Alert>
      )}
      {editable && (
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          {!creating && can('automation:delete') && <Button color="error" startIcon={<DeleteOutline />} onClick={() => setConfirmDelete(true)} sx={{ mr: 'auto' }}>Delete</Button>}
          <Button component={RouterLink} to="/settings/automation">Cancel</Button>
          <Button variant="contained" loading={save.isPending} onClick={onSave}>{creating ? 'Create workflow' : 'Save workflow'}</Button>
        </Stack>
      )}
    </Stack>
  );

  return (
    <>
      <PageHeader
        title={creating ? 'New workflow' : workflow.data!.name}
        subtitle={!creating && module ? describeTrigger(workflow.data!.trigger, module) : 'Run actions automatically when records change or dates arrive.'}
        actions={!creating && <Chip color={workflow.data!.isActive ? 'success' : 'default'} label={workflow.data!.isActive ? 'Active' : 'Inactive'} />}
      />
      {creating ? (
        definition
      ) : (
        <>
          <Tabs value={tab} onChange={(_, v: string) => setParams(v === 'definition' ? {} : { tab: v }, { replace: true })} sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}>
            <Tab value="definition" label="Definition" />
            <Tab value="runs" label="Run history" />
            {can('automation:update') && <Tab value="test" label="Test" />}
          </Tabs>
          {tab === 'definition' && definition}
          {tab === 'runs' && <RunHistory workflow={workflow.data!} />}
          {tab === 'test' && module && <TestPanel workflow={workflow.data!} module={module} />}
        </>
      )}
      <ConfirmDialog
        open={confirmDelete}
        destructive
        loading={remove.isPending}
        title={`Delete the workflow “${draft.name}”?`}
        message="Its run history is deleted too. Records changed by it are not affected."
        confirmLabel="Delete workflow"
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          remove.mutateAsync(id!).then(() => { notify('Workflow deleted'); navigate('/settings/automation'); }, (e) => notify(errorMessage(e), 'error')).finally(() => setConfirmDelete(false))
        }
      />
    </>
  );
}
