import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { NotificationPage } from './types';

/** Real-time push is deferred (Phase 5): the unread count is polled instead. */
export const NOTIFICATION_POLL_MS = 30_000;

export const useUnreadCount = () =>
  useQuery({
    queryKey: ['notifications', 'count'],
    queryFn: async () => (await api.get<{ count: number }>('/notifications/unread-count')).data.count,
    refetchInterval: NOTIFICATION_POLL_MS,
    refetchIntervalInBackground: false,
  });

export const useNotifications = (enabled: boolean, unread = false) =>
  useQuery({
    queryKey: ['notifications', 'list', unread],
    queryFn: async () => (await api.get<NotificationPage>('/notifications', { params: { limit: 20, ...(unread ? { unread: 'true' } : {}) } })).data,
    enabled,
  });

export const useMarkRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids?: string[]) =>
      (await (ids ? api.post('/notifications/read', { ids }) : api.post('/notifications/read-all'))).data as { updated: number; unreadCount: number },
    onSuccess: (res) => {
      qc.setQueryData(['notifications', 'count'], res.unreadCount);
      void qc.invalidateQueries({ queryKey: ['notifications', 'list'] });
    },
  });
};
