import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Checkbox, Chip, FormControlLabel, FormGroup, IconButton, Link, MenuItem, Stack, Switch, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import { useOpenApi } from '../../api/apiApps';
import { errorDetails, errorMessage } from '../../api/client';
import { useUpdateFunction, type FunctionInput } from '../../api/functions';
import { useRoles } from '../../api/hooks';
import type { CrmFunctionDetail, FunctionButtonDef, FunctionButtonInput, FunctionSchedule } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { useNotify } from '../../components/Notifier';
import { formatDateTime } from '../../crm/fields';
import { apiBaseUrl } from '../admin/apiApps/helpers';
import { CodeSnippet } from '../admin/apiApps/sdks';

const cardTitle = { title: { variant: 'subtitle1', sx: { fontWeight: 600 } } } as const;
const sub = { '& .MuiCardHeader-subheader': { typography: 'body2' } };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
type Every = FunctionSchedule['every'] | 'off';
const EVERY: { value: Every; label: string }[] = [
  { value: 'off', label: 'No schedule' },
  { value: 'm15', label: 'Every 15 minutes' },
  { value: 'm30', label: 'Every 30 minutes' },
  { value: 'hourly', label: 'Every hour' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
];

/** Time zones the browser knows, for the schedule's time zone. */
const timezones = (): string[] => {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone');
  } catch {
    return ['UTC'];
  }
};

function useSave(fn: CrmFunctionDetail) {
  const update = useUpdateFunction();
  const notify = useNotify();
  const [errors, setErrors] = useState<string[]>([]);
  const save = async (patch: FunctionInput, done: string) => {
    setErrors([]);
    try {
      await update.mutateAsync({ ...patch, id: fn.id });
      notify(done);
      return true;
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
      return false;
    }
  };
  return { save, errors, pending: update.isPending };
}

