/** Module builder API: custom modules, fields and layouts (requires `modules:*` permissions). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { BuilderModule, FieldDef, FieldOptions, FieldType, LayoutDef, LayoutSectionDef, ModuleDef, FieldDeleteResult } from './types';

export interface ModulePayload {
  name?: string; // create only
  displayName?: string;
  singularName?: string;
  description?: string | null;
  icon?: string;
  isEnabled?: boolean;
  titleFields?: string[];
}

export interface FieldPayload {
  name?: string; // create only
  type?: FieldType; // create only
  label?: string;
  required?: boolean;
  isUnique?: boolean;
  readOnly?: boolean;
  showInList?: boolean;
  section?: string;
  helpText?: string | null;
  defaultValue?: unknown;
  options?: FieldOptions;
  /** Picklists: values renamed in `options.values`, which records and blueprints follow (BP-3). */
  renameValues?: { from: string; to: string }[];
}

export interface LayoutPayload {
  sections: { name: string; fields: string[] }[];
}

export const useBuilderModules = () =>
  useQuery({
    queryKey: ['builder', 'modules'],
    queryFn: async () => (await api.get<{ data: BuilderModule[] }>('/modules', { params: { includeDisabled: 'true' } })).data.data,
  });

export const useBuilderModule = (name: string | undefined) =>
  useQuery({
    queryKey: ['builder', 'module', name],
    queryFn: async () => (await api.get<ModuleDef>(`/modules/${name}`)).data,
    enabled: !!name,
  });

/**
 * Metadata changes affect navigation, forms and lists (['modules']), the
 * builder views (['builder']) and the role permission catalog.
 */
function useInvalidateMetadata() {
  const qc = useQueryClient();
  /** `deleted`: a module that no longer exists — drop its cached definition instead of refetching it (404). */
  return (deleted?: string) => {
    if (deleted) qc.removeQueries({ queryKey: ['builder', 'module', deleted] });
    return Promise.all([
      qc.invalidateQueries({ queryKey: ['modules'] }),
      qc.invalidateQueries({ queryKey: ['builder'], predicate: (q) => !deleted || q.queryKey[2] !== deleted }),
      qc.invalidateQueries({ queryKey: ['roles', 'catalog'] }),
    ]);
  };
}

export const useSaveModule = () => {
  const invalidate = useInvalidateMetadata();
  return useMutation({
    mutationFn: async ({ name, payload, create }: { name: string; payload: ModulePayload; create?: boolean }) =>
      create ? (await api.post<ModuleDef>('/modules', { ...payload, name })).data : (await api.patch<ModuleDef>(`/modules/${name}`, payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteModule = () => {
  const invalidate = useInvalidateMetadata();
  return useMutation({
    mutationFn: async (name: string) => (await api.delete<{ deleted: boolean; records: number }>(`/modules/${name}`)).data,
    onSuccess: (_data, name) => invalidate(name),
  });
};

export const useSaveField = (moduleName: string) => {
  const invalidate = useInvalidateMetadata();
  return useMutation({
    mutationFn: async ({ field, payload }: { field?: string; payload: FieldPayload }) =>
      field
        ? (await api.patch<FieldDef>(`/modules/${moduleName}/fields/${field}`, payload)).data
        : (await api.post<FieldDef>(`/modules/${moduleName}/fields`, payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteField = (moduleName: string) => {
  const invalidate = useInvalidateMetadata();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (field: string) => (await api.delete<FieldDeleteResult>(`/modules/${moduleName}/fields/${field}`)).data,
    // Workflows that used the field may have been switched off.
    onSuccess: () => Promise.all([invalidate(), qc.invalidateQueries({ queryKey: ['automation'] })]),
  });
};

export const useSaveLayout = (moduleName: string) => {
  const invalidate = useInvalidateMetadata();
  return useMutation({
    mutationFn: async (layout: LayoutPayload) => (await api.put<ModuleDef>(`/modules/${moduleName}/layout`, layout)).data,
    onSuccess: () => invalidate(),
  });
};

// Custom layouts (UX-17)

export interface LayoutDefPayload {
  name?: string;
  description?: string | null;
  sections?: LayoutSectionDef[];
  roleIds?: string[];
}

export const useLayouts = (moduleName: string, enabled = true) =>
  useQuery({
    queryKey: ['builder', 'layouts', moduleName],
    queryFn: async () => (await api.get<{ data: LayoutDef[] }>(`/modules/${moduleName}/layouts`)).data.data,
    enabled: enabled && !!moduleName,
  });

export const useSaveLayoutDef = (moduleName: string) => {
  const invalidate = useInvalidateMetadata();
  return useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: LayoutDefPayload }) =>
      id
        ? (await api.patch<LayoutDef>(`/modules/${moduleName}/layouts/${id}`, payload)).data
        : (await api.post<LayoutDef>(`/modules/${moduleName}/layouts`, payload)).data,
    onSuccess: () => invalidate(),
  });
};

export const useDeleteLayoutDef = (moduleName: string) => {
  const invalidate = useInvalidateMetadata();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete<{ deleted: boolean }>(`/modules/${moduleName}/layouts/${id}`)).data,
    onSuccess: () => invalidate(),
  });
};
