/**
 * Create or edit an assignment rule (AUT-21 … AUT-24, AUT-28): its entries in
 * order, each with conditions and a pool of users and roles; existing rules
 * also show who is next, the counts and the history.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Chip, Divider, FormControlLabel, IconButton, LinearProgress, Link, MenuItem, Pagination, Stack, Switch,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import Replay from '@mui/icons-material/Replay';
import { useAssignmentHistory, useAssignmentRule, useAssignmentRules, useDeleteAssignmentRule, useSaveAssignmentRule, useStartOver, type AssignmentEntryInput } from '../../api/assignment';
import { errorDetails, errorMessage } from '../../api/client';
import { useRoles, useUserOptions } from '../../api/hooks';
import { useModules } from '../../api/records';
import type { AssignmentEntry, AssignmentRule, ModuleDef, ViewFilter } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { formatDateTime } from '../../crm/fields';
import { fullName } from '../../utils/validation';
import { CriteriaEditor } from '../blueprints/CriteriaEditor';
import { useActivation } from './AssignmentRulesTab';

export const MAX_ENTRIES = 10;
export const MAX_CONDITIONS = 10;
export const MAX_POOL_USERS = 20;
export const MAX_POOL_ROLES = 5;

let seq = 0;
interface EntryDraft {
  key: number;
  id?: string;
  name: string;
  match: 'all' | 'any';
  conditions: ViewFilter[];
  users: { userId: string; name: string; paused: boolean }[];
  roleIds: string[];
}
interface Draft { name: string; description: string; module: string; isActive: boolean; entries: EntryDraft[] }

const blankEntry = (): EntryDraft => ({ key: ++seq, name: '', match: 'all', conditions: [], users: [], roleIds: [] });
const toDraft = (r: AssignmentRule | undefined, module: string): Draft =>
  r
    ? {
        name: r.name, description: r.description ?? '', module: r.module.name, isActive: r.isActive,
        entries: r.entries.map((e) => ({ key: ++seq, id: e.id, name: e.name ?? '', match: e.match, conditions: e.conditions, users: e.users.map((u) => ({ userId: u.userId, name: u.name, paused: u.paused })), roleIds: e.roles.map((x) => x.id) })),
      }
    : { name: '', description: '', module, isActive: false, entries: [blankEntry()] };

const sameCondition = (a: ViewFilter, b: ViewFilter) => a.field === b.field && a.op === b.op && a.value === b.value;

/**
 * Entries an earlier entry always catches first: with "all", every condition
 * of the earlier entry is also a condition of the later one (AUT-22).
 */
export function unreachable(entries: { match: 'all' | 'any'; conditions: ViewFilter[] }[]): Map<number, number> {
  const out = new Map<number, number>();
  entries.forEach((later, j) => {
    for (let i = 0; i < j; i++) {
      const e = entries[i]!;
      if (!e.conditions.length) { out.set(j, i); break; }
      const covers = (e.match === 'all' || e.conditions.length === 1) && (later.match === 'all' || later.conditions.length === 1) && e.conditions.every((c) => later.conditions.some((d) => sameCondition(c, d)));
      if (covers) { out.set(j, i); break; }
    }
  });
  return out;
}

