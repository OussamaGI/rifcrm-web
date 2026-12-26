/**
 * A record form broken into screens (WIZ-5 … WIZ-7, WIZ-11, WIZ-12): a
 * progress indicator, each screen checked on Next, values kept between
 * screens, drafts of new records and the screen's custom buttons.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, ListItemText, Menu, MenuItem, Stack, Step, StepButton, Stepper, TextField, Typography,
} from '@mui/material';
import MoreHoriz from '@mui/icons-material/MoreHoriz';
import { errorDetails, errorMessage } from '../api/client';
import { useSaveRecord } from '../api/records';
import type { CrmRecord, FieldDef, ModuleDef, MyWizard, RecordData, RecordRef, WizardButton, WizardDraft } from '../api/types';
import { useDeleteDraft, useRunWizardButton, useSaveDraft } from '../api/wizards';
import { useAuth } from '../auth/AuthContext';
import { useNotify } from '../components/Notifier';
import { useFullScreenDialog } from '../components/useFullScreenDialog';
import { textOn } from '../pages/blueprints/flow';
import { fullName } from '../utils/validation';
import { buildSchema, fromFormValue, initialValues, type FormValue } from './fields';
import { FieldInput } from './FieldInput';
import { useLayoutRules, withRequired, withRules } from './rules';
import { OwnerField, createdMessage, ownerByRulesDefault } from './OwnerField';

export interface RecordWizardProps {
  module: ModuleDef;
  wizard: MyWizard;
  open: boolean;
  record?: CrmRecord | null;
  preset?: RecordData;
  presetRefs?: Record<string, RecordRef>;
  /** Resume this draft (new records only). */
  draft?: WizardDraft | null;
  onClose: () => void;
  onSaved?: (record: CrmRecord) => void;
  lockedFields?: Record<string, string>;
  /** Settings preview: everything works, nothing is saved. */
  preview?: boolean;
}

type Values = Record<string, FormValue>;
type Intent = { kind: 'save' } | { kind: 'save_new' } | { kind: 'function'; button: WizardButton };

const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

