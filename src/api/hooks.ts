import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { AuditLog, HierarchyNode, Organization, Paginated, PermissionResource, Role, User } from './types';

// ---------------------------------------------------------------- Users
export interface UserFilters {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  roleId?: string;
  sort?: string;
}

const clean = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined));

export const useUsers = (filters: UserFilters) =>
  useQuery({
    queryKey: ['users', filters],
    queryFn: async () => (await api.get<Paginated<User>>('/users', { params: clean(filters) })).data,
    placeholderData: keepPreviousData,
  });

/** All non-deactivated users, for pickers (e.g. manager select). */
export const useUserOptions = () =>
  useQuery({
    queryKey: ['users', 'options'],
    queryFn: async () => {
      const [active, invited] = await Promise.all([
        api.get<Paginated<User>>('/users', { params: { limit: 100, status: 'ACTIVE', sort: 'firstName' } }),
        api.get<Paginated<User>>('/users', { params: { limit: 100, status: 'INVITED', sort: 'firstName' } }),
      ]);
      return [...active.data.data, ...invited.data.data];
    },
  });

export interface InvitePayload {
  email: string;
  firstName: string;
  lastName: string;
  roleIds: string[];
  managerId?: string | null;
  department?: string;
  jobTitle?: string;
}

export type UserUpdatePayload = Partial<{
  firstName: string;
  lastName: string;
  phone: string | null;
  department: string | null;
  jobTitle: string | null;
  status: 'ACTIVE' | 'DISABLED';
  roleIds: string[];
  managerId: string | null;
}>;

function useInvalidate(...keys: string[]) {
  const qc = useQueryClient();
  return () => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

export const useInviteUser = () => {
  const invalidate = useInvalidate('users', 'hierarchy', 'roles');
  return useMutation({ mutationFn: (p: InvitePayload) => api.post<User>('/users', p).then((r) => r.data), onSuccess: invalidate });
};

export const useUpdateUser = () => {
  const invalidate = useInvalidate('users', 'hierarchy', 'roles');
  return useMutation({
    mutationFn: ({ id, ...p }: UserUpdatePayload & { id: string }) => api.patch<User>(`/users/${id}`, p).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDeleteUser = () => {
  const invalidate = useInvalidate('users', 'hierarchy', 'roles');
  return useMutation({ mutationFn: (id: string) => api.delete(`/users/${id}`).then((r) => r.data), onSuccess: invalidate });
};

export const useResendInvite = () => useMutation({ mutationFn: (id: string) => api.post(`/users/${id}/resend-invite`) });

export async function downloadUsersCsv(filters: Omit<UserFilters, 'page' | 'limit'>) {
  const res = await api.get<Blob>('/users/export', { params: clean(filters), responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href: url, download: `users-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------- Roles
export const useRoles = (enabled = true) =>
  useQuery({ queryKey: ['roles'], queryFn: async () => (await api.get<{ data: Role[] }>('/roles')).data.data, enabled });

export const usePermissionCatalog = () =>
  useQuery({
    queryKey: ['roles', 'catalog'],
    queryFn: async () => (await api.get<{ data: PermissionResource[] }>('/roles/permissions')).data.data,
    staleTime: Infinity,
  });

export interface RolePayload {
  name?: string;
  displayName: string;
  description?: string;
  permissions: string[];
  parentId?: string | null;
}

export const useSaveRole = () => {
  const invalidate = useInvalidate('roles');
  return useMutation({
    mutationFn: ({ id, ...p }: RolePayload & { id?: string }) =>
      (id ? api.patch<Role>(`/roles/${id}`, p) : api.post<Role>('/roles', p)).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDeleteRole = () => {
  const invalidate = useInvalidate('roles');
  return useMutation({ mutationFn: (id: string) => api.delete(`/roles/${id}`), onSuccess: invalidate });
};

// ---------------------------------------------------------------- Hierarchy
export const useHierarchy = () =>
  useQuery({ queryKey: ['hierarchy'], queryFn: async () => (await api.get<{ data: HierarchyNode[] }>('/hierarchy')).data.data });

export const useSetManager = () => {
  const invalidate = useInvalidate('hierarchy', 'users');
  return useMutation({
    mutationFn: ({ userId, managerId }: { userId: string; managerId: string | null }) => api.put(`/hierarchy/${userId}/manager`, { managerId }),
    onSuccess: invalidate,
  });
};

// ---------------------------------------------------------------- Organization & audit
export const useOrganization = () =>
  useQuery({ queryKey: ['organization'], queryFn: async () => (await api.get<Organization>('/organization')).data });

export const useUpdateOrganization = () => {
  const invalidate = useInvalidate('organization');
  return useMutation({ mutationFn: (p: { name?: string; apiEnabled?: boolean; functionsEnabled?: boolean }) => api.patch<Organization>('/organization', p).then((r) => r.data), onSuccess: invalidate });
};

export const useAuditLogs = (params: { page: number; limit: number; action?: string; entityType?: string; appId?: string }) =>
  useQuery({
    queryKey: ['audit', params],
    queryFn: async () => (await api.get<Paginated<AuditLog>>('/audit-logs', { params: clean(params) })).data,
    placeholderData: keepPreviousData,
  });
