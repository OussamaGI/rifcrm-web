import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { ButtonPressResult, MyWizard, RecordData, Wizard, WizardDraft, WizardScreen, WizardSummary } from './types';

// ── Management (Settings → Customization → Wizards) ──────────────────────

export const useWizards = (filter: { module?: string; search?: string } = {}, enabled = true) =>
  useQuery({
    queryKey: ['wizards', 'list', filter],
    queryFn: async () => (await api.get<{ data: WizardSummary[] }>('/wizards', { params: filter })).data.data,
    enabled,
  });

export const useWizard = (id: string | undefined) =>
  useQuery({ queryKey: ['wizards', 'one', id], queryFn: async () => (await api.get<Wizard>(`/wizards/${id}`)).data, enabled: !!id });

export interface WizardCreate {
  name: string;
  description?: string | null;
  module: string;
  layoutId: string;
  roleIds?: string[];
}

export interface WizardChanges {
  name?: string;
  description?: string | null;
  roleIds?: string[];
  allowDrafts?: boolean;
  screens?: WizardScreen[];
  isActive?: boolean;
}

function useInvalidate() {
  const qc = useQueryClient();
  // The wizard people get (`my`) follows every change.
  return () => qc.invalidateQueries({ queryKey: ['wizards'] });
}

export const useCreateWizard = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: WizardCreate) => api.post<Wizard>('/wizards', body).then((r) => r.data), onSuccess: invalidate });
};

export const useUpdateWizard = () => {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: WizardChanges & { id: string }) => api.patch<Wizard>(`/wizards/${id}`, body).then((r) => r.data),
    onSuccess: (w) => {
      qc.setQueryData(['wizards', 'one', w.id], w);
      return invalidate();
    },
  });
};

export const useDuplicateWizard = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.post<Wizard>(`/wizards/${id}/duplicate`).then((r) => r.data), onSuccess: invalidate });
};

export const useDeleteWizard = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.delete(`/wizards/${id}`).then((r) => r.data), onSuccess: invalidate });
};

// ── Using a wizard (WIZ-4 … WIZ-7, WIZ-12) ───────────────────────────────

/** The wizard this person uses for a module, or null for the one-page form. */
export const useMyWizard = (module: string, enabled = true) =>
  useQuery({
    queryKey: ['wizards', 'my', module],
    queryFn: async () => (await api.get<{ wizard: MyWizard | null }>(`/modules/${module}/wizard`)).data.wizard ?? null,
    enabled: enabled && !!module,
    staleTime: 60_000,
    retry: false,
  });

/** A *Save and run a function* button, after the record was saved. */
export const useRunWizardButton = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ wizardId, buttonId, recordId }: { wizardId: string; buttonId: string; recordId: string }) =>
      api.post<ButtonPressResult>(`/wizards/${wizardId}/buttons/${buttonId}/run`, { recordId }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['records'] }),
  });
};

// ── Drafts (WIZ-11) ───────────────────────────────────────────────────────

export const useDrafts = (module: string, enabled = true) =>
  useQuery({
    queryKey: ['wizard-drafts', module],
    queryFn: async () => (await api.get<{ data: WizardDraft[] }>('/wizard-drafts', { params: { module } })).data.data,
    enabled: enabled && !!module,
    retry: false,
  });

export const useSaveDraft = (module: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, wizardId, screenId, values }: { id?: string; wizardId?: string | null; screenId?: string | null; values: RecordData }) =>
      (id
        ? api.patch<WizardDraft>(`/wizard-drafts/${id}`, { screenId, values })
        : api.post<WizardDraft>('/wizard-drafts', { module, wizardId, screenId, values })
      ).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wizard-drafts', module] }),
  });
};

export const useDeleteDraft = (module: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/wizard-drafts/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wizard-drafts', module] }),
  });
};
