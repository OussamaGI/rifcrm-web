import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, type Path, type Resolver } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import {
  Alert, Autocomplete, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, FormGroup, ListSubheader,
  MenuItem, Stack, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { errorDetails, errorMessage } from '../../../api/client';
import { useBuilderModules, useSaveField, type FieldPayload } from '../../../api/builder';
import type { FieldDef, FieldType, ModuleDef } from '../../../api/types';
import { useNotify } from '../../../components/Notifier';
import { isoToLocalInput } from '../../../crm/fields';
import {
  FIELD_NAME_RE, NO_DEFAULT_TYPES, NUMBER_TYPES, RESERVED_FIELD_NAMES, TEXT_TYPES, TYPE_GROUPS, TYPE_LABEL, UNIQUE_TYPES, fromOptionsForm, toFieldName,
  toOptionsForm, type OptionsForm,
} from './builder';

interface Values {
  label: string;
  name: string;
  type: FieldType;
  section: string;
  required: boolean;
  isUnique: boolean;
  readOnly: boolean;
  showInList: boolean;
  helpText: string;
  defaultValue: string | string[];
  options: OptionsForm;
}

const optionalNumber = yup.string().test('number', 'Must be a number', (v) => !v || !Number.isNaN(Number(v)));

const schema = (existing: Set<string>, creating: boolean) =>
  yup.object({
    label: yup.string().trim().required('Enter a label').max(100),
    name: creating
      ? yup
          .string()
          .required('Enter an API name')
          .matches(FIELD_NAME_RE, 'Start with a lowercase letter; letters, numbers or underscores only')
          .test('reserved', 'This name is reserved', (v) => !RESERVED_FIELD_NAMES.has(v ?? ''))
          .test('unique', 'Another field already uses this name', (v) => !existing.has(v ?? ''))
      : yup.string(),
    section: yup.string().trim().required('Choose or type a section').max(60),
    helpText: yup.string().max(500),
    options: yup.object({
      min: optionalNumber,
      max: optionalNumber,
      minLength: optionalNumber,
      maxLength: optionalNumber,
      precision: optionalNumber,
      pattern: yup.string().test('regex', 'Not a valid regular expression', (v) => {
        if (!v) return true;
        try {
          new RegExp(v);
          return true;
        } catch {
          return false;
        }
      }),
      values: yup.string().when('$type', {
        is: (t: FieldType) => t === 'picklist' || t === 'multipicklist',
        then: (s) => s.test('values', 'Add at least one value', (v) => !!v?.trim()),
      }),
      targetModules: yup.array(yup.string()).when('$type', {
        is: 'reference',
        then: (s) => s.min(1, 'Choose at least one module'),
      }),
    }),
  });

/** Default value as typed in the form -> API value. */
function defaultPayload(type: FieldType, v: string | string[]): unknown {
  if (Array.isArray(v)) return v.length ? v : null;
  if (v === '') return null;
  if (type === 'boolean') return v === 'true';
  if (NUMBER_TYPES.has(type)) return Number(v);
  if (type === 'datetime') return new Date(v).toISOString();
  return v;
}

function defaultForm(field: FieldDef | null): string | string[] {
  const v = field?.defaultValue;
  if (v === null || v === undefined) return field?.type === 'multipicklist' ? [] : '';
  if (Array.isArray(v)) return v.map(String);
  if (field?.type === 'datetime') return isoToLocalInput(String(v));
  return String(v);
}

interface Props {
  module: ModuleDef;
  field: FieldDef | null; // null = new field
  open: boolean;
  defaultSection?: string;
  onClose: () => void;
  /** Called with the saved field (e.g. to place a new field in a custom layout). */
  onSaved?: (field: FieldDef) => void;
}

export function FieldDialog({ module, field, open, defaultSection, onClose, onSaved }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const creating = !field;
  const locked = !!field?.isSystem; // standard fields: presentation only
  const modules = useBuilderModules();
  const save = useSaveField(module.name);
  const notify = useNotify();
  const sections = useMemo(() => module.sections.map((s) => s.name), [module.sections]);
  const existing = useMemo(() => new Set(module.fields.map((f) => f.name)), [module.fields]);

  const initial = (): Values => ({
    label: field?.label ?? '',
    name: field?.name ?? '',
    type: field?.type ?? 'text',
    section: field?.section ?? defaultSection ?? sections.at(-1) ?? 'Details',
    required: field?.required ?? false,
    isUnique: field?.isUnique ?? false,
    readOnly: field?.readOnly ?? false,
    showInList: field?.showInList ?? false,
    helpText: field?.helpText ?? '',
    defaultValue: defaultForm(field),
    options: toOptionsForm(field?.options),
  });

  const resolver = useMemo(() => yupResolver(schema(existing, creating)) as unknown as Resolver<Values, { type: FieldType }>, [existing, creating]);
  const [type, setType] = useState<FieldType>(field?.type ?? 'text');
  // The field type is passed to Yup as context ($type) for type-dependent rules.
  const form = useForm<Values, { type: FieldType }>({ defaultValues: initial(), resolver, context: { type } });
  const { control, register, handleSubmit, reset, watch, setValue, getFieldState, setError, formState: { errors, isSubmitting } } = form;
  const watchedType = watch('type');
  useEffect(() => setType(watchedType), [watchedType]);
  const values = watch('options.values');
  const picklistValues = useMemo(() => [...new Set((values ?? '').split('\n').map((v) => v.trim()).filter(Boolean))], [values]);
  // BP-3: an edited single-select picklist can rename values; records and blueprints then follow the new name.
  const oldValues = useMemo(() => (field?.type === 'picklist' ? (field.options.values ?? []) : []), [field]);
  const removedValues = oldValues.filter((v) => !picklistValues.includes(v));
  const addedValues = picklistValues.filter((v) => !oldValues.includes(v));
  // The admin's own choices; values they haven't touched are guessed by position (a value edited in place).
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const renames: Record<string, string> = {};
  for (const v of removedValues) {
    const own = chosen[v];
    const guess = picklistValues[oldValues.indexOf(v)];
    const pick = own !== undefined && (own === '' || addedValues.includes(own)) ? own : guess && addedValues.includes(guess) && !Object.values(renames).includes(guess) ? guess : '';
    renames[v] = pick;
  }
  const setRenames = (next: Record<string, string>) => setChosen({ ...chosen, ...next });

  useEffect(() => {
    if (open) {
      reset(initial());
      setType(field?.type ?? 'text');
      setChosen({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, field]);

  // Suggest the API name from the label until the user edits it.
  const label = watch('label');
  useEffect(() => {
    if (creating && !getFieldState('name').isDirty) setValue('name', toFieldName(label));
  }, [creating, label, getFieldState, setValue]);

  // Picklist values changed: drop a default that no longer exists.
  useEffect(() => {
    const d = form.getValues('defaultValue');
    if (type === 'picklist' && typeof d === 'string' && d && !picklistValues.includes(d)) setValue('defaultValue', '');
    if (type === 'multipicklist' && Array.isArray(d) && d.some((v) => !picklistValues.includes(v))) setValue('defaultValue', d.filter((v) => picklistValues.includes(v)));
  }, [type, picklistValues, form, setValue]);

  const onSubmit = async (v: Values) => {
    const presentation = { label: v.label.trim(), section: v.section.trim(), helpText: v.helpText.trim() || null, showInList: v.showInList };
    const payload: FieldPayload = locked
      ? presentation
      : {
          ...presentation,
          ...(creating ? { name: v.name, type: v.type } : {}),
          required: v.required,
          isUnique: UNIQUE_TYPES.has(v.type) ? v.isUnique : false,
          readOnly: v.readOnly,
          defaultValue: NO_DEFAULT_TYPES.has(v.type) ? null : defaultPayload(v.type, v.defaultValue),
          options: fromOptionsForm(v.type, v.options),
        };
    const renameValues = Object.entries(renames).filter(([, to]) => to).map(([from, to]) => ({ from, to }));
    if (!locked && !creating && v.type === 'picklist' && renameValues.length) payload.renameValues = renameValues;
    try {
      const saved = await save.mutateAsync({ field: field?.name, payload });
      onSaved?.(saved);
      notify(creating ? `Field “${payload.label}” added` : `Field “${payload.label}” saved`);
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      const known = new Set(['label', 'name', 'section', 'helpText', 'defaultValue', 'isUnique', ...Object.keys(v.options).map((k) => `options.${k}`)]);
      details.filter((d) => known.has(d.path)).forEach((d) => setError(d.path as Path<Values>, { message: d.message }));
      if (!details.some((d) => known.has(d.path))) setError('root', { message: errorMessage(err) });
    }
  };

  const optionError = (k: keyof OptionsForm) => errors.options?.[k]?.message as string | undefined;
  const numberInput = (k: keyof OptionsForm, lbl: string, extra?: object) => (
    <TextField label={lbl} {...register(`options.${k}` as Path<Values>)} disabled={locked} error={!!optionError(k)} helperText={optionError(k)}
      slotProps={{ htmlInput: { inputMode: 'decimal' } }} fullWidth {...extra} />
  );
  const targetModules = (modules.data ?? []).filter((m) => m.isEnabled || field?.options.targetModules?.includes(m.name));

  const renderDefault = () => {
    if (NO_DEFAULT_TYPES.has(type)) return null;
    const common = { label: 'Default value', fullWidth: true, disabled: locked, error: !!errors.defaultValue, helperText: errors.defaultValue?.message ?? 'Pre-filled on new records' };
    return (
      <Controller
        name="defaultValue"
        control={control}
        render={({ field: input }) => {
          if (type === 'boolean' || type === 'picklist') {
            const opts = type === 'boolean' ? [['true', 'Yes'], ['false', 'No']] : picklistValues.map((p) => [p, p]);
            return (
              <TextField {...common} select value={input.value} onChange={input.onChange}>
                <MenuItem value=""><em>None</em></MenuItem>
                {opts.map(([val, text]) => <MenuItem key={val} value={val}>{text}</MenuItem>)}
              </TextField>
            );
          }
          if (type === 'multipicklist') {
            return (
              <TextField {...common} select value={Array.isArray(input.value) ? input.value : []} onChange={(e) => input.onChange(e.target.value)}
                slotProps={{ select: { multiple: true, renderValue: (s) => (s as string[]).join(', ') } }}>
                {picklistValues.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
              </TextField>
            );
          }
          const inputType = { date: 'date', time: 'time', datetime: 'datetime-local' }[type as string] ?? 'text';
          return (
            <TextField {...common} type={inputType} value={input.value} onChange={input.onChange} multiline={type === 'textarea'}
              slotProps={{ inputLabel: inputType !== 'text' ? { shrink: true } : undefined }} />
          );
        }}
      />
    );
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={fullScreen}>
      <DialogTitle>{creating ? `New field in ${module.displayName}` : `Edit field: ${field.label}`}</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            {errors.root && <Alert severity="error">{errors.root.message}</Alert>}
            {locked && <Alert severity="info">This is a standard field. You can change its label, help text, section and list visibility. Its type and rules are fixed because built-in logic depends on them.</Alert>}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Label" required autoFocus fullWidth {...register('label')} error={!!errors.label} helperText={errors.label?.message} />
              <TextField label="API name" required fullWidth {...register('name')} disabled={!creating}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { style: { fontFamily: 'monospace' } } }}
                error={!!errors.name} helperText={errors.name?.message ?? (creating ? 'Key used in the API, imports and filters. Cannot be changed later.' : 'Cannot be changed')} />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Controller
                name="type"
                control={control}
                render={({ field: input }) => (
                  <TextField select label="Type" fullWidth value={input.value} onChange={input.onChange} disabled={!creating}
                    helperText={creating ? 'Cannot be changed after the field is created' : 'Cannot be changed'}>
                    {TYPE_GROUPS.flatMap((g) => [
                      <ListSubheader key={g.label}>{g.label}</ListSubheader>,
                      ...g.types.map((t) => (
                        <MenuItem key={t.type} value={t.type}>
                          <Box>
                            <Typography variant="body2">{t.label}</Typography>
                            <Typography variant="caption" color="text.secondary">{t.hint}</Typography>
                          </Box>
                        </MenuItem>
                      )),
                    ])}
                  </TextField>
                )}
              />
              <Controller
                name="section"
                control={control}
                render={({ field: input }) => (
                  <Autocomplete freeSolo fullWidth options={sections} value={input.value} onChange={(_, v) => input.onChange(v ?? '')} onInputChange={(_, v) => input.onChange(v)}
                    renderInput={(params) => <TextField {...params} label="Section" required error={!!errors.section} helperText={errors.section?.message ?? 'Pick a section or type a new one'} />} />
                )}
              />
            </Stack>

            <TextField label="Help text" {...register('helpText')} multiline error={!!errors.helpText} helperText={errors.helpText?.message ?? 'Shown under the input on forms'} />

            <FormGroup row>
              <Controller name="required" control={control} render={({ field: i }) => (
                <FormControlLabel control={<Checkbox checked={i.value} onChange={(e) => i.onChange(e.target.checked)} disabled={locked} />} label="Required" />
              )} />
              {UNIQUE_TYPES.has(type) && (
                <Controller name="isUnique" control={control} render={({ field: i }) => (
                  <FormControlLabel control={<Checkbox checked={i.value} onChange={(e) => i.onChange(e.target.checked)} disabled={locked} />} label="Unique values" />
                )} />
              )}
              <Controller name="readOnly" control={control} render={({ field: i }) => (
                <FormControlLabel control={<Checkbox checked={i.value} onChange={(e) => i.onChange(e.target.checked)} disabled={locked} />} label="Read-only" />
              )} />
              <Controller name="showInList" control={control} render={({ field: i }) => (
                <FormControlLabel control={<Checkbox checked={i.value} onChange={(e) => i.onChange(e.target.checked)} />} label="Show in list view" />
              )} />
            </FormGroup>
            {errors.isUnique && <Typography color="error" variant="caption">{errors.isUnique.message}</Typography>}

            <Divider textAlign="left"><Typography variant="overline">{TYPE_LABEL[type]} settings</Typography></Divider>

            {TEXT_TYPES.has(type) && (
              <Stack spacing={2}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  {numberInput('minLength', 'Minimum length')}
                  {numberInput('maxLength', 'Maximum length')}
                </Stack>
                {(type === 'text' || type === 'textarea') && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField label="Pattern (regular expression)" fullWidth {...register('options.pattern')} disabled={locked}
                      slotProps={{ htmlInput: { style: { fontFamily: 'monospace' } } }} error={!!optionError('pattern')} helperText={optionError('pattern') ?? 'e.g. ^[A-Z]{3}-\\d+$'} />
                    <TextField label="Pattern error message" fullWidth {...register('options.patternMessage')} disabled={locked} helperText="e.g. Use the format ABC-123" />
                  </Stack>
                )}
              </Stack>
            )}
            {NUMBER_TYPES.has(type) && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                {numberInput('min', 'Minimum value')}
                {numberInput('max', 'Maximum value')}
                {type !== 'integer' && numberInput('precision', 'Decimal places', { helperText: optionError('precision') ?? '0–6, default 2' })}
              </Stack>
            )}
            {(type === 'date' || type === 'datetime') && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField label="Earliest date" type="date" fullWidth {...register('options.minDate')} disabled={locked} slotProps={{ inputLabel: { shrink: true } }}
                  error={!!optionError('minDate')} helperText={optionError('minDate')} />
                <TextField label="Latest date" type="date" fullWidth {...register('options.maxDate')} disabled={locked} slotProps={{ inputLabel: { shrink: true } }}
                  error={!!optionError('maxDate')} helperText={optionError('maxDate')} />
              </Stack>
            )}
            {(type === 'picklist' || type === 'multipicklist') && (
              <>
              <TextField label="Values" required multiline minRows={4} {...register('options.values')} disabled={locked}
                error={!!optionError('values')} helperText={optionError('values') ?? 'One value per line, in display order'} />
              {!creating && type === 'picklist' && removedValues.length > 0 && addedValues.length > 0 && (
                <Box component="fieldset" sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5, m: 0 }}>
                  <Typography component="legend" variant="subtitle2" sx={{ px: 0.5 }}>Renamed values</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    Records and blueprints with a renamed value get the new name. Values not renamed are removed: records keep them until edited.
                  </Typography>
                  <Stack spacing={1.5}>
                    {removedValues.map((old) => (
                      <TextField key={old} select size="small" label={`${old} becomes`} value={renames[old] ?? ''} onChange={(e) => setRenames({ ...renames, [old]: e.target.value })}>
                        <MenuItem value="">Removed, not renamed</MenuItem>
                        {addedValues.filter((a) => a === renames[old] || !Object.values(renames).includes(a)).map((a) => <MenuItem key={a} value={a}>{a}</MenuItem>)}
                      </TextField>
                    ))}
                  </Stack>
                </Box>
              )}
              </>
            )}
            {type === 'reference' && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="options.targetModules"
                  control={control}
                  render={({ field: input }) => (
                    <TextField select label="Links to" required fullWidth value={input.value} onChange={(e) => input.onChange(e.target.value)} disabled={locked}
                      slotProps={{ select: { multiple: true, renderValue: (s) => (s as string[]).map((n) => modules.data?.find((m) => m.name === n)?.displayName ?? n).join(', ') } }}
                      error={!!optionError('targetModules')} helperText={optionError('targetModules') ?? 'One module, or several for a polymorphic link'}>
                      {targetModules.map((m) => (
                        <MenuItem key={m.name} value={m.name}>
                          <Checkbox size="small" checked={input.value.includes(m.name)} />
                          {m.displayName}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
                <Controller
                  name="options.onDelete"
                  control={control}
                  render={({ field: input }) => (
                    <TextField select label="When the linked record is deleted" fullWidth value={input.value} onChange={input.onChange} disabled={locked}>
                      <MenuItem value="set_null">Clear this field</MenuItem>
                      <MenuItem value="cascade">Delete this record too</MenuItem>
                      <MenuItem value="restrict">Prevent the deletion</MenuItem>
                    </TextField>
                  )}
                />
              </Stack>
            )}
            {type === 'user' && <Typography variant="body2" color="text.secondary">Pick any active member of your organization.</Typography>}
            {(type === 'boolean' || type === 'time') && <Typography variant="body2" color="text.secondary">No extra settings for this type.</Typography>}

            {renderDefault()}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>{creating ? 'Add field' : 'Save field'}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
