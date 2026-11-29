import { Autocomplete, TextField } from '@mui/material';
import { useUserOptions } from '../api/hooks';
import type { RecordRef } from '../api/types';
import { fullName } from '../utils/validation';

interface Props {
  label: string;
  value: RecordRef | null;
  onChange: (value: RecordRef | null) => void;
  error?: boolean;
  helperText?: string;
  required?: boolean;
  disabled?: boolean;
  disableClearable?: boolean;
}

/** Picker for active users (record owner and "user" fields). */
export function UserInput({ label, value, onChange, error, helperText, required, disabled, disableClearable }: Props) {
  const people = useUserOptions();
  const options: RecordRef[] = (people.data ?? [])
    .filter((u) => u.status === 'ACTIVE')
    .map((u) => ({ id: u.id, module: 'users', title: fullName(u), email: u.email }));
  const current = value ? (options.find((o) => o.id === value.id) ?? value) : null;
  return (
    <Autocomplete
      options={options}
      loading={people.isLoading}
      value={current}
      disabled={disabled}
      disableClearable={disableClearable}
      onChange={(_, v) => onChange(v)}
      getOptionLabel={(o) => (o.email ? `${o.title} (${o.email})` : (o.title ?? ''))}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      renderInput={(params) => <TextField {...params} label={label} required={required} error={error} helperText={helperText} />}
    />
  );
}
