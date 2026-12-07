/** Automation (Phase 6): workflows, run history, saved actions and email templates. Needs `automation:*` permissions. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { EmailConfig, EmailTemplate, FieldUpdateConfig, Paginated, SavedAction, SavedActionType, TemplatePreview, ViewFilter, Workflow, WorkflowAction, WorkflowRun, WorkflowTestResult, WorkflowTrigger } from './types';

export interface WorkflowPayload {
  module?: string; // create only
  name?: string;
  description?: string | null;
  isActive?: boolean;
  trigger?: WorkflowTrigger;
  criteria?: ViewFilter[];
  actions?: WorkflowAction[];
}

export interface TemplatePayload {
  module?: string; // create only
  name?: string;
  subject?: string;
  body?: string;
}

export const useWorkflows = () =>
  useQuery({ queryKey: ['automation', 'workflows'], queryFn: async () => (await api.get<{ data: Workflow[] }>('/automation/workflows')).data.data });

export const useWorkflow = (id: string | undefined) =>
  useQuery({ queryKey: ['automation', 'workflow', id], queryFn: async () => (await api.get<Workflow>(`/automation/workflows/${id}`)).data, enabled: !!id });

export const useWorkflowRuns = (id: string, page: number, status?: string) =>
  useQuery({
    queryKey: ['automation', 'runs', id, page, status],
    queryFn: async () => (await api.get<Paginated<WorkflowRun>>(`/automation/workflows/${id}/runs`, { params: { page, limit: 20, ...(status ? { status } : {}) } })).data,
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });

const useInvalidateAutomation = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['automation'] });
};

export const useSaveWorkflow = () => {
  const invalidate = useInvalidateAutomation();
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: WorkflowPayload }) =>
      id ? (await api.patch<Workflow>(`/automation/workflows/${id}`, payload)).data : (await api.post<Workflow>('/automation/workflows', payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteWorkflow = () => {
  const invalidate = useInvalidateAutomation();
  return useMutation({ mutationFn: async (id: string) => (await api.delete(`/automation/workflows/${id}`)).data, onSuccess: () => invalidate() });
};

export const testWorkflow = async (id: string, recordId: string) => (await api.post<WorkflowTestResult>(`/automation/workflows/${id}/test`, { recordId })).data;

export interface SavedActionPayload {
  module?: string; // create only
  type?: SavedActionType; // create only
  name?: string;
  description?: string | null;
  config?: FieldUpdateConfig | EmailConfig;
}

/** Saved field updates and email notifications of every module. */
export const useSavedActions = () =>
  useQuery({ queryKey: ['automation', 'actions'], queryFn: async () => (await api.get<{ data: SavedAction[] }>('/automation/actions')).data.data });

export const useSaveSavedAction = () => {
  const invalidate = useInvalidateAutomation();
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: SavedActionPayload }) =>
      id ? (await api.patch<SavedAction>(`/automation/actions/${id}`, payload)).data : (await api.post<SavedAction>('/automation/actions', payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteSavedAction = () => {
  const invalidate = useInvalidateAutomation();
  return useMutation({ mutationFn: async (id: string) => (await api.delete(`/automation/actions/${id}`)).data, onSuccess: () => invalidate() });
};

export const useEmailTemplates = () =>
  useQuery({ queryKey: ['automation', 'templates'], queryFn: async () => (await api.get<{ data: EmailTemplate[] }>('/automation/email-templates')).data.data });

export const useSaveTemplate = () => {
  const invalidate = useInvalidateAutomation();
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: TemplatePayload }) =>
      id ? (await api.patch<EmailTemplate>(`/automation/email-templates/${id}`, payload)).data : (await api.post<EmailTemplate>('/automation/email-templates', payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteTemplate = () => {
  const invalidate = useInvalidateAutomation();
  return useMutation({ mutationFn: async (id: string) => (await api.delete(`/automation/email-templates/${id}`)).data, onSuccess: () => invalidate() });
};

export const previewTemplate = async (payload: { module: string; subject: string; body: string; recordId?: string }) =>
  (await api.post<TemplatePreview>('/automation/email-templates/preview', payload)).data;
