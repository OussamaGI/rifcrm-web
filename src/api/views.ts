/** Custom list views (UX-18): GET/POST /views, PATCH/DELETE /views/{id}. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { ListView, ViewFilter, ViewVisibility } from './types';

export interface ViewPayload {
  name?: string;
  description?: string | null;
  columns?: string[];
  filters?: ViewFilter[];
  sort?: string | null;
  visibility?: ViewVisibility;
  roleIds?: string[];
}

export const useViews = (module: string) =>
  useQuery({
    queryKey: ['views', module],
    queryFn: async () => (await api.get<{ data: ListView[] }>('/views', { params: { module } })).data.data,
  });

/** Saving or deleting a view changes the list of views and what the list shows. */
function useInvalidateViews(module: string) {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['views', module] }), qc.invalidateQueries({ queryKey: ['records', module] })]);
}

export const useSaveView = (module: string) => {
  const invalidate = useInvalidateViews(module);
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: ViewPayload }) =>
      id ? (await api.patch<ListView>(`/views/${id}`, payload)).data : (await api.post<ListView>('/views', { ...payload, module })).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteView = (module: string) => {
  const invalidate = useInvalidateViews(module);
  return useMutation({
    mutationFn: async (id: string) => (await api.delete<{ deleted: boolean }>(`/views/${id}`)).data,
    onSuccess: () => invalidate(),
  });
};