function EntryEditor({ n, total, entry, module, onChange, onMove, onRemove, caughtBy, stats }: {
  n: number; total: number; entry: EntryDraft; module: ModuleDef; onChange: (e: EntryDraft) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
  caughtBy: number | undefined; stats: { saved?: AssignmentEntry; count: number; ruleId?: string } | null;
}) {
  const { can } = useAuth();
  const people = useUserOptions();
  const roles = useRoles();
  const startOver = useStartOver();
  const notify = useNotify();
  const last = n === total;
  const set = (patch: Partial<EntryDraft>) => onChange({ ...entry, ...patch });
  const moveUser = (i: number, dir: -1 | 1) => {
    const users = [...entry.users];
    [users[i], users[i + dir]] = [users[i + dir]!, users[i]!];
    set({ users });
  };
  const choices = (people.data ?? []).filter((u) => u.status === 'ACTIVE' && !u.isApp && !entry.users.some((x) => x.userId === u.id));
  const roleOptions = roles.data ?? [];
  const saved = stats?.saved;

  return (
    <Card variant="outlined" component="section" aria-label={`Entry ${n}`}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, py: 1, bgcolor: 'action.hover' }}>
        <Typography variant="subtitle2" sx={{ flex: 1 }}>Entry {n}{entry.name.trim() ? `: ${entry.name.trim()}` : ''}</Typography>
        <IconButton size="small" aria-label={`Move entry ${n} up`} disabled={n === 1} onClick={() => onMove(-1)}><ArrowUpward fontSize="small" /></IconButton>
        <IconButton size="small" aria-label={`Move entry ${n} down`} disabled={last} onClick={() => onMove(1)}><ArrowDownward fontSize="small" /></IconButton>
        <IconButton size="small" aria-label={`Remove entry ${n}`} disabled={total === 1} onClick={onRemove}><DeleteOutline fontSize="small" /></IconButton>
      </Stack>
      <CardContent>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
          <Stack spacing={2}>
            <TextField size="small" label={`Entry ${n} name`} placeholder="Optional, for example Website leads" value={entry.name} onChange={(e) => set({ name: e.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} />
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle2">When</Typography>
              <ToggleButtonGroup size="small" exclusive value={entry.match} aria-label={`Entry ${n} match`} onChange={(_, v) => v && set({ match: v })}>
                <ToggleButton value="all">all conditions match</ToggleButton>
                <ToggleButton value="any">any condition matches</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
            <CriteriaEditor module={module} value={entry.conditions} onChange={(conditions) => set({ conditions })} label={`Entry ${n} condition`} max={MAX_CONDITIONS} fieldsOnly
              empty={last ? `No conditions: every ${module.singularName.toLowerCase()} that no earlier entry takes.` : 'Add a condition: only the last entry may take every record.'} />
            {!entry.conditions.length && !last && <Alert severity="error">Only the last entry can match every record. Add a condition or move this entry to the end.</Alert>}
            {caughtBy !== undefined && entry.conditions.length > 0 && (
              <Alert severity="warning">Entry {caughtBy + 1} takes every record this entry would match, so it never assigns anything. Move it above entry {caughtBy + 1} or change its conditions.</Alert>
            )}
          </Stack>
          <Stack spacing={1.5}>
            <Typography variant="subtitle2">Assign in turn to</Typography>
            {entry.users.map((u, i) => (
              <Stack key={u.userId} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{i + 1}. {u.name}</Typography>
                <FormControlLabel sx={{ m: 0 }} control={<Switch size="small" checked={!u.paused} onChange={(e) => set({ users: entry.users.map((x) => (x.userId === u.userId ? { ...x, paused: !e.target.checked } : x)) })} slotProps={{ input: { 'aria-label': `${u.name} takes records` } }} />} label={u.paused ? 'Paused' : 'On'} />
                <IconButton size="small" aria-label={`Move ${u.name} up`} disabled={i === 0} onClick={() => moveUser(i, -1)}><ArrowUpward fontSize="small" /></IconButton>
                <IconButton size="small" aria-label={`Move ${u.name} down`} disabled={i === entry.users.length - 1} onClick={() => moveUser(i, 1)}><ArrowDownward fontSize="small" /></IconButton>
                <IconButton size="small" aria-label={`Remove ${u.name}`} onClick={() => set({ users: entry.users.filter((x) => x.userId !== u.userId) })}><Close fontSize="small" /></IconButton>
              </Stack>
            ))}
            {entry.users.length < MAX_POOL_USERS && (
              <Autocomplete size="small" options={choices} value={null} getOptionLabel={(u) => fullName(u)} loading={people.isLoading} blurOnSelect
                onChange={(_, u) => u && set({ users: [...entry.users, { userId: u.id, name: fullName(u), paused: false }] })}
                renderInput={(params) => <TextField {...params} label={`Add a user to entry ${n}`} />} />
            )}
            <Autocomplete multiple size="small" options={roleOptions} value={roleOptions.filter((r) => entry.roleIds.includes(r.id))} getOptionLabel={(r) => r.displayName}
              getOptionDisabled={() => entry.roleIds.length >= MAX_POOL_ROLES} isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, rs) => set({ roleIds: rs.map((r) => r.id) })}
              renderInput={(params) => <TextField {...params} label={`Roles of entry ${n}`} helperText="Their members follow the users above, by name. Each person is in the rotation once." />} />
            {!entry.users.length && !entry.roleIds.length && <Alert severity="error">Add at least one user or role.</Alert>}
            {saved && (
              <Box sx={{ pt: 1 }}>
                <Divider sx={{ mb: 1.5 }} />
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
                  <Typography variant="body2">{saved.next ? <>Next: <strong>{saved.next.name}</strong></> : <strong>Nobody available</strong>} · {stats.count} in 30 days</Typography>
                  {can('automation:update') && stats.ruleId && (
                    <Tooltip describeChild title="The next record goes to the first available person">
                      <Button size="small" startIcon={<Replay />} loading={startOver.isPending}
                        onClick={() => startOver.mutate({ id: stats.ruleId!, entryId: saved.id }, { onSuccess: () => notify(`Entry ${n} starts over`), onError: (e) => notify(errorMessage(e), 'error') })}>Start over</Button>
                    </Tooltip>
                  )}
                </Stack>
                <Stack direction="row" spacing={0.5} sx={{ mt: 1, flexWrap: 'wrap' }} useFlexGap aria-label={`Rotation of entry ${n}`}>
                  {saved.rotation.map((p) => (
                    <Chip key={p.userId} size="small" variant={saved.next?.userId === p.userId ? 'filled' : 'outlined'} color={p.unavailable ? 'default' : 'primary'}
                      label={`${p.name}${p.via ? ` (${p.via})` : ''}${p.unavailable ? `: ${p.unavailable === 'paused' ? 'paused' : p.unavailable === 'inactive' ? 'inactive' : 'no access'}` : ''}`} />
                  ))}
                </Stack>
              </Box>
            )}
          </Stack>
        </Box>
      </CardContent>
    </Card>
  );
}

