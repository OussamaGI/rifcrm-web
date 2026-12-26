/**
 * Settings → Customization → Validation rules (AUT-15 … AUT-17): checks one
 * field's value must pass when a record is saved, with the admin's message.
 */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, IconButton, InputAdornment,
  LinearProgress, Menu, MenuItem, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import MoreVert from '@mui/icons-material/MoreVert';
import Search from '@mui/icons-material/Search';
import { errorDetails, errorMessage } from '../../api/client';
import { useModules } from '../../api/records';
import { useDeleteValidationRule, useDuplicateValidationRule, useSaveValidationRule, useValidationRules } from '../../api/rules';
import type { CheckKind, CheckOp, FieldDef, ModuleDef, RuleCheck, ValidationRule, ViewFilter } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { CriteriaEditor } from '../blueprints/CriteriaEditor';
import { ProblemList } from './ProblemList';

const MAX_CHECKS = 5;
const TEXT = ['text', 'textarea', 'email', 'phone', 'url'];
const NUMERIC = ['integer', 'decimal', 'currency'];
const DATES = ['date', 'datetime'];
const ORDERED = [...NUMERIC, ...DATES, 'time'];

/** Check operators per field type, in the API's order: `checkOpsFor` in `rifcrm-api/src/modules/rules/definitions.ts`. */
export function checkOpsFor(field: FieldDef): { op: CheckOp; label: string }[] {
  const num = NUMERIC.includes(field.type);
  const label: Record<CheckOp, string> = {
    eq: 'must be', ne: 'must not be',
    gt: num ? 'must be greater than' : 'must be after', gte: num ? 'must be at least' : 'must be on or after',
    lt: num ? 'must be less than' : 'must be before', lte: num ? 'must be at most' : 'must be on or before',
    contains: 'must contain', not_contains: 'must not contain', pattern: 'must match the pattern',
    min_length: 'must have at least (characters)', max_length: 'must have at most (characters)', not_empty: 'must not be empty',
  };
  let ops: CheckOp[] = ['not_empty'];
  if (field.type === 'multipicklist') ops = ['not_empty'];
  else if (field.type === 'textarea') ops.push('contains', 'not_contains', 'min_length', 'max_length');
  else {
    ops.push('eq', 'ne');
    if (ORDERED.includes(field.type)) ops.push('gt', 'gte', 'lt', 'lte');
    if (TEXT.includes(field.type)) ops.push('contains', 'not_contains', 'pattern', 'min_length', 'max_length');
  }
  return ops.map((op) => ({ op, label: label[op] }));
}

/** Fields of the module a check may compare with (the API's `fieldsComparableWith`). */
const comparableWith = (module: ModuleDef, field: FieldDef) =>
  module.fields.filter((f) => f.name !== field.name && f.type !== 'multipicklist' && (f.type === field.type || (NUMERIC.includes(f.type) && NUMERIC.includes(field.type))));

const VALUE_OPS: CheckOp[] = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'];
const blankCheck = (field?: FieldDef): RuleCheck => ({ op: field ? (checkOpsFor(field)[1] ?? checkOpsFor(field)[0]!).op : 'not_empty', kind: 'value', value: '' });

