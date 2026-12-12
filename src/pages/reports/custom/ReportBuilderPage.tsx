import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Breadcrumbs, Button, Card, CardContent, CardHeader, Chip, FormControlLabel, IconButton, LinearProgress, Link, List, ListItem,
  ListItemText, MenuItem, Radio, RadioGroup, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Close from '@mui/icons-material/Close';
import PlayArrow from '@mui/icons-material/PlayArrow';
import { errorMessage } from '../../../api/client';
import { useCustomReport, usePreviewReport, useSaveReport } from '../../../api/customReports';
import { useRoles } from '../../../api/hooks';
import { useModules } from '../../../api/records';
import type { ApiErrorBody, ModuleDef, RelationKey, ReportDefinition, ReportResult, ReportSource, SummaryFn, ViewVisibility } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { useNotify } from '../../../components/Notifier';
import { PageHeader } from '../../../components/PageHeader';
import { FilterFields } from '../../../crm/FilterFields';
import { draftToFilter, emptyDraft, filterToDraft, type FilterDraft } from '../../../crm/filters';
import {
  INTERVALS, MAX_COLUMNS, MAX_GROUPS, MAX_RELATIONS, MAX_SORT, SUMMARY_FNS, columnOptions, emptyDefinition, groupable, isDateOption, nextRelationKey, refKey,
  relationCandidates, sameRelation, sortable, sourceLabel, sourceModule, summable, summaryAllowed, withoutSource, type ColumnOption,
} from './helpers';
import { ReportResultView } from './ReportResultView';

interface Criterion { source: ReportSource; draft: FilterDraft }

interface Draft {
  name: string;
  description: string;
  visibility: ViewVisibility;
  roleIds: string[];
  def: ReportDefinition;
  criteria: Criterion[];
}

const move = <T,>(list: T[], i: number, by: number) => {
  const next = [...list];
  const [item] = next.splice(i, 1);
  next.splice(i + by, 0, item!);
  return next;
};

/** Up / down / remove buttons for an ordered list item. */
function ItemActions({ label, index, count, onMove, onRemove }: { label: string; index: number; count: number; onMove: (by: number) => void; onRemove: () => void }) {
  return (
    <Stack direction="row" sx={{ flexShrink: 0 }}>
      <IconButton size="small" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUpward fontSize="small" /></IconButton>
      <IconButton size="small" aria-label={`Move ${label} down`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDownward fontSize="small" /></IconButton>
      <IconButton size="small" aria-label={`Remove ${label}`} onClick={onRemove}><Close fontSize="small" /></IconButton>
    </Stack>
  );
}

/** Select of column options grouped by module. */
function ColumnSelect({ label, options, value, onChange, ariaLabel }: { label: string; options: ColumnOption[]; value: string; onChange: (o: ColumnOption) => void; ariaLabel?: string }) {
  return (
    <Autocomplete
      size="small"
      options={options}
      groupBy={(o) => o.group}
      value={options.find((o) => o.key === value) ?? null}
      onChange={(_, o) => o && onChange(o)}
      getOptionLabel={(o) => o.label}
      isOptionEqualToValue={(a, b) => a.key === b.key}
      renderInput={(params) => <TextField {...params} label={label} slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'aria-label': ariaLabel ?? label } }} />}
      sx={{ minWidth: 0, flex: 1 }}
    />
  );
}