function History({ rule }: { rule: AssignmentRule }) {
  const [page, setPage] = useState(1);
  const history = useAssignmentHistory(rule.id, page);
  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardHeader title="Last 30 days" slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
        <Divider />
        <CardContent>
          {rule.stats?.byUser.length ? (
            <Stack spacing={0.5}>{rule.stats.byUser.map((u) => <Typography key={u.userId} variant="body2">{u.name}: <strong>{u.count}</strong></Typography>)}</Stack>
          ) : <Typography variant="body2" color="text.secondary">Nothing assigned yet.</Typography>}
        </CardContent>
      </Card>
      <Card variant="outlined">
        {history.isLoading && <LinearProgress />}
        <TableContainer>
          <Table size="small" aria-label="Assignment history">
            <TableHead>
              <TableRow>
                <TableCell>Record</TableCell>
                <TableCell>Assigned to</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Entry</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>When</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(history.data?.data ?? []).map((a) => (
                <TableRow key={a.id}>
                  <TableCell><Link component={RouterLink} to={`/${a.record.module}/${a.record.id}`}>{a.record.title ?? 'Untitled'}</Link>{a.via !== 'create' && <Typography variant="caption" color="text.secondary"> · {a.via === 'bulk' ? 'bulk action' : 'workflow'}</Typography>}</TableCell>
                  <TableCell>{a.user.name}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{a.entry?.name ?? '—'}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}>{formatDateTime(a.createdAt)}</TableCell>
                </TableRow>
              ))}
              {history.data && !history.data.data.length && <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4, color: 'text.secondary' }}>No assignments in the last 90 days.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
        {(history.data?.meta.totalPages ?? 0) > 1 && <Pagination sx={{ p: 1.5 }} count={history.data!.meta.totalPages} page={page} onChange={(_, p) => setPage(p)} />}
      </Card>
    </Stack>
  );
}

