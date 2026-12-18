import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, CardHeader, Chip, Divider, FormControlLabel, LinearProgress, Link, Stack, Switch, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { errorMessage } from '../../../api/client';
import {
  useApiApp, useApiScopes, useAppGrants, useOpenApi, useCreateSecret, useDeleteApiApp, useRevokeAppGrant, useRevokeSecret, useRevokeTokens, useUpdateApiApp,
} from '../../../api/apiApps';
import type { ApiApp, NewSecret } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useNotify } from '../../../components/Notifier';
import { PageHeader } from '../../../components/PageHeader';
import { ApiAppDialog } from './ApiAppDialog';
import { apiBaseUrl, authorizeUrl, describeScopes, formatWhen, TYPE_LABELS } from './helpers';
import { CopyField, SecretDialog } from './SecretDialog';
import { CodeSnippet, nodeQuickStart, pythonQuickStart } from './sdks';
import { UsageCard } from './UsageCard';
import { WebhooksCard } from './WebhooksCard';

type Confirm =
  | { kind: 'delete' }
  | { kind: 'tokens' }
  | { kind: 'secret'; secretId: string; hint: string; last: boolean }
  | { kind: 'grant'; grantId: string; name: string };

const Detail = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Box>{children}</Box>
  </Box>
);

const cardTitle = { title: { variant: 'h6', component: 'h2' } } as const;

type Snippet = 'curl' | 'node' | 'python';

const SNIPPET_LABELS: Record<Snippet, string> = { curl: 'curl', node: 'Node.js', python: 'Python' };

/** Example requests for the app's developers. `api` is the API's address with /api/v1. */
function quickStart(a: ApiApp, api: string) {
  const parts: string[] = [];
  if (a.type === 'server') {
    parts.push(`# Acting as the app itself (client credentials)\ncurl -u '${a.clientId}:<client secret>' \\\n  -d grant_type=client_credentials \\\n  ${api}/oauth/token`);
  }
  if (a.redirectUris.length) {
    const redirect = a.redirectUris[0]!;
    const auth = a.type === 'server' ? `-u '${a.clientId}:<client secret>'` : `-d client_id=${a.clientId}`;
    parts.push(
      `# Acting for a person: send them to\n${authorizeUrl()}?response_type=code&client_id=${a.clientId}\n  &redirect_uri=${encodeURIComponent(redirect)}&state=<random>\n  &code_challenge=<S256 challenge>&code_challenge_method=S256\n\n` +
        `# then swap the code you get back on ${redirect}\ncurl ${auth} \\\n  -d grant_type=authorization_code -d code=<code> \\\n  -d redirect_uri=${redirect} -d code_verifier=<verifier> \\\n  ${api}/oauth/token`,
    );
  }
  parts.push(`# Calling the API\ncurl -H 'Authorization: Bearer <access_token>' \\\n  ${api}/leads`);
  return parts.join('\n\n');
}

