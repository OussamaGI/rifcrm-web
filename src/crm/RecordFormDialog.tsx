import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography, useMediaQuery, useTheme } from '@mui/material';
import { errorDetails, errorMessage } from '../api/client';
import { useSaveRecord } from '../api/records';
import type { CrmRecord, ModuleDef, RecordData, RecordRef, WizardDraft } from '../api/types';
import { useDeleteDraft, useMyWizard } from '../api/wizards';
import { RecordWizardDialog } from './RecordWizardDialog';
import { useAuth } from '../auth/AuthContext';
import { useNotify } from '../components/Notifier';
import { fullName } from '../utils/validation';
import { buildSchema, fromFormValue, initialValues, type FormValue } from './fields';
import { FieldInput } from './FieldInput';
import { useLayoutRules, withRequired, withRules } from './rules';
import { OwnerField, createdMessage, ownerByRulesDefault } from './OwnerField';

interface Props {
  module: ModuleDef;
  open: boolean;
  /** Edit this record; omit to create. */
  record?: CrmRecord | null;
  /** Prefilled values for a new record (e.g. a task's "Related To"). */
  preset?: RecordData;
  presetRefs?: Record<string, RecordRef>;
  onClose: () => void;
  onSaved?: (record: CrmRecord) => void;
  /** Fields that change only through a blueprint (BP-9), with the hint to show: read-only on the form. */
  lockedFields?: Record<string, string>;
  /** Resume a draft (WIZ-11): in its wizard when the person still has it, otherwise in the one-page form. */
  draft?: WizardDraft | null;
}

type Values = Record<string, FormValue>;

/**
 * Create / edit form. People with a wizard for the module (WIZ-4) get it,
 * screen by screen; everyone else gets the one-page form of their layout.
 */
export function RecordFormDialog(props: Props) {
  const wizard = useMyWizard(props.module.name, props.open);
  const deleteDraft = useDeleteDraft(props.module.name);
  if (props.open && wizard.isLoading) return null;
  if (wizard.data) return <RecordWizardDialog {...props} wizard={wizard.data} />;
  if (!props.draft) return <OnePageFormDialog {...props} />;
  // A draft whose wizard is gone opens in the one-page form, and is deleted once saved.
  const draft = props.draft;
  return (
    <OnePageFormDialog
      {...props}
      preset={draft.values}
      onSaved={(r) => {
        deleteDraft.mutate(draft.id);
        props.onSaved?.(r);
      }}
    />
  );
}

/** Create / edit form generated from the module's field definitions and the sections of the user's layout. */
function OnePageFormDialog({ module, open, record, preset, presetRefs, onClose, onSaved, lockedFields }: Props) {
  const { user, can } = useAuth();
  const notify = useNotify();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const save = useSaveRecord(module.name);
  // Only the fields of the user's layout (UX-17) are on the form. The others keep their values
  // (and get their defaults on create, server side).
  const editable = useMemo(() => {
    const inLayout = new Set(module.sections.flatMap((s) => s.fields));
    return module.fields.filter((f) => !f.readOnly && inLayout.has(f.name) && !(record && lockedFields?.[f.name]));
  }, [module, record, lockedFields]);
  const schema = useMemo(() => buildSchema(editable), [editable]);
  const [owner, setOwner] = useState<RecordRef | null>(null);
  const [byRules, setByRules] = useState(false);

  // Layout and validation rules (AUT-13, AUT-17) on top of the field rules.
  const resolver = useMemo(() => withRules(yupResolver(schema) as never, module, record, new Set(editable.map((f) => f.name))), [schema, module, record, editable]);
  const { control, handleSubmit, reset, setError, formState: { errors, isSubmitting, dirtyFields } } = useForm<Values>({ resolver });
  const rules = useLayoutRules(module, control, record);

  // Reset only when the dialog opens or its subject changes (not on every render).
  useEffect(() => {
    if (!open) return;
    reset(initialValues(module, record, preset, presetRefs));
    const o = record ? record.owner : user;
    setOwner(o ? { id: o.id, module: 'users', title: fullName(o), email: o.email } : null);
    setByRules(ownerByRulesDefault(module, !record));
  }, [open, module, record?.id, record?.updatedAt, preset, presetRefs, reset, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const currency = useWatch({ control, name: 'currency' });

  const onSubmit = async (values: Values) => {
    const payload: RecordData = {};
    for (const f of editable) {
      // On edit, send only what changed so server-side defaults (e.g. stage -> probability) still apply.
      if (record && !dirtyFields[f.name]) continue;
      const v = fromFormValue(f, values[f.name]);
      if (!record && v === null) continue;
      payload[f.name] = v;
    }
    const ownerChanged = owner && owner.id !== (record ? record.owner?.id : user?.id);
    // AUT-25: left to the assignment rules, no owner is sent.
    if (!(byRules && !record) && (ownerChanged || (!record && owner))) payload.ownerId = owner!.id;

    try {
      const saved = await save.mutateAsync({ id: record?.id, values: payload });
      notify(record ? `${module.singularName} updated` : createdMessage(module, saved));
      if (saved.visible !== false) onSaved?.(saved);
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      const unmatched = details.filter((d) => {
        if (!editable.some((f) => f.name === d.path)) return true;
        setError(d.path, { message: d.message });
        return false;
      });
      if (!details.length || unmatched.length) setError('root', { message: unmatched.length ? unmatched.map((d) => d.message).join('. ') : errorMessage(err) });
    }
  };

  const sections = module.sections
    .map((s) => ({
      name: s.name,
      fields: s.fields
        .filter((n) => !rules.hidden.has(n))
        .map((n) => editable.find((f) => f.name === n) ?? (record && lockedFields?.[n] ? module.fields.find((f) => f.name === n) : undefined))
        .filter((f) => !!f)
        .map((f) => withRequired(f, rules.required)),
    }))
    .filter((s) => s.fields.length);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen}>
      <DialogTitle>{record ? `Edit ${record.title}` : `New ${module.singularName.toLowerCase()}`}</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent dividers>
          <Stack spacing={3}>
            {errors.root && <Alert severity="error">{errors.root.message}</Alert>}
            {sections.map((section) => (
              <Box key={section.name} component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
                <Typography component="legend" variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  {section.name}
                </Typography>
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  {section.fields.map((f) => (
                    <Box key={f.name} sx={{ gridColumn: f.type === 'textarea' || (f.type === 'reference' && (f.options.targetModules?.length ?? 0) > 1) ? '1 / -1' : undefined }}>
                      {record && lockedFields?.[f.name] ? (
                        <TextField label={f.label} value={String(record.data[f.name] ?? '')} fullWidth disabled helperText={lockedFields[f.name]} slotProps={{ input: { readOnly: true } }} />
                      ) : (
                        <FieldInput field={f} control={control} currency={typeof currency === 'string' ? currency : undefined} />
                      )}
                    </Box>
                  ))}
                </Box>
              </Box>
            ))}
            <OwnerField module={module} creating={!record} byRules={byRules} onByRules={setByRules} owner={owner} onOwner={setOwner} canPick={can('users:read')}
              helperText="Who is responsible for this record. You can assign yourself or members of your team." />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            {record ? 'Save' : `Create ${module.singularName.toLowerCase()}`}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
