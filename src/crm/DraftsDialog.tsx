/** The person's drafts of a module (WIZ-11): resume or delete them. */
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, List, ListItem, ListItemButton, ListItemText, Tooltip, Typography } from '@mui/material';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import { errorMessage } from '../api/client';
import type { ModuleDef, WizardDraft } from '../api/types';
import { useDeleteDraft, useDrafts } from '../api/wizards';
import { useNotify } from '../components/Notifier';
import { useFullScreenDialog } from '../components/useFullScreenDialog';
import { formatDate, formatDateTime } from './fields';

export function DraftsDialog({ module, open, onClose, onResume }: { module: ModuleDef; open: boolean; onClose: () => void; onResume: (d: WizardDraft) => void }) {
  const fullScreen = useFullScreenDialog();
  const drafts = useDrafts(module.name, open);
  const remove = useDeleteDraft(module.name);
  const notify = useNotify();
  const list = drafts.data ?? [];
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>Your drafts</DialogTitle>
      <DialogContent dividers>
        {drafts.isLoading && <LinearProgress />}
        {drafts.isError && <Alert severity="error">{errorMessage(drafts.error)}</Alert>}
        {drafts.data && !list.length && <Typography color="text.secondary">No drafts. Use <b>Save as draft</b> in a wizard to finish a {module.singularName.toLowerCase()} later.</Typography>}
        {!!list.length && (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Only you can see your drafts. They aren't records yet, and are deleted 90 days after they were last saved.</Typography>
            <List aria-label="Drafts" disablePadding>
              {list.map((d) => (
                <ListItem key={d.id} divider disablePadding secondaryAction={
                  <Tooltip title="Delete draft">
                    <IconButton edge="end" aria-label={`Delete draft ${d.title || 'Untitled'}`} disabled={remove.isPending}
                      onClick={() => remove.mutate(d.id, { onSuccess: () => notify('Draft deleted'), onError: (e) => notify(errorMessage(e), 'error') })}>
                      <DeleteOutline />
                    </IconButton>
                  </Tooltip>
                }>
                  <ListItemButton onClick={() => onResume(d)} aria-label={`Resume ${d.title || 'Untitled draft'}`}>
                    <ListItemText
                      primary={d.title || `Untitled ${module.singularName.toLowerCase()}`}
                      secondary={[
                        d.wizard ? `${d.wizard.name}${d.screen ? ` · ${d.screen.name}` : ''}` : 'One-page form',
                        `saved ${formatDateTime(d.updatedAt)}`,
                        `deleted on ${formatDate(d.expiresAt)}`,
                      ].join(' · ')}
                    />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}
