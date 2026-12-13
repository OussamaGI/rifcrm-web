import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Alert, Autocomplete, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { errorMessage } from '../../api/client';
import { useInviteUser, useRoles, useUpdateUser, useUserOptions } from '../../api/hooks';
import type { User } from '../../api/types';
import { useNotify } from '../../components/Notifier';
import { emailSchema, fullName, nameSchema } from '../../utils/validation';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';

const schema = yup.object({
  email: emailSchema,
  firstName: nameSchema('First name'),
  lastName: nameSchema('Last name'),
  jobTitle: yup.string().trim().max(100).default(''),
  department: yup.string().trim().max(100).default(''),
  roleIds: yup.array(yup.string().required()).min(1, 'Assign at least one role').required(),
  managerId: yup.string().nullable().default(null),
});
type Form = yup.InferType<typeof schema>;

interface Props {
  open: boolean;
  user?: User | null; // edit mode when provided
  onClose: () => void;
}

export function UserFormDialog({ open, user, onClose }: Props) {
  const fullScreen = useFullScreenDialog();
  const editing = !!user;
  const notify = useNotify();
  const roles = useRoles(open);
  const people = useUserOptions();
  const invite = useInviteUser();
  const update = useUpdateUser();

  const { register, control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: yupResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset(
      user
        ? { email: user.email, firstName: user.firstName, lastName: user.lastName, jobTitle: user.jobTitle ?? '', department: user.department ?? '', roleIds: user.roles.map((r) => r.id), managerId: user.managerId }
        : { email: '', firstName: '', lastName: '', jobTitle: '', department: '', roleIds: [], managerId: null },
    );
  }, [open, user, reset]);

  // API app users are not part of the hierarchy (Phase 10).
  const managerOptions = (people.data ?? []).filter((p) => p.id !== user?.id && !p.isApp);

  const onSubmit = async (v: Form) => {
    try {
      if (user) {
        await update.mutateAsync({
          id: user.id,
          firstName: v.firstName,
          lastName: v.lastName,
          jobTitle: v.jobTitle || null,
          department: v.department || null,
          roleIds: v.roleIds,
          managerId: v.managerId ?? null,
        });
        notify('User updated');
      } else {
        await invite.mutateAsync({
          email: v.email,
          firstName: v.firstName,
          lastName: v.lastName,
          roleIds: v.roleIds,
          managerId: v.managerId ?? null,
          ...(v.jobTitle ? { jobTitle: v.jobTitle } : {}),
          ...(v.department ? { department: v.department } : {}),
        });
        notify(`Invitation sent to ${v.email}`);
      }
      onClose();
    } catch (err) {
      setError('root', { message: errorMessage(err) });
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>{editing ? `Edit ${fullName(user)}` : 'Invite a user'}</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {errors.root && <Alert severity="error">{errors.root.message}</Alert>}
            <TextField label="Email" type="email" disabled={editing} {...register('email')} error={!!errors.email} helperText={errors.email?.message ?? (editing ? undefined : 'They will receive an email invitation to set a password.')} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="First name" fullWidth {...register('firstName')} error={!!errors.firstName} helperText={errors.firstName?.message} />
              <TextField label="Last name" fullWidth {...register('lastName')} error={!!errors.lastName} helperText={errors.lastName?.message} />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Job title" fullWidth {...register('jobTitle')} />
              <TextField label="Department" fullWidth {...register('department')} />
            </Stack>
            <Controller
              control={control}
              name="roleIds"
              render={({ field }) => (
                <Autocomplete
                  multiple
                  options={roles.data ?? []}
                  loading={roles.isLoading}
                  getOptionLabel={(r) => r.displayName}
                  value={(roles.data ?? []).filter((r) => field.value?.includes(r.id))}
                  onChange={(_, v) => field.onChange(v.map((r) => r.id))}
                  isOptionEqualToValue={(a, b) => a.id === b.id}
                  renderValue={(value, getItemProps) => value.map((r, index) => <Chip size="small" label={r.displayName} {...getItemProps({ index })} key={r.id} />)}
                  renderInput={(params) => <TextField {...params} label="Roles" error={!!errors.roleIds} helperText={errors.roleIds?.message} />}
                />
              )}
            />
            <Controller
              control={control}
              name="managerId"
              render={({ field }) => (
                <Autocomplete
                  options={managerOptions}
                  loading={people.isLoading}
                  getOptionLabel={(u) => `${fullName(u)} (${u.email})`}
                  value={managerOptions.find((u) => u.id === field.value) ?? null}
                  onChange={(_, v) => field.onChange(v?.id ?? null)}
                  isOptionEqualToValue={(a, b) => a.id === b.id}
                  renderInput={(params) => <TextField {...params} label="Reports to (manager)" />}
                />
              )}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            {editing ? 'Save' : 'Send invitation'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
