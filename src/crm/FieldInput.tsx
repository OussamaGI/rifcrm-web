import { Controller, type Control } from 'react-hook-form';
import { Checkbox, FormControl, FormControlLabel, FormHelperText, InputAdornment, ListItemText, MenuItem, TextField } from '@mui/material';
import type { FieldDef, RecordRef } from '../api/types';
import type { FormValue } from './fields';
import { ReferenceInput } from './ReferenceInput';
import { UserInput } from './UserInput';

type Values = Record<string, FormValue>;

const INPUT_TYPE: Partial<Record<FieldDef['type'], string>> = {
  email: 'email',
  phone: 'tel',
  url: 'url',
  date: 'date',
  time: 'time',
  datetime: 'datetime-local',
};

/** Form control for one field, chosen by field type. */
export function FieldInput({ field, control, currency }: { field: FieldDef; control: Control<Values>; currency?: string }) {
  return (
    <Controller
      name={field.name}
      control={control}
      render={({ field: input, fieldState }) => {
        const common = {
          label: field.label,
          required: field.required,
          error: !!fieldState.error,
          helperText: fieldState.error?.message ?? field.helpText ?? undefined,
        };
        switch (field.type) {
          case 'boolean':
            return (
              <FormControl error={common.error}>
                <FormControlLabel control={<Checkbox checked={input.value === true} onChange={(e) => input.onChange(e.target.checked)} />} label={field.label} />
                {common.helperText && <FormHelperText>{common.helperText}</FormHelperText>}
              </FormControl>
            );
          case 'reference':
            return <ReferenceInput {...common} targets={field.options.targetModules ?? []} value={(input.value as RecordRef | null) ?? null} onChange={input.onChange} />;
          case 'user':
            return <UserInput {...common} value={(input.value as RecordRef | null) ?? null} onChange={input.onChange} />;
          case 'picklist':
            return (
              <TextField {...common} select fullWidth value={input.value ?? ''} onChange={input.onChange} onBlur={input.onBlur} inputRef={input.ref}>
                {!field.required && <MenuItem value=""><em>None</em></MenuItem>}
                {(field.options.values ?? []).map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
              </TextField>
            );
          case 'multipicklist': {
            const selected = Array.isArray(input.value) ? input.value : [];
            return (
              <TextField
                {...common}
                select
                fullWidth
                value={selected}
                onChange={(e) => input.onChange(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                slotProps={{ select: { multiple: true, renderValue: (v) => (v as string[]).join(', ') } }}
              >
                {(field.options.values ?? []).map((v) => (
                  <MenuItem key={v} value={v}>
                    <Checkbox size="small" checked={selected.includes(v)} />
                    <ListItemText primary={v} />
                  </MenuItem>
                ))}
              </TextField>
            );
          }
          default: {
            const numeric = ['integer', 'decimal', 'currency'].includes(field.type);
            const dateLike = ['date', 'time', 'datetime'].includes(field.type);
            return (
              <TextField
                {...common}
                fullWidth
                type={numeric ? 'text' : (INPUT_TYPE[field.type] ?? 'text')}
                multiline={field.type === 'textarea'}
                minRows={field.type === 'textarea' ? 3 : undefined}
                value={(input.value as string) ?? ''}
                onChange={input.onChange}
                onBlur={input.onBlur}
                inputRef={input.ref}
                slotProps={{
                  inputLabel: dateLike ? { shrink: true } : undefined,
                  htmlInput: numeric
                    ? { inputMode: field.type === 'integer' ? 'numeric' : 'decimal' }
                    : field.type === 'date'
                      ? { min: field.options.minDate, max: field.options.maxDate }
                      : field.type === 'datetime'
                        ? { min: field.options.minDate && `${field.options.minDate}T00:00`, max: field.options.maxDate && `${field.options.maxDate}T23:59` }
                        : undefined,
                  input: field.type === 'currency' && currency ? { startAdornment: <InputAdornment position="start">{currency}</InputAdornment> } : undefined,
                }}
              />
            );
          }
        }
      }}
    />
  );
}
