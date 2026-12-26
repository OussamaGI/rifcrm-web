/**
 * Settings → Customization → Layout rules (AUT-11 … AUT-13): fields of a
 * layout shown or required while a field has chosen values.
 */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, IconButton, InputAdornment,
  LinearProgress, Menu, MenuItem, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import MoreVert from '@mui/icons-material/MoreVert';
import Search from '@mui/icons-material/Search';
import { useLayouts } from '../../api/builder';
import { errorDetails, errorMessage } from '../../api/client';
import { useModules } from '../../api/records';
import { useDeleteLayoutRule, useDuplicateLayoutRule, useLayoutRules, useSaveLayoutRule } from '../../api/rules';
import type { FieldDef, LayoutDef, LayoutRule, ModuleDef, RuleBranch } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { CriteriaEditor } from '../blueprints/CriteriaEditor';
import { ProblemList } from './ProblemList';

const MAX_BRANCHES = 10;
const blankBranch = (): RuleBranch => ({ match: 'all', conditions: [], showFields: [], showSections: [], requireFields: [] });

/** Picks field names from a list, shown by label. */
function FieldPicker({ label, fields, value, onChange, disabled, helperText }: { label: string; fields: FieldDef[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean; helperText?: string }) {
  const selected = value.map((n) => fields.find((f) => f.name === n) ?? ({ name: n, label: n } as FieldDef));
  return (
    <Autocomplete multiple size="small" options={fields} value={selected} disabled={disabled} getOptionLabel={(f) => f.label} isOptionEqualToValue={(a, b) => a.name === b.name}
      onChange={(_, v) => onChange(v.map((f) => f.name))} renderInput={(p) => <TextField {...p} label={label} helperText={helperText} />} />
  );
}

function BranchEditor({ index, branch, module, fields, layout, primary, onChange, onRemove, readOnly }: {
  index: number; branch: RuleBranch; module: ModuleDef; fields: FieldDef[]; layout: LayoutDef; primary: string; onChange: (b: RuleBranch) => void; onRemove?: () => void; readOnly?: boolean;
}) {
  const set = (changes: Partial<RuleBranch>) => onChange({ ...branch, ...changes });
  // Fields a rule may show or require: the layout's, but not the rule's own field or fields required on their own.
  const targets = fields.filter((f) => f.name !== primary && !f.required);
  const layoutModule = useMemo(() => ({ ...module, fields }), [module, fields]);
  return (
    <Box component="fieldset" aria-label={`Branch ${index + 1}`} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, m: 0, minWidth: 0 }}>
      <Stack spacing={2}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="subtitle2" sx={{ flex: 1 }}>{index === 0 ? 'When' : 'Otherwise, when'}</Typography>
          <ToggleButtonGroup size="small" exclusive value={branch.match} onChange={(_, v) => v && set({ match: v })} aria-label={`Branch ${index + 1}: match`} disabled={readOnly}>
            <ToggleButton value="all">All match</ToggleButton>
            <ToggleButton value="any">Any matches</ToggleButton>
          </ToggleButtonGroup>
          {onRemove && !readOnly && <Tooltip title="Remove branch"><IconButton aria-label={`Remove branch ${index + 1}`} onClick={onRemove}><DeleteOutline /></IconButton></Tooltip>}
        </Stack>
        <CriteriaEditor module={layoutModule} value={branch.conditions} onChange={(conditions) => set({ conditions })} fieldsOnly label="Condition" max={5}
          empty={`Add a condition on ${module.fields.find((f) => f.name === primary)?.label ?? 'the rule’s field'}, for example “is any of …” or “is not empty”.`} />
        <Divider />
        <FieldPicker label="Show fields" fields={targets} value={branch.showFields} onChange={(showFields) => set({ showFields })} disabled={readOnly} helperText="Hidden until this branch matches" />
        <Autocomplete multiple size="small" options={layout.sections.map((s) => s.name)} value={branch.showSections} disabled={readOnly}
          onChange={(_, v) => set({ showSections: v })} renderInput={(p) => <TextField {...p} label="Show sections" helperText="Every field of the section" />} />
        <FieldPicker label="Make required" fields={targets.filter((f) => !f.readOnly)} value={branch.requireFields} onChange={(requireFields) => set({ requireFields })} disabled={readOnly} helperText="Required while this branch matches and the field is shown" />
      </Stack>
    </Box>
  );
}

