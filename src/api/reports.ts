import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { FeedItem, ReportScope, TeamReport, TrendInterval, TrendReport } from './types';

export interface ReportRange {
  from: string;
  to: string;
  scope: ReportScope;
}

export const useTeamReport = (range: ReportRange, enabled = true) =>
  useQuery({
    queryKey: ['reports', 'team', range],
    queryFn: async () => (await api.get<TeamReport>('/reports/team', { params: range })).data,
    placeholderData: keepPreviousData,
    enabled,
  });

export const useTrendReport = (range: ReportRange & { interval: TrendInterval }, enabled = true) =>
  useQuery({
    queryKey: ['reports', 'trend', range],
    queryFn: async () => (await api.get<TrendReport>('/reports/trend', { params: range })).data,
    placeholderData: keepPreviousData,
    enabled,
  });

export const useActivityFeed = (scope: ReportScope, limit = 10, enabled = true) =>
  useQuery({
    queryKey: ['reports', 'feed', scope, limit],
    queryFn: async () => (await api.get<{ data: FeedItem[] }>('/reports/feed', { params: { scope, limit } })).data.data,
    enabled,
  });

/** Downloads the team report as CSV (the API sets the file name). */
export async function downloadTeamReport(range: ReportRange) {
  const res = await api.get<Blob>('/reports/team/export', { params: range, responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `team-report-${range.from}-to-${range.to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
