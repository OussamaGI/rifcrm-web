import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardContent, IconButton, LinearProgress, Link, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowForward from '@mui/icons-material/ArrowForward';
import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import Close from '@mui/icons-material/Close';
import ContentCopy from '@mui/icons-material/ContentCopy';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Edit from '@mui/icons-material/Edit';
import Refresh from '@mui/icons-material/Refresh';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import TableChartOutlined from '@mui/icons-material/TableChartOutlined';
import { errorMessage } from '../../api/client';
import { useDashboard, useDeleteDashboard, useDuplicateDashboard, useSaveDashboard, useWidgetData, type DashboardPayload } from '../../api/dashboards';
import type { ApiErrorBody, Dashboard, ReportCell, Widget, WidgetWidth } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { formatDateTime } from '../../crm/fields';
import { labelOf } from './charts/shared';
import { DashboardDialog } from './DashboardDialog';
import { DashboardSwitcher } from './DashboardSwitcher';
import { TYPE_META, WIDTH_COLUMNS, WIDTH_LABELS } from './widgetMeta';
import { WidgetEditorDialog } from './WidgetEditorDialog';
import { WidgetView, isTabular } from './WidgetView';

const NEW_WIDGET: Omit<Widget, 'id'> = { title: '', type: 'bar', width: 'half', query: { module: '', relations: [], filters: [] }, dimensions: [], measures: [{ fn: 'count' }], options: {} };

interface CardProps {
  dashboard: Dashboard;
  widget: Widget;
  index: number;
  count: number;
  editing: boolean;
  onMove: (by: number) => void;
  onWidth: (w: WidgetWidth) => void;
  onEdit: () => void;
  onRemove: () => void;
}

