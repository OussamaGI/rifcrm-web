import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, MenuItem, TextField } from '@mui/material';
import { useLayouts } from '../api/builder';
import { errorMessage } from '../api/client';
import { useMoveRecordLayout } from '../api/notes';
import type { CrmRecord, ModuleDef } from '../api/types';
import { useNotify } from '../components/Notifier';

/** Moves a record to another layout of its module (UX-24): the record then follows that layout's blueprints. */
export function ChangeLayoutDialog({ module, record, open, onClose }: { module: ModuleDef; record: CrmRecord; open: boolean; onClose: () => void }) {
  const notify = useNotify();
  const layouts = useLayouts(module.name, open);
  const move = useMoveRecordLayout(module.name, record.id);
  const current = record.layout?.id ?? 'standard';
  const [value, setValue] = useState(current);
  useEffect(() => { if (open) setValue(current); }, [open, current]);

  const save = async () => {
    try {
      await move.mutateAsync(value);
      notify('Layout changed');
      onClose();
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Change layout</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          The layout decides which blueprints this {module.singularName.toLowerCase()} follows. What people see on forms still follows their own layout.
        </DialogContentText>
        {layouts.isError && <Alert severity="error">{errorMessage(layouts.error)}</Alert>}
        <TextField select fullWidth label="Layout" value={layouts.data ? value : ''} onChange={(e) => setValue(e.target.value)} disabled={!layouts.data}>
          {layouts.data?.map((l) => <MenuItem key={l.id} value={l.id}>{l.name}</MenuItem>)}
        </TextField>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={value === current} loading={move.isPending}>Move</Button>
      </DialogActions>
    </Dialog>
  );
}
