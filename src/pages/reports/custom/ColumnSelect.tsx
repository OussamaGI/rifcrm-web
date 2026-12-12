import { Autocomplete, TextField } from '@mui/material';
import type { ColumnOption } from './helpers';

/** Select of column options grouped by module. */
export function ColumnSelect({ label, options, value, onChange, ariaLabel }: { label: string; options: ColumnOption[]; value: string; onChange: (o: ColumnOption) => void; ariaLabel?: string }) {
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
