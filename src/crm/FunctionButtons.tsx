import { useState } from 'react';
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, TextField, Typography } from '@mui/material';
import PlayArrow from '@mui/icons-material/PlayArrowOutlined';
import { errorMessage } from '../api/client';
import { useFunctionButtons, usePressButton } from '../api/functions';
import type { FunctionButton } from '../api/types';
import { useNotify } from '../components/Notifier';
import { useFullScreenDialog } from '../components/useFullScreenDialog';

/** The form of a button with a confirmation or inputs; buttons without either run at once. */
function PressDialog({ button, recordId, onClose }: { button: FunctionButton; recordId: string; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  const press = usePressButton();
  const notify = useNotify();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [error, setError] = useState<string | null>(null);
  const missing = button.inputs.filter((i) => i.required && (values[i.name] === undefined || values[i.name] === ''));

  const run = async () => {
    setError(null);
    try {
      const res = await press.mutateAsync({ functionId: button.functionId, recordId, input: values });
      if (res.status === 'done') {
        notify(res.message ?? (res.updated.length ? `${button.label}: updated ${res.updated.join(', ')}` : `${button.label}: done`));
        onClose();
      } else {
        setError(`${res.errorLine ? `Line ${res.errorLine}: ` : ''}${res.error ?? 'The function failed'}`);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open onClose={press.isPending ? undefined : onClose} fullScreen={fullScreen && button.inputs.length > 0} maxWidth="xs" fullWidth aria-labelledby="press-title">
      <DialogTitle id="press-title">{button.label}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          {button.confirm && <Typography>{button.confirm}</Typography>}
          {button.inputs.map((i) =>
            i.type === 'boolean' ? (
              <FormControlLabel key={i.name} label={i.label} control={<Checkbox checked={!!values[i.name]} onChange={(e) => setValues((v) => ({ ...v, [i.name]: e.target.checked }))} />} />
            ) : (
              <TextField key={i.name} label={i.label} required={i.required} type={i.type === 'number' ? 'number' : i.type === 'date' ? 'date' : 'text'}
                multiline={i.type === 'textarea'} minRows={i.type === 'textarea' ? 3 : undefined} slotProps={i.type === 'date' ? { inputLabel: { shrink: true } } : undefined}
                value={(values[i.name] as string | number | undefined) ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [i.name]: i.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value }))} />
            ),
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={press.isPending}>Cancel</Button>
        <Button variant="contained" onClick={run} loading={press.isPending} disabled={missing.length > 0}>Run</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Function buttons on a record page (FN-13); they run with the Admin role, whoever presses them. */
export function FunctionButtons({ module, recordId }: { module: string; recordId: string }) {
  const buttons = useFunctionButtons(module);
  const press = usePressButton();
  const notify = useNotify();
  const [open, setOpen] = useState<FunctionButton | null>(null);

  const quick = async (b: FunctionButton) => {
    try {
      const res = await press.mutateAsync({ functionId: b.functionId, recordId, input: {} });
      if (res.status === 'done') notify(res.message ?? (res.updated.length ? `${b.label}: updated ${res.updated.join(', ')}` : `${b.label}: done`));
      else notify(`${b.label}: ${res.errorLine ? `line ${res.errorLine}: ` : ''}${res.error ?? 'failed'}`, 'error');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  if (!buttons.data?.length) return null;
  return (
    <>
      {buttons.data.map((b) => (
        <Button key={b.functionId} variant="outlined" startIcon={<PlayArrow />} loading={press.isPending && press.variables?.functionId === b.functionId}
          onClick={() => (b.confirm || b.inputs.length ? setOpen(b) : void quick(b))}>
          {b.label}
        </Button>
      ))}
      {open && <PressDialog button={open} recordId={recordId} onClose={() => setOpen(null)} />}
    </>
  );
}
