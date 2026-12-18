import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { errorMessage } from '../../api/client';
import { usePermissionCatalog, useSaveRole } from '../../api/hooks';
import type { Role } from '../../api/types';
import { useNotify } from '../../components/Notifier';
import { compact, effectivePermissions, expand } from './permissionMatrix';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';

const ACTIONS = ['create', 'read', 'update', 'delete', 'export', 'view_all', 'invoke'] as const;
const ACTION_LABEL: Record<string, string> = { view_all: 'View all' };
const ACTION_HELP: Record<string, string> = {
  read: 'See own records and those of direct and indirect reports',
  view_all: 'See every record in the organization, not just your team’s',
  invoke: 'Functions: let API apps call function endpoints',
};

interface Props {
  open: boolean;
  role?: Role | null; // null/undefined = create
  roles: Role[];
  readOnly?: boolean;
  onClose: () => void;
}

export function RoleEditorDialog({ open, role, roles, readOnly, onClose }: Props) {
  const fullScreen = useFullScreenDialog();
  const catalog = usePermissionCatalog();
  const save = useSaveRole();
  const notify = useNotify();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !catalog.data) return;
    setName(role?.name ?? '');
    setDisplayName(role?.displayName ?? '');
    setDescription(role?.description ?? '');
    setParentId(role?.parentId ?? '');
    setSelected(expand(role?.permissions ?? [], catalog.data));
    setError(null);
  }, [open, role, catalog.data]);

  const inherited = useMemo(
    () => (catalog.data ? expand(effectivePermissions(parentId || null, roles), catalog.data) : new Set<string>()),
    [parentId, roles, catalog.data],
  );
  // A role cannot inherit from itself or any role that (transitively) inherits from it.
  const parentOptions = roles.filter((r) => r.id !== role?.id && !(role && effectivePermissionsChain(r.id, roles).includes(role.id)));

  const toggle = (perm: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(perm)) next.delete(perm);
      else next.add(perm);
      return next;
    });
  const toggleRow = (resource: string, actions: string[]) =>
    setSelected((s) => {
      const next = new Set(s);
      const all = actions.every((a) => next.has(`${resource}:${a}`) || inherited.has(`${resource}:${a}`));
      actions.forEach((a) => (all ? next.delete(`${resource}:${a}`) : next.add(`${resource}:${a}`)));
      return next;
    });

  const nameValid = /^[a-z][a-z0-9_]{1,49}$/.test(name);
  const onSave = async () => {
    setError(null);
    if (!displayName.trim()) return setError('Display name is required');
    if (!role && !nameValid) return setError('System name must be 2-50 lowercase letters, numbers or underscores, starting with a letter');
    try {
      await save.mutateAsync({
        id: role?.id,
        ...(role ? {} : { name }),
        displayName: displayName.trim(),
        description: description.trim() || undefined,
        parentId: parentId || null,
        permissions: compact(selected, catalog.data ?? []),
      });
      notify(role ? 'Role updated' : 'Role created');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const groups = [
    { title: 'Administration', items: catalog.data?.filter((c) => c.group === 'system') ?? [] },
    { title: 'CRM modules', items: catalog.data?.filter((c) => c.group === 'crm') ?? [] },
    { title: 'Custom modules', items: catalog.data?.filter((c) => c.group === 'custom') ?? [] },
  ].filter((g) => g.items.length > 0);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen}>
      <DialogTitle>{readOnly ? role?.displayName : role ? `Edit role: ${role.displayName}` : 'New role'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {readOnly && role?.name === 'admin' && <Alert severity="info">The Admin role always has full access and cannot be changed.</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Display name" fullWidth value={displayName} onChange={(e) => setDisplayName(e.target.value)} disabled={readOnly}
              onBlur={() => !role && !name && setName(displayName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''))} />
            <TextField label="System name" fullWidth value={name} onChange={(e) => setName(e.target.value)} disabled={!!role}
              error={!role && name.length > 0 && !nameValid} helperText={role ? 'Cannot be changed' : 'e.g. senior_sales_rep'} />
          </Stack>
          <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} disabled={readOnly} multiline minRows={1} />
          <TextField select label="Inherits permissions from" value={parentId} onChange={(e) => setParentId(e.target.value)} disabled={readOnly}
            helperText="Users with this role also get every permission of the parent role.">
            <MenuItem value="">None</MenuItem>
            {parentOptions.map((r) => <MenuItem key={r.id} value={r.id}>{r.displayName}</MenuItem>)}
          </TextField>

          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Table size="small" aria-label="Permission matrix">
              <TableHead>
                <TableRow>
                  <TableCell>Resource</TableCell>
                  {ACTIONS.map((a) => (
                    <TableCell key={a} align="center" sx={{ textTransform: 'capitalize', whiteSpace: 'nowrap' }}>
                      {ACTION_HELP[a] ? <Tooltip title={ACTION_HELP[a]}><span>{ACTION_LABEL[a] ?? a}</span></Tooltip> : (ACTION_LABEL[a] ?? a)}
                    </TableCell>
                  ))}
                  <TableCell align="center">All</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {groups.map((g) => [
                  <TableRow key={g.title}>
                    <TableCell colSpan={7} sx={{ bgcolor: 'action.hover' }}>
                      <Typography variant="overline">{g.title}</Typography>
                    </TableCell>
                  </TableRow>,
                  ...g.items.map(({ resource, label, actions }) => {
                    const rowAll = actions.every((a) => selected.has(`${resource}:${a}`) || inherited.has(`${resource}:${a}`));
                    return (
                      <TableRow key={resource} hover>
                        <TableCell>{label}</TableCell>
                        {ACTIONS.map((a) => {
                          const perm = `${resource}:${a}`;
                          if (!actions.includes(a)) return <TableCell key={a} align="center" sx={{ color: 'text.disabled' }}>—</TableCell>;
                          const isInherited = inherited.has(perm);
                          const box = (
                            <Checkbox size="small" checked={isInherited || selected.has(perm)} disabled={readOnly || isInherited}
                              onChange={() => toggle(perm)} slotProps={{ input: { 'aria-label': `${label} ${ACTION_LABEL[a] ?? a}` } }} />
                          );
                          return (
                            <TableCell key={a} align="center" padding="checkbox">
                              {isInherited ? <Tooltip title="Inherited from parent role"><span>{box}</span></Tooltip> : box}
                            </TableCell>
                          );
                        })}
                        <TableCell align="center" padding="checkbox">
                          <Checkbox size="small" checked={rowAll} disabled={readOnly} onChange={() => toggleRow(resource, [...actions])}
                            slotProps={{ input: { 'aria-label': `All ${label} permissions` } }} />
                        </TableCell>
                      </TableRow>
                    );
                  }),
                ])}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</Button>
        {!readOnly && <Button variant="contained" onClick={onSave} loading={save.isPending}>Save role</Button>}
      </DialogActions>
    </Dialog>
  );
}

/** IDs in a role's parent chain, starting with the role itself. */
function effectivePermissionsChain(roleId: string, roles: Role[]): string[] {
  const byId = new Map(roles.map((r) => [r.id, r]));
  const chain: string[] = [];
  for (let cur = byId.get(roleId); cur && !chain.includes(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined) chain.push(cur.id);
  return chain;
}
