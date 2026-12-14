import { useEffect, useState } from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormLabel, MenuItem, Radio, RadioGroup, Stack, TextField,
  Typography,
} from '@mui/material';
import { errorMessage } from '../../../api/client';
import { useCreateApiApp, useApiScopes, useUpdateApiApp } from '../../../api/apiApps';
import { useRoles } from '../../../api/hooks';
import type { ApiApp, ApiAppWithSecret } from '../../../api/types';
import { useFullScreenDialog } from '../../../components/useFullScreenDialog';
import { addressProblem, lines, TYPE_LABELS } from './helpers';
import { ScopePicker } from './ScopePicker';

interface Props {
  open: boolean;
  /** The app to edit; null creates one. */
  app: ApiApp | null;
  onClose: () => void;
  /** Called with the new app, and its secret for a server app (create only). */
  onCreated?: (app: ApiAppWithSecret) => void;
}

const DEFAULT_SCOPES = ['modules:read'];
type AppType = 'server' | 'public';

const TYPE_HELP: Record<AppType, string> = {
  server: 'Runs on a server that can keep a secret. Acts as its own app user, and can also act for people who approve it.',
  public: 'Runs in a browser or on a phone, where a secret would not stay secret. Acts only for the people who approve it.',
};

export function ApiAppDialog({ open, app, onClose, onCreated }: Props) {
  const fullScreen = useFullScreenDialog();
  const roles = useRoles(open);
  const scopes = useApiScopes();
  const create = useCreateApiApp();
  const update = useUpdateApiApp();
  const [type, setType] = useState<AppType>('server');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [roleId, setRoleId] = useState('');
  const [rateLimit, setRateLimit] = useState('600');
  const [selected, setSelected] = useState<string[]>(DEFAULT_SCOPES);
  const [redirects, setRedirects] = useState('');
  const [origins, setOrigins] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setType(app?.type ?? 'server');
    setName(app?.name ?? '');
    setDescription(app?.description ?? '');
    setRoleId(app?.role?.id ?? '');
    setRateLimit(String(app?.rateLimit ?? 600));
    setSelected(app?.scopes ?? DEFAULT_SCOPES);
    setRedirects((app?.redirectUris ?? []).join('\n'));
    setOrigins((app?.allowedOrigins ?? []).join('\n'));
    setError(null);
  }, [open, app]);

  const server = type === 'server';
  const limit = Number(rateLimit);
  const redirectList = lines(redirects);
  const originList = lines(origins);
  const problems = {
    name: name.trim().length < 2 ? 'At least 2 characters' : null,
    role: server && !roleId ? 'Choose a role' : null,
    rateLimit: !Number.isInteger(limit) || limit < 10 || limit > 1200 ? 'Between 10 and 1,200' : null,
    scopes: selected.length === 0 ? 'Choose at least one scope' : null,
    redirects: addressProblem(redirectList, 'redirect') ?? (!server && redirectList.length === 0 ? 'Add at least one redirect URI' : null),
    origins: server ? null : addressProblem(originList, 'origin'),
  };
  const valid = Object.values(problems).every((p) => !p);
  const pending = create.isPending || update.isPending;

  const save = async () => {
    setError(null);
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      rateLimit: limit,
      scopes: selected,
      redirectUris: redirectList,
      ...(server ? { roleId } : { allowedOrigins: originList.map((o) => o.replace(/\/$/, '')) }),
    };
    try {
      if (app) {
        await update.mutateAsync({ id: app.id, ...payload });
        onClose();
      } else {
        onCreated?.(await create.mutateAsync({ ...payload, type }));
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
          {app ? (
            <Typography variant="body2" color="text.secondary">
              <strong>{TYPE_LABELS[app.type]} app.</strong> {TYPE_HELP[app.type]}
            </Typography>
          ) : (
            <FormControl>
              <FormLabel id="api-app-type">Type</FormLabel>
              <RadioGroup aria-labelledby="api-app-type" value={type} onChange={(e) => setType(e.target.value as AppType)}>
                {(['server', 'public'] as const).map((t) => (
                  <FormControlLabel key={t} value={t} control={<Radio />} sx={{ alignItems: 'flex-start', mt: 0.5 }}
                    label={<><Typography>{TYPE_LABELS[t]}</Typography><Typography variant="body2" color="text.secondary">{TYPE_HELP[t]}</Typography></>} />
                ))}
              </RadioGroup>
            </FormControl>
          )}
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus
            error={!!name && !!problems.name} helperText={(name && problems.name) || 'People see this name when they approve the app, for example "ERP sync".'} />
          <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} multiline minRows={2} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            {server && (
              <TextField select label="Role" value={roleId} onChange={(e) => setRoleId(e.target.value)} required sx={{ flex: 2 }}
                helperText="When the app acts as itself, it uses its own app user with this role.">
                {(roles.data ?? []).map((r) => <MenuItem key={r.id} value={r.id}>{r.displayName}</MenuItem>)}
              </TextField>
            )}
            <TextField label="Requests per minute" type="number" value={rateLimit} onChange={(e) => setRateLimit(e.target.value)} sx={{ flex: 1 }}
              error={!!problems.rateLimit} helperText={problems.rateLimit ?? 'Between 10 and 1,200, for all its tokens together.'} slotProps={{ htmlInput: { min: 10, max: 1200 } }} />
          </Stack>
          <TextField label="Redirect URIs" value={redirects} onChange={(e) => setRedirects(e.target.value)} multiline minRows={2} required={!server}
            error={!!redirects && !!problems.redirects}
            helperText={(redirects && problems.redirects) || `Where RifCRM sends people back after they approve the app. One per line, up to 10, https:// (or http://localhost).${server ? ' Leave empty if the app only acts as itself.' : ''}`} />
          {!server && (
            <TextField label="Allowed origins" value={origins} onChange={(e) => setOrigins(e.target.value)} multiline minRows={1}
              error={!!problems.origins}
              helperText={problems.origins ?? 'For apps that run in a browser: the sites that may call the API, such as https://app.example.com. One per line. Leave empty for mobile apps.'} />
          )}
          <div>
            <Typography sx={{ fontWeight: 600 }}>Scopes</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              The most the app's tokens may do. A token never does more than its scopes and the permissions of the user it acts as
              {server ? ' (its app user, or the person who approved it)' : ' (the person who approved it)'}.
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
