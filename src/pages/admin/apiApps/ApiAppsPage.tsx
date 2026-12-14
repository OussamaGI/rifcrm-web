import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, LinearProgress, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import MenuBook from '@mui/icons-material/MenuBook';
import { errorMessage } from '../../../api/client';
import { useApiApps, useApiScopes } from '../../../api/apiApps';
import { useOrganization } from '../../../api/hooks';
import type { ApiAppWithSecret } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { PageHeader } from '../../../components/PageHeader';
import { ApiAppDialog } from './ApiAppDialog';
import { describeScopes, formatWhen, TYPE_LABELS } from './helpers';
import { SecretDialog } from './SecretDialog';

/** /settings/api-apps: the organization's API apps (API-1). */
export function ApiAppsPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const apps = useApiApps();
  const scopes = useApiScopes();
  const org = useOrganization();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<ApiAppWithSecret | null>(null);

  return (
    <>
      <PageHeader
        title="API apps"
        subtitle="Let other software use your CRM data through the REST API: your ERP or a data warehouse acting on its own, or apps that people approve to act for them."
        actions={
          <>
            <Button variant="outlined" startIcon={<MenuBook />} component={RouterLink} to="/settings/api-apps/reference">API reference</Button>
            {can('api_apps:create') && <Button variant="contained" startIcon={<Add />} onClick={() => setCreating(true)}>New app</Button>}
          </>
        }
      />
      {org.data && !org.data.apiEnabled && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          API access is turned off for your organization, so no app can call the API.
          {can('organization:update') && <> Turn it on in <Link component={RouterLink} to="/settings/organization">Organization</Link>.</>}
        </Alert>
      )}
      <Card variant="outlined">
        {apps.isLoading && <LinearProgress />}
        {apps.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(apps.error)}</Alert>}
        {apps.data && apps.data.length === 0 && (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography sx={{ fontWeight: 600 }}>No API apps yet</Typography>
            <Typography variant="body2" color="text.secondary">
              Create an app to get a client ID. Other software uses it to get access tokens.
            </Typography>
          </Box>
        )}
        {apps.data && apps.data.length > 0 && (
          <TableContainer>
            <Table aria-label="API apps">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Type</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Acts as</TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Scopes</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Last used</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {apps.data.map((a) => {
                  const summary = scopes.data ? describeScopes(a.scopes, scopes.data) : [];
                  return (
                    <TableRow key={a.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/settings/api-apps/${a.id}`)}>
                      <TableCell>
                        <Link component={RouterLink} to={`/settings/api-apps/${a.id}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 600 }}>{a.name}</Link>
                        {a.description && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{a.description}</Typography>}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={a.active ? 'Active' : 'Disabled'} color={a.active ? 'success' : 'default'} variant="outlined" />
                      </TableCell>
                      <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, whiteSpace: 'nowrap' }}>{TYPE_LABELS[a.type]}</TableCell>
                      <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                        {a.role ? `Itself (${a.role.displayName})` : ''}
                        {a.role && a.redirectUris.length > 0 ? ', or ' : ''}
                        {a.redirectUris.length > 0 && `${a.role ? 'p' : 'P'}eople who approve it (${a.grantCount})`}
                      </TableCell>
                      <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' }, maxWidth: 360 }}>
                        <Typography variant="body2" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={summary.join('\n')}>
                          {summary.slice(0, 2).join(' · ')}{summary.length > 2 ? ` · +${summary.length - 2} more` : ''}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}>{formatWhen(a.lastUsedAt)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
      <ApiAppDialog
        open={creating}
        app={null}
        onClose={() => setCreating(false)}
        onCreated={(app) => {
          setCreating(false);
          // A browser / mobile app has no secret to show: open it straight away.
          if (app.secret) setCreated(app);
          else navigate(`/settings/api-apps/${app.id}`);
        }}
      />
      {created?.secret && (
        <SecretDialog
          open
          title={`${created.name} is ready`}
          clientId={created.clientId}
          secret={created.secret}
          onClose={() => {
            const id = created.id;
            setCreated(null);
            navigate(`/settings/api-apps/${id}`);
          }}
        />
      )}
    </>
  );
}
