import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Paginated, ViewFilter, Webhook, WebhookDelivery, WebhookParam, WebhookWithSecret } from './types';

/** What the editor sends. A header without a value keeps the value it had. */
export interface WebhookInput {
  name?: string;
  appId?: string | null;
  url?: string;
  description?: string | null;
  events?: Webhook['events'];
  modules?: string[];
  active?: boolean;
  criteria?: ViewFilter[];
  payload?: Webhook['payload'];
  params?: WebhookParam[];
  headers?: { name: string; value?: string | null }[];
}

/** Every webhook, or those of one app. */
export const useWebhooks = (appId?: string, enabled = true) =>
  useQuery({
    queryKey: ['webhooks', 'list', appId ?? null],
    queryFn: async () => (await api.get<{ data: Webhook[] }>('/webhooks', { params: { appId } })).data.data,
    enabled,
  });

export const useWebhook = (id: string | undefined) =>
  useQuery({ queryKey: ['webhooks', 'one', id], queryFn: async () => (await api.get<Webhook>(`/webhooks/${id}`)).data, enabled: !!id });

function useInvalidateWebhooks() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['webhooks'] });
}

export const useSaveWebhook = () => {
  const invalidate = useInvalidateWebhooks();
  return useMutation({
    mutationFn: ({ id, ...input }: WebhookInput & { id?: string }) =>
      id ? api.patch<Webhook>(`/webhooks/${id}`, input).then((r) => r.data as Webhook | WebhookWithSecret) : api.post<WebhookWithSecret>('/webhooks', input).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDeleteWebhook = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/webhooks/${id}`).then((r) => r.data),
    // Only the lists: the deleted webhook's own queries would answer 404.
    onSuccess: () => qc.invalidateQueries({ queryKey: ['webhooks', 'list'] }),
  });
};

export const useRotateWebhookSecret = () => {
  const invalidate = useInvalidateWebhooks();
  return useMutation({ mutationFn: (id: string) => api.post<WebhookWithSecret>(`/webhooks/${id}/rotate-secret`).then((r) => r.data), onSuccess: invalidate });
};

export const useTestWebhook = () => {
  const invalidate = useInvalidateWebhooks();
  return useMutation({ mutationFn: (id: string) => api.post(`/webhooks/${id}/test`).then((r) => r.data), onSuccess: invalidate });
};

export const useWebhookDeliveries = (id: string | undefined, params: { page: number; limit: number; status?: string }) =>
  useQuery({
    queryKey: ['webhooks', 'deliveries', id, params],
    queryFn: async () =>
      (await api.get<Paginated<WebhookDelivery> & { webhook: Webhook }>(`/webhooks/${id}/deliveries`, { params: { ...params, status: params.status || undefined } })).data,
    enabled: !!id,
    // Pending deliveries change on their own: keep the log fresh while it is open.
    refetchInterval: 10_000,
  });

export const useResendDelivery = () => {
  const invalidate = useInvalidateWebhooks();
  return useMutation({
    mutationFn: ({ webhookId, deliveryId }: { webhookId: string; deliveryId: string }) =>
      api.post<WebhookDelivery>(`/webhooks/${webhookId}/deliveries/${deliveryId}/resend`).then((r) => r.data),
    onSuccess: invalidate,
  });
};
