import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Checkbox, Chip, Dialog, Divider, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, LinearProgress, ListItemIcon, ListSubheader, Menu,
  MenuItem, Popover, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TableSortLabel, TextField, ToggleButton, ToggleButtonGroup,
  Tooltip, Typography,
} from '@mui/material';
import BookmarkAddOutlined from '@mui/icons-material/BookmarkAddOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import FilterList from '@mui/icons-material/FilterList';
import MoreVert from '@mui/icons-material/MoreVert';
import ViewListOutlined from '@mui/icons-material/ViewListOutlined';
import Add from '@mui/icons-material/Add';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import FileUploadOutlined from '@mui/icons-material/FileUploadOutlined';
import FilterAltOff from '@mui/icons-material/FilterAltOff';
import Search from '@mui/icons-material/Search';
import { errorMessage } from '../api/client';
import { downloadRecordsCsv, useBulkDelete, useBulkUpdate, useRecords, type RecordQuery } from '../api/records';
import { useBulkAssign } from '../api/assignment';
import type { BulkResult, CrmRecord, ListView, ModuleDef, RecordRef, ViewFilter } from '../api/types';
import { useDeleteView, useViews } from '../api/views';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNotify } from '../components/Notifier';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { fullName } from '../utils/validation';
import { FieldValue } from './FieldValue';
import { columnLabel, defaultColumns } from './columns';
import { formatDate, isSortable } from './fields';
import { FilterFields } from './FilterFields';
import { describeFilter, draftToFilter, emptyDraft, filterParamKey, filtersFromParams, filterToDraft, type FilterDraft } from './filters';
import { ImportDialog } from './ImportDialog';
import { ModuleIcon } from './ModuleIcon';
import { RecordFormDialog } from './RecordFormDialog';
import { DraftsDialog } from './DraftsDialog';
import { useDrafts } from '../api/wizards';
import type { WizardDraft } from '../api/types';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import { UserInput } from './UserInput';
import { ViewDialog } from './ViewDialog';

/** Value of the "New view…" entry in the View selector (opens the dialog instead of selecting). */
const NEW_VIEW = '__new__';

/** The last view used per module, so the list reopens on it (UX-18). */
const lastViewKey = (module: string) => `rifcrm:list-view:${module}`;
const lastView = {
  get: (module: string) => {
    try {
      return localStorage.getItem(lastViewKey(module)) || null;
    } catch {
      return null;
    }
  },
  set: (module: string, id: string | null) => {
    try {
      localStorage.setItem(lastViewKey(module), id ?? '');
    } catch {
      /* storage unavailable: nothing to remember */
    }
  },
};

/** Header and cell of the owner / timestamp columns. */
function SystemCell({ column, record }: { column: string; record: CrmRecord }) {
  if (column === 'owner') {
    return record.owner ? (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <UserAvatar user={record.owner} size={24} />
        <Typography variant="body2" noWrap>{fullName(record.owner)}</Typography>
      </Stack>
    ) : null;
  }
  return <>{formatDate(column === 'createdAt' ? record.createdAt : record.updatedAt)}</>;
}

