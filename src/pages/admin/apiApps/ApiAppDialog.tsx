import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { errorMessage } from '../../../api/client';
import { useCreateApiApp, useApiScopes, useUpdateApiApp } from '../../../api/apiApps';
import { useRoles } from '../../../api/hooks';
import type { ApiApp, ApiAppWithSecret } from '../../../api/types';
import { useFullScreenDialog } from '../../../components/useFullScreenDialog';
import { ScopePicker } from './ScopePicker';

interface Props {
  open: boolean;
  /** The app to edit; null creates one. */
  app: ApiApp | null;
  onClose: () => void;
  /** Called with the new app and its secret (create only). */
  onCreated?: (app: ApiAppWithSecret) => void;
}

const DEFAULT_SCOPES = ['modules:read'];

export function ApiAppDialog({ open, app, onClose, onCreated }: Props) {
  const fullScreen = useFullScreenDialog();
  const roles = useRoles(open);
  const scopes = useApiScopes();
  const create = useCreateApiApp();
  const update = useUpdateApiApp();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [roleId, setRoleId] = useState('');
  const [rateLimit, setRateLimit] = useState('600');
  const [selected, setSelected] = useState<string[]>(DEFAULT_SCOPES);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(app?.name ?? '');
    setDescription(app?.description ?? '');
    setRoleId(app?.role?.id ?? '');
    setRateLimit(String(app?.rateLimit ?? 600));
    setSelected(app?.scopes ?? DEFAULT_SCOPES);
    setError(null);
  }, [open, app]);

  const limit = Number(rateLimit);
  const problems = {
    name: name.trim().length < 2 ? 'At least 2 characters' : null,
    role: !roleId ? 'Choose a role' : null,
    rateLimit: !Number.isInteger(limit) || limit < 10 || limit > 1200 ? 'Between 10 and 1,200' : null,
    scopes: selected.length === 0 ? 'Choose at least one scope' : null,
  };
  const valid = Object.values(problems).every((p) => !p);
  const pending = create.isPending || update.isPending;

  const save = async () => {
    setError(null);
    const payload = { name: name.trim(), description: description.trim() || null, roleId, rateLimit: limit, scopes: selected };
    try {
      if (app) {
        await update.mutateAsync({ id: app.id, ...payload });
        onClose();
      } else {
        onCreated?.(await create.mutateAsync(payload));
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onClose={pending ? undefined : onClose} fullScreen={fullScreen} maxWidth="md" fullWidth aria-labelledby="api-app-dialog-title">
      <DialogTitle id="api-app-dialog-title">{app ? `Edit ${app.name}` : 'New API app'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus
            error={!!name && !!problems.name} helperText={(name && problems.name) || 'For example the software that will connect, such as "ERP sync".'} />
          <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} multiline minRows={2} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField select label="Role" value={roleId} onChange={(e) => setRoleId(e.target.value)} required sx={{ flex: 2 }}
              helperText="The app acts as its own app user with this role. It sees and changes only what the role allows.">
              {(roles.data ?? []).map((r) => <MenuItem key={r.id} value={r.id}>{r.displayName}</MenuItem>)}
            </TextField>
            <TextField label="Requests per minute" type="number" value={rateLimit} onChange={(e) => setRateLimit(e.target.value)} sx={{ flex: 1 }}
              error={!!problems.rateLimit} helperText={problems.rateLimit ?? 'Between 10 and 1,200.'} slotProps={{ htmlInput: { min: 10, max: 1200 } }} />
          </Stack>
          <div>
            <Typography sx={{ fontWeight: 600 }}>Scopes</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              What the app's tokens may do. A token can never do more than both its scopes and the role allow.
            </Typography>
            {scopes.isError && <Alert severity="error">{errorMessage(scopes.error)}</Alert>}
            {scopes.data && <ScopePicker catalog={scopes.data} value={selected} onChange={setSelected} />}
            {problems.scopes && <Typography variant="caption" color="error">{problems.scopes}</Typography>}
          </div>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={!valid} loading={pending}>{app ? 'Save' : 'Create app'}</Button>
      </DialogActions>
    </Dialog>
  );
}
