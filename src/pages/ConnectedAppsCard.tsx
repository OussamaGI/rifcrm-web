import { useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import { useConnectedApps, useRevokeConnectedApp } from '../api/apiApps';
import { errorMessage } from '../api/client';
import type { ConnectedApp } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNotify } from '../components/Notifier';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : 'never');

/** Profile → Connected apps: apps the person approved to act for them (API-8). */
export function ConnectedAppsCard() {
  const apps = useConnectedApps();
  const revoke = useRevokeConnectedApp();
  const notify = useNotify();
  const [confirm, setConfirm] = useState<ConnectedApp | null>(null);

  const onConfirm = async () => {
    if (!confirm) return;
    try {
      await revoke.mutateAsync(confirm.id);
      notify(`${confirm.app.name} can no longer access your account`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
    setConfirm(null);
  };

  return (
    <Card variant="outlined" component="section" aria-labelledby="connected-apps-title">
      <CardContent>
        <Typography id="connected-apps-title" variant="h6">Connected apps</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Apps you allowed to use RifCRM for you. They act as you, never with more access than you have.
        </Typography>
        {apps.isLoading && <LinearProgress />}
        {apps.isError && <Alert severity="error">{errorMessage(apps.error)}</Alert>}
        {apps.data?.length === 0 && <Typography color="text.secondary">You haven't connected any apps.</Typography>}
        <Stack divider={<Divider />} spacing={2}>
          {apps.data?.map((g) => (
            <Stack key={g.id} direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600 }}>{g.app.name}</Typography>
                {g.app.description && <Typography variant="body2" color="text.secondary">{g.app.description}</Typography>}
                <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
                  {g.access.map((l) => (
                    <Typography component="li" variant="body2" key={l.label}>
                      <strong>{l.label}:</strong> {l.detail}
                    </Typography>
                  ))}
                </Box>
                <Typography variant="caption" color="text.secondary">
                  Allowed on {when(g.createdAt)} · last used {when(g.lastUsedAt)}
                </Typography>
              </Box>
              <Box>
                <Button color="error" variant="outlined" onClick={() => setConfirm(g)} aria-label={`Remove ${g.app.name}`}>Remove</Button>
              </Box>
            </Stack>
          ))}
        </Stack>
      </CardContent>
      <ConfirmDialog
        open={!!confirm}
        destructive
        loading={revoke.isPending}
        title={`Remove ${confirm?.app.name ?? 'app'}?`}
        message="It can no longer act for you, and it stops working at once. To use it again, you'll have to allow it again."
        confirmLabel="Remove"
        onConfirm={onConfirm}
        onClose={() => setConfirm(null)}
      />
    </Card>
  );
}
