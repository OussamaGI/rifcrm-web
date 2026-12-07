import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormHelperText, FormLabel, IconButton, MenuItem, Paper, Radio,
  RadioGroup, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Close from '@mui/icons-material/Close';
import { errorDetails, errorMessage } from '../api/client';
import { useRoles } from '../api/hooks';
import type { ListView, ModuleDef, ViewFilter, ViewVisibility } from '../api/types';
import { useSaveView, type ViewPayload } from '../api/views';
import { useAuth } from '../auth/AuthContext';
import { useFullScreenDialog } from '../components/useFullScreenDialog';
import { useNotify } from '../components/Notifier';
import { columnLabel, columnOptions } from './columns';
import { FilterFields } from './FilterFields';
import { draftToFilter, emptyDraft, filterToDraft, type FilterDraft } from './filters';
import { isSortable } from './fields';

interface Props {
  module: ModuleDef;
  open: boolean;
  /** Edit this view; omit to create one. */
  view?: ListView | null;
  /** Starting point for a new view (the list's current columns, filters and sort). */
  initial?: { columns: string[]; filters: ViewFilter[]; sort: string | null };
  onClose: () => void;
  onSaved: (view: ListView) => void;
}

interface Draft {
  name: string;
  description: string;
  columns: string[];
  criteria: (FilterDraft & { key: number })[];
  sortField: string;
  sortDir: 'asc' | 'desc';
  visibility: ViewVisibility;
  roleIds: string[];
}

let rowSeq = 0;

function toDraft(module: ModuleDef, view: ListView | null | undefined, initial: Props['initial']): Draft {
  const source = view ?? { name: '', description: null, columns: initial?.columns ?? [], filters: initial?.filters ?? [], sort: initial?.sort ?? null, visibility: 'private' as const, roleIds: [] };
  const firstSort = source.sort?.split(',')[0] ?? '';
  return {
    name: source.name,
    description: source.description ?? '',
    columns: source.columns,
    criteria: source.filters.map((f) => ({ ...filterToDraft(module, f), key: ++rowSeq })),
    sortField: firstSort.replace(/^-/, ''),
    sortDir: firstSort.startsWith('-') ? 'desc' : 'asc',
    visibility: source.visibility,
    roleIds: source.roleIds,
  };
}