export function ReportBuilderPage() {
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const notify = useNotify();
  const { can } = useAuth();
  const modulesQuery = useModules();
  const modules = useMemo(() => modulesQuery.data ?? [], [modulesQuery.data]);
  const existing = useCustomReport(id);
  const save = useSaveReport();
  const preview = usePreviewReport();
  const canShare = can('reports:create');
  const roles = useRoles(canShare && can('roles:read'));

  const [draft, setDraft] = useState<Draft | null>(editing ? null : { name: '', description: '', visibility: 'private', roleIds: [], def: emptyDefinition(), criteria: [] });
  const [errors, setErrors] = useState<string[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const [result, setResult] = useState<ReportResult | null>(null);

  // Load an existing report once its modules are known.
  useEffect(() => {
    if (!editing || draft || !existing.data?.definition || !modules.length) return;
    const def = existing.data.definition;
    setDraft({
      name: existing.data.name,
      description: existing.data.description,
      visibility: existing.data.visibility,
      roleIds: existing.data.roleIds,
      def,
      criteria: def.filters.map(({ source, ...f }) => {
        const m = sourceModule(def, source, modules);
        return { source, draft: m ? filterToDraft(m, f) : emptyDraft() };
      }),
    });
  }, [editing, draft, existing.data, modules]);

  if (editing && existing.isError) return <Alert severity="error">{errorMessage(existing.error)}</Alert>;
  if (!draft || modulesQuery.isLoading) return <LinearProgress />;

  const def = draft.def;
  const primary = modules.find((m) => m.name === def.module);
  const options = primary ? columnOptions(def, modules) : [];
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const setDef = (patch: Partial<ReportDefinition>) => set({ def: { ...def, ...patch } });
  const sources: ReportSource[] = ['p', ...def.relations.map((r) => r.key)];

  // Criteria as API filters; incomplete rows block saving.
  const filters = draft.criteria.map((c) => {
    const m = sourceModule(def, c.source, modules);
    const f = m ? draftToFilter(m, c.draft) : null;
    return f ? { source: c.source, ...f } : null;
  });
  const incomplete = filters.some((f) => !f);
  const definition: ReportDefinition = { ...def, filters: filters.filter((f): f is NonNullable<typeof f> => !!f) };
  const problems = [
    !draft.name.trim() && 'Give the report a name.',
    !draft.description.trim() && 'Describe what the report shows.',
    !primary && 'Choose the primary module.',
    primary && !def.columns.length && !(def.groupBy.length && !def.showDetails) && 'Choose at least one column.',
    incomplete && 'Complete or remove the unfinished criteria.',
    draft.visibility === 'roles' && !draft.roleIds.length && 'Choose at least one role to share with.',
  ].filter((p): p is string => !!p);

  const apiErrors = (e: unknown) => {
    const body = (e as { response?: { data?: ApiErrorBody } }).response?.data;
    setErrors(body?.error.details?.map((d) => d.message) ?? [errorMessage(e)]);
  };

  const run = () => {
    setErrors([]);
    if (!primary || incomplete) return setShowErrors(true);
    preview.mutate({ definition }, { onSuccess: setResult, onError: apiErrors });
  };

  const submit = () => {
    setShowErrors(true);
    setErrors([]);
    if (problems.length) return;
    const payload = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      definition,
      ...(canShare ? { visibility: draft.visibility, roleIds: draft.visibility === 'roles' ? draft.roleIds : [] } : {}),
    };
    save.mutate(
      { id, payload },
      {
        onSuccess: (saved) => {
          notify(editing ? 'Report saved' : 'Report created');
          navigate(`/reports/${saved.id}`);
        },
        onError: apiErrors,
      },
    );
  };

  // ------------------------------------------------------------------ modules
  const pickPrimary = (name: string) => {
    if (name === def.module) return;
    set({ def: emptyDefinition(name), criteria: [] });
    setResult(null);
  };
  const candidates = primary ? relationCandidates(primary, modules) : [];
  const hasChild = def.relations.some((r) => r.kind === 'child');
  const addRelation = (i: number) => {
    const c = candidates[i];
    const key = nextRelationKey(def);
    if (!c || !key) return;
    setDef({ relations: [...def.relations, { key, kind: c.kind, module: c.module, field: c.field, ...(c.kind === 'child' ? { includeEmpty: true } : {}) }] });
  };
  const removeRelation = (key: RelationKey) => set({ def: withoutSource(def, key), criteria: draft.criteria.filter((c) => c.source !== key) });

  // ------------------------------------------------------------------ columns
  const chosen = new Set(def.columns.map(refKey));
  const addable = options.filter((o) => !chosen.has(o.key));
  const optionOf = (key: string) => options.find((o) => o.key === key);
  const groupOptions = options.filter(groupable);
  const sortOptions = options.filter(sortable);
  const numberOptions = options.filter(summable);

  const sharingLocked = !canShare && (existing.data?.visibility ?? 'private') !== 'private';

  return (
    <>
      <Breadcrumbs aria-label="Breadcrumb" sx={{ mb: 1.5 }}>
        <Link component={RouterLink} to="/reports" underline="hover" color="inherit">Reports</Link>
        {editing && existing.data && <Link component={RouterLink} to={`/reports/${id}`} underline="hover" color="inherit">{existing.data.name}</Link>}
        <Typography color="text.primary" aria-current="page">{editing ? 'Edit' : 'New report'}</Typography>
      </Breadcrumbs>
      <PageHeader title={editing ? `Edit ${existing.data?.name ?? 'report'}` : 'New report'} subtitle="Choose the modules, columns and criteria, then group and summarize." />

      <Stack spacing={2}>
        <Card variant="outlined" component="section" aria-label="Details">
          <CardHeader title="Details" slotProps={{ title: { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
          <CardContent sx={{ pt: 0, display: 'grid', gap: 2 }}>
            <TextField label="Report name" required value={draft.name} onChange={(e) => set({ name: e.target.value })} error={showErrors && !draft.name.trim()} slotProps={{ htmlInput: { maxLength: 80 } }} />
            <TextField label="Description" required multiline minRows={2} value={draft.description} onChange={(e) => set({ description: e.target.value })} error={showErrors && !draft.description.trim()}
              helperText="What the report shows and who it is for." slotProps={{ htmlInput: { maxLength: 500 } }} />
          </CardContent>
        </Card>

        <Card variant="outlined" component="section" aria-label="Modules">
          <CardHeader title="Modules" subheader="The primary module gives one row per record. Related modules add their fields." slotProps={{ title: { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
          <CardContent sx={{ pt: 0, display: 'grid', gap: 2 }}>
            <TextField select label="Primary module" value={def.module} onChange={(e) => pickPrimary(e.target.value)} disabled={editing && !!def.module} error={showErrors && !primary}
              helperText={editing ? 'The primary module of a saved report cannot change. Duplicate the report to start from it.' : undefined}>
              {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
            </TextField>
            {def.relations.map((r) => {
              const m = modules.find((x) => x.name === r.module);
              const label = sourceLabel(def, r.key, modules);
              return (
                <Box key={r.key} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600 }}>{label}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {r.kind === 'parent' ? `The ${m?.singularName.toLowerCase() ?? r.module} each ${primary?.singularName.toLowerCase()} points to` : `One row per ${m?.singularName.toLowerCase() ?? r.module} of each ${primary?.singularName.toLowerCase()}`}
                    </Typography>
                    {r.kind === 'child' && (
                      <FormControlLabel
                        control={<Switch size="small" checked={!!r.includeEmpty} onChange={(e) => setDef({ relations: def.relations.map((x) => (x.key === r.key ? { ...x, includeEmpty: e.target.checked } : x)) })} />}
                        label={`Include ${primary?.displayName.toLowerCase()} without ${m?.displayName.toLowerCase() ?? r.module}`}
                      />
                    )}
                  </Box>
                  <IconButton aria-label={`Remove ${label}`} onClick={() => removeRelation(r.key)}><Close /></IconButton>
                </Box>
              );
            })}
            {primary && (
              <TextField select label="Add a related module" value="" onChange={(e) => addRelation(Number(e.target.value))} disabled={def.relations.length >= MAX_RELATIONS || !candidates.length}
                helperText={!candidates.length ? `${primary.displayName} has no related modules.` : def.relations.length >= MAX_RELATIONS ? `Up to ${MAX_RELATIONS} related modules.` : 'Parents through reference fields, or one child module.'}>
                {candidates.map((c, i) => (
                  <MenuItem key={`${c.kind}-${c.module}-${c.field}`} value={i} disabled={def.relations.some((r) => sameRelation(r, c)) || (c.kind === 'child' && hasChild)}>
                    <ListItemText primary={c.label} secondary={c.kind === 'parent' ? 'Parent' : 'Child (one row per record)'} />
                  </MenuItem>
                ))}
              </TextField>
            )}
          </CardContent>
        </Card>

        {primary && (
          <>
            <Card variant="outlined" component="section" aria-label="Columns">
              <CardHeader title="Columns" slotProps={{ title: { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
              <CardContent sx={{ pt: 0, display: 'grid', gap: 1 }}>
                {def.columns.length > 0 && (
                  <List dense disablePadding aria-label="Report columns">
                    {def.columns.map((c, i) => {
                      const label = optionOf(refKey(c))?.label ?? c.field;
                      return (
                        <ListItem key={refKey(c)} divider secondaryAction={<ItemActions label={label} index={i} count={def.columns.length} onMove={(by) => setDef({ columns: move(def.columns, i, by) })} onRemove={() => setDef({ columns: def.columns.filter((_, j) => j !== i) })} />}>
                          <ListItemText primary={label} sx={{ pr: 14 }} />
                        </ListItem>
                      );
                    })}
                  </List>
                )}
                <Autocomplete
                  size="small"
                  options={addable}
                  groupBy={(o) => o.group}
                  value={null}
                  blurOnSelect
                  clearOnBlur
                  disabled={def.columns.length >= MAX_COLUMNS}
                  onChange={(_, o) => o && setDef({ columns: [...def.columns, { source: o.source, field: o.field }] })}
                  getOptionLabel={(o) => o.label}
                  renderInput={(params) => <TextField {...params} label="Add a column" error={showErrors && !def.columns.length && !(def.groupBy.length && !def.showDetails)} />}
                />
              </CardContent>
            </Card>

            <Card variant="outlined" component="section" aria-label="Criteria">
              <CardHeader title="Criteria" subheader="Only records that match every criterion are included." slotProps={{ title: { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
              <CardContent sx={{ pt: 0, display: 'grid', gap: 2 }}>
                {draft.criteria.map((c, i) => {
                  const m = sourceModule(def, c.source, modules) as ModuleDef;
                  const setRow = (patch: Partial<Criterion>) => set({ criteria: draft.criteria.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                      <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 1.5 }}>
                        {sources.length > 1 && (
                          <TextField select size="small" label="Module" value={c.source} onChange={(e) => setRow({ source: e.target.value as ReportSource, draft: emptyDraft() })}
                            slotProps={{ htmlInput: { 'aria-label': `Criterion ${i + 1} module` } }}>
                            {sources.map((s) => <MenuItem key={s} value={s}>{sourceLabel(def, s, modules)}</MenuItem>)}
                          </TextField>
                        )}
                        <FilterFields module={m} draft={c.draft} name={`Criterion ${i + 1}`} onChange={(d) => setRow({ draft: d })} />
                      </Box>
                      <IconButton aria-label={`Remove criterion ${i + 1}`} onClick={() => set({ criteria: draft.criteria.filter((_, j) => j !== i) })}><Close /></IconButton>
                    </Box>
                  );
                })}
                <Box>
                  <Button startIcon={<Add />} disabled={draft.criteria.length >= 20} onClick={() => set({ criteria: [...draft.criteria, { source: 'p', draft: emptyDraft() }] })}>Add criterion</Button>
                </Box>
              </CardContent>
            </Card>

            <Card variant="outlined" component="section" aria-label="Group and summarize">
              <CardHeader title="Group and summarize" subheader="Optional. Groups get subtotals; the report ends with a grand total." slotProps={{ title: { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
              <CardContent sx={{ pt: 0, display: 'grid', gap: 2 }}>
                {def.groupBy.map((g, i) => {
                  const o = optionOf(refKey(g));
                  return (
                    <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                      <ColumnSelect label={i === 0 ? 'Group by' : 'Then by'} options={groupOptions} value={refKey(g)}
                        onChange={(n) => setDef({ groupBy: def.groupBy.map((x, j) => (j === i ? { source: n.source, field: n.field, ...(isDateOption(n) ? { interval: 'month' as const } : {}) } : x)) })} />
                      {o && isDateOption(o) && (
                        <TextField select size="small" label="Period" value={g.interval ?? 'month'} sx={{ width: 130 }}
                          onChange={(e) => setDef({ groupBy: def.groupBy.map((x, j) => (j === i ? { ...x, interval: e.target.value as typeof g.interval } : x)) })}>
                          {INTERVALS.map((iv) => <MenuItem key={iv.value} value={iv.value}>{iv.label}</MenuItem>)}
                        </TextField>
                      )}
                      <IconButton aria-label={`Remove grouping ${i + 1}`} onClick={() => setDef({ groupBy: def.groupBy.filter((_, j) => j !== i) })}><Close /></IconButton>
                    </Box>
                  );
                })}
                {def.groupBy.length < MAX_GROUPS && (
                  <ColumnSelect label={def.groupBy.length ? 'Then by' : 'Group by'} ariaLabel={def.groupBy.length ? 'Add a second grouping' : 'Add a grouping'} options={groupOptions.filter((o) => !def.groupBy.some((g) => refKey(g) === o.key))} value=""
                    onChange={(n) => setDef({ groupBy: [...def.groupBy, { source: n.source, field: n.field, ...(isDateOption(n) ? { interval: 'month' as const } : {}) }] })} />
                )}

                <Typography variant="subtitle2" sx={{ mt: 1 }}>Summaries</Typography>
                {!numberOptions.length && <Typography variant="body2" color="text.secondary">These modules have no number fields. The record count is always shown.</Typography>}
                {def.summaries.map((s, i) => {
                  const allowed = summaryAllowed(def, s.source, s.fn);
                  return (
                    <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                      <TextField select size="small" label="Calculate" value={s.fn} sx={{ width: 140 }} error={!allowed}
                        onChange={(e) => setDef({ summaries: def.summaries.map((x, j) => (j === i ? { ...x, fn: e.target.value as SummaryFn } : x)) })}>
                        {SUMMARY_FNS.map((f) => <MenuItem key={f.value} value={f.value} disabled={!summaryAllowed(def, s.source, f.value)}>{f.label}</MenuItem>)}
                      </TextField>
                      <ColumnSelect label="Of" ariaLabel={`Summary ${i + 1} field`} options={numberOptions} value={refKey(s)}
                        onChange={(n) => setDef({ summaries: def.summaries.map((x, j) => (j === i ? { source: n.source, field: n.field, fn: summaryAllowed(def, n.source, x.fn) ? x.fn : 'max' } : x)) })} />
                      <IconButton aria-label={`Remove summary ${i + 1}`} onClick={() => setDef({ summaries: def.summaries.filter((_, j) => j !== i) })}><Close /></IconButton>
                      {!allowed && <Typography variant="caption" color="error" sx={{ width: '100%' }}>Each {sourceLabel(def, s.source, modules).toLowerCase()} record repeats once per child row: use minimum or maximum.</Typography>}
                    </Box>
                  );
                })}
                {numberOptions.length > 0 && def.summaries.length < 10 && (
                  <Box>
                    <Button startIcon={<Add />} onClick={() => {
                      const o = numberOptions.find((n) => summaryAllowed(def, n.source, 'sum')) ?? numberOptions[0]!;
                      setDef({ summaries: [...def.summaries, { source: o.source, field: o.field, fn: summaryAllowed(def, o.source, 'sum') ? 'sum' : 'max' }] });
                    }}>Add summary</Button>
                  </Box>
                )}
                {def.groupBy.length > 0 && (
                  <FormControlLabel control={<Switch checked={def.showDetails} onChange={(e) => setDef({ showDetails: e.target.checked })} />} label="Also list the records under the summary" />
                )}
              </CardContent>
            </Card>

            <Card variant="outlined" component="section" aria-label="Sort">
              <CardHeader title="Sort" subheader={def.groupBy.length ? 'Records are ordered by their groups first.' : undefined} slotProps={{ title: { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
              <CardContent sx={{ pt: 0, display: 'grid', gap: 2 }}>
                {def.sort.map((s, i) => (
                  <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <ColumnSelect label={i === 0 ? 'Sort by' : 'Then by'} ariaLabel={`Sort ${i + 1} column`} options={sortOptions} value={refKey(s)}
                      onChange={(n) => setDef({ sort: def.sort.map((x, j) => (j === i ? { source: n.source, field: n.field, desc: x.desc } : x)) })} />
                    <TextField select size="small" label="Order" value={s.desc ? 'desc' : 'asc'} sx={{ width: 150 }}
                      onChange={(e) => setDef({ sort: def.sort.map((x, j) => (j === i ? { ...x, desc: e.target.value === 'desc' } : x)) })}>
                      <MenuItem value="asc">Ascending</MenuItem>
                      <MenuItem value="desc">Descending</MenuItem>
                    </TextField>
                    <IconButton aria-label={`Remove sort ${i + 1}`} onClick={() => setDef({ sort: def.sort.filter((_, j) => j !== i) })}><Close /></IconButton>
                  </Box>
                ))}
                {def.sort.length < MAX_SORT && (
                  <ColumnSelect label={def.sort.length ? 'Then by' : 'Sort by'} ariaLabel="Add a sort column" options={sortOptions.filter((o) => !def.sort.some((s) => refKey(s) === o.key))} value=""
                    onChange={(n) => setDef({ sort: [...def.sort, { source: n.source, field: n.field }] })} />
                )}
              </CardContent>
            </Card>
          </>
        )}

        <Card variant="outlined" component="section" aria-label="Sharing">
          <CardHeader title="Who can open this report" slotProps={{ title: { variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
          <CardContent sx={{ pt: 0 }}>
            {sharingLocked && <Alert severity="info" sx={{ mb: 1 }}>Only users who can create reports change how a report is shared.</Alert>}
            <RadioGroup value={draft.visibility} onChange={(e) => set({ visibility: e.target.value as ViewVisibility })}>
              <FormControlLabel value="private" control={<Radio />} label="Only me" disabled={sharingLocked} />
              <FormControlLabel value="org" control={<Radio />} label="Everyone in the organization" disabled={!canShare} />
              <FormControlLabel value="roles" control={<Radio />} label="Specific roles" disabled={!canShare || !can('roles:read')} />
            </RadioGroup>
            {draft.visibility === 'roles' && (
              <Autocomplete
                multiple
                options={(roles.data ?? []).map((r) => r.id)}
                value={draft.roleIds}
                onChange={(_, v) => set({ roleIds: v })}
                getOptionLabel={(rid) => roles.data?.find((r) => r.id === rid)?.displayName ?? 'Role'}
                loading={roles.isLoading}
                renderInput={(params) => <TextField {...params} label="Roles" error={showErrors && !draft.roleIds.length} />}
                sx={{ mt: 1 }}
              />
            )}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Everyone sees only the records they are allowed to see, so figures can differ from person to person.
            </Typography>
          </CardContent>
        </Card>

        {showErrors && problems.length > 0 && (
          <Alert severity="error" role="alert"><Box component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p) => <li key={p}>{p}</li>)}</Box></Alert>
        )}
        {errors.length > 0 && (
          <Alert severity="error" role="alert"><Box component="ul" sx={{ m: 0, pl: 2 }}>{errors.map((p) => <li key={p}>{p}</li>)}</Box></Alert>
        )}

        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Button variant="contained" onClick={submit} disabled={save.isPending}>{editing ? 'Save report' : 'Create report'}</Button>
          <Tooltip title="Show the result without saving">
            <span><Button startIcon={<PlayArrow />} onClick={run} disabled={!primary || preview.isPending}>Run</Button></span>
          </Tooltip>
          <Button component={RouterLink} to={editing ? `/reports/${id}` : '/reports'}>Cancel</Button>
        </Stack>

        {preview.isPending && <LinearProgress />}
        {result && (
          <Box component="section" aria-label="Preview">
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>Preview</Typography>
              <Chip size="small" label={`${result.meta.total.toLocaleString()} ${result.meta.total === 1 ? 'row' : 'rows'}`} />
            </Stack>
            <ReportResultView result={result} name="Preview" onPage={(page) => preview.mutate({ definition, page }, { onSuccess: setResult, onError: apiErrors })} />
          </Box>
        )}
      </Stack>
    </>
  );
}
