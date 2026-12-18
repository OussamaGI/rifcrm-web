import { lazy, Suspense, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, IconButton,
  LinearProgress, Link, MenuItem, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import PlayArrow from '@mui/icons-material/PlayArrow';
import { errorDetails, errorMessage } from '../../api/client';
import {
  useDeleteFunction, useDeleteSecret, useFunction, useFunctionRun, useFunctionRuns, useFunctionTypes, useFunctionVersions, usePublishFunction, useRestoreVersion, useSetSecret,
  useTestFunction, useUpdateFunction,
} from '../../api/functions';
import { useModules } from '../../api/records';
import type { CrmFunctionDetail, FunctionRun, RecordRef } from '../../api/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { formatDateTime } from '../../crm/fields';
import { ReferenceInput } from '../../crm/ReferenceInput';
import { CATEGORIES, CategoryChip, RUN_STATUS, useIsAdmin } from './FunctionsTab';
import { FunctionTriggers } from './FunctionTriggers';

const TRIGGER_LABEL = { workflow: 'Workflow', test: 'Test', schedule: 'Schedule', button: 'Button', endpoint: 'API endpoint' } as const;

const CodeEditor = lazy(() => import('../../components/CodeEditor'));
const TABS = ['code', 'settings', 'triggers', 'versions', 'runs'] as const;
type TabName = (typeof TABS)[number];
const cardTitle = { title: { variant: 'subtitle1', sx: { fontWeight: 600 } } } as const;
const DOMAIN_RE = /^(\*\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

const json = (v: unknown) => JSON.stringify(v, null, 2);
const Pre = ({ children, label }: { children: string; label: string }) => (
  <Box component="pre" aria-label={label} sx={{ m: 0, p: 1.5, bgcolor: 'action.hover', borderRadius: 1, overflow: 'auto', maxHeight: 320, fontSize: 13 }}>{children}</Box>
);

/** Everything about one run: outcome, error, result, log and calls. */
export function RunDetails({ run, functionId }: { run: FunctionRun; functionId: string }) {
  const status = RUN_STATUS[run.status];
  return (
    <Stack spacing={2}>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        <Chip size="small" color={status.color} label={status.label} />
        <Typography variant="body2" color="text.secondary">
          {run.test ? 'Test of the draft' : `Version ${run.version} · ${{ workflow: 'from a workflow', schedule: 'on its schedule', button: 'from a button', endpoint: 'called by an API app', test: 'test' }[run.trigger]}`}
          {' · '}{run.durationMs ?? '…'} ms · {run.crmCalls} CRM call{run.crmCalls === 1 ? '' : 's'} · {run.httpCalls} outside request{run.httpCalls === 1 ? '' : 's'}
        </Typography>
        {run.recordId && run.module && <Link component={RouterLink} to={`/${run.module}/${run.recordId}`} variant="body2">Open the record</Link>}
        {run.workflowId && <Link component={RouterLink} to={`/settings/automation/workflows/${run.workflowId}?tab=runs`} variant="body2">Workflow runs</Link>}
      </Stack>
      {run.error && <Alert severity={run.status === 'skipped' ? 'info' : 'error'}>{run.errorLine ? `Line ${run.errorLine}: ` : ''}{run.error}</Alert>}
      {run.result !== null && run.result !== undefined && (
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Result</Typography>
          <Pre label="Result">{json(run.result)}</Pre>
        </Box>
      )}
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Log</Typography>
        {run.log.length ? (
          <Box component="ol" aria-label="Log" sx={{ m: 0, p: 1.5, pl: 4, bgcolor: 'action.hover', borderRadius: 1, maxHeight: 480, overflow: 'auto', fontFamily: 'monospace', fontSize: 13 }}>
            {run.log.map((l, i) => (
              <Box component="li" key={i} sx={{ color: l.level === 'error' ? 'error.main' : l.level === 'warn' ? 'warning.dark' : 'text.primary', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{l.message}</Box>
            ))}
          </Box>
        ) : <Typography variant="body2" color="text.secondary">Nothing logged.</Typography>}
      </Box>
      {!!run.calls.length && (
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Calls</Typography>
          <TableContainer>
            <Table size="small" aria-label="Calls">
              <TableBody>
                {run.calls.map((c, i) => (
                  <TableRow key={i}>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 13, overflowWrap: 'anywhere' }}>
                      {c.kind === 'crm' ? `${c.op}${c.module ? ` · ${c.module}` : ''}${c.id ? ` · ${c.id.slice(0, 8)}…` : ''}` : `${c.method} ${c.host ?? ''}${c.path ?? ''}`}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {c.simulated && <Chip size="small" variant="outlined" color="info" label="Simulated: not saved" sx={{ mr: 1 }} />}
                      {c.error ? <Typography component="span" variant="body2" color="error">{c.error}</Typography> : c.status ? `HTTP ${c.status}` : 'OK'}
                    </TableCell>
                    <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}>{c.durationMs} ms</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
      <Typography variant="caption" color="text.secondary">Run {run.id} · started {formatDateTime(run.startedAt)} · <Link component={RouterLink} to={`/settings/automation/functions/${functionId}?tab=runs&run=${run.id}`}>permalink</Link></Typography>
    </Stack>
  );
}

function CodeTab({ fn, isAdmin }: { fn: CrmFunctionDetail; isAdmin: boolean }) {
  const notify = useNotify();
  const types = useFunctionTypes();
  const update = useUpdateFunction();
  const test = useTestFunction();
  const [code, setCode] = useState(fn.draftCode);
  const [record, setRecord] = useState<RecordRef | null>(null);
  const [inputText, setInputText] = useState('{}');
  // API functions are tested with a request body, so its editor starts open.
  const [showInput, setShowInput] = useState(fn.category === 'api');
  const [run, setRun] = useState<FunctionRun | null>(null);
  const [warn, setWarn] = useState(false);
  const dirty = code !== fn.draftCode;
  const ackKey = `rifcrm.function.${fn.id}.outsideTestAck`;

  useEffect(() => setCode(fn.draftCode), [fn.draftCode]);

  const saveDraft = async () => {
    try {
      await update.mutateAsync({ id: fn.id, code });
      notify('Draft saved');
      return true;
    } catch (err) {
      notify(errorMessage(err), 'error');
      return false;
    }
  };

  const runTest = async () => {
    let input: Record<string, unknown> = {};
    try {
      input = inputText.trim() ? (JSON.parse(inputText) as Record<string, unknown>) : {};
    } catch {
      return notify('The input is not valid JSON', 'error');
    }
    if (dirty && !(await saveDraft())) return;
    try {
      setRun(await test.mutateAsync({ id: fn.id, recordId: fn.category === 'automation' ? (record?.id ?? null) : null, input: fn.category === 'scheduled' ? {} : input }));
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };
  const onTest = () => {
    // Outside requests are real in tests: say so once per function and browser.
    if (fn.draftDomains.length && !localStorage.getItem(ackKey)) return setWarn(true);
    void runTest();
  };

  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Suspense fallback={<LinearProgress />}>
            <CodeEditor value={code} onChange={setCode} types={types.data} readOnly={!isAdmin} ariaLabel={`Code of ${fn.label}`}
              errors={run?.errorLine && !dirty ? [{ line: run.errorLine, message: run.error ?? 'Error' }] : []} />
          </Suspense>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ p: 1.5, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">
            {dirty ? 'Unsaved changes.' : fn.hasDraftChanges ? (fn.publishedVersion ? `The draft differs from version ${fn.publishedVersion}: publish it to use it in workflows.` : 'Not published yet.') : `The draft is version ${fn.publishedVersion}.`}
            {' '}Autocomplete knows the context and your modules; type <code>crm.</code> or <code>record.data.</code>
          </Typography>
          {isAdmin && <Button variant="outlined" onClick={saveDraft} disabled={!dirty} loading={update.isPending} sx={{ flexShrink: 0 }}>Save draft</Button>}
        </Stack>
      </Card>

      {isAdmin && (
        <Card variant="outlined">
          <CardHeader title="Test" slotProps={cardTitle} sx={{ '& .MuiCardHeader-subheader': { typography: 'body2' } }}
            subheader="Runs the draft now. Reads are real; record changes are checked but not saved; outside requests are real." />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={1.5}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'flex-start' } }}>
                {fn.category === 'automation' && fn.module ? (
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <ReferenceInput label={`${fn.moduleLabel ?? fn.module} to test with`} targets={[fn.module]} value={record} onChange={setRecord} />
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    {fn.category === 'scheduled' ? 'Runs as on its schedule: without a record or input.' : 'Runs as when an API app calls it: the input below is the request body.'}
                  </Typography>
                )}
                <Button variant="contained" startIcon={<PlayArrow />} onClick={onTest} loading={test.isPending} disabled={fn.category === 'automation' && !record} sx={{ flexShrink: 0 }}>
                  {dirty ? 'Save and test' : 'Run test'}
                </Button>
              </Stack>
              {fn.category !== 'scheduled' && (
                <Box>
                  {fn.category === 'automation' && <Button size="small" onClick={() => setShowInput((v) => !v)}>{showInput ? 'Hide button form' : 'Add button form values (JSON)'}</Button>}
                  <Collapse in={showInput}>
                    <TextField label={fn.category === 'api' ? 'Request body (JSON)' : 'Button form (JSON)'} value={inputText} onChange={(e) => setInputText(e.target.value)} multiline minRows={3} fullWidth
                      helperText={fn.category === 'api' ? 'What the function receives as input.' : 'What the function receives as form; workflows send {}. The record you picked is its input.'}
                      slotProps={{ htmlInput: { style: { fontFamily: 'monospace', fontSize: 13 } } }} sx={{ mt: 1 }} />
                  </Collapse>
                </Box>
              )}
              {test.isPending && <LinearProgress />}
              {run && <RunDetails run={run} functionId={fn.id} />}
            </Stack>
          </CardContent>
        </Card>
      )}
      <ConfirmDialog
        open={warn}
        title="This test makes real outside requests"
        message={`The function may call ${fn.draftDomains.join(', ')}. Those requests really happen, unlike record changes, which are only simulated.`}
        confirmLabel="Run the test"
        onClose={() => setWarn(false)}
        onConfirm={() => {
          localStorage.setItem(ackKey, '1');
          setWarn(false);
          void runTest();
        }}
      />
    </Stack>
  );
}

function SettingsTab({ fn, isAdmin }: { fn: CrmFunctionDetail; isAdmin: boolean }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const modules = useModules();
  const update = useUpdateFunction();
  const setSecret = useSetSecret();
  const deleteSecret = useDeleteSecret();
  const remove = useDeleteFunction();
  const [label, setLabel] = useState(fn.label);
  const [description, setDescription] = useState(fn.description ?? '');
  const [module, setModule] = useState(fn.module ?? '');
  const [domains, setDomains] = useState(fn.draftDomains);
  const [errors, setErrors] = useState<string[]>([]);
  const [secretName, setSecretName] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete' } | { kind: 'secret'; name: string } | null>(null);
  const badDomains = domains.filter((d) => !DOMAIN_RE.test(d));

  useEffect(() => {
    setLabel(fn.label);
    setDescription(fn.description ?? '');
    setModule(fn.module ?? '');
    setDomains(fn.draftDomains);
  }, [fn]);

  const save = async () => {
    const problems = [...(!label.trim() ? ['Enter a label'] : []), ...(badDomains.length ? [`Not a domain: ${badDomains.join(', ')}`] : [])];
    setErrors(problems);
    if (problems.length) return;
    try {
      await update.mutateAsync({ id: fn.id, label: label.trim(), description: description.trim() || null, ...(fn.category === 'automation' ? { module: module || null } : {}), domains });
      notify('Settings saved');
    } catch (err) {
      const details = errorDetails(err);
      setErrors(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
    }
  };
  const addSecret = async () => {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(secretName)) return notify('Secret names use letters, digits and underscores', 'error');
    try {
      await setSecret.mutateAsync({ id: fn.id, name: secretName, value: secretValue });
      notify(`Secret ${secretName} saved`);
      setSecretName('');
      setSecretValue('');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <Stack spacing={2}>
      <Card variant="outlined">
        <CardHeader title="Details" slotProps={cardTitle} />
        <CardContent sx={{ pt: 0 }}>
          <Stack spacing={2}>
            {!!errors.length && <Alert severity="error">{errors.join(' · ')}</Alert>}
            <TextField label="Label" value={label} onChange={(e) => setLabel(e.target.value)} disabled={!isAdmin} required />
            <TextField label="Name" value={fn.name} disabled helperText="Set when the function was created." slotProps={{ htmlInput: { style: { fontFamily: 'monospace' } } }} />
            <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!isAdmin} multiline minRows={2} />
            <TextField label="Category" value={CATEGORIES[fn.category].label} disabled helperText={`${CATEGORIES[fn.category].description} Set when the function was created.`} />
            {fn.category === 'automation' && (
              <TextField select label="Module" value={module} onChange={(e) => setModule(e.target.value)} disabled={!isAdmin || fn.usedBy.length > 0} required
                helperText={fn.usedBy.length ? 'Workflows use this function: remove it from them to change its module.' : 'It runs on records of this module.'}>
                {(modules.data ?? []).map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
              </TextField>
            )}
            <Autocomplete
              multiple
              freeSolo
              options={[]}
              value={domains}
              disabled={!isAdmin}
              onChange={(_, v) => setDomains(v.map((d) => d.trim().toLowerCase()).filter(Boolean))}
              renderValue={(value, getItemProps) => value.map((d, index) => <Chip size="small" label={d} color={DOMAIN_RE.test(d) ? 'default' : 'error'} {...getItemProps({ index })} key={d} />)}
              renderInput={(params) => (
                <TextField {...params} label="Allowed domains" placeholder={domains.length ? '' : 'api.example.com, then Enter'}
                  helperText="The only addresses http.fetch may reach: a domain such as api.example.com, or *.example.com for its subdomains. Applies when published." />
              )}
            />
            {isAdmin && <Box><Button variant="contained" onClick={save} loading={update.isPending}>Save settings</Button></Box>}
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardHeader title="Secrets" slotProps={cardTitle} sx={{ '& .MuiCardHeader-subheader': { typography: 'body2' } }}
          subheader={<>Read in code with <code>secrets.get('NAME')</code>. Stored encrypted, never shown again, and masked in logs and results.</>} />
        <CardContent sx={{ pt: 0 }}>
          <Stack spacing={1.5}>
            {fn.secrets.map((s) => (
              <Stack key={s.name} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography sx={{ fontFamily: 'monospace', flex: 1, overflowWrap: 'anywhere' }}>{s.name}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>set {formatDateTime(s.updatedAt)}</Typography>
                {isAdmin && <IconButton aria-label={`Delete secret ${s.name}`} onClick={() => setConfirm({ kind: 'secret', name: s.name })}><DeleteOutline /></IconButton>}
              </Stack>
            ))}
            {!fn.secrets.length && <Typography variant="body2" color="text.secondary">No secrets.</Typography>}
            {isAdmin && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
                <TextField size="small" label="Name" value={secretName} onChange={(e) => setSecretName(e.target.value)} placeholder="API_KEY" slotProps={{ htmlInput: { style: { fontFamily: 'monospace' } } }} />
                <TextField size="small" label="Value" type="password" value={secretValue} onChange={(e) => setSecretValue(e.target.value)} sx={{ flex: 1 }}
                  helperText={fn.secrets.some((s) => s.name === secretName) ? 'Replaces the current value.' : undefined} slotProps={{ htmlInput: { autoComplete: 'new-password' } }} />
                <Button variant="outlined" onClick={addSecret} disabled={!secretName || !secretValue} loading={setSecret.isPending}>Save secret</Button>
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardHeader title="Used by" slotProps={cardTitle} />
        <CardContent sx={{ pt: 0 }}>
          {fn.usedBy.length ? (
            <Stack spacing={0.5}>
              {fn.usedBy.map((w) => (
                <Typography key={w.id} variant="body2">
                  <Link component={RouterLink} to={`/settings/automation/workflows/${w.id}`}>{w.name}</Link>{w.isActive ? '' : ' (off)'}
                </Typography>
              ))}
            </Stack>
          ) : <Typography variant="body2" color="text.secondary">No workflow runs this function yet. Add it with the “Run a function” action.</Typography>}
        </CardContent>
      </Card>

      {isAdmin && (
        <>
          <Divider />
          <Box>
            <Button color="error" variant="outlined" onClick={() => setConfirm({ kind: 'delete' })} disabled={fn.usedBy.length > 0}>Delete function</Button>
            {fn.usedBy.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Remove it from its workflows first.</Typography>}
          </Box>
        </>
      )}
      <ConfirmDialog
        open={!!confirm}
        destructive
        loading={remove.isPending || deleteSecret.isPending}
        title={confirm?.kind === 'delete' ? `Delete “${fn.label}”?` : `Delete the secret ${confirm?.kind === 'secret' ? confirm.name : ''}?`}
        message={confirm?.kind === 'delete' ? 'Its versions and run history are deleted too. Records it created keep their owner.' : 'Code that reads it gets null from then on.'}
        confirmLabel="Delete"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            if (confirm?.kind === 'delete') {
              await remove.mutateAsync(fn.id);
              notify('Function deleted');
              navigate('/settings/automation?tab=functions');
            } else if (confirm?.kind === 'secret') {
              await deleteSecret.mutateAsync({ id: fn.id, name: confirm.name });
              notify('Secret deleted');
            }
          } catch (err) {
            notify(errorMessage(err), 'error');
          }
          setConfirm(null);
        }}
      />
    </Stack>
  );
}

function VersionsTab({ fn, isAdmin }: { fn: CrmFunctionDetail; isAdmin: boolean }) {
  const versions = useFunctionVersions(fn.id);
  const restore = useRestoreVersion();
  const notify = useNotify();
  const [open, setOpen] = useState<number | null>(null);
  if (versions.isLoading) return <LinearProgress />;
  if (versions.isError) return <Alert severity="error">{errorMessage(versions.error)}</Alert>;
  const list = versions.data ?? [];
  if (!list.length) return <Typography color="text.secondary">Nothing published yet. Publish the draft to make it the version workflows run.</Typography>;
  return (
    <Card variant="outlined">
      <Stack divider={<Divider />}>
        {list.map((v) => (
          <Box key={v.version} sx={{ p: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
              <Box sx={{ flex: 1 }}>
                <Typography component="div" sx={{ fontWeight: 600 }}>
                  Version {v.version}{v.version === fn.publishedVersion && <Chip size="small" color="success" variant="outlined" label="Published" sx={{ ml: 1 }} />}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {formatDateTime(v.createdAt)}{v.publishedBy ? ` by ${v.publishedBy.firstName} ${v.publishedBy.lastName}` : ''}{v.domains.length ? ` · domains: ${v.domains.join(', ')}` : ''}
                </Typography>
                {v.note && <Typography variant="body2">{v.note}</Typography>}
              </Box>
              <Stack direction="row" spacing={1}>
                <Button size="small" onClick={() => setOpen(open === v.version ? null : v.version)}>{open === v.version ? 'Hide code' : 'View code'}</Button>
                {isAdmin && (
                  <Button size="small" loading={restore.isPending && restore.variables?.version === v.version}
                    onClick={async () => {
                      try {
                        await restore.mutateAsync({ id: fn.id, version: v.version });
                        notify(`Version ${v.version} is now the draft`);
                      } catch (err) {
                        notify(errorMessage(err), 'error');
                      }
                    }}>
                    Restore as draft
                  </Button>
                )}
              </Stack>
            </Stack>
            <Collapse in={open === v.version} unmountOnExit>
              <Box sx={{ mt: 1.5 }}><Pre label={`Code of version ${v.version}`}>{v.code}</Pre></Box>
            </Collapse>
          </Box>
        ))}
      </Stack>
    </Card>
  );
}

function RunsTab({ fn }: { fn: CrmFunctionDetail }) {
  const [params, setParams] = useSearchParams();
  const fullScreen = useFullScreenDialog();
  const status = params.get('status') ?? '';
  const test = params.get('test') ?? '';
  const page = Number(params.get('page') ?? 0);
  const runId = params.get('run');
  const set = (values: Record<string, string>) => setParams((p) => { for (const [k, v] of Object.entries(values)) { if (v) p.set(k, v); else p.delete(k); } return p; }, { replace: true });
  const runs = useFunctionRuns(fn.id, { page: page + 1, limit: 20, status, test });
  const open = useFunctionRun(fn.id, runId);

  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField select size="small" label="Outcome" value={status} onChange={(e) => set({ status: e.target.value, page: '' })} sx={{ minWidth: 180 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">All outcomes</MenuItem>
          {(Object.keys(RUN_STATUS) as (keyof typeof RUN_STATUS)[]).map((s) => <MenuItem key={s} value={s}>{RUN_STATUS[s].label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Runs" value={test} onChange={(e) => set({ test: e.target.value, page: '' })} sx={{ minWidth: 180 }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Runs and tests</MenuItem>
          <MenuItem value="false">Runs only</MenuItem>
          <MenuItem value="true">Tests only</MenuItem>
        </TextField>
        <Typography variant="body2" color="text.secondary" sx={{ alignSelf: { sm: 'center' } }}>Kept for 90 days.</Typography>
      </Stack>
      {runs.isLoading && <LinearProgress />}
      {runs.isError && <Alert severity="error">{errorMessage(runs.error)}</Alert>}
      {runs.data && (
        <Card variant="outlined">
          <TableContainer>
            <Table size="small" aria-label="Function runs">
              <TableHead>
                <TableRow>
                  <TableCell>When</TableCell>
                  <TableCell>Outcome</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>From</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Details</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Time</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {runs.data.data.map((r) => (
                  <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => set({ run: r.id })}>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(r.startedAt)}</TableCell>
                    <TableCell><Chip size="small" variant="outlined" color={RUN_STATUS[r.status].color} label={RUN_STATUS[r.status].label} /></TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{r.test ? 'Test' : `${TRIGGER_LABEL[r.trigger]} · v${r.version}`}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, overflowWrap: 'anywhere' }}>
                      {r.error ? `${r.errorLine ? `Line ${r.errorLine}: ` : ''}${r.error}` : `${r.crmCalls} CRM call${r.crmCalls === 1 ? '' : 's'}, ${r.httpCalls} outside`}
                    </TableCell>
                    <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}>{r.durationMs ?? '…'} ms</TableCell>
                  </TableRow>
                ))}
                {!runs.data.data.length && <TableRow><TableCell colSpan={5} sx={{ color: 'text.secondary' }}>No runs{status || test ? ' match' : ' yet'}.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination component="div" count={runs.data.meta.total} page={page} rowsPerPage={20} rowsPerPageOptions={[20]} onPageChange={(_, p) => set({ page: p ? String(p) : '' })} />
        </Card>
      )}
      <Dialog open={!!runId} onClose={() => set({ run: '' })} fullScreen={fullScreen} maxWidth="md" fullWidth aria-labelledby="run-title">
        <DialogTitle id="run-title">Run of {fn.label}</DialogTitle>
        <DialogContent dividers>
          {open.isLoading && <LinearProgress />}
          {open.isError && <Alert severity="error">{errorMessage(open.error)}</Alert>}
          {open.data && <RunDetails run={open.data} functionId={fn.id} />}
        </DialogContent>
        <DialogActions><Button onClick={() => set({ run: '' })}>Close</Button></DialogActions>
      </Dialog>
    </>
  );
}

function PublishDialog({ fn, open, onClose }: { fn: CrmFunctionDetail; open: boolean; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  const publish = usePublishFunction();
  const notify = useNotify();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const next = (fn.publishedVersion ?? 0) + 1;
  return (
    <Dialog open={open} onClose={publish.isPending ? undefined : onClose} fullScreen={fullScreen} maxWidth="sm" fullWidth aria-labelledby="publish-title">
      <DialogTitle id="publish-title">Publish version {next}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <Typography variant="body2">
            Workflows that run “{fn.label}” use version {next} from their next run{fn.usedBy.length ? ` (${fn.usedBy.map((w) => w.name).join(', ')})` : ''}. It runs with the Admin role.
          </Typography>
          {fn.draftDomains.join(',') !== fn.publishedDomains.join(',') && (
            <Alert severity="info">Allowed domains become: {fn.draftDomains.length ? fn.draftDomains.join(', ') : 'none'}.</Alert>
          )}
          <TextField label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed" multiline minRows={2} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={publish.isPending}>Cancel</Button>
        <Button variant="contained" loading={publish.isPending}
          onClick={async () => {
            setError(null);
            try {
              await publish.mutateAsync({ id: fn.id, note: note.trim() || null });
              notify(`Version ${next} published`);
              setNote('');
              onClose();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}>
          Publish
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** /settings/automation/functions/:id: code, test, settings, versions and runs of a function (FN-1 to FN-10). */
export function FunctionPage() {
  const { id } = useParams();
  const isAdmin = useIsAdmin();
  const notify = useNotify();
  const fn = useFunction(id);
  const update = useUpdateFunction();
  const [params, setParams] = useSearchParams();
  const tab: TabName = TABS.find((t) => t === params.get('tab')) ?? 'code';
  const [publishing, setPublishing] = useState(false);

  if (fn.isError) return <Alert severity="error">{errorMessage(fn.error)}</Alert>;
  if (!fn.data) return <LinearProgress />;
  const f = fn.data;

  const toggle = async () => {
    try {
      await update.mutateAsync({ id: f.id, active: !f.active });
      notify(f.active ? `${f.label} switched off` : `${f.label} switched on`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <PageHeader
        title={f.label}
        subtitle={f.description ?? undefined}
        actions={
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip size="small" variant="outlined" label={f.publishedVersion ? `Version ${f.publishedVersion}` : 'Not published'} />
            {isAdmin ? (
              <>
                <FormControlLabel control={<Switch checked={f.active} onChange={toggle} />} label={f.active ? 'On' : 'Off'} sx={{ mr: 0 }} />
                <Button variant="contained" onClick={() => setPublishing(true)} disabled={!f.hasDraftChanges}>Publish</Button>
              </>
            ) : <Chip size="small" variant="outlined" color={f.active ? 'success' : 'default'} label={f.active ? 'On' : 'Off'} />}
          </Stack>
        }
      />
      <Typography variant="body2" component="div" sx={{ mb: 2 }}>
        <Link component={RouterLink} to="/settings/automation?tab=functions">All functions</Link>
        {' · '}<code>{f.name}</code> · <CategoryChip category={f.category} />{f.moduleLabel ? ` ${f.moduleLabel}` : ''} · runs with the Admin role, whoever triggers it
      </Typography>
      {!f.active && f.consecutiveFailures > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>Switched off after {f.consecutiveFailures} failed runs in a row. Check its runs, fix it, then switch it back on.</Alert>
      )}
      <Tabs value={tab} onChange={(_, v: TabName) => setParams(v === 'code' ? {} : { tab: v }, { replace: true })} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="code" label="Code" />
        <Tab value="settings" label="Settings" />
        <Tab value="triggers" label={{ automation: 'Workflows & button', scheduled: 'Schedule', api: 'Endpoint' }[f.category]} />
        <Tab value="versions" label="Versions" />
        <Tab value="runs" label="Runs" />
      </Tabs>
      {tab === 'code' && <CodeTab fn={f} isAdmin={isAdmin} />}
      {tab === 'settings' && <SettingsTab fn={f} isAdmin={isAdmin} />}
      {tab === 'triggers' && <FunctionTriggers fn={f} isAdmin={isAdmin} />}
      {tab === 'versions' && <VersionsTab fn={f} isAdmin={isAdmin} />}
      {tab === 'runs' && <RunsTab fn={f} />}
      <PublishDialog fn={f} open={publishing} onClose={() => setPublishing(false)} />
    </>
  );
}
