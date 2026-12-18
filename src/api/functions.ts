/** Functions (v3, Phase 18): /functions. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { ButtonPressResult, CrmFunction, FunctionCategory, CrmFunctionDetail, FunctionButton, FunctionButtonDef, FunctionRun, FunctionSchedule, FunctionVersion, Paginated } from './types';

export interface FunctionInput {
  name?: string;
  label?: string;
  description?: string | null;
  module?: string | null;
  code?: string;
  domains?: string[];
  active?: boolean;
  schedule?: FunctionSchedule | null;
  button?: FunctionButtonDef | null;
}

/** Only when creating: the category is fixed afterwards (FN-15). */
export interface NewFunctionInput extends FunctionInput {
  name: string;
  label: string;
  category: FunctionCategory;
}

export const useFunctions = (enabled = true) =>
  useQuery({ queryKey: ['functions', 'list'], queryFn: async () => (await api.get<{ data: CrmFunction[] }>('/functions')).data.data, enabled });

export const useFunction = (id: string | undefined) =>
  useQuery({ queryKey: ['functions', 'one', id], queryFn: async () => (await api.get<CrmFunctionDetail>(`/functions/${id}`)).data, enabled: !!id });

/** Declarations for the editor's autocomplete; they change only with the organization's fields. */
export const useFunctionTypes = () =>
  useQuery({ queryKey: ['functions', 'types'], queryFn: async () => (await api.get<string>('/functions/types', { responseType: 'text' })).data, staleTime: 5 * 60_000 });

export const useFunctionVersions = (id: string | undefined, enabled = true) =>
  useQuery({ queryKey: ['functions', 'versions', id], queryFn: async () => (await api.get<{ data: FunctionVersion[] }>(`/functions/${id}/versions`)).data.data, enabled: !!id && enabled });

export const useFunctionRuns = (id: string | undefined, params: { page: number; limit: number; status?: string; test?: string }) =>
  useQuery({
    queryKey: ['functions', 'runs', id, params],
    queryFn: async () => (await api.get<Paginated<FunctionRun>>(`/functions/${id}/runs`, { params: { ...params, status: params.status || undefined, test: params.test || undefined } })).data,
    enabled: !!id,
  });

export const useFunctionRun = (id: string | undefined, runId: string | null) =>
  useQuery({ queryKey: ['functions', 'run', id, runId], queryFn: async () => (await api.get<FunctionRun>(`/functions/${id}/runs/${runId}`)).data, enabled: !!id && !!runId });

function useInvalidate() {
  const qc = useQueryClient();
  // Workflows show which functions they run, and their editor lists published functions.
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['functions'] }), qc.invalidateQueries({ queryKey: ['automation'] })]);
}

export const useCreateFunction = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (input: NewFunctionInput) => api.post<CrmFunctionDetail>('/functions', input).then((r) => r.data), onSuccess: invalidate });
};

export const useUpdateFunction = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: FunctionInput & { id: string }) => api.patch<CrmFunctionDetail>(`/functions/${id}`, input).then((r) => r.data),
    onSuccess: (fn) => {
      qc.setQueryData(['functions', 'one', fn.id], fn);
      return qc.invalidateQueries({ queryKey: ['functions', 'list'] });
    },
  });
};

export const useDeleteFunction = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api.delete(`/functions/${id}`).then((r) => r.data), onSuccess: () => qc.invalidateQueries({ queryKey: ['functions', 'list'] }) });
};

export const usePublishFunction = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: ({ id, note }: { id: string; note?: string | null }) => api.post<CrmFunctionDetail>(`/functions/${id}/publish`, { note }).then((r) => r.data), onSuccess: invalidate });
};

export const useRestoreVersion = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: ({ id, version }: { id: string; version: number }) => api.post<CrmFunctionDetail>(`/functions/${id}/versions/${version}/restore`).then((r) => r.data), onSuccess: invalidate });
};

export const useSetSecret = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: ({ id, name, value }: { id: string; name: string; value: string }) => api.put<CrmFunctionDetail>(`/functions/${id}/secrets/${name}`, { value }).then((r) => r.data), onSuccess: invalidate });
};

export const useDeleteSecret = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => api.delete<CrmFunctionDetail>(`/functions/${id}/secrets/${name}`).then((r) => r.data), onSuccess: invalidate });
};

export const useTestFunction = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, recordId, input }: { id: string; recordId?: string | null; input?: Record<string, unknown> }) =>
      api.post<FunctionRun>(`/functions/${id}/test`, { recordId: recordId || null, input }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['functions', 'runs'] }),
  });
};

/** Buttons of a module's functions this person sees on its records (FN-13). */
export const useFunctionButtons = (module: string | undefined) =>
  useQuery({ queryKey: ['functions', 'buttons', module], queryFn: async () => (await api.get<{ data: FunctionButton[] }>('/functions/buttons', { params: { module } })).data.data, enabled: !!module, staleTime: 60_000 });

export const usePressButton = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ functionId, recordId, input }: { functionId: string; recordId: string; input: Record<string, unknown> }) =>
      api.post<ButtonPressResult>(`/functions/${functionId}/press`, { recordId, input }).then((r) => r.data),
    // The function may have changed this record and others.
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['records'] }), qc.invalidateQueries({ queryKey: ['functions', 'runs'] })]),
  });
};