function CheckRow({ index, check, field, module, onChange, onRemove, disabled }: {
  index: number; check: RuleCheck; field: FieldDef; module: ModuleDef; onChange: (c: RuleCheck) => void; onRemove?: () => void; disabled?: boolean;
}) {
  const ops = checkOpsFor(field);
  const others = comparableWith(module, field);
  const kinds: { kind: CheckKind; label: string }[] = VALUE_OPS.includes(check.op)
    ? [{ kind: 'value', label: 'a value' }, ...(others.length ? [{ kind: 'field' as const, label: 'another field' }] : []), ...(DATES.includes(field.type) ? [{ kind: 'today' as const, label: 'today ± days' }] : [])]
    : [];
  const set = (c: Partial<RuleCheck>) => onChange({ ...check, ...c });
  const name = `Check ${index + 1}`;
  let input: React.ReactNode = null;
  if (check.op !== 'not_empty') {
    if (check.kind === 'field') {
      input = (
        <TextField select size="small" label="Field" value={others.some((f) => f.name === check.value) ? check.value : ''} onChange={(e) => set({ value: e.target.value })} disabled={disabled} sx={{ minWidth: 160 }}>
          {others.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
        </TextField>
      );
    } else if (check.kind === 'today') {
      input = <TextField size="small" type="number" label="Days from today" value={check.value} onChange={(e) => set({ value: e.target.value })} disabled={disabled} helperText="0 is today, -7 a week ago" slotProps={{ htmlInput: { 'aria-label': `${name} days`, step: 1 } }} sx={{ width: 160 }} />;
    } else if (field.type === 'picklist' && (check.op === 'eq' || check.op === 'ne')) {
      input = (
        <TextField select size="small" label="Value" value={check.value} onChange={(e) => set({ value: e.target.value })} disabled={disabled} sx={{ minWidth: 160 }}>
          {(field.options.values ?? []).map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
        </TextField>
      );
    } else {
      const type = ['min_length', 'max_length'].includes(check.op) || NUMERIC.includes(field.type) ? 'number' : field.type === 'date' ? 'date' : field.type === 'datetime' ? 'datetime-local' : field.type === 'time' ? 'time' : 'text';
      input = <TextField size="small" type={type} label={check.op === 'pattern' ? 'Pattern (regular expression)' : 'Value'} value={check.value} onChange={(e) => set({ value: e.target.value })} disabled={disabled}
        slotProps={{ htmlInput: { 'aria-label': `${name} value` }, inputLabel: { shrink: true } }} sx={{ minWidth: 160, flex: 1 }} />;
    }
  }
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
      <TextField select size="small" label={name} value={check.op} disabled={disabled} sx={{ minWidth: 220 }}
        onChange={(e) => { const op = e.target.value as CheckOp; set({ op, kind: VALUE_OPS.includes(op) ? check.kind : 'value', value: op === check.op ? check.value : '' }); }}>
        {ops.map((o) => <MenuItem key={o.op} value={o.op}>{o.label}</MenuItem>)}
      </TextField>
      {kinds.length > 1 && (
        <TextField select size="small" label="Compared with" value={check.kind} disabled={disabled} sx={{ minWidth: 150 }}
          onChange={(e) => set({ kind: e.target.value as CheckKind, value: e.target.value === 'today' ? '0' : '' })}>
          {kinds.map((k) => <MenuItem key={k.kind} value={k.kind}>{k.label}</MenuItem>)}
        </TextField>
      )}
      {input}
      {onRemove && !disabled && <Tooltip title="Remove check"><IconButton aria-label={`Remove check ${index + 1}`} onClick={onRemove}><Close /></IconButton></Tooltip>}
    </Stack>
  );
}

function RuleDialog({ rule, modules, defaultModule, onClose }: { rule: ValidationRule | null; modules: ModuleDef[]; defaultModule: string; onClose: () => void }) {
  const notify = useNotify();
  const { can } = useAuth();
  const fullScreen = useFullScreenDialog();
  const save = useSaveValidationRule();
  const editable = can(rule ? 'automation:update' : 'automation:create');
  const [name, setName] = useState(rule?.name ?? '');
  const [description, setDescription] = useState(rule?.description ?? '');
  const [moduleName, setModuleName] = useState(rule?.module.name ?? defaultModule);
  const [fieldName, setFieldName] = useState(rule?.field ?? '');
  const [message, setMessage] = useState(rule?.message ?? '');
  const [isActive, setIsActive] = useState(rule?.isActive ?? true);
  const [checks, setChecks] = useState<RuleCheck[]>(rule?.checks ?? []);
  const [match, setMatch] = useState<'all' | 'any'>(rule?.match ?? 'all');
  const [conditions, setConditions] = useState<ViewFilter[]>(rule?.conditions ?? []);
  const [problems, setProblems] = useState<string[]>([]);
  const module = modules.find((m) => m.name === moduleName);
  const fields = (module?.fields ?? []).filter((f) => !f.readOnly);
  const field = module?.fields.find((f) => f.name === fieldName);

  const submit = async () => {
    setProblems([]);
    try {
      const body = { name: name.trim(), description: description.trim() || null, message: message.trim(), isActive, checks, match, conditions };
      await save.mutateAsync(rule ? { id: rule.id, ...body } : { ...body, module: moduleName, field: fieldName });
      notify(rule ? 'Validation rule saved' : 'Validation rule created');
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      setProblems(details.length ? details.map((d) => d.message) : [errorMessage(err)]);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen} aria-labelledby="validation-rule-title">
      <DialogTitle id="validation-rule-title">{rule ? `Edit ${rule.name}` : 'New validation rule'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <ProblemList problems={problems} title="The rule wasn't saved:" />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
            <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} disabled={!editable} slotProps={{ htmlInput: { maxLength: 100 } }} autoFocus />
            <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!editable} slotProps={{ htmlInput: { maxLength: 500 } }} />
            <TextField select label="Module" required value={moduleName} disabled={!!rule || !editable} helperText={rule ? 'Fixed once created' : undefined}
              onChange={(e) => { setModuleName(e.target.value); setFieldName(''); setChecks([]); setConditions([]); }}>
              {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
            </TextField>
            <TextField select label="Field" required value={fields.some((f) => f.name === fieldName) ? fieldName : ''} disabled={!!rule || !editable || !module}
              helperText={rule ? 'Fixed once created' : 'The field whose value is checked'}
              onChange={(e) => { const f = fields.find((x) => x.name === e.target.value); setFieldName(e.target.value); setChecks(f ? [blankCheck(f)] : []); }}>
              {fields.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
            </TextField>
            <TextField label="Error message" required value={message} onChange={(e) => setMessage(e.target.value)} disabled={!editable} sx={{ gridColumn: '1 / -1' }}
              helperText="Shown on the field when a check fails, for example “Discounts over 20% need a manager”" slotProps={{ htmlInput: { maxLength: 200 } }} />
            <FormControlLabel control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} disabled={!editable} />} label="Active" />
          </Box>
          {module && field ? (
            <>
              <Divider />
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Checks</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Every check must pass. An empty value passes every check except “must not be empty”.</Typography>
                <Stack spacing={1.5}>
                  {checks.map((c, i) => (
                    <CheckRow key={i} index={i} check={c} field={field} module={module} disabled={!editable}
                      onChange={(nc) => setChecks(checks.map((x, j) => (j === i ? nc : x)))} onRemove={checks.length > 1 ? () => setChecks(checks.filter((_, j) => j !== i)) : undefined} />
                  ))}
                  {editable && checks.length < MAX_CHECKS && <Box><Button startIcon={<Add />} onClick={() => setChecks([...checks, blankCheck(field)])}>Add check</Button></Box>}
                </Stack>
              </Box>
              <Divider />
              <Box>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ flex: 1 }}>Only when (optional)</Typography>
                  <ToggleButtonGroup size="small" exclusive value={match} onChange={(_, v) => v && setMatch(v)} aria-label="Conditions: match" disabled={!editable}>
                    <ToggleButton value="all">All match</ToggleButton>
                    <ToggleButton value="any">Any matches</ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
                <CriteriaEditor module={module} value={conditions} onChange={setConditions} fieldsOnly label="Condition" max={5} empty="The rule applies to every record." />
              </Box>
            </>
          ) : (
            <Alert severity="info">Choose the module and the field first.</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        {editable && <Button variant="contained" onClick={submit} loading={save.isPending} disabled={!name.trim() || !field || !message.trim() || !checks.length}>{rule ? 'Save' : 'Create rule'}</Button>}
      </DialogActions>
    </Dialog>
  );
}