export function RecordListPage({ module }: { module: ModuleDef }) {
  const { can } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const perm = (action: string) => can(`${module.name}:${action}`);

  const page = Math.max(1, Number(params.get('page') ?? 1));
  const limit = Number(params.get('limit') ?? 20);
  const scope = params.get('scope') ?? 'all';
  const viewId = params.get('view');
  const views = useViews(module.name);
  const activeView = views.data?.find((v) => v.id === viewId) ?? null;
  const sort = params.get('sort') ?? activeView?.sort ?? '-createdAt';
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

  // Reopen the last view used in this module, unless the URL already says what to show.
  useEffect(() => {
    const remembered = lastView.get(module.name);
    if (remembered && [...params.keys()].length === 0) update({ view: remembered }, false);
  }, [module.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // A view that was deleted or is no longer shared with the user: fall back to all records.
    if (viewId && views.isSuccess && !views.isFetching && !activeView) update({ view: null });
    else if (views.isSuccess) lastView.set(module.name, viewId);
  }, [viewId, views.isSuccess, activeView]); // eslint-disable-line react-hooks/exhaustive-deps

  const urlFilters = useMemo(() => filtersFromParams(module, params), [params, module]);
  const fieldFilters = useMemo(() => Object.fromEntries(urlFilters.map((f) => [filterParamKey(f), f.value])), [urlFilters]);

  const query: RecordQuery = {
    page,
    limit,
    sort: params.get('sort') ?? undefined,
    search: params.get('search') ?? undefined,
    scope: scope === 'all' ? undefined : scope,
    view: activeView?.id,
    ...fieldFilters,
  };
  const records = useRecords(module.name, query, !viewId || views.isSuccess);
  const fieldNames = new Set(module.fields.map((f) => f.name));
  const customColumns = !!activeView?.columns.length;
  const columns = (customColumns ? activeView!.columns : defaultColumns(module)).filter((c) => fieldNames.has(c) || c in { owner: 1, createdAt: 1, updatedAt: 1 });
  const quickFilters = module.fields.filter((f) => f.type === 'picklist' && f.showInList).slice(0, 3);
  /** A quick-filter dropdown shows its value only when it is exactly one of its options; anything else becomes a chip. */
  const quickValue = (name: string) => {
    const v = params.get(name) ?? '';
    return quickFilters.find((q) => q.name === name)?.options.values?.includes(v) ? v : '';
  };
  const chipFilters = urlFilters.filter((f) => !(f.op === 'eq' && quickFilters.some((q) => q.name === f.field) && quickValue(f.field)));
  const filterLabel = (location.state as { filterLabel?: string } | null)?.filterLabel;

  // "Add filter" popover; `editing` is the URL key of the filter being changed.
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [filterDraft, setFilterDraft] = useState<FilterDraft>(emptyDraft());
  const [editing, setEditing] = useState<string | null>(null);
  const openFilter = (anchor: HTMLElement, f?: ViewFilter) => {
    setFilterAnchor(anchor);
    setEditing(f ? filterParamKey(f) : null);
    setFilterDraft(f ? filterToDraft(module, f) : emptyDraft());
  };
  const draftFilter = draftToFilter(module, filterDraft);
  const applyFilter = () => {
    if (!draftFilter) return;
    update({ ...(editing ? { [editing]: null } : {}), [filterParamKey(draftFilter)]: draftFilter.value });
    setFilterAnchor(null);
  };

  // List views
  const [viewMenu, setViewMenu] = useState<HTMLElement | null>(null);
  const [viewDialog, setViewDialog] = useState<{ view: ListView | null } | null>(null);
  const [confirmDeleteView, setConfirmDeleteView] = useState(false);
  const deleteView = useDeleteView(module.name);
  const myViews = (views.data ?? []).filter((v) => v.isOwner);
  const sharedViews = (views.data ?? []).filter((v) => !v.isOwner);
  /** What "Save as new view" starts from: the columns, criteria and sort on screen. */
  const currentState = {
    columns,
    filters: [...(activeView?.filters ?? []), ...urlFilters, ...(scope === 'mine' ? [{ field: 'ownerId', op: 'eq' as const, value: 'me' }] : [])],
    sort: params.get('sort') ?? activeView?.sort ?? null,
  };
  const selectView = (id: string | null) =>
    setParams(() => {
      const next = new URLSearchParams();
      if (id) next.set('view', id);
      return next;
    }, { replace: true });

  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set()), [module.name, params]);
  const rows = records.data?.data ?? [];
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selectable = perm('update') || perm('delete');

  const [formOpen, setFormOpen] = useState(false);
  // Drafts (WIZ-11): ?drafts=1 opens the list (the expiry notification links there).
  const drafts = useDrafts(module.name, perm('create'));
  const draftsOpen = params.get('drafts') === '1';
  const setDraftsOpen = (on: boolean) => setParams((p) => { const n = new URLSearchParams(p); if (on) n.set('drafts', '1'); else n.delete('drafts'); return n; }, { replace: true });
  const [resuming, setResuming] = useState<WizardDraft | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignee, setAssignee] = useState<RecordRef | null>(null);
  const bulkDelete = useBulkDelete(module.name);
  const bulkUpdate = useBulkUpdate(module.name);
  const bulkAssign = useBulkAssign(module.name);
  const [confirmAssign, setConfirmAssign] = useState(false);
  const assignWithRules = () =>
    bulkAssign.mutateAsync([...selected]).then(
      (r) => {
        const parts = [`${r.assigned} assigned by “${r.rule}”`, ...(r.notMatched.length ? [`${r.notMatched.length} matched no entry and kept their owner`] : []), ...(r.failed.length ? [`${r.failed.length} failed: ${r.failed[0]!.message}`] : [])];
        notify(parts.join(', '), r.failed.length ? 'warning' : 'success');
        setSelected(new Set());
      },
      (e) => notify(errorMessage(e), 'error'),
    ).finally(() => setConfirmAssign(false));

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

  /** Without a view's own columns, owner and last modified give way on small screens (as before views existed). */
  const hideOnSmall = (c: string) => (customColumns ? undefined : c === 'owner' ? { xs: 'none', md: 'table-cell' } : c === 'updatedAt' ? { xs: 'none', lg: 'table-cell' } : undefined);

  const hasAdHocFilters = urlFilters.length > 0 || !!params.get('search') || scope !== 'all';
  const hasFilters = hasAdHocFilters || !!activeView?.filters.length;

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
            {perm('create') && !!drafts.data?.length && <Button startIcon={<EditNoteOutlined />} onClick={() => setDraftsOpen(true)}>Drafts ({drafts.data.length})</Button>}
            {perm('create') && <Button variant="contained" startIcon={<Add />} onClick={() => setFormOpen(true)}>New {module.singularName.toLowerCase()}</Button>}
          </>
        }
      />

      <Card variant="outlined">
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2, alignItems: { md: 'center' } }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: { md: 240 } }}>
            <TextField
              select
              size="small"
              label="View"
              value={activeView?.id ?? ''}
              onChange={(e) => (e.target.value === NEW_VIEW ? setViewDialog({ view: null }) : selectView(e.target.value || null))}
              sx={{ flex: 1, minWidth: 0 }}
              slotProps={{ select: { displayEmpty: true, renderValue: () => activeView?.name ?? `All ${module.displayName.toLowerCase()}` }, inputLabel: { shrink: true } }}
            >
              <MenuItem value="">All {module.displayName.toLowerCase()}</MenuItem>
              {myViews.length > 0 && <ListSubheader>My views</ListSubheader>}
              {myViews.map((v) => <MenuItem key={v.id} value={v.id}>{v.name}</MenuItem>)}
              {sharedViews.length > 0 && <ListSubheader>Shared with me</ListSubheader>}
              {sharedViews.map((v) => (
                <MenuItem key={v.id} value={v.id}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" noWrap>{v.name}</Typography>
                    <Typography variant="caption" color="text.secondary">by {fullName(v.owner)}</Typography>
                  </Box>
                </MenuItem>
              ))}
              <Divider />
              <MenuItem value={NEW_VIEW} sx={{ color: 'primary.main' }}>
                <ListItemIcon><Add fontSize="small" color="primary" /></ListItemIcon>New view…
              </MenuItem>
            </TextField>
            {activeView && (
              <Tooltip title="View options">
                <IconButton aria-label="View options" onClick={(e) => setViewMenu(e.currentTarget)}><MoreVert /></IconButton>
              </Tooltip>
            )}
          </Stack>
          <TextField
            size="small"
            placeholder={`Search ${module.displayName.toLowerCase()}…`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flexGrow: 1 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }, htmlInput: { 'aria-label': `Search ${module.displayName}` } }}
          />
          {quickFilters.map((f) => (
            <TextField key={f.name} select size="small" label={f.label} value={quickValue(f.name)} onChange={(e) => update({ [f.name]: e.target.value })} sx={{ minWidth: 150 }}>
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

        <Stack direction="row" spacing={1} useFlexGap sx={{ px: 2, pb: 2, flexWrap: 'wrap', alignItems: 'center' }} aria-label="Filters" role="group">
          <Button size="small" variant="outlined" startIcon={<FilterList />} onClick={(e) => openFilter(e.currentTarget)}>Add filter</Button>
          {activeView?.filters.map((f, i) => (
            <Tooltip key={`view-${i}`} title={`Criterion of the view “${activeView.name}”`}>
              <Chip size="small" variant="outlined" icon={<ViewListOutlined />} label={describeFilter(module, f)} />
            </Tooltip>
          ))}
          {chipFilters.map((f) => {
            const key = filterParamKey(f);
            const label = filterLabel && chipFilters.length === 1 ? filterLabel : describeFilter(module, f);
            return <Chip key={key} label={label} onClick={(e) => openFilter(e.currentTarget, f)} onDelete={() => update({ [key]: null })} aria-label={`Filter: ${label}. Press to edit`} />;
          })}
          {hasAdHocFilters && (
            <Button size="small" startIcon={<FilterAltOff />} onClick={() => { setSearch(''); selectView(activeView?.id ?? null); }}>
              Clear filters
            </Button>
          )}
        </Stack>

        <Popover
          open={!!filterAnchor}
          anchorEl={filterAnchor}
          onClose={() => setFilterAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          slotProps={{ paper: { sx: { p: 2, width: 'min(640px, calc(100vw - 32px))' }, role: 'dialog', 'aria-label': editing ? 'Edit filter' : 'Add filter' } }}
        >
          <Box component="form" onSubmit={(e) => { e.preventDefault(); applyFilter(); }}>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>{editing ? 'Edit filter' : 'Filter by field'}</Typography>
            <FilterFields module={module} draft={filterDraft} onChange={setFilterDraft} autoFocus />
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', mt: 2 }}>
              <Button onClick={() => setFilterAnchor(null)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={!draftFilter}>Apply</Button>
            </Stack>
          </Box>
        </Popover>

        <Menu anchorEl={viewMenu} open={!!viewMenu} onClose={() => setViewMenu(null)}>
          <MenuItem onClick={() => { setViewMenu(null); setViewDialog({ view: null }); }}>
            <ListItemIcon><BookmarkAddOutlined fontSize="small" /></ListItemIcon>Save as new view…
          </MenuItem>
          {activeView?.canEdit && (
            <MenuItem onClick={() => { setViewMenu(null); setViewDialog({ view: activeView }); }}>
              <ListItemIcon><EditOutlined fontSize="small" /></ListItemIcon>Edit view…
            </MenuItem>
          )}
          {activeView?.canDelete && (
            <MenuItem onClick={() => { setViewMenu(null); setConfirmDeleteView(true); }} sx={{ color: 'error.main' }}>
              <ListItemIcon><DeleteOutlined fontSize="small" color="error" /></ListItemIcon>Delete view
            </MenuItem>
          )}
        </Menu>

        {selected.size > 0 && (
          <Stack direction="row" spacing={1} sx={{ px: 2, py: 1, bgcolor: 'action.selected', alignItems: 'center' }}>
            <Typography sx={{ flexGrow: 1 }}>{selected.size} selected</Typography>
            {perm('update') && can('users:read') && <Button size="small" onClick={() => { setAssignee(null); setAssignOpen(true); }}>Assign owner</Button>}
            {perm('update') && module.assignmentRule && <Button size="small" onClick={() => setConfirmAssign(true)}>Assign with rules</Button>}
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
                {columns.map((c) => {
                  const f = module.fields.find((fd) => fd.name === c);
                  return (
                    <TableCell key={c} sx={{ whiteSpace: 'nowrap', display: hideOnSmall(c) }}>
                      {f ? header(f.name, f.label, isSortable(f)) : header(c === 'owner' ? undefined : c, columnLabel(module, c))}
                    </TableCell>
                  );
                })}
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
                  {columns.map((c) => {
                    const f = module.fields.find((fd) => fd.name === c);
                    return (
                      <TableCell key={c} sx={{ display: hideOnSmall(c), whiteSpace: f ? undefined : 'nowrap' }}>
                        {f ? <FieldValue field={f} record={r} dense /> : <SystemCell column={c} record={r} />}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
              {records.isSuccess && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={columns.length + 2} align="center" sx={{ py: 6 }}>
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
      {resuming && <RecordFormDialog module={module} open draft={resuming} onClose={() => setResuming(null)} onSaved={(r) => navigate(`/${module.name}/${r.id}`)} />}
      <DraftsDialog module={module} open={draftsOpen} onClose={() => setDraftsOpen(false)} onResume={(d) => { setDraftsOpen(false); setResuming(d); }} />
      <ImportDialog module={module} open={importOpen} onClose={() => setImportOpen(false)} />
      <ViewDialog
        module={module}
        open={!!viewDialog}
        view={viewDialog?.view}
        initial={currentState}
        onClose={() => setViewDialog(null)}
        onSaved={(v) => { if (!viewDialog?.view) selectView(v.id); }}
      />
      <ConfirmDialog
        open={confirmDeleteView}
        destructive
        loading={deleteView.isPending}
        title={`Delete the view “${activeView?.name ?? ''}”?`}
        message={activeView && !activeView.isOwner ? `It belongs to ${fullName(activeView.owner)} and is shared with others. Nobody will be able to use it any more.` : 'The records are not affected.'}
        confirmLabel="Delete view"
        onClose={() => setConfirmDeleteView(false)}
        onConfirm={() =>
          deleteView
            .mutateAsync(activeView!.id)
            .then(() => { notify('View deleted'); selectView(null); }, (e) => notify(errorMessage(e), 'error'))
            .finally(() => setConfirmDeleteView(false))
        }
      />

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

      <ConfirmDialog
        open={confirmAssign}
        loading={bulkAssign.isPending}
        title={`Assign ${selected.size} ${selected.size === 1 ? module.singularName.toLowerCase() : module.displayName.toLowerCase()} with the rules?`}
        message={`“${module.assignmentRule?.name}” gives each selected record, in turn, to the next person of the first entry that matches it. Records that match no entry keep their owner.`}
        confirmLabel="Assign with rules"
        onClose={() => setConfirmAssign(false)}
        onConfirm={assignWithRules}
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
