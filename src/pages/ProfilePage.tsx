import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Alert, Autocomplete, Box, Button, Card, CardContent, Chip, FormControlLabel, Stack, Switch, TextField, Typography } from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ConnectedAppsCard } from './ConnectedAppsCard';
import { PageHeader } from '../components/PageHeader';
import { PasswordChecklist, PasswordField } from '../components/PasswordField';
import { UserAvatar } from '../components/UserAvatar';
import { useNotify } from '../components/Notifier';
import { nameSchema, passwordSchema } from '../utils/validation';

const TIMEZONES: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? ['UTC'];
const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
  { code: 'es', label: 'Español' },
];

const profileSchema = yup.object({
  firstName: nameSchema('First name'),
  lastName: nameSchema('Last name'),
  phone: yup.string().trim().matches(/^$|^[+0-9 ()\-.]{5,30}$/, 'Enter a valid phone number').default(''),
  timezone: yup.string().required(),
  language: yup.string().required(),
});
type ProfileForm = yup.InferType<typeof profileSchema>;

const passwordFormSchema = yup.object({
  currentPassword: yup.string().required('Current password is required'),
  newPassword: passwordSchema,
  confirmPassword: yup.string().required('Please confirm').oneOf([yup.ref('newPassword')], 'Passwords do not match'),
});
type PasswordForm = yup.InferType<typeof passwordFormSchema>;

export function ProfilePage() {
  const { user, reloadUser } = useAuth();
  const notify = useNotify();
  const fileInput = useRef<HTMLInputElement>(null);

  const profile = useForm<ProfileForm>({
    resolver: yupResolver(profileSchema),
    values: user ? { firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '', timezone: user.timezone, language: user.language } : undefined,
  });
  const pwd = useForm<PasswordForm>({ resolver: yupResolver(passwordFormSchema) });
  const [emailOn, setEmailOn] = useState(user?.emailNotifications ?? true);
  useEffect(() => setEmailOn(user?.emailNotifications ?? true), [user?.emailNotifications]);

  if (!user) return null;

  const saveEmailNotifications = async (emailNotifications: boolean) => {
    setEmailOn(emailNotifications); // optimistic; reverted on failure
    try {
      await api.patch('/users/me', { emailNotifications });
      await reloadUser();
      notify(emailNotifications ? 'Email notifications on' : 'Email notifications off');
    } catch (err) {
      setEmailOn(!emailNotifications);
      notify(errorMessage(err), 'error');
    }
  };

  const saveProfile = async (v: ProfileForm) => {
    try {
      await api.patch('/users/me', { ...v, phone: v.phone || null });
      await reloadUser();
      notify('Profile updated');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const changePassword = async ({ currentPassword, newPassword }: PasswordForm) => {
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      pwd.reset();
      notify('Password changed. Other sessions were signed out.');
    } catch (err) {
      pwd.setError('root', { message: errorMessage(err) });
    }
  };

  const uploadAvatar = async (file: File) => {
    const body = new FormData();
    body.append('avatar', file);
    try {
      await api.post('/users/me/avatar', body);
      await reloadUser();
      notify('Photo updated');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const removeAvatar = async () => {
    await api.delete('/users/me/avatar');
    await reloadUser();
  };

  return (
    <>
      <PageHeader title="My profile" subtitle="Manage your personal details and sign-in security." />
      <Stack spacing={3} sx={{ maxWidth: 760 }}>
        <Card variant="outlined">
          <CardContent>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ alignItems: { sm: 'center' } }}>
              <UserAvatar user={user} size={80} />
              <Box sx={{ flexGrow: 1 }}>
                <Typography variant="h6">{user.firstName} {user.lastName}</Typography>
                <Typography color="text.secondary">{user.email}</Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap' }}>
                  {user.jobTitle && <Chip size="small" label={user.jobTitle} />}
                  {user.department && <Chip size="small" label={user.department} />}
                  {user.roles.map((r) => <Chip key={r.id} size="small" color="primary" variant="outlined" label={r.displayName} />)}
                </Stack>
              </Box>
              <Stack direction="row" spacing={1}>
                <input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload photo"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); e.target.value = ''; }} />
                <Button variant="outlined" onClick={() => fileInput.current?.click()}>Upload photo</Button>
                {user.avatarUrl && <Button color="inherit" onClick={removeAvatar}>Remove</Button>}
              </Stack>
            </Stack>
            {user.manager && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                Reports to {user.manager.firstName} {user.manager.lastName}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Job title and department are managed by your administrator.
            </Typography>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>Personal details</Typography>
            <Stack component="form" spacing={2} onSubmit={profile.handleSubmit(saveProfile)} noValidate>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField label="First name" fullWidth {...profile.register('firstName')} error={!!profile.formState.errors.firstName} helperText={profile.formState.errors.firstName?.message} />
                <TextField label="Last name" fullWidth {...profile.register('lastName')} error={!!profile.formState.errors.lastName} helperText={profile.formState.errors.lastName?.message} />
              </Stack>
              <TextField label="Phone" type="tel" {...profile.register('phone')} error={!!profile.formState.errors.phone} helperText={profile.formState.errors.phone?.message} />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Autocomplete
                  fullWidth
                  options={TIMEZONES}
                  value={profile.watch('timezone') ?? 'UTC'}
                  onChange={(_, v) => v && profile.setValue('timezone', v, { shouldDirty: true })}
                  renderInput={(params) => <TextField {...params} label="Timezone" />}
                  disableClearable
                />
                <TextField select fullWidth label="Language" value={profile.watch('language') ?? 'en'} onChange={(e) => profile.setValue('language', e.target.value, { shouldDirty: true })}
                  slotProps={{ select: { native: true } }}>
                  {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                </TextField>
              </Stack>
              <Box>
                <Button type="submit" variant="contained" loading={profile.formState.isSubmitting} disabled={!profile.formState.isDirty}>
                  Save changes
                </Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" sx={{ mb: 1 }}>Notifications</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              You are notified in the app when someone assigns you a record and when a task or activity reminder is due.
            </Typography>
            <FormControlLabel
              control={<Switch checked={emailOn} onChange={(e) => saveEmailNotifications(e.target.checked)} />}
              label="Also send me these notifications by email"
            />
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>Change password</Typography>
            <Stack component="form" spacing={2} onSubmit={pwd.handleSubmit(changePassword)} noValidate sx={{ maxWidth: 420 }}>
              {pwd.formState.errors.root && <Alert severity="error">{pwd.formState.errors.root.message}</Alert>}
              <PasswordField label="Current password" autoComplete="current-password" {...pwd.register('currentPassword')} error={!!pwd.formState.errors.currentPassword} helperText={pwd.formState.errors.currentPassword?.message} />
              <PasswordField label="New password" autoComplete="new-password" {...pwd.register('newPassword')} error={!!pwd.formState.errors.newPassword} helperText={pwd.formState.errors.newPassword?.message} />
              <PasswordChecklist value={pwd.watch('newPassword') ?? ''} />
              <PasswordField label="Confirm new password" autoComplete="new-password" {...pwd.register('confirmPassword')} error={!!pwd.formState.errors.confirmPassword} helperText={pwd.formState.errors.confirmPassword?.message} />
              <Box>
                <Button type="submit" variant="contained" loading={pwd.formState.isSubmitting}>Update password</Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>

        <ConnectedAppsCard />
      </Stack>
    </>
  );
}
