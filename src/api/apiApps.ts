/** API apps (Phase 10): /api-apps. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { ApiApp, ApiAppWithSecret, AppGrant, AuthorizeRequest, ConnectedApp, NewSecret, ScopeResource } from './types';

export interface ApiAppPayload {
  name?: string;
  description?: string | null;
  /** Create only; the type cannot change. */
  type?: 'server' | 'public';
  scopes?: string[];
  roleId?: string;
  redirectUris?: string[];
  allowedOrigins?: string[];
  rateLimit?: number;
  active?: boolean;
}

export const useApiApps = (enabled = true) =>
  useQuery({ queryKey: ['api-apps', 'list'], queryFn: async () => (await api.get<{ data: ApiApp[] }>('/api-apps')).data.data, enabled });

export const useApiApp = (id: string | undefined) =>
  useQuery({ queryKey: ['api-apps', 'one', id], queryFn: async () => (await api.get<ApiApp>(`/api-apps/${id}`)).data, enabled: !!id });

export const useApiScopes = () =>
  useQuery({ queryKey: ['api-apps', 'scopes'], queryFn: async () => (await api.get<{ data: ScopeResource[] }>('/api-apps/scopes')).data.data });

function useInvalidateApps() {
  const qc = useQueryClient();
  // The app user shows in the user directory, and changes are audited.
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['api-apps'] }), qc.invalidateQueries({ queryKey: ['users'] })]);
}

export const useCreateApiApp = () => {
  const invalidate = useInvalidateApps();
  return useMutation({ mutationFn: (p: ApiAppPayload) => api.post<ApiAppWithSecret>('/api-apps', p).then((r) => r.data), onSuccess: invalidate });
};

export const useUpdateApiApp = () => {
  const invalidate = useInvalidateApps();
  return useMutation({ mutationFn: ({ id, ...p }: ApiAppPayload & { id: string }) => api.patch<ApiApp>(`/api-apps/${id}`, p).then((r) => r.data), onSuccess: invalidate });
};

export const useDeleteApiApp = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api-apps/${id}`).then((r) => r.data),
    // Refresh the list and the directory, but not the deleted app's own page, which would answer 404.
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['api-apps', 'list'] }), qc.invalidateQueries({ queryKey: ['users'] })]),
  });
};

export const useCreateSecret = () => {
  const invalidate = useInvalidateApps();
  return useMutation({ mutationFn: (id: string) => api.post<NewSecret>(`/api-apps/${id}/secrets`).then((r) => r.data), onSuccess: invalidate });
};

export const useRevokeSecret = () => {
  const invalidate = useInvalidateApps();
  return useMutation({ mutationFn: ({ id, secretId }: { id: string; secretId: string }) => api.delete<ApiApp>(`/api-apps/${id}/secrets/${secretId}`).then((r) => r.data), onSuccess: invalidate });
};

export const useRevokeTokens = () => {
  const invalidate = useInvalidateApps();
  return useMutation({ mutationFn: (id: string) => api.post<{ revoked: number }>(`/api-apps/${id}/revoke-tokens`).then((r) => r.data), onSuccess: invalidate });
};

export const useAppGrants = (id: string | undefined, enabled = true) =>
  useQuery({ queryKey: ['api-apps', 'grants', id], queryFn: async () => (await api.get<{ data: AppGrant[] }>(`/api-apps/${id}/grants`)).data.data, enabled: !!id && enabled });

export const useRevokeAppGrant = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, grantId }: { id: string; grantId: string }) => api.delete(`/api-apps/${id}/grants/${grantId}`).then((r) => r.data),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['api-apps'] }), qc.invalidateQueries({ queryKey: ['connected-apps'] })]),
  });
};

/** Profile → Connected apps: the apps the signed-in person approved. */
export const useConnectedApps = () =>
  useQuery({ queryKey: ['connected-apps'], queryFn: async () => (await api.get<{ data: ConnectedApp[] }>('/oauth/grants')).data.data });

export const useRevokeConnectedApp = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/oauth/grants/${id}`).then((r) => r.data),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['connected-apps'] }), qc.invalidateQueries({ queryKey: ['api-apps'] })]),
  });
};

/** The consent page's request, keyed by its query string. Never retried: a code request is one-off. */
export const useAuthorizeRequest = (search: string) =>
  useQuery({
    queryKey: ['oauth', 'authorize', search],
    queryFn: async () => (await api.get<AuthorizeRequest>(`/oauth/authorize${search}`)).data,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

export const useAuthorizeDecision = () =>
  useMutation({
    mutationFn: (body: Record<string, string> & { decision: 'allow' | 'deny' }) => api.post<{ redirectTo: string }>('/oauth/authorize', body).then((r) => r.data),
  });
