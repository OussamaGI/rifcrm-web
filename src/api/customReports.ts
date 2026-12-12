/** Custom reports (RPT-7 … RPT-10): /reports/custom. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { CustomReport, ReportDefinition, ReportResult, ViewVisibility } from './types';

export interface ReportPayload {
  name?: string;
  description?: string;
  definition?: ReportDefinition;
  visibility?: ViewVisibility;
  roleIds?: string[];
}

export const useCustomReports = (search = '') =>
  useQuery({
    queryKey: ['reports', 'custom', 'list', search],
    queryFn: async () => (await api.get<{ data: CustomReport[] }>('/reports/custom', { params: search ? { search } : {} })).data.data,
    placeholderData: keepPreviousData,
  });

export const useCustomReport = (id: string | undefined) =>
  useQuery({
    queryKey: ['reports', 'custom', 'one', id],
    queryFn: async () => (await api.get<CustomReport>(`/reports/custom/${id}`)).data,
    enabled: !!id,
  });

export const useRunReport = (id: string | undefined, page: number, limit = 50) =>
  useQuery({
    queryKey: ['reports', 'custom', 'run', id, page, limit],
    queryFn: async () => (await api.get<ReportResult>(`/reports/custom/${id}/run`, { params: { page, limit } })).data,
    enabled: !!id,
    placeholderData: keepPreviousData,
  });

/** Runs an unsaved definition (the builder's preview). */
export const usePreviewReport = () =>
  useMutation({
    mutationFn: async ({ definition, page = 1, limit = 50 }: { definition: ReportDefinition; page?: number; limit?: number }) =>
      (await api.post<ReportResult>('/reports/custom/run', { definition, page, limit })).data,
  });

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['reports', 'custom'] });
}

export const useSaveReport = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: ReportPayload }) =>
      id ? (await api.patch<CustomReport>(`/reports/custom/${id}`, payload)).data : (await api.post<CustomReport>('/reports/custom', payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteReport = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete<{ deleted: boolean }>(`/reports/custom/${id}`)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDuplicateReport = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => (await api.post<CustomReport>(`/reports/custom/${id}/duplicate`)).data,
    onSuccess: () => invalidate(),
  });
};

/** Downloads a report as CSV. */
export async function downloadReport(report: Pick<CustomReport, 'id' | 'name'>) {
  const res = await api.get<Blob>(`/reports/custom/${report.id}/export`, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${report.name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'report'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