/** Runs the function on its own, on a schedule (FN-12). */
function ScheduleCard({ fn, isAdmin }: { fn: CrmFunctionDetail; isAdmin: boolean }) {
  const { user } = useAuth();
  const { save, errors, pending } = useSave(fn);
  const s = fn.schedule;
  const [every, setEvery] = useState<Every>(s?.every ?? 'off');
  const [time, setTime] = useState(s && 'time' in s ? s.time : '07:00');
  const [days, setDays] = useState<number[]>(s?.every === 'weekly' ? s.days : [1, 2, 3, 4, 5]);
  const [timezone, setTimezone] = useState(s?.timezone ?? (user as { timezone?: string } | null)?.timezone ?? 'UTC');
  const zones = useMemo(timezones, []);

  useEffect(() => {
    setEvery(fn.schedule?.every ?? 'off');
  }, [fn.schedule]);

  const schedule = (): FunctionSchedule | null => {
    if (every === 'off') return null;
    if (every === 'daily') return { every, time, timezone };
    if (every === 'weekly') return { every, time, days, timezone };
    return { every, timezone };
  };

  return (
    <Card variant="outlined">
      <CardHeader title="Schedule" slotProps={cardTitle} sx={sub} subheader="Runs the published version on its own, without a record. Missed runs are not caught up." />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={2}>
          {!!errors.length && <Alert severity="error">{errors.join(' · ')}</Alert>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField select size="small" label="Runs" value={every} onChange={(e) => setEvery(e.target.value as Every)} disabled={!isAdmin} sx={{ minWidth: 200 }}>
              {EVERY.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </TextField>
            {(every === 'daily' || every === 'weekly') && (
              <TextField size="small" label="At" type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={!isAdmin} slotProps={{ inputLabel: { shrink: true } }} />
            )}
            {every !== 'off' && every !== 'm15' && every !== 'm30' && (
              <Autocomplete size="small" options={zones} value={timezone} disableClearable onChange={(_, v) => setTimezone(v)} disabled={!isAdmin} sx={{ minWidth: 240, flex: 1 }}
                renderInput={(p) => <TextField {...p} label="Time zone" />} />
            )}
          </Stack>
          {every === 'weekly' && (
            <FormGroup row aria-label="Days">
              {DAYS.map((d, i) => (
                <FormControlLabel key={d} label={d} disabled={!isAdmin}
                  control={<Checkbox checked={days.includes(i)} onChange={() => setDays((list) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i].sort()))} />} />
              ))}
            </FormGroup>
          )}
          {fn.schedule && (
            <Typography variant="body2" color="text.secondary">
              {fn.scheduleText}. Next run: {fn.nextRunAt ? formatDateTime(fn.nextRunAt) : '—'}.
              {!fn.publishedVersion ? ' Nothing runs until the function is published.' : !fn.active ? ' Nothing runs while it is switched off.' : ''}
            </Typography>
          )}
          {isAdmin && (
            <Box>
              <Button variant="contained" loading={pending} disabled={every === 'weekly' && !days.length} onClick={() => save({ schedule: schedule() }, every === 'off' ? 'Schedule removed' : 'Schedule saved')}>
                Save schedule
              </Button>
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

const emptyInput = (): FunctionButtonInput => ({ name: '', label: '', type: 'text', required: false });

/** A button on the module's record pages (FN-13). */
function ButtonCard({ fn, isAdmin }: { fn: CrmFunctionDetail; isAdmin: boolean }) {
  const roles = useRoles();
  const { save, errors, pending } = useSave(fn);
  const [on, setOn] = useState(!!fn.button);
  const [button, setButton] = useState<FunctionButtonDef>(fn.button ?? { label: fn.label, roleIds: [], confirm: null, inputs: [] });
  useEffect(() => {
    setOn(!!fn.button);
    if (fn.button) setButton(fn.button);
  }, [fn.button]);
  const set = (patch: Partial<FunctionButtonDef>) => setButton((b) => ({ ...b, ...patch }));
  const setInput = (i: number, patch: Partial<FunctionButtonInput>) => set({ inputs: button.inputs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const roleOptions = (roles.data ?? []).map((r) => ({ id: r.id, label: r.displayName }));

  return (
    <Card variant="outlined">
      <CardHeader title="Button on records" slotProps={cardTitle} sx={sub}
        subheader={`A button on ${fn.moduleLabel ?? 'the module'}'s record pages. It runs with the Admin role, whoever presses it; the result's message is shown to them.`} />
      <CardContent sx={{ pt: 0 }}>
        {!fn.module ? (
          <Typography variant="body2" color="text.secondary">Give the function a module first (Settings tab): the button shows on its records.</Typography>
        ) : (
          <Stack spacing={2}>
            {!!errors.length && <Alert severity="error">{errors.join(' · ')}</Alert>}
            <FormControlLabel control={<Switch checked={on} onChange={(e) => setOn(e.target.checked)} disabled={!isAdmin} />} label={on ? 'Shown on records' : 'No button'} />
            {on && (
              <>
                <TextField size="small" label="Button label" value={button.label} onChange={(e) => set({ label: e.target.value })} disabled={!isAdmin} required />
                <Autocomplete
                  multiple
                  size="small"
                  options={roleOptions}
                  value={roleOptions.filter((r) => button.roleIds.includes(r.id))}
                  onChange={(_, v) => set({ roleIds: v.map((r) => r.id) })}
                  isOptionEqualToValue={(a, b) => a.id === b.id}
                  disabled={!isAdmin}
                  renderValue={(value, getItemProps) => value.map((r, index) => <Chip size="small" label={r.label} {...getItemProps({ index })} key={r.id} />)}
                  renderInput={(p) => <TextField {...p} label="Roles that see it" helperText={button.roleIds.length ? undefined : 'Everyone who can open the record sees it.'} />}
                />
                <TextField size="small" label="Confirmation" value={button.confirm ?? ''} onChange={(e) => set({ confirm: e.target.value || null })} disabled={!isAdmin}
                  placeholder="Optional: a question asked before it runs" />
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Form</Typography>
                  <Stack spacing={1.5}>
                    {button.inputs.map((inp, i) => (
                      <Box key={i} sx={{ display: 'grid', gap: 1, alignItems: 'center', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: 'minmax(0, 1fr) minmax(0, 1.5fr) 140px auto auto' } }}>
                        <TextField size="small" label="Name" value={inp.name} onChange={(e) => setInput(i, { name: e.target.value })} disabled={!isAdmin}
                          slotProps={{ htmlInput: { 'aria-label': `Input ${i + 1} name`, style: { fontFamily: 'monospace' } } }} />
                        <IconButton aria-label={`Remove input ${i + 1}`} onClick={() => set({ inputs: button.inputs.filter((_, j) => j !== i) })} disabled={!isAdmin} sx={{ gridColumn: { xs: 2, md: 5 }, gridRow: 1 }}><Close /></IconButton>
                        <TextField size="small" label="Label" value={inp.label} onChange={(e) => setInput(i, { label: e.target.value })} disabled={!isAdmin}
                          slotProps={{ htmlInput: { 'aria-label': `Input ${i + 1} label` } }} sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }} />
                        <TextField select size="small" label="Type" value={inp.type} onChange={(e) => setInput(i, { type: e.target.value as FunctionButtonInput['type'] })} disabled={!isAdmin}>
                          {(['text', 'textarea', 'number', 'date', 'boolean'] as const).map((t) => <MenuItem key={t} value={t}>{t === 'textarea' ? 'long text' : t === 'boolean' ? 'yes / no' : t}</MenuItem>)}
                        </TextField>
                        <FormControlLabel label="Required" control={<Checkbox checked={inp.required} onChange={(e) => setInput(i, { required: e.target.checked })} disabled={!isAdmin} />} />
                      </Box>
                    ))}
                    {!button.inputs.length && <Typography variant="body2" color="text.secondary">No form: the button runs at once (after the confirmation, if any). The code reads values from <code>input</code>.</Typography>}
                    {isAdmin && <Box><Button size="small" startIcon={<Add />} disabled={button.inputs.length >= 10} onClick={() => set({ inputs: [...button.inputs, emptyInput()] })}>Add input</Button></Box>}
                  </Stack>
                </Box>
              </>
            )}
            {isAdmin && (
              <Box>
                <Button variant="contained" loading={pending} disabled={on && !button.label.trim()}
                  onClick={() => save({ button: on ? { ...button, label: button.label.trim(), confirm: button.confirm?.trim() || null } : null }, on ? 'Button saved' : 'Button removed')}>
                  Save button
                </Button>
              </Box>
            )}
            {fn.button && !fn.publishedVersion && <Alert severity="info">The button appears once the function is published.</Alert>}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

/** The endpoint of an API (FaaS) function (FN-14, FN-15): callable whenever it is published and on. */
function EndpointCard({ fn }: { fn: CrmFunctionDetail }) {
  const openapi = useOpenApi();
  const api = openapi.data?.servers?.[0]?.url ?? apiBaseUrl();
  const url = `${api}/functions/${fn.name}/invoke`;
  const curl = `curl -X POST ${url} \\\n  -H 'Authorization: Bearer <app token with functions:invoke>' \\\n  -H 'Content-Type: application/json' \\\n  -d '{ "email": "ada@example.com" }'`;
  const live = !!fn.publishedVersion && fn.active;
  return (
    <Card variant="outlined">
      <CardHeader title="API endpoint" slotProps={cardTitle} sx={sub}
        subheader="API apps call the function here: the JSON body becomes input, and the answer's result is what the function returns." />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={2}>
          <Alert severity={live ? 'success' : 'info'}>
            {live ? `Callable now: it runs version ${fn.publishedVersion}.` : !fn.publishedVersion ? 'Publish the function to make it callable.' : 'Switched off: calls answer 409 FUNCTION_UNAVAILABLE.'}
          </Alert>
          <CodeSnippet label="Endpoint (curl)" code={curl} />
          <Typography variant="body2" color="text.secondary">
            The app needs the <strong>Function endpoints: Call</strong> scope (<code>functions:invoke</code>), and a role that allows it. Set it on the app under{' '}
            <Link component={RouterLink} to="/settings/api-apps">API apps</Link>. App rate limits apply; each call shows on the Runs tab.
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Workflows that run an automation function. */
function WorkflowsCard({ fn }: { fn: CrmFunctionDetail }) {
  return (
    <Card variant="outlined">
      <CardHeader title="Workflows" slotProps={cardTitle} sx={sub}
        subheader={`Workflows of ${fn.moduleLabel ?? 'the module'} run it with the “Run a function” action, on the record that fired them.`} />
      <CardContent sx={{ pt: 0 }}>
        {fn.usedBy.length ? (
          <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
            {fn.usedBy.map((w) => (
              <Chip key={w.id} component={RouterLink} to={`/settings/automation/workflows/${w.id}`} clickable size="small" variant="outlined" label={`${w.name}${w.isActive ? '' : ' (inactive)'}`} />
            ))}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            No workflow runs it yet. Add it to one under <Link component={RouterLink} to="/settings/automation">Automation</Link>.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

/** The Triggers tab: only what the function's category offers (FN-12 to FN-15). */
export function FunctionTriggers({ fn, isAdmin }: { fn: CrmFunctionDetail; isAdmin: boolean }) {
  return (
    <Stack spacing={2}>
      {!fn.publishedVersion && <Alert severity="info">Triggers run the published version: publish the function for them to work.</Alert>}
      {fn.category === 'automation' && (
        <>
          <WorkflowsCard fn={fn} />
          <ButtonCard fn={fn} isAdmin={isAdmin} />
        </>
      )}
      {fn.category === 'scheduled' && <ScheduleCard fn={fn} isAdmin={isAdmin} />}
      {fn.category === 'api' && <EndpointCard fn={fn} />}
    </Stack>
  );
}
