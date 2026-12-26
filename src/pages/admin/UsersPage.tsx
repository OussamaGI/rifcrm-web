import { Link as RouterLink } from 'react-router';
import { assignmentNote, useAssignmentUsage } from '../../api/assignment';
import { useDeferredValue, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, IconButton, InputAdornment, LinearProgress, Menu, MenuItem, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TablePagination, TableRow, TableSortLabel, TextField, Typography,
} from '@mui/material';
import PersonAddAlt from '@mui/icons-material/PersonAddAlt';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import MoreVert from '@mui/icons-material/MoreVert';
import Search from '@mui/icons-material/Search';
import { errorMessage } from '../../api/client';
import { downloadUsersCsv, useDeleteUser, useResendInvite, useRoles, useUpdateUser, useUsers } from '../../api/hooks';
import type { User } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { Can } from '../../auth/guards';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { StatusChip } from '../../components/StatusChip';
import { UserAvatar } from '../../components/UserAvatar';
import { fullName } from '../../utils/validation';
import { UserFormDialog } from './UserFormDialog';

type SortKey = 'lastName' | 'email' | 'status' | 'lastLoginAt' | 'createdAt';
const formatDate = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');

export function UsersPage() {
  const { user: me, can } = useAuth();
  const notify = useNotify();
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [roleId, setRoleId] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'lastName', desc: false });
  const deferredSearch = useDeferredValue(search.trim());

  const filters = { search: deferredSearch, status, roleId, sort: `${sort.desc ? '-' : ''}${sort.key}` };
  const users = useUsers({ page: page + 1, limit, ...filters });
  const roles = useRoles(can('roles:read'));

  const [formUser, setFormUser] = useState<User | null | undefined>(undefined); // undefined = closed, null = invite
  const [menu, setMenu] = useState<{ anchor: HTMLElement; user: User } | null>(null);
  const [confirm, setConfirm] = useState<{ user: User; kind: 'deactivate' | 'revoke' } | null>(null);
  const usage = useAssignmentUsage({ userId: confirm?.user.id }, confirm?.kind === 'deactivate' && can('automation:read'));
  const update = useUpdateUser();
  const remove = useDeleteUser();
  const resend = useResendInvite();

  const sortBy = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : false }));
  const header = (key: SortKey, label: string) => (
    <TableSortLabel active={sort.key === key} direction={sort.key === key && sort.desc ? 'desc' : 'asc'} onClick={() => sortBy(key)}>
      {label}
    </TableSortLabel>
  );

  const run = async (fn: () => Promise<unknown>, success: string) => {
    try {
      await fn();
      notify(success);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const target = menu?.user;
  const isSelf = target?.id === me?.id;

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Invite teammates, assign roles and manage access."
        actions={
          <>
            <Can permission="users:export">
              <Button startIcon={<FileDownloadOutlined />} onClick={() => run(() => downloadUsersCsv(filters), 'Export downloaded')}>
                Export
              </Button>
            </Can>
            <Can permission="users:create">
              <Button variant="contained" startIcon={<PersonAddAlt />} onClick={() => setFormUser(null)}>
                Invite user
              </Button>
            </Can>
          </>
        }
      />

      <Card variant="outlined">
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2 }}>
          <TextField
            size="small"
            placeholder="Search name, email, department…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            sx={{ flexGrow: 1 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }, htmlInput: { 'aria-label': 'Search users' } }}
          />
          <TextField select size="small" label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} sx={{ minWidth: 160 }}>
            <MenuItem value="">All statuses</MenuItem>
            <MenuItem value="ACTIVE">Active</MenuItem>
            <MenuItem value="INVITED">Invited</MenuItem>
            <MenuItem value="DISABLED">Deactivated</MenuItem>
          </TextField>
          {roles.data && (
            <TextField select size="small" label="Role" value={roleId} onChange={(e) => { setRoleId(e.target.value); setPage(0); }} sx={{ minWidth: 180 }}>
              <MenuItem value="">All roles</MenuItem>
              {roles.data.map((r) => <MenuItem key={r.id} value={r.id}>{r.displayName}</MenuItem>)}
            </TextField>
          )}
        </Stack>
        {users.isFetching && <LinearProgress />}
        {users.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(users.error)}</Alert>}
        <TableContainer>
          <Table size="medium">
            <TableHead>
              <TableRow>
                <TableCell>{header('lastName', 'Name')}</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{header('email', 'Email')}</TableCell>
                <TableCell>Roles</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Manager</TableCell>
                <TableCell>{header('status', 'Status')}</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>{header('lastLoginAt', 'Last sign-in')}</TableCell>
                <TableCell align="right"><span className="sr-only">Actions</span></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.data?.data.map((u) => (
                <TableRow key={u.id} hover>
                  <TableCell>
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                      <UserAvatar user={u} size={32} />
                      <Box>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{fullName(u)}</Typography>
                          {u.isApp && <Chip size="small" label="App" variant="outlined" />}
                        </Stack>
                        <Typography variant="caption" color="text.secondary">{u.jobTitle ?? u.department ?? ''}</Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{u.email}</TableCell>
                  <TableCell>{u.roles.map((r) => r.displayName).join(', ')}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>{u.manager ? fullName(u.manager) : '—'}</TableCell>
                  <TableCell><StatusChip status={u.status} /></TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>{formatDate(u.lastLoginAt)}</TableCell>
                  <TableCell align="right">
                    {u.isApp ? (
                      u.apiApp && can('api_apps:read') && (
                        <Button size="small" component={RouterLink} to={`/settings/api-apps/${u.apiApp.id}`}>Manage app</Button>
                      )
                    ) : (can('users:update') || can('users:delete') || can('users:create')) && (
                      <IconButton aria-label={`Actions for ${fullName(u)}`} onClick={(e) => setMenu({ anchor: e.currentTarget, user: u })}>
                        <MoreVert />
                      </IconButton>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {users.data?.data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                    No users match your filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={users.data?.meta.total ?? 0}
          page={page}
          rowsPerPage={limit}
          rowsPerPageOptions={[10, 20, 50, 100]}
          onPageChange={(_, p) => setPage(p)}
          onRowsPerPageChange={(e) => { setLimit(Number(e.target.value)); setPage(0); }}
        />
      </Card>

      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        {can('users:update') && target?.status !== 'DISABLED' && (
          <MenuItem onClick={() => { setFormUser(target); setMenu(null); }}>Edit</MenuItem>
        )}
        {can('users:create') && target?.status === 'INVITED' && (
          <MenuItem onClick={() => { setMenu(null); void run(() => resend.mutateAsync(target.id), 'Invitation re-sent'); }}>Resend invitation</MenuItem>
        )}
        {can('users:delete') && target?.status === 'INVITED' && (
          <MenuItem sx={{ color: 'error.main' }} onClick={() => { setConfirm({ user: target, kind: 'revoke' }); setMenu(null); }}>Revoke invitation</MenuItem>
        )}
        {can('users:delete') && target?.status === 'ACTIVE' && !isSelf && (
          <MenuItem sx={{ color: 'error.main' }} onClick={() => { setConfirm({ user: target, kind: 'deactivate' }); setMenu(null); }}>Deactivate</MenuItem>
        )}
        {can('users:update') && target?.status === 'DISABLED' && (
          <MenuItem onClick={() => { setMenu(null); void run(() => update.mutateAsync({ id: target.id, status: 'ACTIVE' }), 'User reactivated'); }}>Reactivate</MenuItem>
        )}
      </Menu>

      <UserFormDialog open={formUser !== undefined} user={formUser} onClose={() => setFormUser(undefined)} />

      <ConfirmDialog
        open={!!confirm}
        destructive
        loading={remove.isPending}
        title={confirm?.kind === 'revoke' ? 'Revoke invitation?' : 'Deactivate user?'}
        message={
          confirm?.kind === 'revoke'
            ? `The invitation for ${confirm.user.email} will stop working.`
            : `${confirm ? fullName(confirm.user) : ''} will be signed out and can no longer sign in. Their direct reports will move to their manager. You can reactivate them later.${assignmentNote(usage.data, 'they leave those pools, and a rule left with nobody to assign to is switched off')}`
        }
        confirmLabel={confirm?.kind === 'revoke' ? 'Revoke' : 'Deactivate'}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && run(() => remove.mutateAsync(confirm.user.id), confirm.kind === 'revoke' ? 'Invitation revoked' : 'User deactivated').then(() => setConfirm(null))}
      />
    </>
  );
}
