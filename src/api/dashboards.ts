/** Custom dashboards (RPT-11 … RPT-14): /dashboards. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Dashboard, ViewVisibility, Widget, WidgetData, WidgetRecords } from './types';

export interface DashboardPayload {
  name?: string;
  description?: string | null;
  widgets?: (Omit<Widget, 'id'> & { id?: string })[];
  visibility?: ViewVisibility;
  roleIds?: string[];
}

export const useDashboards = (enabled = true) =>
  useQuery({ queryKey: ['dashboards', 'list'], queryFn: async () => (await api.get<{ data: Dashboard[] }>('/dashboards')).data.data, enabled });

export const useDashboard = (id: string | undefined) =>
  useQuery({ queryKey: ['dashboards', 'one', id], queryFn: async () => (await api.get<Dashboard>(`/dashboards/${id}`)).data, enabled: !!id });

/** One widget's figures. `version` changes when the widget is edited, so its data is refetched. */
export const useWidgetData = (dashboardId: string, widget: Widget) =>
  useQuery({
    queryKey: ['dashboards', 'data', dashboardId, widget.id, JSON.stringify(widget)],
    queryFn: async () => (await api.get<WidgetData>(`/dashboards/${dashboardId}/widgets/${widget.id}/data`)).data,
    staleTime: 60_000,
  });

export const usePreviewWidget = (widget: Omit<Widget, 'id'> | null) =>
  useQuery({
    queryKey: ['dashboards', 'preview', JSON.stringify(widget)],
    queryFn: async () => (await api.post<WidgetData>('/dashboards/widgets/preview', { widget })).data,
    enabled: !!widget,
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useWidgetRecords = (dashboardId: string | undefined, widgetId: string | undefined, keys: string | null, page: number) =>
  useQuery({
    queryKey: ['dashboards', 'records', dashboardId, widgetId, keys, page],
    queryFn: async () => (await api.get<WidgetRecords>(`/dashboards/${dashboardId}/widgets/${widgetId}/records`, { params: { keys, page } })).data,
    enabled: !!dashboardId && !!widgetId && keys !== null,
    placeholderData: keepPreviousData,
  });

function useInvalidate() {
  const qc = useQueryClient();
  // Reports list which dashboards use them.
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['dashboards'] }), qc.invalidateQueries({ queryKey: ['reports', 'custom'] })]);
}

export const useSaveDashboard = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: DashboardPayload }) =>
      id ? (await api.patch<Dashboard>(`/dashboards/${id}`, payload)).data : (await api.post<Dashboard>('/dashboards', payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteDashboard = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => (await api.delete(`/dashboards/${id}`)).data, onSuccess: () => invalidate() });
};

export const useDuplicateDashboard = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: async (id: string) => (await api.post<Dashboard>(`/dashboards/${id}/duplicate`)).data, onSuccess: () => invalidate() });
};
