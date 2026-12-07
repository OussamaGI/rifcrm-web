import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert, Button, Card, Chip, Link, LinearProgress, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import { errorMessage } from '../../../api/client';
import { useBuilderModules, useSaveModule } from '../../../api/builder';
import type { BuilderModule } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { useNotify } from '../../../components/Notifier';
import { PageHeader } from '../../../components/PageHeader';
import { ModuleIcon } from '../../../crm/ModuleIcon';
import { ModuleCreateDialog } from './ModuleCreateDialog';

/** Module builder home: every module of the organization, standard and custom. */
export function ModulesPage() {
  const { can } = useAuth();
  const modules = useBuilderModules();
  const save = useSaveModule();
  const notify = useNotify();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  const toggle = async (m: BuilderModule) => {
    try {
      await save.mutateAsync({ name: m.name, payload: { isEnabled: !m.isEnabled } });
      notify(`${m.displayName} ${m.isEnabled ? 'disabled' : 'enabled'}`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="Modules & Fields"
        subtitle="Add custom modules, and customize the fields and layout of every module."
        actions={can('modules:create') && <Button variant="contained" startIcon={<Add />} onClick={() => setCreating(true)}>New module</Button>}
      />
      <Card>
        {modules.isLoading && <LinearProgress />}
        {modules.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(modules.error)}</Alert>}
        <TableContainer>
          <Table aria-label="Modules">
            <TableHead>
              <TableRow>
                <TableCell>Module</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>API name</TableCell>
                <TableCell align="right">Fields</TableCell>
                <TableCell align="right">Records</TableCell>
                <TableCell align="center">Enabled</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {modules.data?.map((m) => (
                <TableRow key={m.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/settings/modules/${m.name}`)}>
                  <TableCell>
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                      <ModuleIcon name={m.icon} color={m.isEnabled ? 'primary' : 'disabled'} />
                      <div>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Link component={RouterLink} to={`/settings/modules/${m.name}`} underline="hover" sx={{ fontWeight: 600 }} onClick={(e) => e.stopPropagation()}>
                            {m.displayName}
                          </Link>
                          <Chip size="small" variant="outlined" label={m.isSystem ? 'Standard' : 'Custom'} color={m.isSystem ? 'default' : 'primary'} />
                        </Stack>
                        {m.description && <Typography variant="body2" color="text.secondary">{m.description}</Typography>}
                      </div>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, fontFamily: 'monospace' }}>{m.name}</TableCell>
                  <TableCell align="right">{m.fields.length}</TableCell>
                  <TableCell align="right">{m.recordCount}</TableCell>
                  <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                    <Tooltip title={m.isSystem ? 'Standard modules are always enabled' : m.isEnabled ? 'Disable (hides the module and its records)' : 'Enable'}>
                      <span>
                        <Switch checked={m.isEnabled} disabled={m.isSystem || !can('modules:update') || save.isPending} onChange={() => toggle(m)}
                          slotProps={{ input: { 'aria-label': `${m.displayName} enabled` } }} />
                      </span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        New modules are visible to Admins only. Grant access to other roles in <Link component={RouterLink} to="/settings/roles">Roles &amp; Permissions</Link>.
      </Typography>

      <ModuleCreateDialog open={creating} onClose={() => setCreating(false)} onCreated={(name) => navigate(`/settings/modules/${name}`)} />
    </>
  );
}
