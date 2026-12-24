import { useState } from 'react';
import { Alert, Box, Button, Card, CardContent, CardHeader, Chip, Divider, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Edit from '@mui/icons-material/Edit';
import { errorMessage } from '../api/client';
import { useAddNote, useDeleteNote, useNotes, useUpdateNote } from '../api/notes';
import type { RecordNote } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNotify } from '../components/Notifier';
import { UserAvatar } from '../components/UserAvatar';
import { formatDateTime } from './fields';

const MAX = 5000;
const PAGE = 10;

function NoteItem({ note, onEdit, onDelete }: { note: RecordNote; onEdit: () => void; onDelete: () => void }) {
  const who = note.author ? `${note.author.firstName} ${note.author.lastName}` : 'Former user';
  return (
    <Box component="li" sx={{ listStyle: 'none', display: 'flex', gap: 1.5, py: 1.5 }}>
      {note.author ? <UserAvatar user={note.author} size={32} /> : <Box sx={{ width: 32 }} />}
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="subtitle2">{who}</Typography>
          <Typography variant="caption" color="text.secondary">
            {formatDateTime(note.createdAt)}
            {note.updatedAt !== note.createdAt && ' (edited)'}
          </Typography>
          {note.transition && <Chip size="small" variant="outlined" color="primary" label={note.transition.label} title={`Added by the transition ${note.transition.label}`} />}
          <Box sx={{ flex: 1 }} />
          {note.canEdit && (
            <Tooltip title="Edit note"><IconButton size="small" aria-label="Edit note" onClick={onEdit}><Edit fontSize="small" /></IconButton></Tooltip>
          )}
          {note.canDelete && (
            <Tooltip title="Delete note"><IconButton size="small" aria-label="Delete note" onClick={onDelete}><DeleteOutlined fontSize="small" /></IconButton></Tooltip>
          )}
        </Stack>
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mt: 0.5 }}>{note.body}</Typography>
      </Box>
    </Box>
  );
}

/** The Notes section of a record page (MOD-12). */
export function NotesCard({ module, recordId, canAdd }: { module: string; recordId: string; canAdd: boolean }) {
  const notify = useNotify();
  const [limit, setLimit] = useState(PAGE);
  const notes = useNotes(module, recordId, 1, limit);
  const add = useAddNote(module, recordId);
  const update = useUpdateNote(module, recordId);
  const remove = useDeleteNote(module, recordId);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [deleting, setDeleting] = useState<RecordNote | null>(null);
  const total = notes.data?.meta.total ?? 0;

  const submit = async () => {
    try {
      await add.mutateAsync(draft.trim());
      setDraft('');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };
  const saveEdit = async () => {
    if (!editing) return;
    try {
      await update.mutateAsync({ noteId: editing.id, body: editing.body.trim() });
      setEditing(null);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };
  const doDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      notify('Note deleted');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
    setDeleting(null);
  };

  return (
    <Card variant="outlined" component="section" aria-labelledby="notes-title">
      <CardHeader
        title="Notes"
        subheader={total ? `${total} note${total === 1 ? '' : 's'}` : undefined}
        slotProps={{ title: { id: 'notes-title', variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }}
      />
      <Divider />
      <CardContent>
        {canAdd && (
          <Stack spacing={1} sx={{ mb: 1 }}>
            <TextField
              label="Add a note"
              multiline
              minRows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              slotProps={{ htmlInput: { maxLength: MAX } }}
              helperText={draft.length > MAX - 500 ? `${draft.length.toLocaleString()} / ${MAX.toLocaleString()}` : undefined}
            />
            <Box>
              <Button variant="contained" size="small" disabled={!draft.trim()} loading={add.isPending} onClick={submit}>Add note</Button>
            </Box>
          </Stack>
        )}
        {notes.isError && <Alert severity="error">{errorMessage(notes.error)}</Alert>}
        {notes.data && !total && <Typography variant="body2" color="text.secondary">No notes yet.</Typography>}
        <Box component="ul" sx={{ m: 0, p: 0 }}>
          {notes.data?.data.map((n, i) => (
            <Box key={n.id}>
              {i > 0 && <Divider component="div" />}
              {editing?.id === n.id ? (
                <Stack spacing={1} sx={{ py: 1.5 }}>
                  <TextField label="Edit note" multiline minRows={2} value={editing.body} onChange={(e) => setEditing({ id: n.id, body: e.target.value })} slotProps={{ htmlInput: { maxLength: MAX } }} autoFocus />
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="contained" disabled={!editing.body.trim()} loading={update.isPending} onClick={saveEdit}>Save</Button>
                    <Button size="small" onClick={() => setEditing(null)}>Cancel</Button>
                  </Stack>
                </Stack>
              ) : (
                <NoteItem note={n} onEdit={() => setEditing({ id: n.id, body: n.body })} onDelete={() => setDeleting(n)} />
              )}
            </Box>
          ))}
        </Box>
        {total > limit && <Button size="small" onClick={() => setLimit(limit + PAGE)}>Show more notes</Button>}
      </CardContent>
      <ConfirmDialog
        open={!!deleting}
        destructive
        loading={remove.isPending}
        title="Delete this note?"
        message="This cannot be undone."
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={doDelete}
      />
    </Card>
  );
}