export function RecordWizardDialog({ module, wizard, open, record, preset, presetRefs, draft, onClose, onSaved, lockedFields, preview }: RecordWizardProps) {
  const { user, can } = useAuth();
  const notify = useNotify();
  const fullScreen = useFullScreenDialog();
  const save = useSaveRecord(module.name);
  const saveDraft = useSaveDraft(module.name);
  const deleteDraft = useDeleteDraft(module.name);
  const runButton = useRunWizardButton();
  const screens = wizard.screens;
  const editing = !!record;
  const draftsAllowed = wizard.allowDrafts && !editing;
  const byName = useMemo(() => new Map(module.fields.map((f) => [f.name, f])), [module.fields]);

  /** Fields people fill in on each screen (read-only fields are not inputs; locked fields are shown read-only). */
  const screenFields = useMemo(
    () => screens.map((s) => s.sections.flatMap((sec) => sec.fields).map((n) => byName.get(n)).filter((f): f is FieldDef => !!f && !f.readOnly && !(editing && lockedFields?.[f.name]))),
    [screens, byName, editing, lockedFields],
  );
  const editable = useMemo(() => screenFields.flat(), [screenFields]);
  const schema = useMemo(() => buildSchema(editable), [editable]);
  // Layout and validation rules (AUT-13, AUT-17) on top of the field rules.
  const resolver = useMemo(() => withRules(yupResolver(schema) as never, module, record, new Set(editable.map((f) => f.name))), [schema, module, record, editable]);
  const { control, handleSubmit, reset, setError, trigger, getValues, clearErrors, formState: { errors, isDirty, dirtyFields, isSubmitting } } = useForm<Values>({ resolver });
  const rules = useLayoutRules(module, control, record);
  /** Screens whose every field a layout rule hides now: skipped, shown as "Not needed". */
  const skipped = useMemo(
    () => screens.map((s, i) => {
      const all = s.sections.flatMap((sec) => sec.fields);
      return all.some((n) => rules.hidden.has(n)) && !screenFields[i]!.some((f) => !rules.hidden.has(f.name)) && !all.some((n) => editing && lockedFields?.[n] && !rules.hidden.has(n));
    }),
    [screens, screenFields, rules.hidden, editing, lockedFields],
  );
  const nextShown = (from: number) => {
    for (let i = from + 1; i < screens.length; i++) if (!skipped[i]) return i;
    return -1;
  };
  const prevShown = (from: number) => {
    for (let i = from - 1; i >= 0; i--) if (!skipped[i]) return i;
    return 0;
  };
  const currency = useWatch({ control, name: 'currency' });

  const [index, setIndex] = useState(0);
  /** Screens visited, for Back after a Go to screen button. */
  const [trail, setTrail] = useState<number[]>([]);
  /** The furthest screen reached; later ones open from the progress indicator once reached. */
  const [reached, setReached] = useState(0);
  const [owner, setOwner] = useState<RecordRef | null>(null);
  const [byRules, setByRules] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [confirming, setConfirming] = useState<WizardButton | null>(null);
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const startAt = (i: number) => {
    setIndex(i);
    setTrail([]);
    setReached(editing ? screens.length - 1 : i);
  };

  useEffect(() => {
    if (!open) return;
    reset(initialValues(module, record, draft ? draft.values : preset, presetRefs));
    const o = record ? record.owner : user;
    setOwner(o ? { id: o.id, module: 'users', title: fullName(o), email: o.email } : null);
    setByRules(ownerByRulesDefault(module, !record));
    setDraftId(draft?.id ?? null);
    const resumeAt = draft?.screen ? screens.findIndex((s) => s.id === draft.screen!.id) : -1;
    startAt(Math.max(0, resumeAt));
    if (draft?.screen && resumeAt < 0) notify('The wizard changed since this draft was saved: it opens on the first screen', 'info');
  }, [open, module, record?.id, record?.updatedAt, draft?.id, preset, presetRefs, reset, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus moves to the screen's title, so screen readers announce the new screen.
  useEffect(() => {
    if (open) titleRef.current?.focus();
  }, [index, open]);

  const screen = screens[index];
  const last = nextShown(index) < 0;

  const goTo = (i: number, remember = true) => {
    if (remember) setTrail((t) => [...t, index]);
    setIndex(i);
    setReached((r) => Math.max(r, i));
  };

  /** Checks one screen's fields; errors show on them and the first one gets focus. */
  const checkScreen = (i: number) => trigger(screenFields[i]!.map((f) => f.name), { shouldFocus: true });

  /** Checks every screen and goes to the first with a problem. */
  const checkAll = async () => {
    for (let i = 0; i < screens.length; i++) {
      if (skipped[i]) continue;
      if (!(await trigger(screenFields[i]!.map((f) => f.name)))) {
        setIndex(i);
        setTimeout(() => trigger(screenFields[i]!.map((f) => f.name), { shouldFocus: true }));
        return false;
      }
    }
    return true;
  };

  const next = async () => {
    const to = nextShown(index);
    if (to >= 0 && (await checkScreen(index))) goTo(to);
  };
  const back = () => {
    const prev = trail.at(-1);
    setTrail((t) => t.slice(0, -1));
    setIndex(prev !== undefined && !skipped[prev] ? prev : prevShown(index));
  };

  const payload = (values: Values, forDraft = false) => {
    const out: RecordData = {};
    for (const f of editable) {
      if (editing && !dirtyFields[f.name]) continue;
      const v = fromFormValue(f, values[f.name]);
      if ((!editing || forDraft) && isEmpty(v)) continue;
      out[f.name] = v;
    }
    if (!forDraft) {
      const ownerChanged = owner && owner.id !== (record ? record.owner?.id : user?.id);
      // AUT-25: left to the assignment rules, no owner is sent.
      if (!(byRules && !editing) && (ownerChanged || (!editing && owner))) out.ownerId = owner!.id;
    }
    return out;
  };

  /** Server errors go to the screen of their field. */
  const showServerError = (err: unknown) => {
    const details = errorDetails(err);
    let first = -1;
    const unmatched = details.filter((d) => {
      const at = screenFields.findIndex((fs) => fs.some((f) => f.name === d.path));
      if (at < 0) return true;
      setError(d.path, { message: d.message });
      if (first < 0 || at < first) first = at;
      return false;
    });
    if (first >= 0) setIndex(first);
    if (!details.length || unmatched.length) setError('root', { message: unmatched.length ? unmatched.map((d) => d.message).join('. ') : errorMessage(err) });
  };

  const finish = async (intent: Intent) => {
    clearErrors('root');
    if (!(await checkAll())) return;
    if (preview) {
      notify('Preview: the record would be saved now. Nothing is saved in the preview.', 'info');
      if (intent.kind === 'save_new') {
        reset(initialValues(module));
        startAt(0);
      }
      return;
    }
    setBusy(true);
    try {
      const saved = await save.mutateAsync({ id: record?.id, values: payload(getValues()) });
      if (draftId) await deleteDraft.mutateAsync(draftId).catch(() => undefined);
      setDraftId(null);
      notify(editing ? `${module.singularName} updated` : createdMessage(module, saved));
      if (intent.kind === 'function' && saved.visible !== false) {
        try {
          const run = await runButton.mutateAsync({ wizardId: wizard.id, buttonId: intent.button.id, recordId: saved.id });
          notify(run.error ? `${intent.button.label}: ${run.error}` : `${intent.button.label}: ${run.message ?? 'done'}`, run.error ? 'error' : 'success');
        } catch (err) {
          notify(`Saved, but ${intent.button.label} didn't run: ${errorMessage(err)}`, 'error');
        }
      }
      if (intent.kind === 'save_new') {
        reset(initialValues(module, null, preset, presetRefs));
        startAt(0);
        return;
      }
      if (saved.visible !== false) onSaved?.(saved);
      onClose();
    } catch (err) {
      showServerError(err);
    } finally {
      setBusy(false);
    }
  };

  const storeDraft = async () => {
    if (preview) {
      notify('Preview: a draft would be saved now.', 'info');
      return;
    }
    setBusy(true);
    try {
      const d = await saveDraft.mutateAsync({ id: draftId ?? undefined, wizardId: wizard.id, screenId: screen?.id ?? null, values: payload(getValues(), true) });
      setDraftId(d.id);
      notify('Draft saved. Find it under Drafts on the list page.');
      setLeaving(false);
      onClose();
    } catch (err) {
      showServerError(err);
    } finally {
      setBusy(false);
    }
  };

  const press = async (b: WizardButton) => {
    setMoreAnchor(null);
    if (b.action === 'goto') {
      const to = screens.findIndex((s) => s.id === b.screenId);
      if (to >= 0 && (await checkScreen(index))) goTo(to);
    } else if (b.action === 'save') void finish({ kind: 'save' });
    else if (b.action === 'save_new') void finish({ kind: 'save_new' });
    else if (b.action === 'draft') void storeDraft();
    else if (b.action === 'function') {
      if (b.confirm) setConfirming(b);
      else void finish({ kind: 'function', button: b });
    }
  };

  const close = () => {
    if (isDirty && !preview) setLeaving(true);
    else onClose();
  };

  if (!screen) return null;
  const buttons = screen.buttons.filter((b) => b.action !== 'draft' || draftsAllowed);
  const before = buttons.filter((b) => b.position === 'before');
  const after = buttons.filter((b) => b.position !== 'before');
  const customButton = (b: WizardButton) => (
    <Button key={b.id} variant="contained" onClick={() => press(b)} disabled={busy}
      sx={b.color ? { bgcolor: b.color, color: textOn(b.color), '&:hover': { bgcolor: b.color, filter: 'brightness(0.92)' } } : undefined}>
      {b.label}
    </Button>
  );
  const labels = screen.labels ?? {};
  const saveLabel = labels.save || (editing ? 'Save' : `Create ${module.singularName.toLowerCase()}`);

  return (
    <>
      <Dialog open={open} onClose={close} fullWidth maxWidth="md" fullScreen={fullScreen} aria-labelledby="wizard-title">
        <DialogTitle id="wizard-title" sx={{ pb: 1 }}>
          {editing ? `Edit ${record!.title}` : `New ${module.singularName.toLowerCase()}`}
          {preview && <Typography component="span" variant="body2" color="text.secondary"> · Preview of {wizard.name}</Typography>}
        </DialogTitle>
        <Box sx={{ px: 3, pb: 2 }}>
          {fullScreen || screens.length > 5 ? (
            <Box aria-label="Progress">
              <Typography variant="caption" color="text.secondary">Screen {index + 1} of {screens.length}</Typography>
              <LinearProgress variant="determinate" value={((index + 1) / screens.length) * 100} aria-label={`Screen ${index + 1} of ${screens.length}: ${screen.name}`} sx={{ mt: 0.5, borderRadius: 1 }} />
            </Box>
          ) : (
            <Stepper nonLinear activeStep={index} aria-label="Progress" alternativeLabel={screens.length > 3}>
              {screens.map((s, i) => (
                <Step key={s.id} completed={i < reached && i !== index && !skipped[i]} disabled={skipped[i]}>
                  <StepButton onClick={() => goTo(i, false)} disabled={i > reached || skipped[i]} aria-current={i === index ? 'step' : undefined}
                    optional={skipped[i] ? <Typography variant="caption" color="text.secondary">Not needed</Typography> : undefined}>{s.name}</StepButton>
                </Step>
              ))}
            </Stepper>
          )}
        </Box>
        <form onSubmit={handleSubmit(() => (last || editing ? finish({ kind: 'save' }) : next()))} noValidate>
          <DialogContent dividers>
            <Stack spacing={3}>
              <Box>
                <Typography ref={titleRef} tabIndex={-1} component="h3" variant="h6" sx={{ outline: 'none' }}>{screen.name}</Typography>
                {screen.description && <Typography variant="body2" color="text.secondary">{screen.description}</Typography>}
              </Box>
              {errors.root && <Alert severity="error">{errors.root.message}</Alert>}
              {screen.sections.map((section) => {
                const fields = section.fields
                  .filter((n) => !rules.hidden.has(n))
                  .map((n) => byName.get(n))
                  .filter((f): f is FieldDef => !!f && (!f.readOnly || !!(editing && lockedFields?.[f.name])))
                  .map((f) => withRequired(f, rules.required));
                if (!fields.length) return null;
                return (
                  <Box key={section.name} component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
                    <Typography component="legend" variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5 }}>{section.name}</Typography>
                    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
                      {fields.map((f) => (
                        <Box key={f.name} sx={{ gridColumn: f.type === 'textarea' || (f.type === 'reference' && (f.options.targetModules?.length ?? 0) > 1) ? '1 / -1' : undefined }}>
                          {editing && lockedFields?.[f.name] ? (
                            <TextField label={f.label} value={String(record!.data[f.name] ?? '')} fullWidth disabled helperText={lockedFields[f.name]} slotProps={{ input: { readOnly: true } }} />
                          ) : (
                            <FieldInput field={f} control={control} currency={typeof currency === 'string' ? currency : undefined} />
                          )}
                        </Box>
                      ))}
                    </Box>
                  </Box>
                );
              })}
              {last && (
                <OwnerField module={module} creating={!editing} byRules={byRules} onByRules={setByRules} owner={owner} onOwner={setOwner} canPick={can('users:read')}
                  helperText="Who is responsible for this record." />
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ flexWrap: 'wrap', gap: 1, '& > :not(style) ~ :not(style)': { ml: 0 } }}>
            <Button onClick={close}>{labels.cancel || 'Cancel'}</Button>
            {draftsAllowed && <Button onClick={storeDraft} disabled={busy}>Save as draft</Button>}
            <Box sx={{ flex: 1 }} />
            {fullScreen && buttons.length ? (
              <>
                <Button variant="outlined" startIcon={<MoreHoriz />} aria-haspopup="menu" onClick={(e) => setMoreAnchor(e.currentTarget)}>More</Button>
                <Menu anchorEl={moreAnchor} open={!!moreAnchor} onClose={() => setMoreAnchor(null)}>
                  {buttons.map((b) => <MenuItem key={b.id} onClick={() => press(b)}><ListItemText primary={b.label} /></MenuItem>)}
                </Menu>
              </>
            ) : (
              before.map(customButton)
            )}
            {(index > 0 || trail.length > 0) && <Button variant="outlined" onClick={back} disabled={busy}>{labels.back || 'Back'}</Button>}
            {!last && <Button variant={editing ? 'outlined' : 'contained'} onClick={next} disabled={busy}>{labels.next || 'Next'}</Button>}
            {(last || editing) && <Button type="submit" variant="contained" loading={busy || isSubmitting}>{saveLabel}</Button>}
            {!fullScreen && after.map(customButton)}
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={leaving} onClose={() => setLeaving(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Leave without saving?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">{draftsAllowed ? 'Save what you entered as a draft to finish it later, or discard it.' : 'What you entered will be lost.'}</Typography>
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Button onClick={() => setLeaving(false)}>Keep editing</Button>
          <Button color="error" onClick={() => { setLeaving(false); onClose(); }}>Discard</Button>
          {draftsAllowed && <Button variant="contained" onClick={storeDraft} loading={saveDraft.isPending}>Save as draft</Button>}
        </DialogActions>
      </Dialog>

      <Dialog open={!!confirming} onClose={() => setConfirming(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirming?.label}</DialogTitle>
        <DialogContent><Typography variant="body2">{confirming?.confirm}</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => { const b = confirming!; setConfirming(null); void finish({ kind: 'function', button: b }); }}>{confirming?.label}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
