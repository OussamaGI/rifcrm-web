import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, ListItemText, MenuItem, Stack, TextField } from '@mui/material';
import Add from '@mui/icons-material/Add';
import { useDashboards, useSaveDashboard } from '../../api/dashboards';
import { useAuth } from '../../auth/AuthContext';
import { useNotify } from '../../components/Notifier';
import { DashboardDialog } from './DashboardDialog';

export const HOME = 'home';
const SHARING = { private: 'Only me', org: 'Everyone', roles: 'Specific roles' } as const;

/**
 * Top of the Dashboard page: picks the built-in Home dashboard or a custom
 * one, and creates new dashboards (RPT-11).
 */
export function DashboardSwitcher({ current }: { current: string }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const canRead = can('reports:read');
  const dashboards = useDashboards(canRead);
  const save = useSaveDashboard();
  const [creating, setCreating] = useState(false);
  if (!canRead) return null;

  const list = dashboards.data ?? [];
  const mine = list.filter((d) => d.isOwner);
  const shared = list.filter((d) => !d.isOwner);
  // While the list loads, keep the current dashboard selectable so the select has a value.
  const known = current === HOME || list.some((d) => d.id === current);
  const item = (d: (typeof list)[number]) => (
    <MenuItem key={d.id} value={d.id}>
      <ListItemText primary={d.name} secondary={d.isOwner ? SHARING[d.visibility] : `Shared by ${d.owner.firstName} ${d.owner.lastName}`} />
    </MenuItem>
  );

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2, alignItems: { sm: 'center' } }}>
      <TextField
        select
        size="small"
        label="Dashboard"
        value={known ? current : HOME}
        onChange={(e) => navigate(e.target.value === HOME ? '/' : `/dashboards/${e.target.value}`)}
        sx={{ minWidth: { sm: 280 } }}
        slotProps={{ select: { renderValue: (v) => (v === HOME ? 'Home' : (list.find((d) => d.id === v)?.name ?? '')) } }}
      >
        <MenuItem value={HOME}><ListItemText primary="Home" secondary="The default dashboard" /></MenuItem>
        {/* Your own dashboards first, then those shared with you (Select makes every child an option, so no subheaders). */}
        {mine.map(item)}
        {shared.map(item)}
      </TextField>
      {can('dashboards:create') && (
        <Button variant="outlined" startIcon={<Add />} onClick={() => setCreating(true)} sx={{ alignSelf: { xs: 'flex-start', sm: 'center' } }}>New dashboard</Button>
      )}
      <DashboardDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (payload) => {
          const created = await save.mutateAsync({ payload });
          notify('Dashboard created');
          setCreating(false);
          navigate(`/dashboards/${created.id}?edit=1`);
        }}
      />
    </Stack>
  );
}
