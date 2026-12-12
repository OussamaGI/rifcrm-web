import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, ListItemText, MenuItem, Stack, TextField } from '@mui/material';
import { errorMessage } from '../../../api/client';
import { useDashboard, useDashboards, useSaveDashboard } from '../../../api/dashboards';
import type { CustomReport, WidgetType } from '../../../api/types';
import { WIDGET_TYPES } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { useNotify } from '../../../components/Notifier';
import { TYPE_META, widgetFromReport } from '../../dashboards/widgetMeta';

const NEW = '__new__';

/** "Add to dashboard" on a report: picks a dashboard (or a new one) and a widget type (RPT-13). */
export function AddToDashboardDialog({ report, open, onClose }: { report: CustomReport; open: boolean; onClose: () => void }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const dashboards = useDashboards(open);
  const editable = (dashboards.data ?? []).filter((d) => d.canEdit);
  const [target, setTarget] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<WidgetType>(report.grouped ? 'bar' : 'table');
  const [error, setError] = useState<string | null>(null);
  const chosen = useDashboard(target && target !== NEW ? target : undefined);
  const save = useSaveDashboard();

  useEffect(() => {
    if (open) {
      setTarget('');
      setName('');
      setError(null);
      setType(report.grouped ? 'bar' : 'table');
    }
  }, [open, report.grouped]);
  useEffect(() => {
    if (open && !target && dashboards.data) setTarget(editable[0]?.id ?? (can('dashboards:create') ? NEW : ''));
  }, [open, target, dashboards.data, editable, can]);

  // Without a grouping, the chart types need one: they start from the report's modules and are finished in the widget editor.
  const needsGrouping = !report.grouped && TYPE_META[type].dims[0] > 0;
  const submit = async () => {
    setError(null);
    const widget = widgetFromReport(report, type);
    try {
      if (target === NEW) {
        if (!name.trim()) return setError('Give the new dashboard a name.');
        if (needsGrouping) return setError('This report is not grouped: choose Summary or Table, or add the widget from the dashboard to pick its grouping.');
        const created = await save.mutateAsync({ payload: { name: name.trim(), widgets: [widget] } });
        notify('Added to a new dashboard');
        navigate(`/dashboards/${created.id}`);
      } else {
        if (needsGrouping) return setError('This report is not grouped: choose Summary or Table, or add the widget from the dashboard to pick its grouping.');
        const current = chosen.data?.widgets ?? [];
        await save.mutateAsync({ id: target, payload: { widgets: [...current, widget] } });
        notify('Added to the dashboard');
        navigate(`/dashboards/${target}`);
      }
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Add to dashboard</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField select label="Dashboard" value={target} onChange={(e) => setTarget(e.target.value)}>
            {editable.map((d) => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
            {can('dashboards:create') && <MenuItem value={NEW}>New dashboard…</MenuItem>}
          </TextField>
          {target === NEW && <TextField label="New dashboard name" value={name} onChange={(e) => setName(e.target.value)} />}
          <TextField select label="Show as" value={type} onChange={(e) => setType(e.target.value as WidgetType)}
            helperText={report.grouped ? 'Uses the report’s grouping and first summary. You can change them on the dashboard.' : 'This report is not grouped: Summary and Table work as they are.'}>
            {WIDGET_TYPES.map((t) => <MenuItem key={t} value={t} disabled={!report.grouped && TYPE_META[t].dims[0] > 0}><ListItemText primary={TYPE_META[t].label} secondary={TYPE_META[t].description} /></MenuItem>)}
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} loading={save.isPending} disabled={!target || (target !== NEW && !chosen.data)}>Add</Button>
      </DialogActions>
    </Dialog>
  );
}