function WidgetCard({ dashboard, widget, index, count, editing, onMove, onWidth, onEdit, onRemove }: CardProps) {
  const data = useWidgetData(dashboard.id, widget);
  const navigate = useNavigate();
  const [asTable, setAsTable] = useState(false);
  const error = data.error as { response?: { status?: number; data?: ApiErrorBody } } | null;

  const drill = (keys: ReportCell[]) => {
    const dims = data.data?.dimensions ?? [];
    const raw = keys.map((k) => (k && typeof k === 'object' && !Array.isArray(k) ? k.id : k));
    const label = keys.map((k, i) => (dims[i] ? `${dims[i]!.label}: ${labelOf(dims[i]!, k)}` : '')).filter(Boolean).join(' · ');
    navigate(`/dashboards/${dashboard.id}/widgets/${widget.id}/records?${new URLSearchParams({ keys: JSON.stringify(raw), label })}`);
  };

  return (
    <Card variant="outlined" component="section" aria-label={widget.title} sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', px: 2, pt: 1.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h2" sx={{ fontWeight: 600 }} noWrap title={widget.title}>{widget.title}</Typography>
          {data.data?.reportName && (
            <Typography variant="caption" color="text.secondary">From <Link component={RouterLink} to={`/reports/${data.data.reportId}`}>{data.data.reportName}</Link></Typography>
          )}
        </Box>
        {!editing && !isTabular(widget.type) && data.data && (
          <Tooltip title={asTable ? 'Show the chart' : 'Show as a table'}>
            <IconButton size="small" aria-label={asTable ? `Show ${widget.title} as a chart` : `Show ${widget.title} as a table`} aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
              {asTable ? <BarChartOutlined fontSize="small" /> : <TableChartOutlined fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
        {editing && (
          <Stack direction="row" sx={{ flexShrink: 0 }}>
            <IconButton size="small" aria-label={`Move ${widget.title} earlier`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowBack fontSize="small" /></IconButton>
            <IconButton size="small" aria-label={`Move ${widget.title} later`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowForward fontSize="small" /></IconButton>
            <IconButton size="small" aria-label={`Edit ${widget.title}`} onClick={onEdit}><Edit fontSize="small" /></IconButton>
            <IconButton size="small" aria-label={`Remove ${widget.title}`} onClick={onRemove}><Close fontSize="small" /></IconButton>
          </Stack>
        )}
      </Stack>
      {editing && (
        <Box sx={{ px: 2, pt: 1 }}>
          <TextField select size="small" label="Width" value={widget.width} onChange={(e) => onWidth(e.target.value as WidgetWidth)} sx={{ width: 140 }}>
            {Object.entries(WIDTH_LABELS).map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
          </TextField>
          <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>{TYPE_META[widget.type].label}</Typography>
        </Box>
      )}
      <CardContent sx={{ flex: 1, pt: 1 }}>
        {data.isLoading && <Skeleton variant="rounded" height={180} />}
        {error && (
          <Alert severity={error.response?.status === 403 ? 'info' : 'warning'}>
            {error.response?.data?.error.message ?? errorMessage(data.error)}
          </Alert>
        )}
        {data.data && !error && (
          <>
            {data.data.truncated && <Alert severity="warning" sx={{ mb: 1 }}>Too many groups to show them all.</Alert>}
            <WidgetView widget={widget} data={data.data} asTable={asTable} onSelect={editing ? undefined : drill} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** /dashboards/:id — a custom dashboard; `?edit=1` arranges its widgets. */
export function DashboardPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const notify = useNotify();
  const { can } = useAuth();
  const qc = useQueryClient();
  const dashboard = useDashboard(id);
  const save = useSaveDashboard();
  const duplicate = useDuplicateDashboard();
  const remove = useDeleteDashboard();
  const [editor, setEditor] = useState<(Omit<Widget, 'id'> & { id?: string }) | null>(null);
  const [settings, setSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState(() => new Date().toISOString());

  if (dashboard.isError) return <Alert severity="error">{errorMessage(dashboard.error)}</Alert>;
  if (!dashboard.data) return <LinearProgress />;
  const d = dashboard.data;
  const widgets = d.widgets ?? [];
  const editing = d.canEdit && params.get('edit') === '1';

  const update = async (payload: DashboardPayload, message?: string) => {
    const next = await save.mutateAsync({ id: d.id, payload });
    qc.setQueryData(['dashboards', 'one', d.id], next);
    if (message) notify(message);
    return next;
  };
  const setWidgets = (next: Widget[], message?: string) => update({ widgets: next }, message).catch((e) => notify(errorMessage(e), 'error'));
  const move = (i: number, by: number) => {
    const next = [...widgets];
    const [w] = next.splice(i, 1);
    next.splice(i + by, 0, w!);
    void setWidgets(next);
  };

  return (
    <>
      <DashboardSwitcher current={d.id} />
      <PageHeader
        title={d.name}
        subtitle={d.description ?? undefined}
        actions={
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {d.canEdit && editing && <Button variant="contained" startIcon={<Add />} onClick={() => setEditor(NEW_WIDGET)} disabled={widgets.length >= 20}>Add widget</Button>}
            {d.canEdit && (
              <Button variant={editing ? 'outlined' : 'contained'} startIcon={editing ? undefined : <Edit />} onClick={() => setParams(editing ? {} : { edit: '1' }, { replace: true })}>
                {editing ? 'Done' : 'Edit dashboard'}
              </Button>
            )}
            {d.canEdit && editing && <Button startIcon={<SettingsOutlined />} onClick={() => setSettings(true)}>Settings</Button>}
            {!editing && can('dashboards:create') && (
              <Button startIcon={<ContentCopy />} loading={duplicate.isPending}
                onClick={() => duplicate.mutate(d.id, { onSuccess: (copy) => { notify('Dashboard duplicated'); navigate(`/dashboards/${copy.id}`); }, onError: (e) => notify(errorMessage(e), 'error') })}>
                Duplicate
              </Button>
            )}
            {d.canDelete && <Button color="error" startIcon={<DeleteOutlined />} onClick={() => setConfirmDelete(true)}>Delete</Button>}
          </Stack>
        }
      />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
        <Typography variant="body2" color="text.secondary">Figures as of {formatDateTime(refreshedAt)} · only the records you can see</Typography>
        <Button size="small" startIcon={<Refresh />} onClick={() => { void qc.invalidateQueries({ queryKey: ['dashboards', 'data', d.id] }); setRefreshedAt(new Date().toISOString()); }}>Refresh</Button>
      </Stack>
      {save.isPending && <LinearProgress sx={{ mb: 1 }} />}

      {widgets.length === 0 ? (
        <Card variant="outlined">
          <CardContent sx={{ textAlign: 'center', py: 6 }}>
            <Typography sx={{ mb: 2 }} color="text.secondary">This dashboard has no widgets yet.</Typography>
            {d.canEdit && <Button variant="contained" startIcon={<Add />} onClick={() => { setParams({ edit: '1' }, { replace: true }); setEditor(NEW_WIDGET); }}>Add a widget</Button>}
          </CardContent>
        </Card>
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(6, minmax(0, 1fr))' } }}>
          {widgets.map((w, i) => (
            <Box key={w.id} sx={{ gridColumn: { xs: 'auto', sm: w.width === 'full' ? 'span 2' : 'span 1', md: `span ${WIDTH_COLUMNS[w.width]}` }, minWidth: 0 }}>
              <WidgetCard
                dashboard={d}
                widget={w}
                index={i}
                count={widgets.length}
                editing={editing}
                onMove={(by) => move(i, by)}
                onWidth={(width) => void setWidgets(widgets.map((x) => (x.id === w.id ? { ...x, width } : x)))}
                onEdit={() => setEditor(w)}
                onRemove={() => void setWidgets(widgets.filter((x) => x.id !== w.id), 'Widget removed')}
              />
            </Box>
          ))}
        </Box>
      )}

      {editor && (
        <WidgetEditorDialog
          open
          initial={editor}
          onClose={() => setEditor(null)}
          onSave={async (w) => {
            const next = w.id ? widgets.map((x) => (x.id === w.id ? (w as Widget) : x)) : [...widgets, w as Widget];
            await update({ widgets: next }, w.id ? 'Widget saved' : 'Widget added');
            setEditor(null);
          }}
        />
      )}
      <DashboardDialog open={settings} dashboard={d} onClose={() => setSettings(false)} onSubmit={async (payload) => { await update(payload, 'Dashboard saved'); setSettings(false); }} />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this dashboard?"
        message={`“${d.name}” will be deleted for everyone it is shared with. The reports it uses are kept.`}
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate(d.id, { onSuccess: () => { notify('Dashboard deleted'); navigate('/'); }, onError: (e) => { notify(errorMessage(e), 'error'); setConfirmDelete(false); } })}
      />
    </>
  );
}
