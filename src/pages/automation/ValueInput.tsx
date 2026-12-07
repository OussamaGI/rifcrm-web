import { Checkbox, ListItemText, MenuItem, TextField } from '@mui/material';
import { useUserOptions } from '../../api/hooks';
import type { FieldDef, RecordRef } from '../../api/types';
import { ReferenceInput } from '../../crm/ReferenceInput';
import { UserInput } from '../../crm/UserInput';
import { fullName } from '../../utils/validation';
import { isoToLocalInput } from '../../crm/fields';

interface Props {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  label?: string;
}

/** Remembered titles of picked records, so the picker can show a name for a saved id. */
const titles = new Map<string, string>();

/** A fixed value for a field, with an input that suits its type. Values are stored as the API expects them. */
export function ValueInput({ field, value, onChange, label = 'Value' }: Props) {
  const people = useUserOptions();
  const str = value === null || value === undefined ? '' : String(value);
  switch (field.type) {
    case 'boolean':
      return (
        <TextField select size="small" label={label} value={value === true ? 'true' : value === false ? 'false' : ''} onChange={(e) => onChange(e.target.value === 'true')}>
          <MenuItem value="true">Yes</MenuItem>
          <MenuItem value="false">No</MenuItem>
        </TextField>
      );
    case 'picklist':
      return (
        <TextField select size="small" label={label} value={str} onChange={(e) => onChange(e.target.value)}>
          {(field.options.values ?? []).map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
        </TextField>
      );
    case 'multipicklist': {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      return (
        <TextField select size="small" label={label} value={selected} onChange={(e) => onChange(e.target.value as unknown as string[])}
          slotProps={{ select: { multiple: true, renderValue: (v) => (v as string[]).join(', ') } }}>
          {(field.options.values ?? []).map((v) => (
            <MenuItem key={v} value={v}><Checkbox size="small" checked={selected.includes(v)} sx={{ p: 0, mr: 1 }} /><ListItemText primary={v} /></MenuItem>
          ))}
        </TextField>
      );
    }
    case 'integer':
    case 'decimal':
    case 'currency':
      return <TextField size="small" type="number" label={label} value={str} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />;
    case 'date':
    case 'time':
      return <TextField size="small" type={field.type} label={label} value={str} onChange={(e) => onChange(e.target.value || null)} slotProps={{ inputLabel: { shrink: true } }} />;
    case 'datetime':
      return (
        <TextField size="small" type="datetime-local" label={label} value={str ? isoToLocalInput(str) : ''} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
          slotProps={{ inputLabel: { shrink: true } }} />
      );
    case 'user': {
      const user = people.data?.find((u) => u.id === str);
      const ref: RecordRef | null = str ? { id: str, module: 'users', title: user ? fullName(user) : 'Selected user', email: user?.email } : null;
      return <UserInput label={label} value={ref} onChange={(r) => onChange(r?.id ?? null)} />;
    }
    case 'reference':
      return (
        <ReferenceInput
          label={label}
          targets={field.options.targetModules ?? []}
          value={str ? { id: str, module: field.options.targetModules?.[0] ?? '', title: titles.get(str) ?? 'Selected record' } : null}
          onChange={(r) => {
            if (r?.title) titles.set(r.id, r.title);
            onChange(r?.id ?? null);
          }}
        />
      );
    case 'textarea':
      return <TextField size="small" label={label} value={str} onChange={(e) => onChange(e.target.value)} multiline minRows={2} />;
    default:
      return <TextField size="small" label={label} value={str} onChange={(e) => onChange(e.target.value)} />;
  }
}
