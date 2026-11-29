import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, LinearProgress, MenuItem, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TableSortLabel, TextField, ToggleButton, ToggleButtonGroup,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import FileUploadOutlined from '@mui/icons-material/FileUploadOutlined';
import FilterAltOff from '@mui/icons-material/FilterAltOff';
import Search from '@mui/icons-material/Search';
import { errorMessage } from '../api/client';
import { downloadRecordsCsv, useBulkDelete, useBulkUpdate, useRecords, type RecordQuery } from '../api/records';
import type { BulkResult, ModuleDef, RecordRef } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNotify } from '../components/Notifier';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { fullName } from '../utils/validation';
import { FieldValue } from './FieldValue';
import { formatDate, isSortable, listColumns } from './fields';
import { ImportDialog } from './ImportDialog';
import { ModuleIcon } from './ModuleIcon';
import { RecordFormDialog } from './RecordFormDialog';
import { UserInput } from './UserInput';

const RESERVED = new Set(['page', 'limit', 'sort', 'search', 'scope']);
const baseKey = (key: string) => key.replace(/\[.*\]$/, '');

export function RecordListPage({ module }: { module: ModuleDef }) {
  const { can } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const perm = (action: string) => can(`${module.name}:${action}`);

  const page = Math.max(1, Number(params.get('page') ?? 1));
  const limit = Number(params.get('limit') ?? 20);
  const sort = params.get('sort') ?? '-createdAt';
  const scope = params.get('scope') ?? 'all';
  const [search, setSearch] = useState(params.get('search') ?? '');

  /** Updates URL params; any filter change returns to page 1. */
  const update = (changes: Record<string, string | null>, resetPage = true) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(changes)) (v === null || v === '' ? next.delete(k) : next.set(k, v));
      if (resetPage && !('page' in changes)) next.delete('page');
      return next;
    }, { replace: true });

  useEffect(() => setSearch(params.get('search') ?? ''), [module.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(() => (search.trim() !== (params.get('search') ?? '') ? update({ search: search.trim() || null }) : undefined), 300);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const fieldFilters = useMemo(() => {
    const out: Record<string, string> = {};
    params.forEach((v, k) => {
      if (!RESERVED.has(k) && (module.fields.some((f) => f.name === baseKey(k)) || ['ownerId', 'createdAt', 'updatedAt'].includes(baseKey(k)))) out[k] = v;
    });
    return out;
  }, [params, module]);

  const query: RecordQuery = { page, limit, sort, search: params.get('search') ?? undefined, scope: scope === 'all' ? undefined : scope, ...fieldFilters };
  const records = useRecords(module.name, query);
  const columns = listColumns(module);
  const quickFilters = module.fields.filter((f) => f.type === 'picklist' && f.showInList).slice(0, 3);
  const otherFilters = Object.entries(fieldFilters).filter(([k]) => !quickFilters.some((f) => f.name === k));
  const filterLabel = (location.state as { filterLabel?: string } | null)?.filterLabel;

  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set()), [module.name, params]);
  const rows = records.data?.data ?? [];
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selectable = perm('update') || perm('delete');

  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignee, setAssignee] = useState<RecordRef | null>(null);
  const bulkDelete = useBulkDelete(module.name);
  const bulkUpdate = useBulkUpdate(module.name);

  const report = (result: BulkResult, verb: string) => {
    const ok = result.succeeded.length;
    if (!result.failed.length) notify(`${ok} ${module.displayName.toLowerCase()} ${verb}`);
    else notify(`${ok} ${verb}, ${result.failed.length} failed: ${result.failed[0]!.message}`, 'warning');
    setSelected(new Set());
  };

  const titleSortField = module.titleFields[module.titleFields.length - 1];
  const header = (field: string | undefined, label: string, sortable = true) => {
    if (!field || !sortable) return label;
    const active = sort === field || sort === `-${field}`;
    return (
      <TableSortLabel active={active} direction={active && sort.startsWith('-') ? 'desc' : 'asc'} onClick={() => update({ sort: active && !sort.startsWith('-') ? `-${field}` : field })}>
        {label}
      </TableSortLabel>
    );
  };

  const hasFilters = Object.keys(fieldFilters).length > 0 || !!params.get('search') || scope !== 'all';

  return (
    <>
      <PageHeader
        title={module.displayName}
        subtitle={module.description ?? undefined}
        actions={
          <>
            {perm('create') && <Button startIcon={<FileUploadOutlined />} onClick={() => setImportOpen(true)}>Import</Button>}
            {perm('export') && (
              <Button startIcon={<FileDownloadOutlined />} onClick={() => downloadRecordsCsv(module.name, query).then(() => notify('Export downloaded'), (e) => notify(errorMessage(e), 'error'))}>
                Export
              </Button>
            )}
            {perm('create') && <Button variant="contained" startIcon={<Add />} onClick={() => setFormOpen(true)}>New {module.singularName.toLowerCase()}</Button>}
          </>
        }
      />

      <Card variant="outlined">
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2, alignItems: { md: 'center' } }}>
          <TextField
            size="small"
            placeholder={`Search ${module.displayName.toLowerCase()}…`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flexGrow: 1 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }, htmlInput: { 'aria-label': `Search ${module.displayName}` } }}
          />
          {quickFilters.map((f) => (
            <TextField key={f.name} select size="small" label={f.label} value={params.get(f.name) ?? ''} onChange={(e) => update({ [f.name]: e.target.value })} sx={{ minWidth: 150 }}>
              <MenuItem value="">All</MenuItem>
              {(f.options.values ?? []).map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
            </TextField>
          ))}
          <ToggleButtonGroup size="small" exclusive value={scope} onChange={(_, v) => v && update({ scope: v === 'all' ? null : v })} aria-label="Whose records">
            <ToggleButton value="all">All</ToggleButton>
            <ToggleButton value="mine">Mine</ToggleButton>
            <ToggleButton value="team">My team</ToggleButton>
          </ToggleButtonGroup>
        </Stack>

        {(otherFilters.length > 0 || hasFilters) && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ px: 2, pb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            {otherFilters.map(([k, v]) => {
              const f = module.fields.find((fd) => fd.name === baseKey(k));
              const label = filterLabel ?? `${f?.label ?? baseKey(k)}${k.includes('[') ? ` ${k.slice(k.indexOf('['))}` : ''}: ${f?.type === 'reference' ? 'selected record' : v}`;
              return <Chip key={k} label={label} onDelete={() => update({ [k]: null })} />;
            })}
            {hasFilters && (
              <Button size="small" startIcon={<FilterAltOff />} onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>
                Clear filters
              </Button>
            )}
          </Stack>
        )}

        {selected.size > 0 && (
          <Stack direction="row" spacing={1} sx={{ px: 2, py: 1, bgcolor: 'action.selected', alignItems: 'center' }}>
            <Typography sx={{ flexGrow: 1 }}>{selected.size} selected</Typography>
            {perm('update') && can('users:read') && <Button size="small" onClick={() => { setAssignee(null); setAssignOpen(true); }}>Assign owner</Button>}
            {perm('delete') && <Button size="small" color="error" startIcon={<DeleteOutlined />} onClick={() => setConfirmDelete(true)}>Delete</Button>}
          </Stack>
        )}

        {records.isFetching && <LinearProgress />}
        {records.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(records.error)}</Alert>}
        <TableContainer>
          <Table size="small" aria-label={module.displayName}>
            <TableHead>
              <TableRow>
                {selectable && (
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={allSelected}
                      indeterminate={selected.size > 0 && !allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
                      slotProps={{ input: { 'aria-label': 'Select all on this page' } }}
                    />
                  </TableCell>
                )}
                <TableCell>{header(titleSortField, 'Name')}</TableCell>
                {columns.map((f) => (
                  <TableCell key={f.name} sx={{ whiteSpace: 'nowrap' }}>{header(f.name, f.label, isSortable(f))}</TableCell>
                ))}
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Owner</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' }, whiteSpace: 'nowrap' }}>{header('updatedAt', 'Last modified')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover selected={selected.has(r.id)} onClick={() => navigate(`/${module.name}/${r.id}`)} sx={{ cursor: 'pointer' }}>
                  {selectable && (
                    <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                      <Checkbox checked={selected.has(r.id)} onChange={() => toggle(r.id)} slotProps={{ input: { 'aria-label': `Select ${r.title}` } }} />
                    </TableCell>
                  )}
                  <TableCell sx={{ fontWeight: 600 }}>{r.title}</TableCell>
                  {columns.map((f) => <TableCell key={f.name}><FieldValue field={f} record={r} dense /></TableCell>)}
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                    {r.owner && (
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <UserAvatar user={r.owner} size={24} />
                        <Typography variant="body2" noWrap>{fullName(r.owner)}</Typography>
                      </Stack>
                    )}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' }, whiteSpace: 'nowrap' }}>{formatDate(r.updatedAt)}</TableCell>
                </TableRow>
              ))}
              {records.isSuccess && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={columns.length + 4} align="center" sx={{ py: 6 }}>
                    <ModuleIcon name={module.icon} color="disabled" sx={{ fontSize: 40 }} />
                    <Typography color="text.secondary" sx={{ mt: 1 }}>
                      {hasFilters ? `No ${module.displayName.toLowerCase()} match your filters.` : `No ${module.displayName.toLowerCase()} yet.`}
                    </Typography>
                    {!hasFilters && perm('create') && (
                      <Button sx={{ mt: 1 }} startIcon={<Add />} onClick={() => setFormOpen(true)}>Create the first one</Button>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={records.data?.meta.total ?? 0}
          page={page - 1}
          rowsPerPage={limit}
          rowsPerPageOptions={[10, 20, 50, 100]}
          onPageChange={(_, p) => update({ page: p === 0 ? null : String(p + 1) }, false)}
          onRowsPerPageChange={(e) => update({ limit: e.target.value === '20' ? null : e.target.value })}
        />
      </Card>

      <RecordFormDialog module={module} open={formOpen} onClose={() => setFormOpen(false)} onSaved={(r) => navigate(`/${module.name}/${r.id}`)} />
      <ImportDialog module={module} open={importOpen} onClose={() => setImportOpen(false)} />

      <ConfirmDialog
        open={confirmDelete}
        destructive
        loading={bulkDelete.isPending}
        title={`Delete ${selected.size} ${selected.size === 1 ? module.singularName.toLowerCase() : module.displayName.toLowerCase()}?`}
        message="This cannot be undone. Linked tasks and activities are deleted too; other links are cleared."
        confirmLabel="Delete"
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          bulkDelete.mutateAsync([...selected]).then((r) => report(r, 'deleted'), (e) => notify(errorMessage(e), 'error')).finally(() => setConfirmDelete(false))
        }
      />

      <Dialog open={assignOpen} onClose={() => setAssignOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Assign {selected.size} record(s)</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}><UserInput label="New owner" value={assignee} onChange={setAssignee} /></Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAssignOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!assignee}
            loading={bulkUpdate.isPending}
            onClick={() =>
              bulkUpdate
                .mutateAsync({ ids: [...selected], values: { ownerId: assignee!.id } })
                .then((r) => report(r, 'reassigned'), (e) => notify(errorMessage(e), 'error'))
                .finally(() => setAssignOpen(false))
            }
          >
            Assign
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
