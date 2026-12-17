import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, InputAdornment, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import ExpandMore from '@mui/icons-material/ExpandMore';
import Search from '@mui/icons-material/Search';
import { useOpenApi, type JsonSchema, type OpenApiDocument, type OpenApiOperation } from '../../../api/apiApps';
import { errorMessage } from '../../../api/client';
import { PageHeader } from '../../../components/PageHeader';
import { CopyField } from './SecretDialog';
import { SdkSection } from './sdks';

const METHOD_COLORS: Record<string, 'primary' | 'success' | 'warning' | 'error'> = { get: 'primary', post: 'success', patch: 'warning', delete: 'error' };

const refName = (ref: string) => ref.split('/').pop()!.replace(/^Record_/, 'Record: ');

/** A schema's type in a few words, such as "string (uuid)" or "one of New, Contacted". */
export function typeLabel(s: JsonSchema | undefined): string {
  if (!s) return '';
  if (s.$ref) return refName(s.$ref);
  if (s.anyOf) {
    const isNull = (x: JsonSchema) => x.type === 'null';
    const label = s.anyOf.filter((x) => !isNull(x)).map(typeLabel).join(' or ');
    return s.anyOf.some(isNull) ? `${label}, or null` : label;
  }
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (s.enum) return `one of ${s.enum.map(String).join(', ')}`;
  const types = (Array.isArray(s.type) ? s.type : s.type ? [s.type] : []).filter((t) => t !== 'null');
  const nullable = Array.isArray(s.type) && s.type.includes('null');
  let base = types.join(' or ') || 'any';
  if (types[0] === 'array') base = `array of ${typeLabel(s.items) || 'any'}`;
  if (s.format) base += ` (${s.format})`;
  return nullable ? `${base}, or null` : base;
}

/** Limits worth showing next to the type. */
function limits(s: JsonSchema) {
  const parts: string[] = [];
  if (s.minimum !== undefined) parts.push(`min ${s.minimum}`);
  if (s.maximum !== undefined) parts.push(`max ${s.maximum}`);
  if (s.minLength !== undefined) parts.push(`at least ${s.minLength} characters`);
  if (s.maxLength !== undefined) parts.push(`up to ${s.maxLength} characters`);
  if (s.default !== undefined) parts.push(`default ${JSON.stringify(s.default)}`);
  if (s.readOnly) parts.push('read-only');
  return parts.join(' · ');
}