function RuleDialog({ rule, modules, defaultModule, onClose }: { rule: LayoutRule | null; modules: ModuleDef[]; defaultModule: string; onClose: () => void }) {
  const notify = useNotify();
  const { can } = useAuth();
  const fullScreen = useFullScreenDialog();
  const save = useSaveLayoutRule();
  const editable = can(rule ? 'automation:update' : 'automation:create');
  const [name, setName] = useState(rule?.name ?? '');
  const [description, setDescription] = useState(rule?.description ?? '');
  const [moduleName, setModuleName] = useState(rule?.module.name ?? defaultModule);
  const [layoutId, setLayoutId] = useState(rule?.layout.id ?? 'standard');
  const [field, setField] = useState(rule?.field ?? '');
  const [isActive, setIsActive] = useState(rule?.isActive ?? true);
  const [branches, setBranches] = useState<RuleBranch[]>(rule?.branches ?? [blankBranch()]);
  const [problems, setProblems] = useState<string[]>([]);
  const module = modules.find((m) => m.name === moduleName);
  const layouts = useLayouts(moduleName, !!moduleName);
  const layout = layouts.data?.find((l) => l.id === layoutId);
  const fields = useMemo(() => {
    if (!module || !layout) return [];
    const inLayout = new Set(layout.sections.flatMap((s) => s.fields));
    return module.fields.filter((f) => inLayout.has(f.name));
  }, [module, layout]);

  const submit = async () => {
    setProblems([]);
    try {
      const body = { name: name.trim(), description: description.trim() || null, field, isActive, branches };
      await save.mutateAsync(rule ? { id: rule.id, ...body } : { ...body, module: moduleName, layoutId });
      notify(rule ? 'Layout rule saved' : 'Layout rule created');
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      setProblems(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen} aria-labelledby="layout-rule-title">
      <DialogTitle id="layout-rule-title">{rule ? `Edit ${rule.name}` : 'New layout rule'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <ProblemList problems={problems} title="The rule wasn't saved:" />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
            <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} disabled={!editable} slotProps={{ htmlInput: { maxLength: 100 } }} autoFocus />
            <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!editable} slotProps={{ htmlInput: { maxLength: 500 } }} />
            <TextField select label="Module" required value={moduleName} disabled={!!rule || !editable} helperText={rule ? 'Fixed once created' : undefined}
              onChange={(e) => { setModuleName(e.target.value); setLayoutId('standard'); setField(''); setBranches([blankBranch()]); }}>
              {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
            </TextField>
            <TextField select label="Layout" required value={layouts.data?.some((l) => l.id === layoutId) ? layoutId : ''} disabled={!!rule || !editable || !layouts.data}
              helperText="The rule applies to people who use this layout" onChange={(e) => { setLayoutId(e.target.value); setField(''); setBranches([blankBranch()]); }}>
              {(layouts.data ?? []).map((l) => <MenuItem key={l.id} value={l.id}>{l.name}</MenuItem>)}
            </TextField>
            <TextField select label="Field" required value={fields.some((f) => f.name === field) ? field : ''} disabled={!editable || !fields.length}
              helperText="The field whose values decide (field A)" onChange={(e) => setField(e.target.value)}>
              {fields.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
            </TextField>
            <FormControlLabel control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} disabled={!editable} />} label="Active" />
          </Box>
          {module && layout && field ? (
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                Branches are checked in order and the first that matches applies. Fields a rule shows stay hidden until a branch shows them; their values are kept.
              </Typography>
              {branches.map((b, i) => (
                <BranchEditor key={i} index={i} branch={b} module={module} fields={fields} layout={layout} primary={field} readOnly={!editable}
                  onChange={(nb) => setBranches(branches.map((x, j) => (j === i ? nb : x)))} onRemove={branches.length > 1 ? () => setBranches(branches.filter((_, j) => j !== i)) : undefined} />
              ))}
              {editable && branches.length < MAX_BRANCHES && <Box><Button startIcon={<Add />} onClick={() => setBranches([...branches, blankBranch()])}>Add branch</Button></Box>}
            </Stack>
          ) : (
            <Alert severity="info">Choose the module, the layout and the field first.</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        {editable && <Button variant="contained" onClick={submit} loading={save.isPending} disabled={!name.trim() || !field}>{rule ? 'Save' : 'Create rule'}</Button>}
      </DialogActions>
    </Dialog>
  );
}

export function LayoutRulesPage() {
  const { can } = useAuth();
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const moduleFilter = params.get('module') ?? '';
  const [search, setSearch] = useState('');
  const modules = useModules();
  const rules = useLayoutRules(moduleFilter ? { module: moduleFilter } : {});
  const save = useSaveLayoutRule();
  const duplicate = useDuplicateLayoutRule();
  const remove = useDeleteLayoutRule();
  const [editing, setEditing] = useState<LayoutRule | 'new' | null>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; rule: LayoutRule } | null>(null);
  const [deleting, setDeleting] = useState<LayoutRule | null>(null);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rules.data ?? []).filter((r) => !q || [r.name, r.description ?? '', r.summary].some((t) => t.toLowerCase().includes(q)));
  }, [rules.data, search]);

  const toggle = (r: LayoutRule, isActive: boolean) =>
    save.mutate({ id: r.id, isActive }, { onSuccess: () => notify(isActive ? `${r.name} switched on` : `${r.name} switched off`), onError: (e) => notify(errorMessage(e), 'error') });

  return (
    <>
      <PageHeader
        title="Layout rules"
        subtitle="Show fields or sections, and make fields required, depending on what people enter in another field of the layout."
        actions={can('automation:create') && <Button variant="contained" startIcon={<Add />} onClick={() => setEditing('new')}>New layout rule</Button>}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField size="small" placeholder="Search layout rules" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: { sm: 280 } }}
          slotProps={{ htmlInput: { 'aria-label': 'Search layout rules' }, input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} />
        <TextField select size="small" label="Module" value={moduleFilter} sx={{ minWidth: 200 }}
          onChange={(e) => setParams((p) => { const n = new URLSearchParams(p); if (e.target.value) n.set('module', e.target.value); else n.delete('module'); return n; }, { replace: true })}>
          <MenuItem value="">All modules</MenuItem>
          {(modules.data ?? []).map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
        </TextField>
      </Stack>
      <Card variant="outlined">
        {rules.isLoading && <LinearProgress />}
        {rules.isError && <Alert severity="error">{errorMessage(rules.error)}</Alert>}
        {rules.data && !list.length && (
          <Box sx={{ p: 3 }}>
            <Typography sx={{ fontWeight: 600 }}>{rules.data.length ? 'No layout rules match' : 'No layout rules yet'}</Typography>
            <Typography variant="body2" color="text.secondary">For example: when a lead's status is Unqualified, show and require a Reason lost field.</Typography>
          </Box>
        )}
        {!!list.length && (
          <TableContainer>
            <Table aria-label="Layout rules">
              <TableHead>
                <TableRow>
                  <TableCell>Rule</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Module · Layout</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right"><Box component="span" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Actions</Box></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {list.map((r) => (
                  <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => setEditing(r)}>
                    <TableCell sx={{ maxWidth: 480 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.name}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{r.summary}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>{r.module.displayName} · {r.layout.name}</Typography>
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{r.module.displayName} · {r.layout.name}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()} sx={{ cursor: 'default' }}>
                      {can('automation:update') ? (
                        <FormControlLabel control={<Switch checked={r.isActive} onChange={(e) => toggle(r, e.target.checked)} slotProps={{ input: { 'aria-label': `${r.name} active` } }} />} label={r.isActive ? 'Active' : 'Off'} sx={{ m: 0 }} />
                      ) : (
                        <Chip size="small" variant="outlined" label={r.isActive ? 'Active' : 'Off'} color={r.isActive ? 'success' : 'default'} />
                      )}
                    </TableCell>
                    <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                      {(can('automation:create') || can('automation:delete')) && (
                        <IconButton aria-label={`More actions for ${r.name}`} onClick={(e) => setMenu({ anchor: e.currentTarget, rule: r })}><MoreVert /></IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        {can('automation:create') && (
          <MenuItem onClick={() => { const r = menu!.rule; setMenu(null); duplicate.mutate(r.id, { onSuccess: (c) => notify(`${c.name} created (off)`), onError: (e) => notify(errorMessage(e), 'error') }); }}>Duplicate</MenuItem>
        )}
        {can('automation:delete') && <MenuItem onClick={() => { setDeleting(menu!.rule); setMenu(null); }}>Delete</MenuItem>}
      </Menu>
      {editing && <RuleDialog rule={editing === 'new' ? null : editing} modules={modules.data ?? []} defaultModule={moduleFilter} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        destructive
        loading={remove.isPending}
        title={`Delete the layout rule “${deleting?.name}”?`}
        message="Its fields are shown again and are no longer required by it."
        confirmLabel="Delete rule"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutate(deleting!.id, { onSuccess: () => { notify('Layout rule deleted'); setDeleting(null); }, onError: (e) => notify(errorMessage(e), 'error') })}
      />
    </>
  );
}