export function ValidationRulesPage() {
  const { can } = useAuth();
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const moduleFilter = params.get('module') ?? '';
  const [search, setSearch] = useState('');
  const modules = useModules();
  const rules = useValidationRules(moduleFilter ? { module: moduleFilter } : {});
  const save = useSaveValidationRule();
  const duplicate = useDuplicateValidationRule();
  const remove = useDeleteValidationRule();
  const [editing, setEditing] = useState<ValidationRule | 'new' | null>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; rule: ValidationRule } | null>(null);
  const [deleting, setDeleting] = useState<ValidationRule | null>(null);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rules.data ?? []).filter((r) => !q || [r.name, r.description ?? '', r.summary, r.message].some((t) => t.toLowerCase().includes(q)));
  }, [rules.data, search]);

  const toggle = (r: ValidationRule, isActive: boolean) =>
    save.mutate({ id: r.id, isActive }, { onSuccess: () => notify(isActive ? `${r.name} switched on` : `${r.name} switched off`), onError: (e) => notify(errorMessage(e), 'error') });

  return (
    <>
      <PageHeader
        title="Validation rules"
        subtitle="Check what people and apps enter in a field when a record is saved, and show your own message when a check fails."
        actions={can('automation:create') && <Button variant="contained" startIcon={<Add />} onClick={() => setEditing('new')}>New validation rule</Button>}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
        <TextField size="small" placeholder="Search validation rules" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: { sm: 280 } }}
          slotProps={{ htmlInput: { 'aria-label': 'Search validation rules' }, input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} />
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
            <Typography sx={{ fontWeight: 600 }}>{rules.data.length ? 'No validation rules match' : 'No validation rules yet'}</Typography>
            <Typography variant="body2" color="text.secondary">For example: an opportunity's close date must not be in the past, or a discount must be at most 20 unless the lead is qualified.</Typography>
          </Box>
        )}
        {!!list.length && (
          <TableContainer>
            <Table aria-label="Validation rules">
              <TableHead>
                <TableRow>
                  <TableCell>Rule</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Module</TableCell>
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
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontStyle: 'italic' }}>“{r.message}”</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>{r.module.displayName}</Typography>
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{r.module.displayName}</TableCell>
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
        title={`Delete the validation rule “${deleting?.name}”?`}
        message="Records are no longer checked by it."
        confirmLabel="Delete rule"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutate(deleting!.id, { onSuccess: () => { notify('Validation rule deleted'); setDeleting(null); }, onError: (e) => notify(errorMessage(e), 'error') })}
      />
    </>
  );
}
