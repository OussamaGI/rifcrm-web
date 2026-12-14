import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Checkbox, Chip, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, IconButton, LinearProgress,
  Link, Menu, MenuItem, Radio, RadioGroup, Stack, Switch, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import DataObject from '@mui/icons-material/DataObject';
import { useApiApps } from '../../../api/apiApps';
import { errorDetails, errorMessage } from '../../../api/client';
import { useModules } from '../../../api/records';
import type { ModuleDef, ViewFilter, Webhook, WebhookParam, WebhookWithSecret } from '../../../api/types';
import { useSaveWebhook, useWebhook } from '../../../api/webhooks';
import { useAuth } from '../../../auth/AuthContext';
import { PageHeader } from '../../../components/PageHeader';
import { FilterFields } from '../../../crm/FilterFields';
import { draftToFilter, emptyDraft, filterToDraft, type FilterDraft } from '../../../crm/filters';
import { SecretDialog } from '../apiApps/SecretDialog';
import { EVENT_LABELS, headerNameProblem, MAX_HEADERS, MAX_PARAMS, paramFields, unknownMerges, webhookUrlProblem } from './helpers';

const EVENTS = Object.keys(EVENT_LABELS) as Webhook['events'];
const cardTitle = { title: { variant: 'h6', component: 'h2' } } as const;
const subheader = { '& .MuiCardHeader-subheader': { typography: 'body2' } };

let seq = 0;
type Keyed<T> = T & { rowId: number };

interface Draft {
  name: string;
  url: string;
  description: string;
  active: boolean;
  kind: 'general' | 'app';
  appId: string;
  events: Webhook['events'];
  allModules: boolean;
  modules: string[];
  criteria: Keyed<FilterDraft>[];
  payload: Webhook['payload'];
  params: Keyed<WebhookParam>[];
  /** `existing` headers keep their hidden value when left empty. */
  headers: Keyed<{ name: string; value: string; existing: boolean }>[];
}

function toDraft(h: Webhook | undefined, modules: ModuleDef[], appId: string | null): Draft {
  const module = h && h.modules.length === 1 ? modules.find((m) => m.name === h.modules[0]) : undefined;
  return {
    name: h?.name ?? '',
    url: h?.url ?? '',
    description: h?.description ?? '',
    active: h?.active ?? true,
    kind: (h ? h.appId : appId) ? 'app' : 'general',
    appId: h?.appId ?? appId ?? '',
    events: h?.events ?? ['created', 'updated', 'deleted'],
    allModules: h?.modules.includes('*') ?? false,
    modules: h?.modules.filter((m) => m !== '*') ?? [],
    criteria: h && module ? h.criteria.map((c) => ({ ...filterToDraft(module, c), rowId: ++seq })) : [],
    payload: h?.payload ?? 'event',
    params: (h?.params ?? []).map((p) => ({ ...p, rowId: ++seq })),
    headers: (h?.headerNames ?? []).map((name) => ({ name, value: '', existing: true, rowId: ++seq })),
  };
}

/** What a custom payload will look like, with each value described. */
function previewBody(module: ModuleDef, params: WebhookParam[]) {
  const labels = new Map(paramFields(module).map((f) => [f.name, f.label]));
  const body: Record<string, string> = {};
  for (const p of params) if (p.key.trim()) body[p.key.trim()] = p.kind === 'field' ? `<${labels.get(p.value) ?? 'choose a field'}>` : p.value;
  return JSON.stringify(body, null, 2);
}

