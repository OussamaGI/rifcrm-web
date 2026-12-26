/** Assignment rules (Phase 24): /automation/assignment-rules and the bulk action. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { AssignmentHistoryItem, AssignmentRule, BulkAssignResult, Paginated, ViewFilter } from './types';

export interface AssignmentEntryInput {
  id?: string;
  name?: string | null;
  match: 'all' | 'any';
  conditions: ViewFilter[];
  users: { userId: string; paused: boolean }[];
  roleIds: string[];
}

export interface AssignmentRuleInput {
  name: string;
  description?: string | null;
  module: string;
  isActive?: boolean;
  entries: AssignmentEntryInput[];
}
export type AssignmentRuleChanges = Partial<Omit<AssignmentRuleInput, 'module'>>;

function useInvalidate() {
  const qc = useQueryClient();
  // Forms read the active rule from the module definitions ("Assigned by the rules").
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['assignment'] }), qc.invalidateQueries({ queryKey: ['modules'] })]);
}

export const useAssignmentRules = (filter: { module?: string } = {}, enabled = true) =>
  useQuery({
    queryKey: ['assignment', 'list', filter],
    queryFn: async () => (await api.get<{ data: AssignmentRule[] }>('/automation/assignment-rules', { params: filter })).data.data,
    enabled,
  });

export const useAssignmentRule = (id: string | undefined) =>
  useQuery({ queryKey: ['assignment', 'one', id], queryFn: async () => (await api.get<AssignmentRule>(`/automation/assignment-rules/${id}`)).data, enabled: !!id });

export const useAssignmentHistory = (id: string | undefined, page: number) =>
  useQuery({
    queryKey: ['assignment', 'history', id, page],
    queryFn: async () => (await api.get<Paginated<AssignmentHistoryItem>>(`/automation/assignment-rules/${id}/history`, { params: { page, limit: 20 } })).data,
    enabled: !!id,
  });

/** The rules that name a user, a role or a field (for confirmations). */
export const useAssignmentUsage = (params: { userId?: string; roleId?: string; module?: string; field?: string }, enabled = true) =>
  useQuery({
    queryKey: ['assignment', 'usage', params],
    queryFn: async () => (await api.get<{ rules: string[] }>('/automation/assignment-rules/usage', { params })).data.rules,
    enabled,
  });

export const useSaveAssignmentRule = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: (AssignmentRuleInput | AssignmentRuleChanges) & { id?: string }) =>
      (id ? api.patch<AssignmentRule>(`/automation/assignment-rules/${id}`, body) : api.post<AssignmentRule>('/automation/assignment-rules', body)).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDuplicateAssignmentRule = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.post<AssignmentRule>(`/automation/assignment-rules/${id}/duplicate`).then((r) => r.data), onSuccess: invalidate });
};

export const useDeleteAssignmentRule = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.delete(`/automation/assignment-rules/${id}`).then((r) => r.data), onSuccess: invalidate });
};

export const useStartOver = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, entryId }: { id: string; entryId: string }) => api.post<AssignmentRule>(`/automation/assignment-rules/${id}/entries/${entryId}/start-over`).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useBulkAssign = (module: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.post<BulkAssignResult>(`/${module}/bulk-assign`, { ids }).then((r) => r.data),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['records'] }), qc.invalidateQueries({ queryKey: ['assignment'] })]),
  });
};

/** " Assignment rules that use it: “A”, “B”; …" for confirmations (AUT-27), or "". */
export const assignmentNote = (rules: string[] | undefined, effect: string) =>
  rules?.length ? ` Assignment rules that use it: ${rules.map((r) => `“${r}”`).join(', ')}; ${effect}.` : '';
