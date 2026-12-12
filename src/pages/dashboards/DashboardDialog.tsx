import { useEffect, useState } from 'react';
import { Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { errorMessage } from '../../api/client';
import type { DashboardPayload } from '../../api/dashboards';
import { useRoles } from '../../api/hooks';
import type { Dashboard, ViewVisibility } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';

interface Props {
  open: boolean;
  dashboard?: Dashboard | null;
  onClose: () => void;
  onSubmit: (payload: DashboardPayload) => Promise<unknown>;
}

/** Name, description and sharing of a dashboard (create or settings). */
export function DashboardDialog({ open, dashboard, onClose, onSubmit }: Props) {
  const { can } = useAuth();
  const canShare = can('dashboards:create');
  const roles = useRoles(open && canShare && can('roles:read'));
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<ViewVisibility>('private');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(dashboard?.name ?? '');
    setDescription(dashboard?.description ?? '');
    setVisibility(dashboard?.visibility ?? 'private');
    setRoleIds(dashboard?.roleIds ?? []);
    setError(null);
    setTried(false);
  }, [open, dashboard]);

  const submit = async () => {
    setTried(true);
    if (!name.trim() || (visibility === 'roles' && !roleIds.length)) return;
    setSaving(true);
    try {
      await onSubmit({ name: name.trim(), description: description.trim() || null, ...(canShare ? { visibility, roleIds: visibility === 'roles' ? roleIds : [] } : {}) });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={useFullScreenDialog()}>
      <DialogTitle>{dashboard ? 'Dashboard settings' : 'New dashboard'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} error={tried && !name.trim()} slotProps={{ htmlInput: { maxLength: 80 } }} />
          <TextField label="Description" multiline minRows={2} value={description} onChange={(e) => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <Typography variant="subtitle2">Who can open it</Typography>
          <RadioGroup value={visibility} onChange={(e) => setVisibility(e.target.value as ViewVisibility)}>
            <FormControlLabel value="private" control={<Radio />} label="Only me" />
            <FormControlLabel value="org" control={<Radio />} label="Everyone in the organization" disabled={!canShare} />
            <FormControlLabel value="roles" control={<Radio />} label="Specific roles" disabled={!canShare || !can('roles:read')} />
          </RadioGroup>
          {visibility === 'roles' && (
            <Autocomplete multiple options={(roles.data ?? []).map((r) => r.id)} value={roleIds} onChange={(_, v) => setRoleIds(v)}
              getOptionLabel={(id) => roles.data?.find((r) => r.id === id)?.displayName ?? 'Role'}
              renderInput={(params) => <TextField {...params} label="Roles" error={tried && !roleIds.length} helperText={tried && !roleIds.length ? 'Choose at least one role' : undefined} />} />
          )}
          <Typography variant="body2" color="text.secondary">Everyone sees only the records they are allowed to see, so figures can differ from person to person.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} loading={saving}>{dashboard ? 'Save' : 'Create dashboard'}</Button>
      </DialogActions>
    </Dialog>
  );
}