/** One custom parameter: a key, and a field or text with merge fields. */
function ParamRow({ module, param, index, onChange, onRemove }: { module: ModuleDef; param: WebhookParam; index: number; onChange: (p: WebhookParam) => void; onRemove: () => void }) {
  const fields = useMemo(() => paramFields(module), [module]);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const unknown = param.kind === 'text' ? unknownMerges(module, param.value) : [];
  return (
    <Box sx={{ display: 'grid', gap: 1, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: 'minmax(0, 2fr) minmax(0, 1.3fr) minmax(0, 4fr) auto' } }}>
      <TextField size="small" label="Key" value={param.key} onChange={(e) => onChange({ ...param, key: e.target.value })} slotProps={{ htmlInput: { 'aria-label': `Parameter ${index + 1} key` } }} />
      <IconButton aria-label={`Remove parameter ${index + 1}`} onClick={onRemove} sx={{ gridColumn: { xs: 2, md: 4 }, gridRow: { xs: 1, md: 1 } }}><Close /></IconButton>
      <TextField select size="small" label="Value from" value={param.kind} onChange={(e) => onChange({ ...param, kind: e.target.value as WebhookParam['kind'], value: '' })} sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}>
        <MenuItem value="field">A field</MenuItem>
        <MenuItem value="text">Text</MenuItem>
      </TextField>
      {param.kind === 'field' ? (
        <Autocomplete
          size="small"
          options={fields}
          groupBy={(f) => f.group}
          value={fields.find((f) => f.name === param.value) ?? null}
          onChange={(_, f) => onChange({ ...param, value: f?.name ?? '' })}
          getOptionLabel={(f) => f.label}
          isOptionEqualToValue={(a, b) => a.name === b.name}
          renderInput={(p) => <TextField {...p} label="Field" slotProps={{ ...p.slotProps, htmlInput: { ...p.slotProps.htmlInput, 'aria-label': `Parameter ${index + 1} field` } }} />}
          sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
        />
      ) : (
        <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}>
          <TextField size="small" fullWidth label="Text" value={param.value} onChange={(e) => onChange({ ...param, value: e.target.value })}
            error={!!unknown.length} helperText={unknown.length ? `Unknown: ${unknown.map((n) => `{{${n}}}`).join(', ')}` : undefined}
            slotProps={{
              htmlInput: { 'aria-label': `Parameter ${index + 1} text` },
              input: { endAdornment: <IconButton size="small" edge="end" aria-label={`Insert a field into parameter ${index + 1}`} onClick={(e) => setMenu(e.currentTarget)}><DataObject fontSize="small" /></IconButton> },
            }} />
          <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { maxHeight: 360 } } }}>
            {fields.map((f) => (
              <MenuItem key={f.name} dense onClick={() => { onChange({ ...param, value: `${param.value}{{${f.name}}}` }); setMenu(null); }}>{f.label}</MenuItem>
            ))}
          </Menu>
        </Box>
      )}
    </Box>
  );
}