/** Text with `code` spans, as the document writes them. */
export function Inline({ text }: { text: string | undefined }) {
  if (!text) return null;
  return <>{text.split(/(`[^`]+`)/).map((part, i) => (part.startsWith('`') && part.endsWith('`') && part.length > 1 ? <code key={i}>{part.slice(1, -1)}</code> : part))}</>;
}

const resolve = (doc: OpenApiDocument, s: JsonSchema | undefined) => (s?.$ref ? doc.components.schemas[s.$ref.split('/').pop()!] : s);

/** The properties of an object schema as a table. */
function SchemaTable({ doc, schema, label }: { doc: OpenApiDocument; schema: JsonSchema | undefined; label: string }) {
  const s = resolve(doc, schema);
  if (!s) return null;
  if (!s.properties) {
    return <Typography variant="body2">{typeLabel(schema)}{s.description && <>: <Inline text={s.description} /></>}</Typography>;
  }
  return (
    <TableContainer>
      <Table size="small" aria-label={label}>
        <TableHead>
          <TableRow>
            <TableCell>Field</TableCell>
            <TableCell>Type</TableCell>
            <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Description</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {Object.entries(s.properties).map(([name, p]) => (
            <TableRow key={name}>
              <TableCell sx={{ fontFamily: 'monospace', fontSize: 13, whiteSpace: 'nowrap' }}>
                {name}{s.required?.includes(name) && <Typography component="span" color="error" aria-label="required"> *</Typography>}
              </TableCell>
              <TableCell sx={{ fontSize: 13, wordBreak: 'break-word' }}>
                {typeLabel(p)}
                {limits(p) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{limits(p)}</Typography>}
                <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', sm: 'none' } }}><Inline text={p.description} /></Typography>
              </TableCell>
              <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' }, fontSize: 13 }}><Inline text={p.description} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function OperationDetails({ doc, op }: { doc: OpenApiDocument; op: OpenApiOperation }) {
  const body = op.requestBody && Object.entries(op.requestBody.content)[0];
  return (
    <Stack spacing={2}>
      {op.description && <Typography variant="body2"><Inline text={op.description} /></Typography>}
      <Typography variant="body2">
        <strong>Needs:</strong> {op['x-scope'] ? <>the <code>{op['x-scope']}</code> scope, and the same permission for the user the token acts as</> : 'any valid token'}
      </Typography>
      {!!op.parameters?.length && (
        <Box>
          <Typography sx={{ fontWeight: 600 }}>Parameters</Typography>
          <TableContainer>
            <Table size="small" aria-label={`Parameters of ${op.summary}`}>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>In</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Description</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {op.parameters.map((p) => (
                  <TableRow key={`${p.in}:${p.name}`}>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 13, whiteSpace: 'nowrap' }}>
                      {p.name}{p.required && <Typography component="span" color="error" aria-label="required"> *</Typography>}
                    </TableCell>
                    <TableCell sx={{ fontSize: 13 }}>{p.in}</TableCell>
                    <TableCell sx={{ fontSize: 13, wordBreak: 'break-word' }}>
                      {typeLabel(p.schema)}
                      {limits(p.schema) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{limits(p.schema)}</Typography>}
                      <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', sm: 'none' } }}><Inline text={p.description} /></Typography>
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' }, fontSize: 13 }}><Inline text={p.description} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
      {body && (
        <Box>
          <Typography sx={{ fontWeight: 600 }}>Request body <Typography component="span" variant="caption" color="text.secondary">({body[0]})</Typography></Typography>
          <SchemaTable doc={doc} schema={body[1].schema} label={`Request body of ${op.summary}`} />
        </Box>
      )}
      <Box>
        <Typography sx={{ fontWeight: 600 }}>Responses</Typography>
        <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
          {Object.entries(op.responses).map(([status, r]) => {
            const schema = r.content && Object.values(r.content)[0]?.schema;
            return (
              <Typography component="li" variant="body2" key={status}>
                <code>{status}</code> <Inline text={r.description} />{schema && status.startsWith('2') ? `: ${typeLabel(schema)}` : ''}
              </Typography>
            );
          })}
        </Stack>
      </Box>
    </Stack>
  );
}

/** Record operations, in reading order, with their summary for any module. */
const RECORD_KINDS: { kind: string; summary: string }[] = [
  { kind: 'list', summary: 'List records' },
  { kind: 'get', summary: 'Get a record' },
  { kind: 'create', summary: 'Create a record' },
  { kind: 'update', summary: 'Update a record' },
  { kind: 'delete', summary: 'Delete a record' },
  { kind: 'related', summary: 'Records related to a record' },
  { kind: 'export', summary: 'Export records as CSV' },
  { kind: 'bulkUpdate', summary: 'Update several records' },
  { kind: 'bulkDelete', summary: 'Delete several records' },
];
const RECORDS = 'Records';

interface Entry { path: string; method: string; op: OpenApiOperation; summary: string }

/** `/leads/{id}` → `/{module}/{id}` for the operations of one module. */
const genericPath = (path: string, module: string | undefined) => (module ? path.replace(new RegExp(`^/${module}(?=/|$)`), '/{module}') : path);

function Code({ children, label }: { children: string; label: string }) {
  return (
    <Box component="pre" aria-label={label}
      sx={{ m: 0, p: 1.5, bgcolor: 'action.hover', borderRadius: 1, overflow: 'auto', maxHeight: 360, fontSize: 13, whiteSpace: 'pre', fontFamily: 'monospace' }}>
      {children}
    </Box>
  );
}

const json = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));
const form = (v: unknown) => new URLSearchParams(Object.entries(v as Record<string, string>)).toString();

/** The example request and response of an operation, with a curl command to copy. */
function ExampleBlock({ method, op, base }: { method: string; op: OpenApiOperation; base: string }) {
  const [copied, setCopied] = useState(false);
  const path = op['x-example-path'];
  if (!path) return null;
  const url = `${base}${path}`;
  const body = op.requestBody && Object.entries(op.requestBody.content)[0];
  const isForm = body?.[0] === 'application/x-www-form-urlencoded';
  const request = body?.[1].example;
  const [status, success] = Object.entries(op.responses).find(([code]) => code.startsWith('2')) ?? [];
  const response = success?.content && Object.values(success.content)[0]?.example;
  const curl = [
    `curl -X ${method.toUpperCase()} '${url}'`,
    ...(isForm ? [] : ["-H 'Authorization: Bearer rfa_…'"]),
    ...(request !== undefined && !isForm ? ["-H 'Content-Type: application/json'", `-d '${JSON.stringify(request)}'`] : []),
    ...(request !== undefined && isForm ? [`-d '${form(request)}'`] : []),
  ].join(' \\\n  ');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(curl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // The command stays visible and selectable.
    }
  };
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography sx={{ fontWeight: 600 }}>Example</Typography>
        <Button size="small" startIcon={<ContentCopy fontSize="small" />} onClick={copy}>{copied ? 'Copied' : 'Copy as curl'}</Button>
      </Stack>
      <Stack spacing={1}>
        <Typography variant="caption" color="text.secondary">Request</Typography>
        <Code label={`Example request of ${op.summary}`}>{`${method.toUpperCase()} ${url}${request !== undefined ? `\n\n${isForm ? form(request) : json(request)}` : ''}`}</Code>
        {response !== undefined && (
          <>
            <Typography variant="caption" color="text.secondary">Response {status}</Typography>
            <Code label={`Example response of ${op.summary}`}>{json(response)}</Code>
          </>
        )}
      </Stack>
    </Box>
  );
}

function OperationAccordion({ doc, entry, base }: { doc: OpenApiDocument; entry: Entry; base: string }) {
  const { path, method, op, summary } = entry;
  return (
    <Accordion disableGutters variant="outlined" slotProps={{ transition: { unmountOnExit: true } }}>
      <AccordionSummary expandIcon={<ExpandMore />} aria-controls={`${op.operationId}-content`} id={`${op.operationId}-header`}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.5, sm: 1.5 }} sx={{ alignItems: { sm: 'center' }, minWidth: 0 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Chip size="small" label={method.toUpperCase()} color={METHOD_COLORS[method] ?? 'default'} sx={{ fontFamily: 'monospace', minWidth: 64 }} />
            <Typography sx={{ fontFamily: 'monospace', fontSize: 14, wordBreak: 'break-all' }}>{path}</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary">{summary}</Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2}>
          <OperationDetails doc={doc} op={op} />
          <ExampleBlock method={method} op={op} base={base} />
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

/** /settings/api-apps/reference: the API reference, drawn from the OpenAPI document (API-17). */
export function ApiReferencePage() {
  const openapi = useOpenApi();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const tag = params.get('tag') ?? '';
  const set = (key: string, value: string) => setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });

  const doc = openapi.data;
  // Addresses come from the document, so they match what the API publishes.
  const base = doc?.servers[0]?.url ?? '';
  const oauth = (doc?.components.securitySchemes.oauth2 as { flows?: { authorizationCode?: { authorizationUrl: string } } } | undefined)?.flows;

  const all = useMemo(
    () => (doc ? Object.entries(doc.paths).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op }))) : []),
    [doc],
  );
  // Modules the person can use through the API, in the document's order.
  const modules = useMemo(() => {
    const seen = new Map<string, string>();
    for (const { op } of all) if (op['x-module'] && !seen.has(op['x-module'])) seen.set(op['x-module'], op.tags[0] ?? op['x-module']);
    return [...seen].map(([name, label]) => ({ name, label }));
  }, [all]);
  const moduleParam = params.get('module');
  const module = modules.find((m) => m.name === moduleParam)?.name ?? modules[0]?.name;

  const needle = q.trim().toLowerCase();
  const matches = (e: Entry) => !needle || `${e.method} ${e.path} ${e.summary}`.toLowerCase().includes(needle);

  // Record endpoints of the chosen module, shown as /{module}/… (or the generic ones without modules).
  const records: Entry[] = RECORD_KINDS.flatMap(({ kind, summary }) => {
    const found = all.find((e) => e.op['x-record-operation'] === kind && e.op['x-module'] === module);
    return found ? [{ ...found, path: genericPath(found.path, module), summary }] : [];
  }).filter(matches);
  const fixedTags = (doc?.tags ?? []).map((t) => t.name).filter((t) => all.some((e) => e.op.tags.includes(t) && !e.op['x-record-operation']));
  const groups = fixedTags
    .map((t) => ({ tag: t, ops: all.filter((e) => e.op.tags.includes(t) && !e.op['x-record-operation']).map((e) => ({ ...e, summary: e.op.summary })).filter(matches) }))
    .filter((g) => g.ops.length && (!tag || g.tag === tag));
  const showRecords = records.length > 0 && (!tag || tag === RECORDS);
  const moduleLabel = modules.find((m) => m.name === module)?.label;

  return (
    <>
      <PageHeader title="API reference" subtitle="Every endpoint API apps can call, with your organization's modules and fields." />
      {openapi.isLoading && <LinearProgress />}
      {openapi.isError && <Alert severity="error">{errorMessage(openapi.error)}</Alert>}
      {doc && (
        <Stack spacing={3}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' } }}>
            <CopyField label="Base URL" value={base} />
            <CopyField label="Token endpoint" value={`${base}/oauth/token`} />
            <CopyField label="Authorization page" value={oauth?.authorizationCode?.authorizationUrl ?? ''} />
          </Box>
          {doc.info.description && <Typography variant="body2" color="text.secondary"><Inline text={doc.info.description} /></Typography>}
          <Typography variant="body2" color="text.secondary">
            The full description is at <code>/api/v1/openapi.json</code> (OpenAPI 3.1), for code generators and API tools. Called with a token, it describes that
            token's modules; OAuth client libraries can configure themselves from <code>/.well-known/oauth-authorization-server</code>.
          </Typography>
          <SdkSection api={base} />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField size="small" label="Search endpoints" value={q} onChange={(e) => set('q', e.target.value)} sx={{ flex: 1 }}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} />
            <TextField select size="small" label="Section" value={tag} onChange={(e) => set('tag', e.target.value)} sx={{ minWidth: 220 }}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
              <MenuItem value="">All sections</MenuItem>
              <MenuItem value={RECORDS}>{RECORDS}</MenuItem>
              {fixedTags.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
            </TextField>
          </Stack>

          {!showRecords && groups.length === 0 && <Typography color="text.secondary">No endpoint matches.</Typography>}

          {showRecords && (
            <Box component="section" aria-labelledby="tag-records">
              <Typography id="tag-records" variant="h6" component="h2">{RECORDS}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Every module, standard or custom, has the same endpoints: replace <code>{'{module}'}</code> with the module's API name.
                {modules.length > 0 && ' Fields and examples below follow the module you choose.'}
              </Typography>
              {modules.length > 0 && (
                <TextField select size="small" label="Module" value={module ?? ''} onChange={(e) => set('module', e.target.value)} sx={{ mb: 1.5, minWidth: 260 }}
                  helperText={module ? <>API name: <code>{module}</code></> : undefined}>
                  {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.label}</MenuItem>)}
                </TextField>
              )}
              {modules.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Examples use the Leads module.</Typography>}
              <Box key={module}>
                {records.map((e) => <OperationAccordion key={`${e.method} ${e.path}`} doc={doc} entry={e} base={base} />)}
              </Box>
              {moduleLabel && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Showing what you can do with {moduleLabel}.</Typography>}
            </Box>
          )}

          {groups.map((g) => (
            <Box component="section" key={g.tag} aria-labelledby={`tag-${g.tag}`}>
              <Typography id={`tag-${g.tag}`} variant="h6" component="h2" sx={{ mb: 1 }}>{g.tag}</Typography>
              {g.ops.map((e) => <OperationAccordion key={`${e.method} ${e.path}`} doc={doc} entry={e} base={base} />)}
            </Box>
          ))}
        </Stack>
      )}
    </>
  );
}
