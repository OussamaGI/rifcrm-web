import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { Alert, Button, Link, Stack, TextField } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { api, errorCode, errorMessage } from '../../api/client';
import { PasswordField } from '../../components/PasswordField';
import { emailSchema } from '../../utils/validation';
import { AuthLayout } from './AuthLayout';

const schema = yup.object({ email: emailSchema, password: yup.string().required('Password is required') });
type Form = yup.InferType<typeof schema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<{ message: string; unverified?: boolean } | null>(null);
  const [resent, setResent] = useState(false);
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: yupResolver(schema) });

  const onSubmit = async ({ email, password }: Form) => {
    setError(null);
    try {
      await login(email, password);
      navigate((location.state as { from?: string } | null)?.from ?? '/', { replace: true });
    } catch (err) {
      setError({ message: errorMessage(err), unverified: errorCode(err) === 'EMAIL_NOT_VERIFIED' });
    }
  };

  const resend = async () => {
    await api.post('/auth/resend-verification', { email: getValues('email') });
    setResent(true);
  };

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back! Sign in to your workspace.">
      <Stack component="form" spacing={2} onSubmit={handleSubmit(onSubmit)} noValidate>
        {error && (
          <Alert
            severity="error"
            action={error.unverified && !resent ? <Button color="inherit" size="small" onClick={resend}>Resend email</Button> : undefined}
          >
            {resent ? 'Verification email sent. Check your inbox.' : error.message}
          </Alert>
        )}
        <TextField label="Email" type="email" autoComplete="email" autoFocus {...register('email')} error={!!errors.email} helperText={errors.email?.message} />
        <PasswordField label="Password" autoComplete="current-password" {...register('password')} error={!!errors.password} helperText={errors.password?.message} />
        <Link component={RouterLink} to="/forgot-password" variant="body2" sx={{ alignSelf: 'flex-end' }}>
          Forgot password?
        </Link>
        <Button type="submit" variant="contained" size="large" loading={isSubmitting}>
          Sign in
        </Button>
        <Link component={RouterLink} to="/register" variant="body2" sx={{ textAlign: 'center' }}>
          New to RifCRM? Create your company workspace
        </Link>
      </Stack>
    </AuthLayout>
  );
}