/** /settings/webhooks/new and /settings/webhooks/:id/edit (API-21). */
export function WebhookEditorPage() {
  const { id } = useParams();
  const creating = !id;
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const modules = useModules();
  const hook = useWebhook(id);
  const apps = useApiApps(can('api_apps:read'));
  const save = useSaveWebhook();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [created, setCreated] = useState<WebhookWithSecret | null>(null);

  useEffect(() => {
    if (draft || !modules.data || (!creating && !hook.data)) return;
    setDraft(toDraft(hook.data, modules.data, search.get('appId')));
  }, [draft, modules.data, hook.data, creating, search]);

  if (hook.isError) return <Alert severity="error">{errorMessage(hook.error)}</Alert>;
  if (modules.isError) return <Alert severity="error">{errorMessage(modules.error)}</Alert>;
  if (!draft || !modules.data) return <LinearProgress />;

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const serverApps = (apps.data ?? []).filter((a) => a.type === 'server');
  const single = !draft.allModules && draft.modules.length === 1 ? modules.data.find((m) => m.name === draft.modules[0]) : undefined;
  const filters = single ? draft.criteria.map((c) => draftToFilter(single, c)) : [];
  const urlProblem = webhookUrlProblem(draft.url);
  const backTo = creating ? (draft.kind === 'app' && draft.appId ? `/settings/api-apps/${draft.appId}` : '/settings/webhooks') : `/settings/webhooks/${id}`;

  const setModules = (patch: Partial<Pick<Draft, 'allModules' | 'modules'>>) => {
    const next = { ...draft, ...patch };
    const stillSingle = !next.allModules && next.modules.length === 1 && next.modules[0] === draft.modules[0] && !draft.allModules;
    // Criteria and parameters belong to one module: start them over when it changes.
    set({ ...patch, ...(stillSingle ? {} : { criteria: [], params: [], payload: 'event' as const }) });
  };

  const onSave = async () => {
    const problems = [
      ...(!draft.name.trim() ? ['Name the webhook'] : []),
      ...(urlProblem ? [urlProblem] : []),
      ...(draft.kind === 'app' && !draft.appId ? ['Choose the app'] : []),
      ...(!draft.events.length ? ['Choose at least one event'] : []),
      ...(!draft.allModules && !draft.modules.length ? ['Choose modules, or all modules'] : []),
      ...(filters.some((f) => !f) ? ['Complete or remove each criterion'] : []),
      ...(draft.payload === 'custom' && !draft.params.length ? ['Add at least one parameter'] : []),
      ...(draft.payload === 'custom' ? draft.params.flatMap((p, i) => (!p.key.trim() ? [`Parameter ${i + 1}: enter a key`] : p.kind === 'field' && !p.value ? [`Parameter ${i + 1}: choose a field`] : [])) : []),
      ...draft.headers.flatMap((h, i) => {
        const problem = headerNameProblem(h.name);
        if (problem) return [`Header ${i + 1}: ${problem}`];
        return !h.existing && !h.value.trim() ? [`Header ${h.name}: enter a value`] : [];
      }),
    ];
    setErrors(problems);
    if (problems.length) return;
    try {
      const saved = await save.mutateAsync({
        id,
        name: draft.name.trim(),
        ...(creating ? { appId: draft.kind === 'app' ? draft.appId : null } : {}),
        url: draft.url.trim(),
        description: draft.description.trim() || null,
        active: draft.active,
        events: draft.events,
        modules: draft.allModules ? ['*'] : draft.modules,
        criteria: filters as ViewFilter[],
        payload: draft.payload,
        params: draft.payload === 'custom' ? draft.params.map(({ rowId: _r, ...p }) => ({ ...p, key: p.key.trim() })) : [],
        headers: draft.headers.map((h) => ({ name: h.name.trim(), value: h.value.trim() ? h.value : h.existing ? null : '' })),
      });
      if (creating) setCreated(saved as WebhookWithSecret);
      else navigate(`/settings/webhooks/${id}`);
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
    }
  };

  const paramsDisabled = !single;
  return (
    <>
      <PageHeader title={creating ? 'New webhook' : `Edit ${hook.data?.name ?? 'webhook'}`} />
      <Typography variant="body2" sx={{ mb: 2 }}>
        <Link component={RouterLink} to={backTo}>Back</Link>
      </Typography>
      <Stack spacing={2}>
        <Card variant="outlined">
          <CardHeader title="Where it goes" slotProps={cardTitle} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <TextField label="Name" value={draft.name} onChange={(e) => set({ name: e.target.value })} required autoFocus />
              <TextField label="URL" value={draft.url} onChange={(e) => set({ url: e.target.value })} required placeholder="https://hooks.zapier.com/…"
                error={!!draft.url && !!urlProblem} helperText={(draft.url && urlProblem) || 'RifCRM sends a signed POST request with a JSON body here.'} />
              <TextField label="Description" value={draft.description} onChange={(e) => set({ description: e.target.value })} />
              <FormControlLabel control={<Switch checked={draft.active} onChange={(e) => set({ active: e.target.checked })} />} label="Active" />
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Kind" slotProps={cardTitle} sx={subheader}
            subheader={creating ? 'This cannot be changed later.' : undefined} />
          <CardContent sx={{ pt: 0 }}>
            {creating ? (
              <Stack spacing={1.5}>
                <RadioGroup value={draft.kind} onChange={(e) => set({ kind: e.target.value as Draft['kind'] })} aria-label="Kind">
                  <FormControlLabel value="general" control={<Radio />} label={<><strong>General webhook</strong><Typography variant="body2" color="text.secondary">Sends every matching record, whoever owns it. Setting it up needs permission to see all records of its modules.</Typography></>} sx={{ alignItems: 'flex-start', mb: 1, '& .MuiRadio-root': { pt: 0.5 } }} />
                  <FormControlLabel value="app" disabled={!serverApps.length} control={<Radio />} label={<><strong>Webhook of an API app</strong><Typography variant="body2" color="text.secondary">{serverApps.length ? "Only sends records the app can read, and stops when the app is turned off." : 'Needs a server API app.'}</Typography></>} sx={{ alignItems: 'flex-start', '& .MuiRadio-root': { pt: 0.5 } }} />
                </RadioGroup>
                {draft.kind === 'app' && (
                  <TextField select label="App" value={draft.appId} onChange={(e) => set({ appId: e.target.value })} sx={{ maxWidth: 400 }}>
                    {serverApps.map((a) => <MenuItem key={a.id} value={a.id}>{a.name}{a.active ? '' : ' (off)'}</MenuItem>)}
                  </TextField>
                )}
              </Stack>
            ) : (
              <Typography>{hook.data?.app ? <>Webhook of the app <Link component={RouterLink} to={`/settings/api-apps/${hook.data.app.id}`}>{hook.data.app.name}</Link></> : 'General webhook'}</Typography>
            )}
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="When" slotProps={cardTitle} sx={subheader} subheader="Which record changes send a request." />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2.5}>
              <FormControl>
                <FormLabel>Events</FormLabel>
                <FormGroup row>
                  {EVENTS.map((e) => (
                    <FormControlLabel key={e} label={`Record ${EVENT_LABELS[e].toLowerCase()}`}
                      control={<Checkbox checked={draft.events.includes(e)} onChange={() => set({ events: draft.events.includes(e) ? draft.events.filter((x) => x !== e) : [...draft.events, e] })} />} />
                  ))}
                </FormGroup>
              </FormControl>
              <FormControl>
                <FormLabel>Modules</FormLabel>
                <FormControlLabel control={<Switch checked={draft.allModules} onChange={(e) => setModules({ allModules: e.target.checked })} />} label="All modules, including ones added later" />
                {!draft.allModules && (
                  <Autocomplete
                    multiple
                    options={modules.data.map((m) => m.name)}
                    value={draft.modules}
                    onChange={(_, v) => setModules({ modules: v })}
                    getOptionLabel={(n) => modules.data!.find((m) => m.name === n)?.displayName ?? n}
                    renderValue={(value, getItemProps) => value.map((n, index) => <Chip size="small" label={modules.data!.find((m) => m.name === n)?.displayName ?? n} {...getItemProps({ index })} key={n} />)}
                    renderInput={(params) => <TextField {...params} label="Choose modules" />}
                    sx={{ mt: 1 }}
                  />
                )}
              </FormControl>
              <Box>
                <Typography sx={{ fontWeight: 600 }}>Criteria</Typography>
                {single ? (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    {draft.criteria.map((c, i) => (
                      <Stack key={c.rowId} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                          <FilterFields module={single} name={`Criterion ${i + 1}`} allowMe={false} draft={c} onChange={(d) => set({ criteria: draft.criteria.map((x) => (x.rowId === c.rowId ? { ...d, rowId: c.rowId } : x)) })} />
                        </Box>
                        <IconButton aria-label={`Remove criterion ${i + 1}`} onClick={() => set({ criteria: draft.criteria.filter((x) => x.rowId !== c.rowId) })}><Close /></IconButton>
                      </Stack>
                    ))}
                    {!draft.criteria.length && <Typography variant="body2" color="text.secondary">No criteria: every {single.singularName.toLowerCase()} is sent.</Typography>}
                    <Box><Button startIcon={<Add />} onClick={() => set({ criteria: [...draft.criteria, { ...emptyDraft(), rowId: ++seq }] })}>Add criterion</Button></Box>
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">Choose exactly one module to send only records that match criteria.</Typography>
                )}
              </Box>
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="What it sends" slotProps={cardTitle} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <RadioGroup value={draft.payload} onChange={(e) => set({ payload: e.target.value as Draft['payload'] })} aria-label="Payload">
                <FormControlLabel value="event" control={<Radio />} sx={{ alignItems: 'flex-start', mb: 1, '& .MuiRadio-root': { pt: 0.5 } }}
                  label={<><strong>Standard event</strong><Typography variant="body2" color="text.secondary">The whole record, the fields that changed and who changed it, as described in the developer guide.</Typography></>} />
                <FormControlLabel value="custom" disabled={paramsDisabled} control={<Radio />} sx={{ alignItems: 'flex-start', '& .MuiRadio-root': { pt: 0.5 } }}
                  label={<><strong>Custom parameters</strong><Typography variant="body2" color="text.secondary">{paramsDisabled ? 'Choose exactly one module to pick the values sent.' : 'Only the keys and values you choose, as a flat JSON object.'}</Typography></>} />
              </RadioGroup>
              {draft.payload === 'custom' && single && (
                <>
                  <Stack spacing={2}>
                    {draft.params.map((p, i) => (
                      <ParamRow key={p.rowId} module={single} param={p} index={i}
                        onChange={(next) => set({ params: draft.params.map((x) => (x.rowId === p.rowId ? { ...next, rowId: p.rowId } : x)) })}
                        onRemove={() => set({ params: draft.params.filter((x) => x.rowId !== p.rowId) })} />
                    ))}
                  </Stack>
                  <Box>
                    <Button startIcon={<Add />} disabled={draft.params.length >= MAX_PARAMS} onClick={() => set({ params: [...draft.params, { key: '', kind: 'field', value: '', rowId: ++seq }] })}>
                      Add parameter
                    </Button>
                  </Box>
                  <FormHelperText sx={{ mt: 0 }}>
                    A field is sent as stored: numbers stay numbers, dates are YYYY-MM-DD, linked records and users are their ID. Text can include fields as {'{{field}}'}, filled in as readable text.
                  </FormHelperText>
                  {!!draft.params.length && (
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Body preview</Typography>
                      <Box component="pre" aria-label="Body preview" sx={{ m: 0, p: 1.5, bgcolor: 'action.hover', borderRadius: 1, overflow: 'auto', fontSize: 13 }}>
                        {previewBody(single, draft.params)}
                      </Box>
                    </Box>
                  )}
                </>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Custom headers" slotProps={cardTitle} sx={subheader}
            subheader="For example Authorization, when the receiver wants a token. Values are stored encrypted and never shown again." />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={1.5}>
              {draft.headers.map((h, i) => {
                const problem = h.name ? headerNameProblem(h.name) : null;
                return (
                  <Box key={h.rowId} sx={{ display: 'grid', gap: 1, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: 'minmax(0, 1fr) minmax(0, 2fr) auto' } }}>
                    <TextField size="small" label="Name" value={h.name} disabled={h.existing} error={!!problem} helperText={problem ?? undefined}
                      onChange={(e) => set({ headers: draft.headers.map((x) => (x.rowId === h.rowId ? { ...x, name: e.target.value } : x)) })}
                      slotProps={{ htmlInput: { 'aria-label': `Header ${i + 1} name` } }} />
                    <TextField size="small" label="Value" value={h.value} placeholder={h.existing ? 'Unchanged' : undefined}
                      onChange={(e) => set({ headers: draft.headers.map((x) => (x.rowId === h.rowId ? { ...x, value: e.target.value } : x)) })}
                      slotProps={{ inputLabel: h.existing ? { shrink: true } : undefined, htmlInput: { 'aria-label': `Header ${i + 1} value`, autoComplete: 'off' } }}
                      sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' }, gridRow: { xs: 2, sm: 'auto' } }} />
                    <IconButton aria-label={`Remove header ${i + 1}`} onClick={() => set({ headers: draft.headers.filter((x) => x.rowId !== h.rowId) })} sx={{ gridColumn: { xs: 2, sm: 3 }, gridRow: 1 }}><Close /></IconButton>
                  </Box>
                );
              })}
              {!draft.headers.length && <Typography variant="body2" color="text.secondary">No custom headers.</Typography>}
              <Box>
                <Button startIcon={<Add />} disabled={draft.headers.length >= MAX_HEADERS} onClick={() => set({ headers: [...draft.headers, { name: '', value: '', existing: false, rowId: ++seq }] })}>Add header</Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>

        {!!errors.length && (
          <Alert severity="error">
            {errors.length === 1 ? errors[0] : <Box component="ul" sx={{ m: 0, pl: 2 }}>{errors.map((e) => <li key={e}>{e}</li>)}</Box>}
          </Alert>
        )}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <Button onClick={() => navigate(backTo)} disabled={save.isPending}>Cancel</Button>
          <Button variant="contained" onClick={onSave} loading={save.isPending}>{creating ? 'Create webhook' : 'Save'}</Button>
        </Stack>
      </Stack>

      {created && (
        <SecretDialog open title={`${created.name} is ready`} idLabel="Webhook URL" clientId={created.url} secretLabel="Signing secret" secret={created.secret}
          note="The receiver can use it to check the RifCRM-Signature header of each request (HMAC-SHA256)."
          onClose={() => navigate(`/settings/webhooks/${created.id}`, { replace: true })} />
      )}
    </>
  );
}
