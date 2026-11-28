import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { Alert, Button, Stack } from '@mui/material';
import { api, errorMessage } from '../../api/client';
import { PasswordChecklist, PasswordField } from '../../components/PasswordField';
import { passwordSchema } from '../../utils/validation';
import { AuthLayout } from './AuthLayout';

const schema = yup.object({
  password: passwordSchema,
  confirmPassword: yup.string().required('Please confirm your password').oneOf([yup.ref('password')], 'Passwords do not match'),
});
type Form = yup.InferType<typeof schema>;

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : 'This reset link is missing its token.');
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: yupResolver(schema) });

  const onSubmit = async ({ password }: Form) => {
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (done) {
    return (
      <AuthLayout title="Password updated">
        <Alert severity="success">Your password has been changed and other sessions were signed out.</Alert>
        <Button component={RouterLink} to="/login" variant="contained" fullWidth sx={{ mt: 3 }}>
          Sign in
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password">
      <Stack component="form" spacing={2} onSubmit={handleSubmit(onSubmit)} noValidate>
        {error && <Alert severity="error">{error}</Alert>}
        <PasswordField label="New password" autoComplete="new-password" autoFocus {...register('password')} error={!!errors.password} helperText={errors.password?.message} />
        <PasswordChecklist value={watch('password') ?? ''} />
        <PasswordField label="Confirm new password" autoComplete="new-password" {...register('confirmPassword')} error={!!errors.confirmPassword} helperText={errors.confirmPassword?.message} />
        <Button type="submit" variant="contained" size="large" loading={isSubmitting} disabled={!token}>
          Update password
        </Button>
      </Stack>
    </AuthLayout>
  );
}
