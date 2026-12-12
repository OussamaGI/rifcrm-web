import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, IconButton, LinearProgress, ListItemText, MenuItem, Radio, RadioGroup,
  Stack, Switch, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import { errorMessage } from '../../api/client';
import { useCustomReport, useCustomReports } from '../../api/customReports';
import { usePreviewWidget } from '../../api/dashboards';
import { useModules } from '../../api/records';
import type { ApiErrorBody, ComparePeriod, RelationKey, ReportDefinition, ReportSource, SummaryFn, Widget, WidgetMeasure, WidgetType } from '../../api/types';
import { WIDGET_TYPES } from '../../api/types';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { FilterFields } from '../../crm/FilterFields';
import { draftToFilter, emptyDraft, filterToDraft, type FilterDraft } from '../../crm/filters';
import { ColumnSelect } from '../reports/custom/ColumnSelect';
import {
  INTERVALS, MAX_RELATIONS, SUMMARY_FNS, columnOptions, emptyDefinition, groupable, isDateOption, nextRelationKey, refKey, relationCandidates, sameRelation, sourceLabel,
  sourceModule, summable, summaryAllowed, withoutSource,
} from '../reports/custom/helpers';
import { TYPE_META, WIDTH_LABELS, widgetProblems } from './widgetMeta';
import { WidgetView } from './WidgetView';

interface Props {
  open: boolean;
  /** The widget being edited, or a starting point for a new one. */
  initial: Omit<Widget, 'id'> & { id?: string };
  onClose: () => void;
  onSave: (widget: Omit<Widget, 'id'> & { id?: string }) => Promise<unknown>;
}

interface Criterion { source: ReportSource; draft: FilterDraft }
const PERIODS: { value: ComparePeriod; label: string }[] = [
  { value: 'week', label: 'Previous week' },
  { value: 'month', label: 'Previous month' },
  { value: 'quarter', label: 'Previous quarter' },
  { value: 'year', label: 'Previous year' },
];

/** Keeps dimensions and measures within what a type takes when it changes. */
function fitToType(w: Omit<Widget, 'id'>, type: WidgetType): Omit<Widget, 'id'> {
  const meta = TYPE_META[type];
  let measures: WidgetMeasure[] = w.measures.slice(0, meta.measures[1]);
  while (measures.length < meta.measures[0]) measures = [...measures, measures[0] ?? { fn: 'count' }];
  const options: Widget['options'] = {};
  if (type === 'bar') Object.assign(options, { horizontal: w.options.horizontal, stacked: w.options.stacked });
  if (type === 'area') Object.assign(options, { stacked: w.options.stacked });
  if (type === 'summary' && w.options.compare) options.compare = w.options.compare;
  if (type === 'table') options.limit = w.options.limit ?? 10;
  for (const k of Object.keys(options) as (keyof typeof options)[]) if (options[k] === undefined) delete options[k];
  return { ...w, type, dimensions: w.dimensions.slice(0, meta.dims[1]), measures, options, width: type === 'table' && w.width !== 'full' ? 'full' : w.width };
}