/** /settings/api-apps/:id: credentials, access and activity of one app. */
export function ApiAppPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const navigate = useNavigate();
  const notify = useNotify();
  const app = useApiApp(id);
  const scopes = useApiScopes();
  const grants = useAppGrants(id, !!app.data && (app.data.redirectUris.length > 0 || app.data.grantCount > 0));
  const update = useUpdateApiApp();
  const remove = useDeleteApiApp();
  const createSecret = useCreateSecret();
  const revokeSecret = useRevokeSecret();
  const revokeTokens = useRevokeTokens();
  const revokeGrant = useRevokeAppGrant();
  // The API's own address, as the reference page shows it; this page's address until the document arrives.
  const openapi = useOpenApi();
  const api = openapi.data?.servers?.[0]?.url ?? apiBaseUrl();
  const [editing, setEditing] = useState(false);
  const [snippet, setSnippet] = useState<Snippet>('curl');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [newSecret, setNewSecret] = useState<NewSecret | null>(null);

  if (app.isLoading) return <LinearProgress />;
  if (app.isError || !app.data) return <Alert severity="error">{errorMessage(app.error)}</Alert>;
  const a = app.data;
  const server = a.type === 'server';
  const usesSignIn = a.redirectUris.length > 0 || a.grantCount > 0;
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
    } else if (confirm.kind === 'grant') {
      await run(() => revokeGrant.mutateAsync({ id: a.id, grantId: confirm.grantId }), `Access revoked for ${confirm.name}`);
    } else {
      await run(() => revokeSecret.mutateAsync({ id: a.id, secretId: confirm.secretId }), 'Secret revoked');
    }
    setConfirm(null);
  };

  const summary = scopes.data ? describeScopes(a.scopes, scopes.data) : a.scopes;
  const subtitle =
    a.description ??
    (server
      ? `Server app: acts as its own app user${a.redirectUris.length ? ', or for the people who approve it' : ''}.`
      : 'Browser / mobile app: acts only for the people who approve it.');

  const confirmText = (): { title: string; message: string; label: string } => {
    switch (confirm?.kind) {
      case 'delete':
        return {
          title: `Delete ${a.name}?`,
          message: `Its ${server ? 'secrets, ' : ''}tokens and people's approvals stop working at once${server ? ' and its app user is deactivated. Records it owns are kept' : ''}. This cannot be undone.`,
          label: 'Delete',
        };
      case 'tokens':
        return {
          title: 'Revoke all tokens?',
          message: [
            'Every access and refresh token of this app stops working at once.',
            server && 'The app can get new tokens with its secret.',
            usesSignIn && 'People who approved it sign in again, without being asked to approve it again.',
          ].filter(Boolean).join(' '),
          label: 'Revoke',
        };
      case 'grant':
        return { title: `Revoke ${confirm.name}'s access?`, message: `The app can no longer act for ${confirm.name} until they approve it again. Its tokens for them stop working at once.`, label: 'Revoke' };
      case 'secret':
        return {
          title: 'Revoke this secret?',
          message: `Requests for new tokens with the secret ending in ${confirm.hint} will fail.${confirm.last ? ' This is the only secret: the app cannot get tokens until you create a new one.' : ''}`,
          label: 'Revoke',
        };
      default:
        return { title: '', message: '', label: 'Confirm' };
    }
  };
  const text = confirmText();

  return (
    <>
      <PageHeader title={a.name} subtitle={subtitle} actions={canEdit && <Button variant="outlined" onClick={() => setEditing(true)}>Edit</Button>} />
      <Stack spacing={2}>
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
              <FormControlLabel
                control={<Switch checked={a.active} disabled={!canEdit || update.isPending}
                  onChange={(e) => run(() => update.mutateAsync({ id: a.id, active: e.target.checked }), e.target.checked ? 'App enabled' : 'App disabled')} />}
                label={a.active ? 'Active: the app can get tokens and call the API' : 'Disabled: its tokens are refused'}
              />
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
                <Chip label={TYPE_LABELS[a.type]} variant="outlined" />
                <Chip label={`${a.activeTokens} active ${a.activeTokens === 1 ? 'token' : 'tokens'}`} variant="outlined" />
              </Stack>
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Credentials" slotProps={cardTitle} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <CopyField label="Client ID" value={a.clientId} />
              <CopyField label="Token endpoint" value={`${api}/oauth/token`} />
              {usesSignIn && <CopyField label="Authorization page" value={authorizeUrl()} />}
              {server ? (
                <>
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
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Browser and mobile apps have no client secret: they prove each request with PKCE instead.
                </Typography>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader title="Access" slotProps={cardTitle} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={2}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
                {server && <Detail label="Role">{a.role?.displayName ?? '—'}</Detail>}
                {server && <Detail label="App user">{a.appUser ? `${a.appUser.firstName} ${a.appUser.lastName}` : '—'}</Detail>}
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

        {(usesSignIn || !server) && (
          <Card variant="outlined">
            <CardHeader title="Sign-in" slotProps={cardTitle}
              subheader="Where people are sent back after approving the app, and the sites that may use its tokens."
              sx={{ '& .MuiCardHeader-subheader': { typography: 'body2' } }} />
            <CardContent sx={{ pt: 0 }}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
                <Detail label="Redirect URIs">
                  {a.redirectUris.length ? a.redirectUris.map((u) => <Typography key={u} sx={{ fontFamily: 'monospace', fontSize: 14, wordBreak: 'break-all' }}>{u}</Typography>) : '—'}
                </Detail>
                {!server && (
                  <Detail label="Allowed origins">
                    {a.allowedOrigins.length ? a.allowedOrigins.map((o) => <Typography key={o} sx={{ fontFamily: 'monospace', fontSize: 14, wordBreak: 'break-all' }}>{o}</Typography>) : 'None: the app cannot call the API from a browser'}
                  </Detail>
                )}
              </Box>
            </CardContent>
          </Card>
        )}

        {usesSignIn && (
          <Card variant="outlined">
            <CardHeader title="People who approved it" slotProps={cardTitle} />
            <CardContent sx={{ pt: 0 }}>
              {grants.isLoading && <LinearProgress />}
              {grants.isError && <Alert severity="error">{errorMessage(grants.error)}</Alert>}
              {grants.data && grants.data.length === 0 && <Typography color="text.secondary">No one has approved this app yet.</Typography>}
              {grants.data && grants.data.length > 0 && (
                <TableContainer>
                  <Table size="small" aria-label="People who approved the app">
                    <TableHead>
                      <TableRow>
                        <TableCell>Person</TableCell>
                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Approved</TableCell>
                        <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Last used</TableCell>
                        {canEdit && <TableCell align="right" aria-label="Actions" />}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {grants.data.map((g) => {
                        const name = `${g.user.firstName} ${g.user.lastName}`;
                        return (
                          <TableRow key={g.id}>
                            <TableCell>
                              {name}
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', wordBreak: 'break-all' }}>{g.user.email}</Typography>
                            </TableCell>
                            <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{formatWhen(g.createdAt)}</TableCell>
                            <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{formatWhen(g.lastUsedAt)}</TableCell>
                            {canEdit && (
                              <TableCell align="right">
                                <Button size="small" color="error" onClick={() => setConfirm({ kind: 'grant', grantId: g.id, name })} aria-label={`Revoke access for ${name}`}>Revoke</Button>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        )}

        <Card variant="outlined">
          <CardHeader title="Activity" slotProps={cardTitle} />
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
                  <Button variant="outlined" color="warning" disabled={a.activeTokens === 0 && a.grantCount === 0} onClick={() => setConfirm({ kind: 'tokens' })}>Revoke all tokens</Button>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Signs the app out everywhere: every access and refresh token stops working.</Typography>
                </Box>
              )}
            </Stack>
          </CardContent>
        </Card>

        <UsageCard appId={a.id} />

        {server && <WebhooksCard appId={a.id} />}

        <Card variant="outlined">
          <CardHeader title="Quick start" slotProps={cardTitle}
            action={<Button component={RouterLink} to="/settings/api-apps/reference">Full API reference</Button>} />
          <CardContent sx={{ pt: 0 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Get a token, then call the API with it. Access tokens last one hour{usesSignIn ? '; refresh tokens, issued when a person approves the app, last 30 days from their last use' : ''}.
            </Typography>
            <CodeSnippet
              label={`Quick start (${SNIPPET_LABELS[snippet]})`}
              code={snippet === 'curl' ? quickStart(a, api) : snippet === 'node' ? nodeQuickStart(a, api) : pythonQuickStart(a, api)}
              toolbar={
                <ToggleButtonGroup exclusive size="small" value={snippet} onChange={(_, v: Snippet | null) => v && setSnippet(v)} aria-label="Quick start language">
                  <ToggleButton value="curl">curl</ToggleButton>
                  <ToggleButton value="node">Node.js SDK</ToggleButton>
                  <ToggleButton value="python">Python SDK</ToggleButton>
                </ToggleButtonGroup>
              }
            />
            {snippet !== 'curl' && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                PHP and Java SDKs are coming. See <Link component={RouterLink} to="/settings/api-apps/reference">Client SDKs</Link> on the API reference page.
              </Typography>
            )}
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
      {newSecret && <SecretDialog open title="New client secret" clientId={a.clientId} secret={newSecret.secret} onClose={() => setNewSecret(null)} />}
      <ConfirmDialog
        open={!!confirm}
        destructive
        loading={remove.isPending || revokeTokens.isPending || revokeSecret.isPending || revokeGrant.isPending}
        title={text.title}
        message={text.message}
        confirmLabel={text.label}
        onConfirm={onConfirm}
        onClose={() => setConfirm(null)}
      />
    </>
  );
}
