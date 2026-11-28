import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useNavigate, useSearchParams } from 'react-router';
import { Alert, Button, Stack, TextField } from '@mui/material';
import { api, errorMessage } from '../../api/client';
import type { SessionUser } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { PasswordChecklist, PasswordField } from '../../components/PasswordField';
import { passwordSchema } from '../../utils/validation';
import { AuthLayout } from './AuthLayout';

const schema = yup.object({
  firstName: yup.string().trim().max(100).optional(),
  lastName: yup.string().trim().max(100).optional(),
  password: passwordSchema,
  confirmPassword: yup.string().required('Please confirm your password').oneOf([yup.ref('password')], 'Passwords do not match'),
});
type Form = yup.InferType<typeof schema>;

export function AcceptInvitePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(token ? null : 'This invitation link is missing its token.');
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: yupResolver(schema) });

  const onSubmit = async ({ confirmPassword: _c, firstName, lastName, password }: Form) => {
    setError(null);
    try {
      const { data } = await api.post<{ accessToken: string; user: SessionUser }>('/auth/accept-invite', {
        token,
        password,
        ...(firstName ? { firstName } : {}),
        ...(lastName ? { lastName } : {}),
      });
      startSession(data);
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <AuthLayout title="Join your team" subtitle="Set a password to activate your account. You can adjust your name too.">
      <Stack component="form" spacing={2} onSubmit={handleSubmit(onSubmit)} noValidate>
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label="First name (optional)" fullWidth {...register('firstName')} />
          <TextField label="Last name (optional)" fullWidth {...register('lastName')} />
        </Stack>
        <PasswordField label="Password" autoComplete="new-password" {...register('password')} error={!!errors.password} helperText={errors.password?.message} />
        <PasswordChecklist value={watch('password') ?? ''} />
        <PasswordField label="Confirm password" autoComplete="new-password" {...register('confirmPassword')} error={!!errors.confirmPassword} helperText={errors.confirmPassword?.message} />
        <Button type="submit" variant="contained" size="large" loading={isSubmitting} disabled={!token}>
          Activate account
        </Button>
      </Stack>
    </AuthLayout>
  );
}