export function WidgetEditorDialog({ open, initial, onClose, onSave }: Props) {
  const fullScreen = useFullScreenDialog();
  const modulesQuery = useModules();
  const modules = useMemo(() => modulesQuery.data ?? [], [modulesQuery.data]);
  const reports = useCustomReports();
  const [w, setW] = useState(initial);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveErrors, setSaveErrors] = useState<string[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const report = useCustomReport(w.reportId);

  // Reset when opened with another widget.
  useEffect(() => {
    if (!open) return;
    setW(initial);
    setSaveErrors([]);
    setShowErrors(false);
    const q = initial.query;
    setCriteria(
      (q?.filters ?? []).map(({ source, ...f }) => {
        const m = sourceModule({ ...emptyDefinition(q!.module), relations: q!.relations }, source, modules);
        return { source, draft: m ? filterToDraft(m, f) : emptyDraft() };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const sourceKind = w.reportId !== undefined ? 'report' : 'module';
  const queryDef: ReportDefinition | undefined = w.query ? { ...emptyDefinition(w.query.module), relations: w.query.relations } : undefined;
  const def = sourceKind === 'report' ? report.data?.definition : queryDef;
  const options = def?.module ? columnOptions(def, modules) : [];
  const meta = TYPE_META[w.type];

  // Criteria into the query (incomplete rows are left out of the preview, and block saving).
  const filters = criteria.map((c) => {
    const m = queryDef ? sourceModule(queryDef, c.source, modules) : undefined;
    const f = m ? draftToFilter(m, c.draft) : null;
    return f ? { source: c.source, ...f } : null;
  });
  const candidate: Omit<Widget, 'id'> & { id?: string } = w.query ? { ...w, query: { ...w.query, filters: filters.filter((f): f is NonNullable<typeof f> => !!f) } } : w;
  const problems = [...widgetProblems(candidate), ...(filters.some((f) => !f) ? ['Complete or remove the unfinished criteria.'] : [])];
  const preview = usePreviewWidget(open && !problems.length ? (({ id: _id, ...rest }) => rest)(candidate) : null);
  const previewError = preview.error as { response?: { data?: ApiErrorBody } } | null;

  const set = (patch: Partial<Widget>) => setW({ ...w, ...patch });
  const setSource = (kind: 'report' | 'module') => {
    setCriteria([]);
    setW({ ...w, reportId: kind === 'report' ? '' : undefined, query: kind === 'module' ? { module: '', relations: [], filters: [] } : undefined, dimensions: [], measures: w.measures.map(() => ({ fn: 'count' as const })) });
  };
  const setQuery = (q: Partial<NonNullable<Widget['query']>>) => setW({ ...w, query: { ...w.query!, ...q } });

  // Related modules of a module source.
  const primary = queryDef ? modules.find((m) => m.name === queryDef.module) : undefined;
  const candidates = primary ? relationCandidates(primary, modules) : [];
  const hasChild = w.query?.relations.some((r) => r.kind === 'child');
  const addRelation = (i: number) => {
    const c = candidates[i];
    const key = queryDef && nextRelationKey(queryDef);
    if (!c || !key) return;
    setQuery({ relations: [...w.query!.relations, { key, kind: c.kind, module: c.module, field: c.field, ...(c.kind === 'child' ? { includeEmpty: true } : {}) }] });
  };
  const removeRelation = (key: RelationKey) => {
    const next = withoutSource({ ...queryDef!, groupBy: w.dimensions, summaries: [] }, key);
    setW({ ...w, query: { ...w.query!, relations: next.relations }, dimensions: next.groupBy, measures: w.measures.map((m) => (m.fn !== 'count' && m.source === key ? { fn: 'count' as const } : m)) });
    setCriteria(criteria.filter((c) => c.source !== key));
  };

  const save = async () => {
    setShowErrors(true);
    if (problems.length) return;
    setSaving(true);
    setSaveErrors([]);
    try {
      await onSave(candidate);
    } catch (e) {
      const body = (e as { response?: { data?: ApiErrorBody } }).response?.data;
      setSaveErrors(body?.error.details?.map((d) => d.message) ?? [errorMessage(e)]);
    } finally {
      setSaving(false);
    }
  };

  const sources: ReportSource[] = queryDef ? ['p', ...queryDef.relations.map((r) => r.key)] : [];
  const groupOptions = options.filter(groupable);
  const numberOptions = options.filter(summable);
  const dateOptions = options.filter(isDateOption);
  const measureFns = (source: ReportSource | undefined) => [{ value: 'count', label: 'Record count' }, ...SUMMARY_FNS.filter((f) => !def || !source || summaryAllowed(def, source, f.value))];

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" fullScreen={fullScreen} aria-labelledby="widget-editor-title">
      <DialogTitle id="widget-editor-title">{initial.id ? 'Edit widget' : 'Add a widget'}</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 6fr)' }, alignItems: 'start' }}>
        <Stack spacing={2} component="section" aria-label="Widget settings">
          <TextField label="Title" required value={w.title} onChange={(e) => set({ title: e.target.value })} error={showErrors && !w.title.trim()} slotProps={{ htmlInput: { maxLength: 80 } }} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
            <TextField select label="Type" value={w.type} onChange={(e) => setW(fitToType(w, e.target.value as WidgetType))}>
              {WIDGET_TYPES.map((t) => (
                <MenuItem key={t} value={t}><ListItemText primary={TYPE_META[t].label} secondary={TYPE_META[t].description} /></MenuItem>
              ))}
            </TextField>
            <TextField select label="Width" value={w.width} onChange={(e) => set({ width: e.target.value as Widget['width'] })}>
              {Object.entries(WIDTH_LABELS).map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
            </TextField>
          </Box>

          <Divider />
          <Typography variant="subtitle2" component="h3">Data</Typography>
          <RadioGroup row value={sourceKind} onChange={(e) => setSource(e.target.value as 'report' | 'module')} aria-label="Data source">
            <FormControlLabel value="report" control={<Radio />} label="From a report" />
            <FormControlLabel value="module" control={<Radio />} label="From a module" disabled={w.type === 'table'} />
          </RadioGroup>
          {sourceKind === 'report' && (
            <TextField select label="Report" value={w.reportId ?? ''} onChange={(e) => setW({ ...w, reportId: e.target.value, dimensions: [], measures: w.measures.map(() => ({ fn: 'count' as const })) })}
              error={showErrors && !w.reportId} helperText={reports.data?.length === 0 ? 'No custom reports yet: create one under Reports, or use a module.' : 'The widget uses the report’s modules and criteria, and follows its changes.'}>
              {(reports.data ?? []).map((r) => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
            </TextField>
          )}
          {sourceKind === 'module' && (
            <>
              <TextField select label="Module" value={w.query?.module ?? ''} error={showErrors && !w.query?.module}
                onChange={(e) => { setCriteria([]); setW({ ...w, query: { module: e.target.value, relations: [], filters: [] }, dimensions: [], measures: w.measures.map(() => ({ fn: 'count' as const })) }); }}>
                {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
              </TextField>
              {w.query?.relations.map((r) => (
                <Stack key={r.key} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography sx={{ flex: 1 }}>+ {sourceLabel(queryDef!, r.key, modules)} <Typography component="span" variant="body2" color="text.secondary">({r.kind})</Typography></Typography>
                  <IconButton size="small" aria-label={`Remove ${sourceLabel(queryDef!, r.key, modules)}`} onClick={() => removeRelation(r.key)}><Close fontSize="small" /></IconButton>
                </Stack>
              ))}
              {primary && candidates.length > 0 && (w.query?.relations.length ?? 0) < MAX_RELATIONS && (
                <TextField select size="small" label="Add a related module" value="" onChange={(e) => addRelation(Number(e.target.value))}>
                  {candidates.map((c, i) => (
                    <MenuItem key={`${c.kind}-${c.module}-${c.field}`} value={i} disabled={w.query!.relations.some((r) => sameRelation(r, c)) || (c.kind === 'child' && hasChild)}>
                      <ListItemText primary={c.label} secondary={c.kind === 'parent' ? 'Parent' : 'Child'} />
                    </MenuItem>
                  ))}
                </TextField>
              )}
              {primary && (
                <Box component="section" aria-label="Widget criteria" sx={{ display: 'grid', gap: 1.5 }}>
                  {criteria.map((c, i) => {
                    const m = sourceModule(queryDef!, c.source, modules)!;
                    const setRow = (patch: Partial<Criterion>) => setCriteria(criteria.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                    return (
                      <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                        <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 1 }}>
                          {sources.length > 1 && (
                            <TextField select size="small" label="Module" value={c.source} onChange={(e) => setRow({ source: e.target.value as ReportSource, draft: emptyDraft() })}>
                              {sources.map((s) => <MenuItem key={s} value={s}>{sourceLabel(queryDef!, s, modules)}</MenuItem>)}
                            </TextField>
                          )}
                          <FilterFields module={m} draft={c.draft} name={`Widget criterion ${i + 1}`} onChange={(d) => setRow({ draft: d })} />
                        </Box>
                        <IconButton aria-label={`Remove criterion ${i + 1}`} onClick={() => setCriteria(criteria.filter((_, j) => j !== i))}><Close /></IconButton>
                      </Stack>
                    );
                  })}
                  <Box><Button size="small" startIcon={<Add />} onClick={() => setCriteria([...criteria, { source: 'p', draft: emptyDraft() }])}>Add criterion</Button></Box>
                </Box>
              )}
            </>
          )}

          {def?.module && meta.dims[1] > 0 && (
            <>
              <Divider />
              <Typography variant="subtitle2" component="h3">Group by</Typography>
              {Array.from({ length: meta.dims[1] }, (_, i) => {
                const d = w.dimensions[i];
                const o = d && options.find((x) => x.key === refKey(d));
                const label = meta.dimLabels[i] ?? `Grouping ${i + 1}`;
                if (i > w.dimensions.length) return null;
                return (
                  <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <ColumnSelect label={label} options={groupOptions.filter((x) => !w.dimensions.some((y, j) => j !== i && refKey(y) === x.key))} value={d ? refKey(d) : ''}
                      onChange={(n) => {
                        const next = [...w.dimensions];
                        next[i] = { source: n.source, field: n.field, ...(isDateOption(n) ? { interval: 'month' as const } : {}) };
                        set({ dimensions: next });
                      }} />
                    {o && isDateOption(o) && (
                      <TextField select size="small" label="Period" value={d?.interval ?? 'month'} sx={{ width: 120 }}
                        onChange={(e) => set({ dimensions: w.dimensions.map((x, j) => (j === i ? { ...x, interval: e.target.value as typeof x.interval } : x)) })}>
                        {INTERVALS.map((iv) => <MenuItem key={iv.value} value={iv.value}>{iv.label}</MenuItem>)}
                      </TextField>
                    )}
                    {d && i >= meta.dims[0] && <IconButton aria-label={`Remove ${label}`} onClick={() => set({ dimensions: w.dimensions.slice(0, i) })}><Close /></IconButton>}
                  </Stack>
                );
              })}
            </>
          )}

          {def?.module && meta.measures[1] > 0 && (
            <>
              <Divider />
              <Typography variant="subtitle2" component="h3">Measure</Typography>
              {w.measures.map((m, i) => (
                <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                  <TextField select size="small" label={meta.measureLabels[i] ?? 'Measure'} value={m.fn} sx={{ width: 170 }}
                    onChange={(e) => {
                      const fn = e.target.value as SummaryFn | 'count';
                      const o = m.fn !== 'count' ? numberOptions.find((x) => x.key === refKey(m)) : numberOptions.find((x) => summaryAllowed(def, x.source, fn as SummaryFn));
                      const next: WidgetMeasure = fn === 'count' || !o ? { fn: 'count' } : { fn, source: o.source, field: o.field };
                      set({ measures: w.measures.map((x, j) => (j === i ? next : x)) });
                    }}>
                    {measureFns(m.fn !== 'count' ? m.source : undefined).map((f) => <MenuItem key={f.value} value={f.value} disabled={f.value !== 'count' && !numberOptions.length}>{f.label}</MenuItem>)}
                  </TextField>
                  {m.fn !== 'count' && (
                    <ColumnSelect label="Of" ariaLabel={`${meta.measureLabels[i] ?? 'Measure'} field`} options={numberOptions.filter((o) => summaryAllowed(def, o.source, m.fn))} value={refKey(m)}
                      onChange={(n) => set({ measures: w.measures.map((x, j) => (j === i ? { fn: m.fn, source: n.source, field: n.field } : x)) })} />
                  )}
                </Stack>
              ))}
            </>
          )}

          {(w.type === 'bar' || w.type === 'area' || w.type === 'summary' || w.type === 'table') && def?.module && (
            <>
              <Divider />
              <Typography variant="subtitle2" component="h3">Options</Typography>
              {w.type === 'bar' && <FormControlLabel control={<Switch checked={!!w.options.horizontal} onChange={(e) => set({ options: { ...w.options, horizontal: e.target.checked } })} />} label="Horizontal bars" />}
              {(w.type === 'bar' || w.type === 'area') && w.dimensions.length === 2 && (
                <FormControlLabel control={<Switch checked={!!w.options.stacked} onChange={(e) => set({ options: { ...w.options, stacked: e.target.checked } })} />} label="Stack the second grouping" />
              )}
              {w.type === 'summary' && (
                <>
                  <FormControlLabel
                    control={<Switch checked={!!w.options.compare} disabled={!dateOptions.length} onChange={(e) => set({ options: e.target.checked ? { compare: { source: dateOptions[0]!.source, field: dateOptions[0]!.field, period: 'month' } } : {} })} />}
                    label="Compare with the previous period" />
                  {w.options.compare && (
                    <Stack direction="row" spacing={1}>
                      <ColumnSelect label="On the date" options={dateOptions} value={refKey(w.options.compare)} onChange={(n) => set({ options: { compare: { ...w.options.compare!, source: n.source, field: n.field } } })} />
                      <TextField select size="small" label="Against" value={w.options.compare.period} sx={{ width: 170 }} onChange={(e) => set({ options: { compare: { ...w.options.compare!, period: e.target.value as ComparePeriod } } })}>
                        {PERIODS.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
                      </TextField>
                    </Stack>
                  )}
                  {w.options.compare && <Typography variant="caption" color="text.secondary">Shows this {w.options.compare.period} against the previous one, on that date.</Typography>}
                </>
              )}
              {w.type === 'table' && (
                <TextField size="small" type="number" label="Rows" value={w.options.limit ?? 10} sx={{ width: 120 }}
                  onChange={(e) => set({ options: { limit: Math.min(50, Math.max(1, Number(e.target.value) || 1)) } })} slotProps={{ htmlInput: { min: 1, max: 50 } }} />
              )}
            </>
          )}
          {showErrors && problems.length > 0 && <Alert severity="error" role="alert"><Box component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p) => <li key={p}>{p}</li>)}</Box></Alert>}
          {saveErrors.length > 0 && <Alert severity="error" role="alert"><Box component="ul" sx={{ m: 0, pl: 2 }}>{saveErrors.map((p) => <li key={p}>{p}</li>)}</Box></Alert>}
        </Stack>

        <Box component="section" aria-label="Widget preview" sx={{ position: { md: 'sticky' }, top: 0 }}>
          <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>Preview</Typography>
          <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2, minHeight: 200 }}>
            <Typography sx={{ fontWeight: 600, mb: 1 }}>{w.title || 'Untitled widget'}</Typography>
            {problems.length > 0 && <Typography color="text.secondary">{problems[0]}</Typography>}
            {!problems.length && preview.isFetching && <LinearProgress sx={{ mb: 1 }} />}
            {!problems.length && previewError && <Alert severity="warning">{previewError.response?.data?.error.details?.[0]?.message ?? errorMessage(preview.error)}</Alert>}
            {!problems.length && preview.data && !previewError && <WidgetView widget={{ ...candidate, id: 'preview' }} data={preview.data} />}
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} loading={saving}>{initial.id ? 'Save widget' : 'Add widget'}</Button>
      </DialogActions>
    </Dialog>
  );
}
