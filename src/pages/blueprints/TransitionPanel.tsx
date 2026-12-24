/**
 * Settings of one transition (BP-4 to BP-8): its label and states, then three
 * tabs: Before (who and when), During (fields and note) and After (actions).
 */
import { useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Checkbox, Divider, FormControlLabel, IconButton, ListItemIcon, Menu, MenuItem, Radio, RadioGroup, Stack,
  Tab, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Close from '@mui/icons-material/Close';
import CodeOutlined from '@mui/icons-material/CodeOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import MailOutline from '@mui/icons-material/MailOutlined';
import PostAddOutlined from '@mui/icons-material/PostAddOutlined';
import WebhookOutlined from '@mui/icons-material/WebhookOutlined';
import { useRoles, useUserOptions } from '../../api/hooks';
import { useWebhooks } from '../../api/webhooks';
import type { BlueprintAction, BlueprintTransition, ModuleDef, NoteMode } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { CreateRecordEditor } from '../automation/ActionEditors';
import { FunctionActionEditor } from '../automation/FunctionActionEditor';
import { SavedActionPicker } from '../automation/SavedActions';
import { RESULT_LABELS } from '../automation/helpers';
import { TransitionColor } from './TransitionColor';
import { CriteriaEditor } from './CriteriaEditor';

export const MAX_DURING_FIELDS = 20;
export const MAX_ACTIONS = 10;
type ActionType = BlueprintAction['type'];
const ICONS: Record<ActionType, React.ReactNode> = {
  field_update: <EditNoteOutlined fontSize="small" />, email: <MailOutline fontSize="small" />, create_record: <PostAddOutlined fontSize="small" />,
  function: <CodeOutlined fontSize="small" />, webhook: <WebhookOutlined fontSize="small" />,
};
const NOTE_LABELS: Record<NoteMode, string> = { off: 'No note', optional: 'Optional note', required: 'Required note' };

function newAction(type: ActionType): BlueprintAction {
  if (type === 'function') return { type, functionId: '', applyUpdates: true };
  if (type === 'webhook') return { type, webhookId: '' };
  if (type === 'create_record') return { type, module: '', mappings: [], owner: { mode: 'record_owner' }, linkField: null };
  return { type, actionId: '' };
}

/** A one-line summary of who can use a transition, for lists. */
export function describeWho(t: BlueprintTransition, users: { id: string; name: string }[], roles: { id: string; name: string }[]) {
  const parts = [
    ...(t.before.owner ? ['the owner'] : []),
    ...t.before.userIds.map((id) => users.find((u) => u.id === id)?.name ?? 'a user'),
    ...t.before.roleIds.map((id) => roles.find((r) => r.id === id)?.name ?? 'a role'),
  ];
  return parts.length ? parts.join(', ') : 'Everyone who can edit the record';
}

interface Props {
  module: ModuleDef;
  modules: ModuleDef[];
  field: string;
  stateValues: string[];
  transition: BlueprintTransition;
  editable: boolean;
  onChange: (t: BlueprintTransition) => void;
  onDelete: () => void;
}

export function TransitionPanel({ module, modules, field, stateValues, transition: t, editable, onChange, onDelete }: Props) {
  const { can } = useAuth();
  const [tab, setTab] = useState<'before' | 'during' | 'after'>('before');
  const [addMenu, setAddMenu] = useState<HTMLElement | null>(null);
  const users = useUserOptions();
  const roles = useRoles(can('roles:read'));
  const webhooks = useWebhooks(undefined, can('webhooks:read'));
  const people = (users.data ?? []).filter((u) => !u.isApp).map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}` }));
  const roleOptions = (roles.data ?? []).map((r) => ({ id: r.id, name: r.displayName }));
  const general = (webhooks.data ?? []).filter((h) => !h.appId);

  const set = (patch: Partial<BlueprintTransition>) => onChange({ ...t, ...patch });
  const common = t.from === null || !!t.common;
  const others = stateValues.filter((v) => v !== t.to);
  const setBefore = (patch: Partial<BlueprintTransition['before']>) => set({ before: { ...t.before, ...patch } });
  const setDuring = (patch: Partial<BlueprintTransition['during']>) => set({ during: { ...t.during, ...patch } });
  const setActions = (actions: BlueprintAction[]) => set({ after: { actions } });
  const duringCandidates = module.fields.filter((f) => !f.readOnly && f.name !== field && !t.during.fields.some((d) => d.field === f.name));
  const fieldLabel = (name: string) => module.fields.find((f) => f.name === name)?.label ?? name;

  return (
    <Stack spacing={2} component="fieldset" disabled={!editable} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <TextField label="Label" size="small" value={t.label} onChange={(e) => set({ label: e.target.value })} slotProps={{ htmlInput: { maxLength: 50 } }} required sx={{ flex: 1 }} helperText="The button people press" />
        {editable && <Tooltip title="Delete transition"><IconButton aria-label="Delete transition" onClick={onDelete}><DeleteOutline /></IconButton></Tooltip>}
      </Stack>
      <TransitionColor value={t.color} onChange={(color) => set({ color })} disabled={!editable} />
      <Tabs value={tab} onChange={(_e, v) => setTab(v)} aria-label="Transition settings" variant="fullWidth">
        <Tab value="before" label="Before" />
        <Tab value="during" label="During" />
        <Tab value="after" label={`After${t.after.actions.length ? ` (${t.after.actions.length})` : ''}`} />
      </Tabs>

      {tab === 'before' && (
        <Stack spacing={2}>
          <Typography variant="subtitle2">Where it goes</Typography>
          <FormControlLabel
            control={<Checkbox checked={common} onChange={(e) => set(e.target.checked ? { common: true, from: null } : { common: false, from: t.from?.length ? t.from : others.slice(0, 1) })} />}
            label="Common transition"
          />
          {common && (
            <RadioGroup
              row
              aria-label="Common with"
              value={t.from === null ? 'every' : 'chosen'}
              onChange={(e) => set({ common: true, from: e.target.value === 'every' ? null : others })}
            >
              <FormControlLabel value="every" control={<Radio size="small" />} label="Every state" />
              <FormControlLabel value="chosen" control={<Radio size="small" />} label="Chosen states" />
            </RadioGroup>
          )}
          {t.from !== null && (
            <Autocomplete
              multiple size="small" options={others} value={t.from}
              onChange={(_e, v) => set({ from: v })}
              renderInput={(p) => (
                <TextField {...p} label={common ? 'Common with' : 'From'} error={!t.from?.length}
                  helperText={!t.from?.length ? 'Choose at least one state' : common ? 'Offered from these states, drawn once from the common node' : 'One arrow from each state'} />
              )}
            />
          )}
          <TextField select size="small" label="To" value={stateValues.includes(t.to) ? t.to : ''} onChange={(e) => set({ to: e.target.value, from: t.from?.filter((f) => f !== e.target.value) ?? null })}>
            {stateValues.map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
          </TextField>
          <Divider />
          <Typography variant="subtitle2">Who can use it</Typography>
          <Typography variant="body2" color="text.secondary">Nobody chosen: everyone who can edit the record. Admins can always use it.</Typography>
          <FormControlLabel control={<Checkbox checked={t.before.owner} onChange={(e) => setBefore({ owner: e.target.checked })} />} label="The record owner" />
          <Autocomplete
            multiple size="small" options={people} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id}
            value={people.filter((p) => t.before.userIds.includes(p.id))}
            onChange={(_e, v) => setBefore({ userIds: v.map((x) => x.id) })}
            renderInput={(p) => <TextField {...p} label="Users" />}
          />
          <Autocomplete
            multiple size="small" options={roleOptions} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id}
            value={roleOptions.filter((r) => t.before.roleIds.includes(r.id))}
            onChange={(_e, v) => setBefore({ roleIds: v.map((x) => x.id) })}
            renderInput={(p) => <TextField {...p} label="Roles" />}
          />
          <Divider />
          <Typography variant="subtitle2">When the button shows</Typography>
          <CriteriaEditor module={module} value={t.before.criteria} onChange={(criteria) => setBefore({ criteria })} exclude={[field]} label="Condition" empty="No conditions: the button shows in every state it starts from." />
        </Stack>
      )}

      {tab === 'during' && (
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">What people fill in when they use it. The values are saved with the move.</Typography>
          {t.during.fields.map((d, i) => (
            <Stack key={d.field} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography sx={{ flex: 1, minWidth: 0 }} noWrap>{fieldLabel(d.field)}</Typography>
              <FormControlLabel control={<Checkbox checked={d.required} onChange={(e) => setDuring({ fields: t.during.fields.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)) })} />} label="Required" />
              <IconButton aria-label={`Remove ${fieldLabel(d.field)}`} onClick={() => setDuring({ fields: t.during.fields.filter((_x, j) => j !== i) })}><Close /></IconButton>
            </Stack>
          ))}
          {t.during.fields.length < MAX_DURING_FIELDS && (
            <TextField select size="small" label="Add a field" value="" onChange={(e) => setDuring({ fields: [...t.during.fields, { field: e.target.value, required: false }] })}>
              {duringCandidates.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
              {!duringCandidates.length && <MenuItem disabled value="">No more fields</MenuItem>}
            </TextField>
          )}
          <TextField select size="small" label="Note" value={t.during.note} onChange={(e) => setDuring({ note: e.target.value as NoteMode })} helperText="Added to the record's Notes, marked with this transition">
            {(Object.keys(NOTE_LABELS) as NoteMode[]).map((m) => <MenuItem key={m} value={m}>{NOTE_LABELS[m]}</MenuItem>)}
          </TextField>
          {!t.during.fields.length && t.during.note === 'off' && <Alert severity="info">Nothing to fill in: the move happens after a confirmation.</Alert>}
        </Stack>
      )}

      {tab === 'after' && (
        <Stack spacing={1.5}>
          <Typography variant="body2" color="text.secondary">Run in order after the move is saved, as the system. Their changes don't start workflows.</Typography>
          {t.after.actions.map((a, i) => {
            const replace = (x: BlueprintAction) => setActions(t.after.actions.map((y, j) => (j === i ? x : y)));
            const move = (d: number) => {
              const next = [...t.after.actions];
              [next[i], next[i + d]] = [next[i + d]!, next[i]!];
              setActions(next);
            };
            return (
              <Card key={i} variant="outlined" component="section" aria-label={`Action ${i + 1}: ${RESULT_LABELS[a.type]}`}>
                <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                  <Stack direction="row" sx={{ alignItems: 'center', mb: 1 }}>
                    <Typography variant="subtitle2" sx={{ flex: 1 }}>{i + 1}. {RESULT_LABELS[a.type]}</Typography>
                    <IconButton size="small" aria-label={`Move action ${i + 1} up`} disabled={i === 0} onClick={() => move(-1)}><ArrowUpward fontSize="small" /></IconButton>
                    <IconButton size="small" aria-label={`Move action ${i + 1} down`} disabled={i === t.after.actions.length - 1} onClick={() => move(1)}><ArrowDownward fontSize="small" /></IconButton>
                    <IconButton size="small" aria-label={`Remove action ${i + 1}`} onClick={() => setActions(t.after.actions.filter((_x, j) => j !== i))}><Close fontSize="small" /></IconButton>
                  </Stack>
                  {(a.type === 'field_update' || a.type === 'email') && (
                    <SavedActionPicker type={a.type} module={module} modules={modules} value={a.actionId} onChange={(actionId) => replace({ type: a.type, actionId })} />
                  )}
                  {a.type === 'create_record' && <CreateRecordEditor n={i + 1} module={module} modules={modules} action={a} onChange={replace} />}
                  {a.type === 'function' && <FunctionActionEditor n={i + 1} module={module} action={a} deleteOnly={false} onChange={replace} />}
                  {a.type === 'webhook' && (
                    <TextField select fullWidth size="small" label="Webhook" value={general.some((h) => h.id === a.webhookId) ? a.webhookId : ''} onChange={(e) => replace({ type: 'webhook', webhookId: e.target.value })}
                      helperText="A general webhook. It receives a blueprint.transition event, whatever its own events and modules.">
                      {general.map((h) => <MenuItem key={h.id} value={h.id}>{h.name}</MenuItem>)}
                      {!general.length && <MenuItem disabled value="">No general webhooks yet</MenuItem>}
                    </TextField>
                  )}
                </CardContent>
              </Card>
            );
          })}
          {!t.after.actions.length && <Typography variant="body2" color="text.secondary">No actions.</Typography>}
          {editable && t.after.actions.length < MAX_ACTIONS && (
            <Box>
              <Button startIcon={<Add />} onClick={(e) => setAddMenu(e.currentTarget)}>Add action</Button>
              <Menu anchorEl={addMenu} open={!!addMenu} onClose={() => setAddMenu(null)}>
                {(['field_update', 'email', 'create_record', 'function', 'webhook'] as ActionType[])
                  .filter((x) => (x !== 'function' || can('functions:read')) && (x !== 'webhook' || can('webhooks:read')))
                  .map((x) => (
                    <MenuItem key={x} onClick={() => { setActions([...t.after.actions, newAction(x)]); setAddMenu(null); }}>
                      <ListItemIcon>{ICONS[x]}</ListItemIcon>{RESULT_LABELS[x]}
                    </MenuItem>
                  ))}
              </Menu>
            </Box>
          )}
        </Stack>
      )}
    </Stack>
  );
}
