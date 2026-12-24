import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { CrmRecord, Paginated, RecordNote } from './types';

/** Notes of a record (MOD-12), newest first. */
export const useNotes = (module: string, id: string, page = 1, limit = 10) =>
  useQuery({
    queryKey: ['records', module, 'notes', id, page, limit],
    queryFn: async () => (await api.get<Paginated<RecordNote>>(`/${module}/${id}/notes`, { params: { page, limit } })).data,
    placeholderData: keepPreviousData,
  });

function useInvalidateNotes(module: string, id: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['records', module, 'notes', id] });
}

export const useAddNote = (module: string, id: string) => {
  const invalidate = useInvalidateNotes(module, id);
  return useMutation({ mutationFn: (body: string) => api.post<RecordNote>(`/${module}/${id}/notes`, { body }).then((r) => r.data), onSuccess: invalidate });
};

export const useUpdateNote = (module: string, id: string) => {
  const invalidate = useInvalidateNotes(module, id);
  return useMutation({
    mutationFn: ({ noteId, body }: { noteId: string; body: string }) => api.patch<RecordNote>(`/${module}/${id}/notes/${noteId}`, { body }).then((r) => r.data),
    onSuccess: invalidate,
  });
};

export const useDeleteNote = (module: string, id: string) => {
  const invalidate = useInvalidateNotes(module, id);
  return useMutation({ mutationFn: (noteId: string) => api.delete(`/${module}/${id}/notes/${noteId}`).then((r) => r.data), onSuccess: invalidate });
};

/** Moves a record to another layout (UX-24, `modules:update`). */
export const useMoveRecordLayout = (module: string, id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (layoutId: string) => api.put<CrmRecord>(`/${module}/${id}/layout`, { layoutId }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['records'] }),
  });
};
