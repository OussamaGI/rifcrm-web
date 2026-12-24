/**
 * Blueprints on a record page (BP-9, BP-10): a bar per blueprint the record is
 * in, with its state and the transitions the user may use; the During dialog;
 * the read-only flow; and the blueprint history.
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import {
  Alert, Box, Button, Card, CardContent, CardHeader, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  Link, Paper, Stack, TextField, Typography,
} from '@mui/material';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { errorDetails, errorMessage } from '../api/client';
import { useBlueprintHistory, useMakeTransition } from '../api/blueprints';
import type { BlueprintMove, CrmRecord, ModuleDef, RecordBlueprint, RecordData, UsableTransition } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNotify } from '../components/Notifier';
import { useFullScreenDialog } from '../components/useFullScreenDialog';
import { buildSchema, formatDateTime, fromFormValue, initialValues, type FormValue } from './fields';
import { FieldInput } from './FieldInput';
import { describeFrom, textOn, transitionColor } from '../pages/blueprints/flow';

const BlueprintCanvas = lazy(() => import('../pages/blueprints/BlueprintCanvas'));
const MAX_NOTE = 5000;

type Values = Record<string, FormValue>;

/** The During dialog (§6): the transition's fields, with their current values, and its note. */
function TransitionDialog({ module, record, transition, onClose }: { module: ModuleDef; record: CrmRecord; transition: UsableTransition; onClose: () => void }) {
  const notify = useNotify();
  const fullScreen = useFullScreenDialog();
  const make = useMakeTransition(module.name, record.id);
  const fields = useMemo(
    () => transition.fields.flatMap((d) => {
      const f = module.fields.find((x) => x.name === d.field);
      return f ? [{ ...f, required: d.required, readOnly: false }] : [];
    }),
    [module, transition],
  );
  const schema = useMemo(() => buildSchema(fields), [fields]);
  const { control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: yupResolver(schema) as never });
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const currency = useWatch({ control, name: 'currency' });
  useEffect(() => reset(initialValues(module, record)), [module, record, reset]);

  const submit = async (values: Values) => {
    if (transition.note === 'required' && !note.trim()) return setNoteError('Add a note');
    const data: RecordData = {};
    for (const f of fields) data[f.name] = fromFormValue(f, values[f.name]);
    try {
      await make.mutateAsync({ transitionId: transition.id, data, note: transition.note === 'off' ? undefined : note.trim() });
      notify(`${transition.label}: moved to ${transition.to}`);
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      let shown = false;
      for (const d of details) {
        if (d.path === 'note') {
          setNoteError(d.message);
          shown = true;
        } else if (d.path.startsWith('data.')) {
          setError(d.path.slice(5), { message: d.message });
          shown = true;
        }
      }
      if (!shown) setError('root', { message: errorMessage(err) });
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>{transition.label}</DialogTitle>
      <form onSubmit={handleSubmit(submit)} noValidate>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">Moves this {module.singularName.toLowerCase()} to <strong>{transition.to}</strong>.</Typography>
            {errors.root && <Alert severity="error">{errors.root.message}</Alert>}
            {fields.map((f) => <FieldInput key={f.name} field={f} control={control} currency={typeof currency === 'string' ? currency : undefined} />)}
            {transition.note !== 'off' && (
              <TextField
                label="Note"
                required={transition.note === 'required'}
                multiline
                minRows={3}
                value={note}
                onChange={(e) => { setNote(e.target.value); setNoteError(null); }}
                error={!!noteError}
                helperText={noteError ?? 'Added to the Notes section, marked with this transition'}
                slotProps={{ htmlInput: { maxLength: MAX_NOTE } }}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>{transition.label}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/** The whole flow, read-only, with the record's state highlighted (BP-9). */
function FlowDialog({ bp, onClose }: { bp: RecordBlueprint; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen}>
      <DialogTitle>{bp.blueprint.name}</DialogTitle>
      <DialogContent dividers>
        <Suspense fallback={<Box sx={{ display: 'grid', placeItems: 'center', height: 360 }}><CircularProgress /></Box>}>
          <BlueprintCanvas states={bp.flow.states} transitions={bp.flow.transitions} current={bp.state} height={fullScreen ? 360 : 440} label={`Flow of ${bp.blueprint.name}, currently ${bp.state}`} />
        </Suspense>
        <Typography variant="subtitle2" sx={{ mt: 2 }}>Transitions</Typography>
        <Box component="ul" aria-label="Transitions of the blueprint" sx={{ m: 0, pl: 2.5 }}>
          {bp.flow.transitions.map((t) => (
            <Typography component="li" variant="body2" key={t.id}>
              <strong>{t.label}</strong>: {describeFrom(t)} → {t.to}
            </Typography>
          ))}
        </Box>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

/** One bar per blueprint the record is in. */
export function BlueprintBars({ module, record, blueprints }: { module: ModuleDef; record: CrmRecord; blueprints: RecordBlueprint[] }) {
  const notify = useNotify();
  const make = useMakeTransition(module.name, record.id);
  const [using, setUsing] = useState<UsableTransition | null>(null);
  const [confirming, setConfirming] = useState<UsableTransition | null>(null);
  const [viewing, setViewing] = useState<RecordBlueprint | null>(null);

  const press = (t: UsableTransition) => (t.fields.length || t.note !== 'off' ? setUsing(t) : setConfirming(t));
  const confirm = async () => {
    if (!confirming) return;
    try {
      await make.mutateAsync({ transitionId: confirming.id, data: {} });
      notify(`${confirming.label}: moved to ${confirming.to}`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
    setConfirming(null);
  };

  return (
    <Stack spacing={1} sx={{ mb: 2 }}>
      {blueprints.map((bp) => (
        <Paper key={bp.blueprint.id} variant="outlined" component="section" aria-label={`Blueprint ${bp.blueprint.name}`} sx={{ p: 1.5, borderLeft: 4, borderLeftColor: 'primary.main' }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'center' } }}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', minWidth: 0, flex: 1 }}>
              <AccountTreeOutlined color="primary" fontSize="small" />
              <Typography variant="body2" color="text.secondary">{bp.blueprint.fieldLabel}</Typography>
              <Chip color="primary" label={bp.state} size="small" />
              <Typography variant="caption" color="text.secondary">{bp.blueprint.name}</Typography>
              <Link component="button" type="button" variant="caption" onClick={() => setViewing(bp)}>View flow</Link>
            </Stack>
            <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
              {bp.transitions.map((t) => (
                <Button
                  key={t.id}
                  size="small"
                  variant="contained"
                  disableElevation
                  endIcon={<ArrowForward />}
                  onClick={() => press(t)}
                  // The transition's colour from the designer (blue by default).
                  sx={{ bgcolor: transitionColor(t), color: textOn(transitionColor(t)), '&:hover': { bgcolor: transitionColor(t), filter: 'brightness(0.9)' } }}
                >
                  {t.label}
                </Button>
              ))}
              {!bp.transitions.length && <Typography variant="caption" color="text.secondary">No transition available to you now</Typography>}
            </Stack>
          </Stack>
        </Paper>
      ))}
      {using && <TransitionDialog module={module} record={record} transition={using} onClose={() => setUsing(null)} />}
      {viewing && <FlowDialog bp={viewing} onClose={() => setViewing(null)} />}
      <ConfirmDialog
        open={!!confirming}
        loading={make.isPending}
        title={confirming ? `${confirming.label}?` : ''}
        message={confirming ? `This moves the ${module.singularName.toLowerCase()} to ${confirming.to}.` : ''}
        confirmLabel={confirming?.label}
        onClose={() => setConfirming(null)}
        onConfirm={confirm}
      />
    </Stack>
  );
}

function MoveItem({ move, module }: { move: BlueprintMove; module: ModuleDef }) {
  const label = (name: string) => module.fields.find((f) => f.name === name)?.label ?? name;
  const changed = Object.keys(move.changes ?? {});
  return (
    <Box component="li" sx={{ listStyle: 'none', py: 1.25 }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
        <Typography variant="subtitle2">{move.transition?.label ?? 'Set by automation'}</Typography>
        <Typography variant="body2" color="text.secondary">{move.from ?? '—'} → {move.to ?? '—'}</Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="p">
        {formatDateTime(move.createdAt)} · {move.user ? `${move.user.firstName} ${move.user.lastName}` : (move.via ?? 'System')} · {move.blueprint.name}
      </Typography>
      {changed.length > 0 && <Typography variant="caption" component="p">Filled in: {changed.map(label).join(', ')}</Typography>}
      {move.note && (
        <Typography variant="caption" component="p" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          <Link href="#notes-title">Note</Link>: {move.note.body.length > 140 ? `${move.note.body.slice(0, 140)}…` : move.note.body}
        </Typography>
      )}
    </Box>
  );
}

/** Blueprint history (BP-10): shown once the record has moved in a blueprint. */
export function BlueprintHistoryCard({ module, recordId }: { module: ModuleDef; recordId: string }) {
  const [page, setPage] = useState(1);
  const history = useBlueprintHistory(module.name, recordId, page);
  const total = history.data?.meta.total ?? 0;
  if (!total) return null;
  const pages = history.data!.meta.totalPages;
  return (
    <Card variant="outlined" component="section" aria-labelledby="bp-history-title">
      <CardHeader title="Blueprint history" slotProps={{ title: { id: 'bp-history-title', variant: 'subtitle1', component: 'h2', sx: { fontWeight: 600 } } }} />
      <Divider />
      <CardContent sx={{ py: 0.5 }}>
        <Box component="ul" aria-label="Blueprint history" sx={{ m: 0, p: 0 }}>
          {history.data!.data.map((m, i) => (
            <Box key={m.id}>
              {i > 0 && <Divider component="div" />}
              <MoveItem move={m} module={module} />
            </Box>
          ))}
        </Box>
        {pages > 1 && (
          <Stack direction="row" spacing={1} sx={{ py: 1, alignItems: 'center' }}>
            <Button size="small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button>
            <Typography variant="caption">{page} / {pages}</Typography>
            <Button size="small" disabled={page >= pages} onClick={() => setPage(page + 1)}>Older</Button>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
