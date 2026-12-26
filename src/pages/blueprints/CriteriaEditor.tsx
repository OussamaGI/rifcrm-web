import { useEffect, useRef, useState } from 'react';
import { Box, Button, IconButton, Stack, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import type { ModuleDef, ViewFilter } from '../../api/types';
import { FilterFields } from '../../crm/FilterFields';
import { draftToFilter, emptyDraft, filterToDraft, type FilterDraft } from '../../crm/filters';

let seq = 0;
type Row = FilterDraft & { key: number };

/**
 * Criteria built with the filter editor of UX-19 (all must match). Incomplete
 * rows stay on screen but are left out of the criteria handed back.
 */
export function CriteriaEditor({ module, value, onChange, empty, exclude = [], label = 'Criterion', max = 20, fieldsOnly }: {
  module: ModuleDef;
  value: ViewFilter[];
  onChange: (v: ViewFilter[]) => void;
  /** Shown when there are no criteria. */
  empty: string;
  /** Fields that can't be used (the blueprint's own field). */
  exclude?: string[];
  label?: string;
  max?: number;
  /** Only the module's fields (see FilterFields). */
  fieldsOnly?: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() => value.map((f) => ({ ...filterToDraft(module, f), key: ++seq })));
  // Reload from outside only when the criteria change for another reason (another transition selected, reset).
  const last = useRef(JSON.stringify(value));
  useEffect(() => {
    const json = JSON.stringify(value);
    if (json !== last.current) {
      last.current = json;
      setRows(value.map((f) => ({ ...filterToDraft(module, f), key: ++seq })));
    }
  }, [value, module]);

  const shown = exclude.length ? { ...module, fields: module.fields.filter((f) => !exclude.includes(f.name)) } : module;
  const emit = (next: Row[]) => {
    setRows(next);
    const filters = next.map((r) => draftToFilter(module, r)).filter((f): f is ViewFilter => !!f);
    last.current = JSON.stringify(filters);
    onChange(filters);
  };

  return (
    <Stack spacing={1.5}>
      {rows.map((r, i) => (
        <Stack key={r.key} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <FilterFields module={shown} name={`${label} ${i + 1}`} allowMe={false} fieldsOnly={fieldsOnly} draft={r} onChange={(d) => emit(rows.map((x) => (x.key === r.key ? { ...d, key: r.key } : x)))} />
          </Box>
          <IconButton aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => emit(rows.filter((x) => x.key !== r.key))}><Close /></IconButton>
        </Stack>
      ))}
      {!rows.length && <Typography variant="body2" color="text.secondary">{empty}</Typography>}
      {rows.length < max && <Box><Button startIcon={<Add />} onClick={() => setRows([...rows, { ...emptyDraft(), key: ++seq }])}>Add {label.toLowerCase()}</Button></Box>}
    </Stack>
  );
}
