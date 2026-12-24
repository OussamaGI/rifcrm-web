import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Blueprint, BlueprintMove, BlueprintState, BlueprintSummary, BlueprintTransition, CrmRecord, Paginated, RecordBlueprint, RecordData, ViewFilter } from './types';

// ── Management (Settings → Customization → Blueprints) ───────────────────

export const useBlueprints = (filter: { module?: string; layoutId?: string } = {}, enabled = true) =>
  useQuery({
    queryKey: ['blueprints', 'list', filter],
    queryFn: async () => (await api.get<{ data: BlueprintSummary[] }>('/blueprints', { params: filter })).data.data,
    enabled,
  });

export const useBlueprint = (id: string | undefined) =>
  useQuery({ queryKey: ['blueprints', 'one', id], queryFn: async () => (await api.get<Blueprint>(`/blueprints/${id}`)).data, enabled: !!id });

export interface BlueprintCreate {
  name: string;
  description?: string | null;
  module: string;
  layoutId: string;
  field: string;
}

export interface BlueprintChanges {
  name?: string;
  description?: string | null;
  criteria?: ViewFilter[];
  states?: BlueprintState[];
  transitions?: BlueprintTransition[];
  isActive?: boolean;
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['blueprints'] }), qc.invalidateQueries({ queryKey: ['records'] })]);
}

export const useCreateBlueprint = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: BlueprintCreate) => api.post<Blueprint>('/blueprints', body).then((r) => r.data), onSuccess: invalidate });
};

export const useUpdateBlueprint = (id: string) => {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: BlueprintChanges) => api.patch<Blueprint>(`/blueprints/${id}`, body).then((r) => r.data),
    onSuccess: (bp) => {
      qc.setQueryData(['blueprints', 'one', id], bp);
      return invalidate();
    },
  });
};

/** Switch a blueprint on or off from the list (BP-1). Switching on runs the activation checks. */
export const useSetBlueprintActive = () => {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.patch<Blueprint>(`/blueprints/${id}`, { isActive }).then((r) => r.data),
    onSuccess: (bp) => {
      qc.setQueryData(['blueprints', 'one', bp.id], bp);
      return invalidate();
    },
  });
};

export const useDeleteBlueprint = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.delete(`/blueprints/${id}`).then((r) => r.data), onSuccess: invalidate });
};

export const useBlueprintRuns = (id: string, query: { page: number; transitionId?: string }) =>
  useQuery({
    queryKey: ['blueprints', 'runs', id, query],
    queryFn: async () => (await api.get<Paginated<BlueprintMove>>(`/blueprints/${id}/runs`, { params: { limit: 20, ...query } })).data,
    placeholderData: keepPreviousData,
  });

// ── On records (BP-9, BP-10) ─────────────────────────────────────────────

export const useRecordTransitions = (module: string, id: string) =>
  useQuery({
    queryKey: ['records', module, 'transitions', id],
    queryFn: async () => (await api.get<{ data: RecordBlueprint[] }>(`/${module}/${id}/transitions`)).data.data,
  });

export const useBlueprintHistory = (module: string, id: string, page = 1) =>
  useQuery({
    queryKey: ['records', module, 'blueprint-history', id, page],
    queryFn: async () => (await api.get<Paginated<BlueprintMove>>(`/${module}/${id}/blueprint-history`, { params: { page, limit: 10 } })).data,
    placeholderData: keepPreviousData,
  });

export const useMakeTransition = (module: string, id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ transitionId, data, note }: { transitionId: string; data: RecordData; note?: string }) =>
      api.post<{ record: CrmRecord; move: BlueprintMove }>(`/${module}/${id}/transitions/${transitionId}`, { data, note: note || undefined }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['records'] }),
  });
};
