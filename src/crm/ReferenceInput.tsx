import { useEffect, useMemo, useState } from 'react';
import { Autocomplete, MenuItem, Stack, TextField } from '@mui/material';
import { searchRecords, useModules } from '../api/records';
import type { RecordRef } from '../api/types';

interface Props {
  label: string;
  targets: string[];
  value: RecordRef | null;
  onChange: (value: RecordRef | null) => void;
  error?: boolean;
  helperText?: string;
  required?: boolean;
  disabled?: boolean;
}

/**
 * Searchable picker for reference fields. Fields that can point at several
 * modules ("Related To") show a module selector next to the search box.
 */
export function ReferenceInput({ label, targets, value, onChange, error, helperText, required, disabled }: Props) {
  const modules = useModules();
  const available = useMemo(() => (modules.data ?? []).filter((m) => targets.includes(m.name)), [modules.data, targets]);
  const [target, setTarget] = useState(value?.module ?? targets[0] ?? '');
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<RecordRef[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (value?.module && targets.includes(value.module)) setTarget(value.module);
  }, [value?.module, targets]);

  useEffect(() => {
    if (!target || !available.some((m) => m.name === target)) return;
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const found = await searchRecords(target, input.trim());
        if (!cancelled) setOptions(found.map((r) => ({ id: r.id, module: r.module, title: r.title })));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [target, input, available]);

  const singular = available.find((m) => m.name === target)?.singularName.toLowerCase() ?? 'record';

  return (
    <Stack direction="row" spacing={1}>
      {targets.length > 1 && (
        <TextField
          select
          label="Type"
          value={target}
          disabled={disabled}
          onChange={(e) => { setTarget(e.target.value); onChange(null); }}
          sx={{ minWidth: 140 }}
        >
          {available.map((m) => <MenuItem key={m.name} value={m.name}>{m.singularName}</MenuItem>)}
        </TextField>
      )}
      <Autocomplete
        fullWidth
        disabled={disabled}
        options={options}
        loading={loading}
        value={value}
        onChange={(_, v) => onChange(v)}
        onInputChange={(_, v, reason) => reason === 'input' && setInput(v)}
        filterOptions={(x) => x}
        getOptionLabel={(o) => o.title ?? 'Restricted record'}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        noOptionsText={input ? `No ${singular} matches "${input}"` : `Type to search ${singular}s`}
        renderInput={(params) => <TextField {...params} label={label} required={required} error={error} helperText={helperText} />}
      />
    </Stack>
  );
}
