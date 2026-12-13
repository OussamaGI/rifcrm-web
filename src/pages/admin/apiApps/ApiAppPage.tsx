import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, CardHeader, Chip, Divider, FormControlLabel, LinearProgress, Link, Stack, Switch, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { errorMessage } from '../../../api/client';
import { useApiApp, useApiScopes, useCreateSecret, useDeleteApiApp, useRevokeSecret, useRevokeTokens, useUpdateApiApp } from '../../../api/apiApps';
import type { NewSecret } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useNotify } from '../../../components/Notifier';
import { PageHeader } from '../../../components/PageHeader';
import { ApiAppDialog } from './ApiAppDialog';
import { apiBaseUrl, describeScopes, formatWhen, tokenUrl } from './helpers';
import { CopyField, SecretDialog } from './SecretDialog';

type Confirm = { kind: 'delete' } | { kind: 'tokens' } | { kind: 'secret'; secretId: string; hint: string; last: boolean };

const Detail = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Box>{children}</Box>
  </Box>
);

/** /settings/api-apps/:id: credentials, access and activity of one app. */
export function ApiAppPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const app = useApiApp(id);
  const scopes = useApiScopes();
  const update = useUpdateApiApp();
  const remove = useDeleteApiApp();
  const createSecret = useCreateSecret();
  const revokeSecret = useRevokeSecret();
  const revokeTokens = useRevokeTokens();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [newSecret, setNewSecret] = useState<NewSecret | null>(null);

  if (app.isLoading) return <LinearProgress />;
  if (app.isError || !app.data) return <Alert severity="error">{errorMessage(app.error)}</Alert>;
  const a = app.data;
  const canEdit = can('api_apps:update');

  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      notify(done);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const onConfirm = async () => {
    if (!confirm) return;
    if (confirm.kind === 'delete') {
      await run(() => remove.mutateAsync(a.id), `${a.name} deleted`);
      navigate('/settings/api-apps');
    } else if (confirm.kind === 'tokens') {
      await run(() => revokeTokens.mutateAsync(a.id), 'All tokens revoked');
    } else {
      await run(() => revokeSecret.mutateAsync({ id: a.id, secretId: confirm.secretId }), 'Secret revoked');
    }
    setConfirm(null);
  };

  const summary = scopes.data ? describeScopes(a.scopes, scopes.data) : a.scopes;
  const curl = `curl -u '${a.clientId}:<client secret>' \\\n  -d grant_type=client_credentials \\\n  ${tokenUrl()}\n\ncurl -H 'Authorization: Bearer <access_token>' \\\n  ${apiBaseUrl()}/leads`;

  return (
    <>
      <PageHeader
        title={a.name}
        subtitle={a.description ?? 'Server app: acts as its own app user with the role below.'}
        actions={canEdit && <Button variant="outlined" onClick={() => setEditing(true)}>Edit</Button>}
      />
      <Stack spacing={2}>
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
              <FormControlLabel
                control={<Switch checked={a.active} disabled={!canEdit || update.isPending}
                  onChange={(e) => run(() => update.mutateAsync({ id: a.id, active: e.target.checked }), e.target.checked ? 'App enabled' : 'App disabled')} />}
                label={a.active ? 'Active: the app can get tokens and call the API' : 'Disabled: its tokens are refused'}
              />
              <Chip label={`${a.activeTokens} active ${a.activeTokens === 1 ? 'token' : 'tokens'}`} variant="outlined" />
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Credentials" slotProps={{ title: { variant: 'h6', component: 'h2' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <CopyField label="Client ID" value={a.clientId} />
              <CopyField label="Token endpoint" value={tokenUrl()} />
              <Box>
                <Typography variant="caption" color="text.secondary">Client secrets</Typography>
                <TableContainer>
                  <Table size="small" aria-label="Client secrets">
                    <TableHead>
                      <TableRow>
                        <TableCell>Secret</TableCell>
                        <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Created</TableCell>
                        <TableCell>Last used</TableCell>
                        {canEdit && <TableCell align="right" aria-label="Actions" />}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {a.secrets.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>rfs_…{s.hint}</TableCell>
                          <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{formatWhen(s.createdAt)}</TableCell>
                          <TableCell>{formatWhen(s.lastUsedAt)}</TableCell>
                          {canEdit && (
                            <TableCell align="right">
                              <Button size="small" color="error" onClick={() => setConfirm({ kind: 'secret', secretId: s.id, hint: s.hint, last: a.secrets.length === 1 })}>Revoke</Button>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                      {a.secrets.length === 0 && (
                        <TableRow><TableCell colSpan={4} sx={{ color: 'text.secondary' }}>No secret: the app cannot get tokens until you create one.</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
              {canEdit && (
                <Box>
                  <Button variant="outlined" disabled={a.secrets.length >= 2} loading={createSecret.isPending}
                    onClick={() => run(async () => setNewSecret(await createSecret.mutateAsync(a.id)), 'New secret created')}>
                    New secret
                  </Button>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {a.secrets.length >= 2
                      ? 'An app can have 2 secrets. Revoke the old one to create another.'
                      : 'To rotate without downtime: create a new secret, switch the integration to it, then revoke the old one.'}
                  </Typography>
                </Box>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Access" slotProps={{ title: { variant: 'h6', component: 'h2' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
                <Detail label="Role">{a.role?.displayName ?? '—'}</Detail>
                <Detail label="App user">
                  {a.appUser ? `${a.appUser.firstName} ${a.appUser.lastName}` : '—'}
                </Detail>
                <Detail label="Rate limit">{a.rateLimit.toLocaleString()} requests per minute</Detail>
              </Box>
              <Detail label="Scopes">
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
                  {summary.map((s) => <Chip key={s} size="small" label={s} />)}
                </Stack>
              </Detail>
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Activity" slotProps={{ title: { variant: 'h6', component: 'h2' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
                <Detail label="Last used">{formatWhen(a.lastUsedAt)}</Detail>
                <Detail label="Created">{formatWhen(a.createdAt)}{a.createdBy && ` by ${a.createdBy.firstName} ${a.createdBy.lastName}`}</Detail>
                {can('audit_logs:read') && (
                  <Detail label="Audit log">
                    <Link component={RouterLink} to={`/settings/audit-log?appId=${a.id}`}>What this app did</Link>
                  </Detail>
                )}
              </Box>
              {canEdit && (
                <Box>
                  <Button variant="outlined" color="warning" disabled={a.activeTokens === 0} onClick={() => setConfirm({ kind: 'tokens' })}>Revoke all tokens</Button>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Signs the app out everywhere. It can get new tokens with its secret.</Typography>
                </Box>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Quick start" slotProps={{ title: { variant: 'h6', component: 'h2' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Get a token with the client ID and secret (OAuth 2.0 client credentials), then call the API with it. Tokens last one hour.
            </Typography>
            <Box component="pre" sx={{ m: 0, p: 2, bgcolor: 'action.hover', borderRadius: 1, overflowX: 'auto', fontSize: 13 }}>{curl}</Box>
          </CardContent>
        </Card>

        {can('api_apps:delete') && (
          <>
            <Divider />
            <Box>
              <Button color="error" variant="outlined" onClick={() => setConfirm({ kind: 'delete' })}>Delete app</Button>
            </Box>
          </>
        )}
      </Stack>

      <ApiAppDialog open={editing} app={a} onClose={() => setEditing(false)} />
      {newSecret && (
        <SecretDialog open title="New client secret" clientId={a.clientId} secret={newSecret.secret} onClose={() => setNewSecret(null)} />
      )}
      <ConfirmDialog
        open={!!confirm}
        destructive
        loading={remove.isPending || revokeTokens.isPending || revokeSecret.isPending}
        title={confirm?.kind === 'delete' ? `Delete ${a.name}?` : confirm?.kind === 'tokens' ? 'Revoke all tokens?' : 'Revoke this secret?'}
        message={
          confirm?.kind === 'delete'
            ? 'Its secrets and tokens stop working at once and its app user is deactivated. Records it owns are kept. This cannot be undone.'
            : confirm?.kind === 'tokens'
              ? 'Every access token of this app stops working at once.'
              : confirm?.kind === 'secret'
                ? `Requests for new tokens with the secret ending in ${confirm.hint} will fail.${confirm.last ? ' This is the only secret: the app cannot get tokens until you create a new one.' : ''}`
                : ''
        }
        confirmLabel={confirm?.kind === 'delete' ? 'Delete' : 'Revoke'}
        onConfirm={onConfirm}
        onClose={() => setConfirm(null)}
      />
    </>
  );
}