export function AssignmentRulePage() {
  const { id } = useParams();
  const creating = !id || id === 'new';
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'history' && !creating ? 'history' : 'definition';
  const navigate = useNavigate();
  const notify = useNotify();
  const { can } = useAuth();
  const modules = useModules();
  const rule = useAssignmentRule(creating ? undefined : id);
  const all = useAssignmentRules();
  const save = useSaveAssignmentRule();
  const remove = useDeleteAssignmentRule();
  const { toggle, dialog } = useActivation(all.data ?? []);
  const editable = can(creating ? 'automation:create' : 'automation:update');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSave, setConfirmSave] = useState<string | null>(null);

  useEffect(() => {
    if (modules.data && (creating || rule.data)) setDraft(toDraft(rule.data, params.get('module') ?? modules.data[0]?.name ?? ''));
  }, [modules.data, rule.data?.updatedAt, creating]); // eslint-disable-line react-hooks/exhaustive-deps

  const module = useMemo(() => modules.data?.find((m) => m.name === draft?.module), [modules.data, draft?.module]);
  const caught = useMemo(() => unreachable(draft?.entries ?? []), [draft?.entries]);
  if (modules.isLoading || (!creating && rule.isLoading) || !draft) return <LinearProgress />;
  if (rule.isError) return <Alert severity="error">{errorMessage(rule.error)}</Alert>;

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setEntry = (key: number, e: EntryDraft) => set({ entries: draft.entries.map((x) => (x.key === key ? e : x)) });
  const moveEntry = (i: number, dir: -1 | 1) => {
    const next = [...draft.entries];
    [next[i], next[i + dir]] = [next[i + dir]!, next[i]!];
    set({ entries: next });
  };
  const activeOther = (all.data ?? []).find((r) => r.isActive && r.module.name === draft.module && r.id !== id);

  const doSave = async () => {
    try {
      const entries: AssignmentEntryInput[] = draft.entries.map((e) => ({ ...(e.id ? { id: e.id } : {}), name: e.name.trim() || null, match: e.match, conditions: e.conditions, users: e.users.map((u) => ({ userId: u.userId, paused: u.paused })), roleIds: e.roleIds }));
      const body = { name: draft.name.trim(), description: draft.description.trim() || null, isActive: draft.isActive, entries };
      const saved = await save.mutateAsync(creating ? { ...body, module: draft.module } : { id, ...body });
      notify(`${creating ? 'Assignment rule created' : 'Assignment rule saved'}${saved.switchedOff?.length ? `; ${saved.switchedOff.join(', ')} switched off` : ''}`);
      if (creating) navigate(`/settings/automation/assignment-rules/${saved.id}`, { replace: true });
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? details.map((d) => (d.path.startsWith('entries.') ? `Entry ${Number(d.path.split('.')[1]) + 1}: ${d.message}` : d.message)) : [errorMessage(err)]);
    }
  };
  const onSave = () => {
    const problems = [
      ...(!draft.name.trim() ? ['Name the rule'] : []),
      ...draft.entries.flatMap((e, i) => [
        ...(!e.conditions.length && i < draft.entries.length - 1 ? [`Entry ${i + 1}: only the last entry can match every record`] : []),
        ...(!e.users.length && !e.roleIds.length ? [`Entry ${i + 1}: add at least one user or role`] : []),
      ]),
    ];
    setErrors(problems);
    if (problems.length) return;
    if (draft.isActive && activeOther && (creating || !rule.data?.isActive)) setConfirmSave(activeOther.name);
    else void doSave();
  };

  const definition = (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Rule name" required value={draft.name} onChange={(e) => set({ name: e.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} sx={{ flex: 1 }} disabled={!editable} />
              <TextField select label="Module" required value={draft.module} disabled={!creating} sx={{ minWidth: 200 }}
                onChange={(e) => set({ module: e.target.value, entries: draft.entries.map((x) => ({ ...x, conditions: [] })) })}>
                {(modules.data ?? []).map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
              </TextField>
            </Stack>
            <TextField label="Description" multiline minRows={2} value={draft.description} onChange={(e) => set({ description: e.target.value })} slotProps={{ htmlInput: { maxLength: 500 } }} disabled={!editable} />
            <FormControlLabel control={<Switch checked={draft.isActive} disabled={!editable} onChange={(e) => set({ isActive: e.target.checked })} />}
              label={draft.isActive ? 'Active: new records without an owner are assigned by this rule' : 'Off'} />
            {activeOther && draft.isActive && (!rule.data?.isActive) && <Alert severity="info">Saving switches off “{activeOther.name}”, the active rule of {module?.displayName}.</Alert>}
          </Stack>
        </CardContent>
      </Card>
      <Typography variant="body2" color="text.secondary">
        Entries are checked in order; the first that matches a new record assigns it to the next available person of its pool, after the last one it assigned. People who are paused, deactivated or can't see {module?.displayName ?? 'the module'} are skipped.
      </Typography>
      {module && draft.entries.map((e, i) => (
        <EntryEditor key={e.key} n={i + 1} total={draft.entries.length} entry={e} module={module} caughtBy={caught.get(i)}
          onChange={(x) => setEntry(e.key, x)} onMove={(dir) => moveEntry(i, dir)} onRemove={() => set({ entries: draft.entries.filter((x) => x.key !== e.key) })}
          stats={rule.data && e.id ? { saved: rule.data.entries.find((s) => s.id === e.id), count: rule.data.stats?.byEntry.find((b) => b.entryId === e.id)?.count ?? 0, ruleId: rule.data.id } : null} />
      ))}
      {editable && <Box><Button variant="outlined" startIcon={<Add />} disabled={draft.entries.length >= MAX_ENTRIES} onClick={() => set({ entries: [...draft.entries, blankEntry()] })}>Add entry</Button></Box>}
      {errors.length > 0 && <Alert severity="error"><Box component="ul" sx={{ m: 0, pl: 2 }}>{errors.map((e) => <li key={e}>{e}</li>)}</Box></Alert>}
      {editable && (
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          {!creating && can('automation:delete') && <Button color="error" startIcon={<DeleteOutline />} onClick={() => setConfirmDelete(true)} sx={{ mr: 'auto' }}>Delete</Button>}
          <Button onClick={() => navigate('/settings/automation?tab=assignment')}>Cancel</Button>
          <Button variant="contained" loading={save.isPending} onClick={onSave}>{creating ? 'Create rule' : 'Save rule'}</Button>
        </Stack>
      )}
    </Stack>
  );

  return (
    <Stack spacing={2}>
      <Box>
        <Link component={RouterLink} to="/settings/automation?tab=assignment" variant="body2">← Assignment rules</Link>
      </Box>
      <PageHeader title={creating ? 'New assignment rule' : (rule.data?.name ?? '')} subtitle={module ? `${module.displayName} · round robin` : undefined}
        actions={!creating && rule.data && can('automation:update') && (
          <FormControlLabel control={<Switch checked={rule.data.isActive} onChange={(e) => toggle(rule.data!, e.target.checked)} slotProps={{ input: { 'aria-label': `${rule.data.name} active` } }} />} label={rule.data.isActive ? 'Active' : 'Off'} />
        )} />
      {!creating && (
        <ToggleButtonGroup size="small" exclusive value={tab} aria-label="View" onChange={(_, v) => v && setParams(v === 'history' ? { tab: v } : {}, { replace: true })}>
          <ToggleButton value="definition">Entries</ToggleButton>
          <ToggleButton value="history">History</ToggleButton>
        </ToggleButtonGroup>
      )}
      {tab === 'history' && rule.data ? <History rule={rule.data} /> : definition}
      {dialog}
      <ConfirmDialog open={!!confirmSave} loading={save.isPending} title="Switch this rule on?"
        message={`${module?.displayName} can have one active assignment rule: “${confirmSave}” will be switched off.`} confirmLabel="Save and switch on"
        onClose={() => setConfirmSave(null)} onConfirm={() => doSave().finally(() => setConfirmSave(null))} />
      <ConfirmDialog open={confirmDelete} destructive loading={remove.isPending} title={`Delete the assignment rule “${rule.data?.name}”?`}
        message="Its assignment history is deleted with it." confirmLabel="Delete rule" onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate(id!, { onSuccess: () => { notify('Assignment rule deleted'); navigate('/settings/automation?tab=assignment'); }, onError: (e) => notify(errorMessage(e), 'error') })} />
    </Stack>
  );
}