/** Create or edit a list view: name, columns, criteria, sort and who can use it (UX-18). */
export function ViewDialog({ module, open, view, initial, onClose, onSaved }: Props) {
  const { can } = useAuth();
  const notify = useNotify();
  const fullScreen = useFullScreenDialog();
  const save = useSaveView(module.name);
  const canShare = can('list_views:create');
  const roles = useRoles(open && canShare && can('roles:read'));
  const [draft, setDraft] = useState<Draft>(() => toDraft(module, view, initial));
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(toDraft(module, view, initial));
    setError(null);
    setShowErrors(false);
  }, [open, view?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const options = useMemo(() => columnOptions(module), [module]);
  const available = options.filter((c) => !draft.columns.includes(c));
  const sortable = [...module.fields.filter(isSortable).map((f) => ({ name: f.name, label: f.label })), { name: 'createdAt', label: 'Created' }, { name: 'updatedAt', label: 'Last modified' }];

  const moveColumn = (i: number, dir: -1 | 1) => {
    const next = [...draft.columns];
    [next[i], next[i + dir]] = [next[i + dir]!, next[i]!];
    set({ columns: next });
  };

  const filters = draft.criteria.map((c) => draftToFilter(module, c));
  const incomplete = filters.some((f) => !f);
  const nameMissing = !draft.name.trim();
  const rolesMissing = draft.visibility === 'roles' && !draft.roleIds.length;
  // Sharing settings stay as they are when someone without the permission edits a shared view.
  const sharingLocked = !canShare && (view?.visibility ?? 'private') !== 'private';

  const onSave = async () => {
    setShowErrors(true);
    if (nameMissing || incomplete || rolesMissing) return;
    const payload: ViewPayload = {
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      columns: draft.columns,
      filters: filters as ViewFilter[],
      sort: draft.sortField ? `${draft.sortDir === 'desc' ? '-' : ''}${draft.sortField}` : null,
      ...(sharingLocked ? {} : { visibility: draft.visibility, roleIds: draft.visibility === 'roles' ? draft.roleIds : [] }),
    };
    try {
      const saved = await save.mutateAsync({ id: view?.id, payload });
      notify(view ? 'View saved' : `View “${saved.name}” created`);
      onSaved(saved);
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      setError(details.length ? details.map((d) => d.message).join('. ') : errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen}>
      <DialogTitle>{view ? `Edit view “${view.name}”` : 'New list view'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={3}>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="View name" required value={draft.name} onChange={(e) => set({ name: e.target.value })} error={showErrors && nameMissing}
              helperText={showErrors && nameMissing ? 'Name the view' : undefined} slotProps={{ htmlInput: { maxLength: 60 } }} sx={{ flex: 1 }} />
            <TextField label="Description" value={draft.description} onChange={(e) => set({ description: e.target.value })} slotProps={{ htmlInput: { maxLength: 300 } }} sx={{ flex: 2 }} />
          </Stack>

          <Box component="section" aria-labelledby="view-columns">
            <Typography id="view-columns" variant="subtitle2" sx={{ mb: 0.5 }}>Columns</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              The record name always comes first. With no columns chosen, the view uses the module's default columns.
            </Typography>
            <Stack spacing={1} sx={{ mb: 1.5 }}>
              {draft.columns.map((c, i) => (
                <Paper key={c} variant="outlined" sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 1.5, pr: 0.5, py: 0.25 }}>
                  <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>{columnLabel(module, c)}</Typography>
                  <IconButton size="small" aria-label={`Move ${columnLabel(module, c)} up`} disabled={i === 0} onClick={() => moveColumn(i, -1)}><ArrowUpward fontSize="inherit" /></IconButton>
                  <IconButton size="small" aria-label={`Move ${columnLabel(module, c)} down`} disabled={i === draft.columns.length - 1} onClick={() => moveColumn(i, 1)}><ArrowDownward fontSize="inherit" /></IconButton>
                  <IconButton size="small" aria-label={`Remove column ${columnLabel(module, c)}`} onClick={() => set({ columns: draft.columns.filter((x) => x !== c) })}><Close fontSize="inherit" /></IconButton>
                </Paper>
              ))}
            </Stack>
            <Autocomplete
              size="small"
              options={available}
              value={null}
              blurOnSelect
              onChange={(_, v) => v && set({ columns: [...draft.columns, v] })}
              getOptionLabel={(c) => columnLabel(module, c)}
              renderInput={(params) => <TextField {...params} label="Add a column" />}
              sx={{ maxWidth: 360 }}
            />
          </Box>

          <Box component="section" aria-labelledby="view-criteria">
            <Typography id="view-criteria" variant="subtitle2" sx={{ mb: 0.5 }}>Criteria</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Records must match every criterion. Views never show records you could not see otherwise.
            </Typography>
            <Stack spacing={2}>
              {draft.criteria.map((c, i) => (
                <Stack key={c.key} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <FilterFields module={module} name={`Criterion ${i + 1}`} draft={c} onChange={(d) => set({ criteria: draft.criteria.map((x) => (x.key === c.key ? { ...d, key: c.key } : x)) })} />
                    {showErrors && !filters[i] && <FormHelperText error>Complete or remove this criterion</FormHelperText>}
                  </Box>
                  <Tooltip title="Remove criterion">
                    <IconButton aria-label={`Remove criterion ${i + 1}`} onClick={() => set({ criteria: draft.criteria.filter((x) => x.key !== c.key) })}><Close /></IconButton>
                  </Tooltip>
                </Stack>
              ))}
              <Box><Button startIcon={<Add />} onClick={() => set({ criteria: [...draft.criteria, { ...emptyDraft(), key: ++rowSeq }] })}>Add criterion</Button></Box>
            </Stack>
          </Box>

          <Box component="section" aria-labelledby="view-sort">
            <Typography id="view-sort" variant="subtitle2" sx={{ mb: 1.5 }}>Sort</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select size="small" label="Sort by" value={draft.sortField} onChange={(e) => set({ sortField: e.target.value })} sx={{ minWidth: 220 }}>
                <MenuItem value="">Default (newest first)</MenuItem>
                {sortable.map((s) => <MenuItem key={s.name} value={s.name}>{s.label}</MenuItem>)}
              </TextField>
              <TextField select size="small" label="Direction" value={draft.sortDir} disabled={!draft.sortField} onChange={(e) => set({ sortDir: e.target.value as 'asc' | 'desc' })} sx={{ minWidth: 160 }}>
                <MenuItem value="asc">Ascending</MenuItem>
                <MenuItem value="desc">Descending</MenuItem>
              </TextField>
            </Stack>
          </Box>

          <FormControl component="fieldset" disabled={sharingLocked}>
            <FormLabel component="legend" sx={{ typography: 'subtitle2', color: 'text.primary', mb: 0.5 }}>Who can use this view</FormLabel>
            <RadioGroup value={draft.visibility} onChange={(e) => set({ visibility: e.target.value as ViewVisibility })}>
              <FormControlLabel value="private" control={<Radio />} label="Only me" />
              <FormControlLabel value="org" control={<Radio />} label="Everyone in the organization" disabled={!canShare} />
              <FormControlLabel value="roles" control={<Radio />} label="Specific roles" disabled={!canShare || !can('roles:read')} />
            </RadioGroup>
            {!canShare && <FormHelperText>Sharing views with others needs the “Shared list views: create” permission.</FormHelperText>}
            {draft.visibility === 'roles' && (
              <Autocomplete
                multiple
                size="small"
                options={(roles.data ?? []).map((r) => r.id)}
                value={draft.roleIds}
                onChange={(_, v) => set({ roleIds: v })}
                getOptionLabel={(id) => roles.data?.find((r) => r.id === id)?.displayName ?? 'Role'}
                loading={roles.isLoading}
                renderInput={(params) => (
                  <TextField {...params} label="Roles" error={showErrors && rolesMissing} helperText={showErrors && rolesMissing ? 'Choose at least one role' : undefined} />
                )}
                sx={{ mt: 1, maxWidth: 480 }}
              />
            )}
          </FormControl>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={onSave} loading={save.isPending}>{view ? 'Save view' : 'Create view'}</Button>
      </DialogActions>
    </Dialog>
  );
}
