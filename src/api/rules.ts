/** Layout rules and validation rules (Phase 23): /automation/layout-rules and /automation/validation-rules. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { LayoutRule, RuleBranch, RuleCheck, ValidationRule, ViewFilter } from './types';

export interface LayoutRuleInput {
  name: string;
  description?: string | null;
  module: string;
  layoutId: string;
  field: string;
  isActive?: boolean;
  branches: RuleBranch[];
}
export type LayoutRuleChanges = Partial<Omit<LayoutRuleInput, 'module' | 'layoutId'>>;

export interface ValidationRuleInput {
  name: string;
  description?: string | null;
  module: string;
  field: string;
  message: string;
  match: 'all' | 'any';
  conditions: ViewFilter[];
  checks: RuleCheck[];
  isActive?: boolean;
}
export type ValidationRuleChanges = Partial<Omit<ValidationRuleInput, 'module' | 'field'>>;

/** Forms read the active rules from the module definitions, so every change refreshes them too. */
function useInvalidate() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['rules'] }), qc.invalidateQueries({ queryKey: ['modules'] })]);
}

export const useLayoutRules = (filter: { module?: string; layoutId?: string } = {}, enabled = true) =>
  useQuery({
    queryKey: ['rules', 'layout', filter],
    queryFn: async () => (await api.get<{ data: LayoutRule[] }>('/automation/layout-rules', { params: filter })).data.data,
    enabled,
  });

export const useSaveLayoutRule = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: (LayoutRuleInput | LayoutRuleChanges) & { id?: string }) =>
      (id ? api.patch<LayoutRule>(`/automation/layout-rules/${id}`, body) : api.post<LayoutRule>('/automation/layout-rules', body)).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDuplicateLayoutRule = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.post<LayoutRule>(`/automation/layout-rules/${id}/duplicate`).then((r) => r.data), onSuccess: invalidate });
};

export const useDeleteLayoutRule = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.delete(`/automation/layout-rules/${id}`).then((r) => r.data), onSuccess: invalidate });
};

export const useValidationRules = (filter: { module?: string } = {}, enabled = true) =>
  useQuery({
    queryKey: ['rules', 'validation', filter],
    queryFn: async () => (await api.get<{ data: ValidationRule[] }>('/automation/validation-rules', { params: filter })).data.data,
    enabled,
  });

export const useSaveValidationRule = () => {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: (ValidationRuleInput | ValidationRuleChanges) & { id?: string }) =>
      (id ? api.patch<ValidationRule>(`/automation/validation-rules/${id}`, body) : api.post<ValidationRule>('/automation/validation-rules', body)).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDuplicateValidationRule = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.post<ValidationRule>(`/automation/validation-rules/${id}/duplicate`).then((r) => r.data), onSuccess: invalidate });
};

export const useDeleteValidationRule = () => {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.delete(`/automation/validation-rules/${id}`).then((r) => r.data), onSuccess: invalidate });
};
