import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { errorDetails, errorMessage } from '../../../api/client';
import { useSaveModule } from '../../../api/builder';
import { useNotify } from '../../../components/Notifier';
import { IconPicker } from './IconPicker';
import { MODULE_NAME_RE, toModuleName } from './builder';
import { useFullScreenDialog } from '../../../components/useFullScreenDialog';

const schema = yup.object({
  displayName: yup.string().trim().required('Enter a name').max(100),
  singularName: yup.string().trim().required('Enter the singular name').max(100),
  name: yup.string().required('Enter an API name').matches(MODULE_NAME_RE, 'Use 2-50 lowercase letters, numbers or underscores, starting with a letter'),
  description: yup.string().trim().max(500).default(''),
  icon: yup.string().required(),
});
type Values = yup.InferType<typeof schema>;

const EMPTY: Values = { displayName: '', singularName: '', name: '', description: '', icon: 'folder' };

/** Step 1 of building a module: its names and icon. Fields come next, in the builder. */
export function ModuleCreateDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (name: string) => void }) {
  const fullScreen = useFullScreenDialog();
  const save = useSaveModule();
  const notify = useNotify();
  const { register, handleSubmit, reset, setValue, watch, getFieldState, setError, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: yupResolver(schema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    if (open) reset(EMPTY);
  }, [open, reset]);

  // Suggest the singular and API names from the display name until the user edits them.
  const displayName = watch('displayName');
  useEffect(() => {
    if (!getFieldState('name').isDirty) setValue('name', toModuleName(displayName));
    if (!getFieldState('singularName').isDirty) setValue('singularName', displayName.trim().replace(/ies$/i, 'y').replace(/(?<!s)s$/i, ''));
  }, [displayName, getFieldState, setValue]);

  const onSubmit = async (values: Values) => {
    try {
      const created = await save.mutateAsync({ name: values.name, create: true, payload: { ...values, description: values.description || undefined } });
      notify(`${created.displayName} created. Now add its fields.`);
      onClose();
      onCreated(created.name);
    } catch (err) {
      const details = errorDetails(err).filter((d) => d.path in EMPTY);
      details.forEach((d) => setError(d.path as keyof Values, { message: d.message }));
      if (!details.length) setError('root', { message: errorMessage(err) });
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>New module</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent dividers>
          <Stack spacing={2}>
            {errors.root && <Alert severity="error">{errors.root.message}</Alert>}
            <TextField label="Name (plural)" required autoFocus placeholder="Projects" {...register('displayName')} error={!!errors.displayName} helperText={errors.displayName?.message ?? 'Shown in the navigation and lists'} />
            <TextField label="Singular name" required placeholder="Project" {...register('singularName')} slotProps={{ inputLabel: { shrink: true } }}
              error={!!errors.singularName} helperText={errors.singularName?.message ?? 'Used in buttons such as “New project”'} />
            <TextField label="API name" required {...register('name')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { style: { fontFamily: 'monospace' } } }}
              error={!!errors.name} helperText={errors.name?.message ?? 'Used in URLs and permissions. It cannot be changed later.'} />
            <TextField label="Description" multiline minRows={2} {...register('description')} error={!!errors.description} helperText={errors.description?.message} />
            <IconPicker value={watch('icon')} onChange={(icon) => setValue('icon', icon)} />
            <Alert severity="info" variant="outlined">The module starts with a required “{watch('singularName') || 'Record'} Name” field. You add the rest next.</Alert>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>Create module</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
