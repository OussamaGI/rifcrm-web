import { useState } from 'react';
import { assignmentNote, useAssignmentUsage } from '../../api/assignment';
import { Alert, Button, Card, Chip, IconButton, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { errorMessage } from '../../api/client';
import { useDeleteRole, useRoles } from '../../api/hooks';
import type { Role } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { Can } from '../../auth/guards';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { RoleEditorDialog } from './RoleEditorDialog';

const summary = (r: Role) => (r.permissions.includes('*') ? 'Full access' : `${r.permissions.length} permission${r.permissions.length === 1 ? '' : 's'}`);

export function RolesPage() {
  const { can } = useAuth();
  const roles = useRoles();
  const remove = useDeleteRole();
  const notify = useNotify();
  const [editing, setEditing] = useState<{ role: Role | null; readOnly: boolean } | null>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);
  const usage = useAssignmentUsage({ roleId: deleting?.id }, !!deleting && can('automation:read'));

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        subtitle="Define what each role can see and do. Users can hold several roles; permissions combine."
        actions={
          <Can permission="roles:create">
            <Button variant="contained" startIcon={<Add />} onClick={() => setEditing({ role: null, readOnly: false })}>New role</Button>
          </Can>
        }
      />
      <Card variant="outlined">
        {roles.isLoading && <LinearProgress />}
        {roles.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(roles.error)}</Alert>}
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Role</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Inherits from</TableCell>
                <TableCell>Access</TableCell>
                <TableCell align="right">Users</TableCell>
                <TableCell align="right"><span className="sr-only">Actions</span></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {roles.data?.map((r) => {
                const locked = r.isSystem && r.name === 'admin';
                const editable = can('roles:update') && !locked;
                return (
                  <TableRow key={r.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography sx={{ fontWeight: 600 }}>{r.displayName}</Typography>
                        {r.isSystem && <Chip size="small" label="System" variant="outlined" />}
                      </Stack>
                      <Typography variant="body2" color="text.secondary">{r.description}</Typography>
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{r.parent?.displayName ?? '—'}</TableCell>
                    <TableCell>{summary(r)}</TableCell>
                    <TableCell align="right">{r.userCount}</TableCell>
                    <TableCell align="right">
                      <Tooltip title={editable ? 'Edit' : 'View'}>
                        <IconButton aria-label={`${editable ? 'Edit' : 'View'} ${r.displayName}`} onClick={() => setEditing({ role: r, readOnly: !editable })}>
                          {editable ? <EditOutlined /> : <VisibilityOutlined />}
                        </IconButton>
                      </Tooltip>
                      {can('roles:delete') && !r.isSystem && (
                        <Tooltip title={r.userCount ? 'Reassign its users before deleting' : 'Delete'}>
                          <span>
                            <IconButton aria-label={`Delete ${r.displayName}`} disabled={r.userCount > 0} onClick={() => setDeleting(r)}>
                              <DeleteOutline />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <RoleEditorDialog open={!!editing} role={editing?.role} readOnly={editing?.readOnly} roles={roles.data ?? []} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        destructive
        title="Delete role?"
        message={`"${deleting?.displayName}" will be permanently deleted.${assignmentNote(usage.data, 'it leaves those pools, and a rule left with nobody to assign to is switched off')}`}
        confirmLabel="Delete"
        loading={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(deleting!.id);
            notify('Role deleted');
          } catch (err) {
            notify(errorMessage(err), 'error');
          }
          setDeleting(null);
        }}
      />
    </>
  );
}
