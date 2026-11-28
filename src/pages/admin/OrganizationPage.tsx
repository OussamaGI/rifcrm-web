import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, LinearProgress, Stack, TextField, Typography } from '@mui/material';
import { errorMessage } from '../../api/client';
import { useOrganization, useUpdateOrganization } from '../../api/hooks';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';

export function OrganizationPage() {
  const org = useOrganization();
  const update = useUpdateOrganization();
  const notify = useNotify();
  const [name, setName] = useState('');
  useEffect(() => setName(org.data?.name ?? ''), [org.data?.name]);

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
    </>
  );
}
