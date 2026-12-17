import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Button, Card, CardContent, FormControlLabel, LinearProgress, Link, Stack, Switch, TextField, Typography } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { errorMessage } from '../../api/client';
import { useOrganization, useUpdateOrganization } from '../../api/hooks';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';

export function OrganizationPage() {
  const org = useOrganization();
  const update = useUpdateOrganization();
  const notify = useNotify();
  const { can } = useAuth();
  const [name, setName] = useState('');
  useEffect(() => setName(org.data?.name ?? ''), [org.data?.name]);

  const setApi = async (apiEnabled: boolean) => {
    try {
      await update.mutateAsync({ apiEnabled });
      notify(apiEnabled ? 'API access turned on' : 'API access turned off');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const setFunctions = async (functionsEnabled: boolean) => {
    try {
      await update.mutateAsync({ functionsEnabled });
      notify(functionsEnabled ? 'Functions turned on' : 'Functions turned off');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const save = async () => {
    try {
      await update.mutateAsync({ name: name.trim() });
      notify('Organization updated');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <PageHeader title="Organization" subtitle="Settings for your company workspace." />
      {org.isLoading && <LinearProgress />}
      {org.isError && <Alert severity="error">{errorMessage(org.error)}</Alert>}
      {org.data && (
        <Card variant="outlined" sx={{ maxWidth: 640 }}>
          <CardContent>
            <Stack spacing={3}>
              <TextField label="Company name" value={name} onChange={(e) => setName(e.target.value)} error={name.trim().length < 2} helperText={name.trim().length < 2 ? 'At least 2 characters' : ' '} />
              <Stack direction="row" spacing={4}>
                <Box>
                  <Typography variant="caption" color="text.secondary">Workspace ID</Typography>
                  <Typography sx={{ fontFamily: 'monospace' }}>{org.data.slug}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Users</Typography>
                  <Typography>{org.data.userCount}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Created</Typography>
                  <Typography>{new Date(org.data.createdAt).toLocaleDateString()}</Typography>
                </Box>
              </Stack>
              <Box>
                <Button variant="contained" onClick={save} loading={update.isPending} disabled={name.trim() === org.data.name || name.trim().length < 2}>
                  Save
                </Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      )}
      {org.data && (
        <Card variant="outlined" sx={{ maxWidth: 640, mt: 2 }}>
          <CardContent>
            <Typography variant="h6" component="h2">API access</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Lets your API apps call the RifCRM API. Turning it off rejects every app token at once; people using RifCRM are not affected.
              {can('api_apps:read') && <> Manage the apps in <Link component={RouterLink} to="/settings/api-apps">API apps</Link>.</>}
            </Typography>
            <FormControlLabel
              control={<Switch checked={org.data.apiEnabled} disabled={update.isPending} onChange={(e) => setApi(e.target.checked)} />}
              label={org.data.apiEnabled ? 'On' : 'Off'}
            />
          </CardContent>
        </Card>
      )}
      {org.data && (
        <Card variant="outlined" sx={{ maxWidth: 640, mt: 2 }}>
          <CardContent>
            <Typography variant="h6" component="h2">Functions</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Lets workflows run your functions. Turning it off stops every function at once: their runs are skipped until you turn it back on.
              {can('functions:read') && <> Manage them in <Link component={RouterLink} to="/settings/automation?tab=functions">Automation → Functions</Link>.</>}
            </Typography>
            <FormControlLabel
              control={<Switch checked={org.data.functionsEnabled} disabled={update.isPending} onChange={(e) => setFunctions(e.target.checked)} />}
              label={org.data.functionsEnabled ? 'On' : 'Off'}
              slotProps={{ typography: { component: 'span' } }}
            />
          </CardContent>
        </Card>
      )}
    </>
  );
}
