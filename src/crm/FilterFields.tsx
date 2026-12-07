import { Autocomplete, Box, Checkbox, ListItemText, ListSubheader, MenuItem, TextField } from '@mui/material';
import { useUserOptions } from '../api/hooks';
import type { ModuleDef, RecordRef } from '../api/types';
import { fullName } from '../utils/validation';
import { filterTargets, type FilterDraft, type UiOp } from './filters';
import { ReferenceInput } from './ReferenceInput';

interface Props {
  module: ModuleDef;
  draft: FilterDraft;
  onChange: (draft: FilterDraft) => void;
  /** Prefix for the inputs' accessible names when several rows are shown ("Criterion 2"). */
  name?: string;
  autoFocus?: boolean;
  /** Offer "Me" for user values (list filters and views). Off for workflows, which have no "me". */
  allowMe?: boolean;
}

const ME: RecordRef = { id: 'me', module: 'users', title: 'Me (whoever uses the list)' };

/** Users picker with a "Me" option, so shared views can mean "my records". */
function UserValue({ value, label, onChange, ariaLabel, allowMe }: { value: string; label?: string; onChange: (id: string, label: string) => void; ariaLabel: string; allowMe: boolean }) {
  const people = useUserOptions();
  const options: RecordRef[] = [...(allowMe ? [ME] : []), ...(people.data ?? []).map((u) => ({ id: u.id, module: 'users', title: fullName(u), email: u.email }))];
  const current = value ? (options.find((o) => o.id === value) ?? { id: value, module: 'users', title: label ?? 'Selected user' }) : null;
  return (
    <Autocomplete
      size="small"
      options={options}
      loading={people.isLoading}
      value={current}
      onChange={(_, v) => onChange(v?.id ?? '', v?.title ?? '')}
      getOptionLabel={(o) => o.title ?? ''}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      renderInput={(params) => <TextField {...params} label={ariaLabel.startsWith('Filter') ? 'Value' : ariaLabel} />}
    />
  );
}

/**
 * The three inputs of one filter: field, operator and a value input that
 * suits the field's type. Used by "Add filter" and the list view dialog.
 */
export function FilterFields({ module, draft, onChange, name = 'Filter', autoFocus, allowMe = true }: Props) {
  const targets = filterTargets(module);
  const target = targets.find((t) => t.name === draft.field);
  const op = target?.operators.find((o) => o.op === draft.op);
  const set = (patch: Partial<FilterDraft>) => onChange({ ...draft, ...patch });

  const pickField = (field: string) => {
    const next = targets.find((t) => t.name === field);
    onChange({ field, op: next?.operators[0]?.op ?? '', value: '' });
  };

  /** Keeps the value when the new operator takes the same kind of value (e.g. "is any of" → "is none of"). */
  const changeOp = (next: UiOp) => {
    const kind = target?.operators.find((o) => o.op === next)?.value;
    set(kind === op?.value ? { op: next } : { op: next, value: '', label: undefined });
  };

  const valueLabel = `${name} value`;
  let valueInput: React.ReactNode = null;
  switch (op?.value) {
    case 'text':
    case 'number':
      valueInput = (
        <TextField size="small" label="Value" type={op.value === 'number' ? 'number' : 'text'} value={draft.value} onChange={(e) => set({ value: e.target.value })}
          slotProps={{ htmlInput: { 'aria-label': valueLabel } }} />
      );
      break;
    case 'date':
    case 'time':
    case 'datetime':
      valueInput = (
        <TextField size="small" label="Value" type={op.value === 'datetime' ? 'datetime-local' : op.value} value={draft.value} onChange={(e) => set({ value: e.target.value })}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { 'aria-label': valueLabel } }} />
      );
      break;
    case 'boolean':
      valueInput = (
        <TextField select size="small" label="Value" value={draft.value} onChange={(e) => set({ value: e.target.value })} slotProps={{ htmlInput: { 'aria-label': valueLabel } }}>
          <MenuItem value="true">Yes</MenuItem>
          <MenuItem value="false">No</MenuItem>
        </TextField>
      );
      break;
    case 'values': {
      const selected = draft.value ? draft.value.split(',') : [];
      valueInput = (
        <TextField
          select
          size="small"
          label="Values"
          value={selected}
          onChange={(e) => set({ value: (e.target.value as unknown as string[]).filter(Boolean).join(',') })}
          slotProps={{ select: { multiple: true, renderValue: (v) => (v as string[]).join(', ') }, htmlInput: { 'aria-label': valueLabel } }}
        >
          {(target?.field?.options.values ?? []).map((v) => (
            <MenuItem key={v} value={v}>
              <Checkbox size="small" checked={selected.includes(v)} sx={{ p: 0, mr: 1 }} />
              <ListItemText primary={v} />
            </MenuItem>
          ))}
        </TextField>
      );
      break;
    }
    case 'user':
      valueInput = <UserValue value={draft.value} label={draft.label} ariaLabel={valueLabel} allowMe={allowMe} onChange={(id, label) => set({ value: id, label })} />;
      break;
    case 'reference':
      valueInput = (
        <ReferenceInput
          label="Value"
          targets={target?.field?.options.targetModules ?? []}
          value={draft.value ? { id: draft.value, module: target?.field?.options.targetModules?.[0] ?? '', title: draft.label ?? 'Selected record' } : null}
          onChange={(ref) => set({ value: ref?.id ?? '', label: ref?.title ?? undefined })}
        />
      );
      break;
    default:
      valueInput = null;
  }

  const fieldTargets = targets.filter((t) => t.field);
  const systemTargets = targets.filter((t) => !t.field);

  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.4fr)' }, alignItems: 'start' }}>
      <TextField select size="small" label="Field" value={draft.field} onChange={(e) => pickField(e.target.value)} autoFocus={autoFocus}
        slotProps={{ htmlInput: { 'aria-label': `${name} field` } }}>
        {fieldTargets.map((t) => <MenuItem key={t.name} value={t.name}>{t.label}</MenuItem>)}
        <ListSubheader>Record</ListSubheader>
        {systemTargets.map((t) => <MenuItem key={t.name} value={t.name}>{t.label}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="Operator" value={draft.op} disabled={!target} onChange={(e) => changeOp(e.target.value as UiOp)}
        slotProps={{ htmlInput: { 'aria-label': `${name} operator` } }}>
        {(target?.operators ?? []).map((o) => <MenuItem key={o.op} value={o.op}>{o.label}</MenuItem>)}
      </TextField>
      {valueInput ?? <Box sx={{ display: { xs: 'none', sm: 'block' } }} />}
    </Box>
  );
}
