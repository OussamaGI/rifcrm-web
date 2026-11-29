import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { BulkResult, ConvertLeadResult, CrmRecord, ImportResult, ModuleDef, Paginated, RecordData, RelatedGroup } from './types';

/** Query params for GET /{module}: page, limit, sort, search, scope and field filters (e.g. `stage`, `amount[gte]`). */
export type RecordQuery = Record<string, string | number | undefined>;

const clean = (o: RecordQuery) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined));

/** Module definitions the user can read. Changes rarely, so cached for the session. */
export const useModules = () =>
  useQuery({
    queryKey: ['modules'],
    queryFn: async () => (await api.get<{ data: ModuleDef[] }>('/modules')).data.data,
    staleTime: 5 * 60_000,
  });

export const useModule = (name: string | undefined) => {
  const modules = useModules();
  return { ...modules, data: modules.data?.find((m) => m.name === name) };
};

export const useRecords = (module: string | undefined, query: RecordQuery, enabled = true) =>
  useQuery({
    queryKey: ['records', module, query],
    queryFn: async () => (await api.get<Paginated<CrmRecord>>(`/${module}`, { params: clean(query) })).data,
    placeholderData: keepPreviousData,
    enabled: !!module && enabled,
  });

export const useRecord = (module: string | undefined, id: string | undefined) =>
  useQuery({
    queryKey: ['records', module, 'one', id],
    queryFn: async () => (await api.get<CrmRecord>(`/${module}/${id}`)).data,
    enabled: !!module && !!id,
  });

export const useRelated = (module: string, id: string) =>
  useQuery({
    queryKey: ['records', module, 'related', id],
    queryFn: async () => (await api.get<{ data: RelatedGroup[] }>(`/${module}/${id}/related`, { params: { limit: 5 } })).data.data,
  });

/** One-off search used by reference pickers. */
export async function searchRecords(module: string, search: string, limit = 10) {
  return (await api.get<Paginated<CrmRecord>>(`/${module}`, { params: clean({ search, limit, sort: '-updatedAt' }) })).data.data;
}

/** Any record change can affect other modules (references, cascades, conversion), so refresh all record queries. */
function useInvalidateRecords() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['records'] });
}

export const useSaveRecord = (module: string) => {
  const invalidate = useInvalidateRecords();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: RecordData }) =>
      (id ? api.patch<CrmRecord>(`/${module}/${id}`, values) : api.post<CrmRecord>(`/${module}`, values)).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDeleteRecord = (module: string) => {
  const invalidate = useInvalidateRecords();
  return useMutation({
    mutationFn: (id: string) => api.delete<{ deleted: number; unlinked: number }>(`/${module}/${id}`).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useBulkDelete = (module: string) => {
  const invalidate = useInvalidateRecords();
  return useMutation({
    mutationFn: (ids: string[]) => api.post<BulkResult>(`/${module}/bulk-delete`, { ids }).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useBulkUpdate = (module: string) => {
  const invalidate = useInvalidateRecords();
  return useMutation({
    mutationFn: ({ ids, values }: { ids: string[]; values: RecordData }) => api.post<BulkResult>(`/${module}/bulk-update`, { ids, values }).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export interface ConvertLeadPayload {
  accountId?: string;
  accountName?: string;
  createOpportunity?: boolean;
  opportunityName?: string;
  amount?: number;
  closeDate?: string;
}

export const useConvertLead = () => {
  const invalidate = useInvalidateRecords();
  return useMutation({
    mutationFn: ({ id, ...p }: ConvertLeadPayload & { id: string }) => api.post<ConvertLeadResult>(`/leads/${id}/convert`, p).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useImportRecords = (module: string) => {
  const invalidate = useInvalidateRecords();
  return useMutation({
    mutationFn: async ({ file, dryRun }: { file: File; dryRun: boolean }) => {
      const body = new FormData();
      body.append('file', file);
      return (await api.post<ImportResult>(`/${module}/import`, body, { params: { dryRun } })).data;
    },
    onSuccess: (result) => (result.dryRun ? undefined : invalidate()),
  });
};

export async function downloadRecordsCsv(module: string, query: RecordQuery) {
  const { page: _p, limit: _l, ...rest } = query;
  const res = await api.get<Blob>(`/${module}/export`, { params: clean(rest), responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href: url, download: `${module}-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}
