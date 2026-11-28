import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Link as RouterLink } from 'react-router';
import { Alert, Button, Link, Stack, TextField } from '@mui/material';
import { api, errorMessage } from '../../api/client';
import { PasswordChecklist, PasswordField } from '../../components/PasswordField';
import { emailSchema, nameSchema, passwordSchema } from '../../utils/validation';
import { AuthLayout } from './AuthLayout';

const schema = yup.object({
  organizationName: yup.string().trim().required('Company name is required').min(2, 'At least 2 characters').max(120),
  firstName: nameSchema('First name'),
  lastName: nameSchema('Last name'),
  email: emailSchema,
  department: yup.string().trim().max(100).optional(),
  password: passwordSchema,
  confirmPassword: yup.string().required('Please confirm your password').oneOf([yup.ref('password')], 'Passwords do not match'),
});
type Form = yup.InferType<typeof schema>;

export function RegisterPage() {
  const [error, setError] = useState<string | null>(null);
  const [doneEmail, setDoneEmail] = useState<string | null>(null);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: yupResolver(schema) });

  const onSubmit = async ({ confirmPassword: _c, ...values }: Form) => {
    setError(null);
    try {
      await api.post('/auth/register', values);
      setDoneEmail(values.email);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (doneEmail) {
    return (
      <AuthLayout title="Check your email">
        <Alert severity="success">
          We sent a verification link to <strong>{doneEmail}</strong>. Click it to activate your account, then sign in.
        </Alert>
        <Button component={RouterLink} to="/login" fullWidth sx={{ mt: 3 }} variant="contained">
          Go to sign in
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your workspace" subtitle="Set up RifCRM for your company. You'll be its administrator.">
      <Stack component="form" spacing={2} onSubmit={handleSubmit(onSubmit)} noValidate>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField label="Company name" autoComplete="organization" autoFocus {...register('organizationName')} error={!!errors.organizationName} helperText={errors.organizationName?.message} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label="First name" autoComplete="given-name" fullWidth {...register('firstName')} error={!!errors.firstName} helperText={errors.firstName?.message} />
          <TextField label="Last name" autoComplete="family-name" fullWidth {...register('lastName')} error={!!errors.lastName} helperText={errors.lastName?.message} />
        </Stack>
        <TextField label="Work email" type="email" autoComplete="email" {...register('email')} error={!!errors.email} helperText={errors.email?.message} />
        <TextField label="Department (optional)" {...register('department')} />
        <PasswordField label="Password" autoComplete="new-password" {...register('password')} error={!!errors.password} helperText={errors.password?.message} />
        <PasswordChecklist value={watch('password') ?? ''} />
        <PasswordField label="Confirm password" autoComplete="new-password" {...register('confirmPassword')} error={!!errors.confirmPassword} helperText={errors.confirmPassword?.message} />
        <Button type="submit" variant="contained" size="large" loading={isSubmitting}>
          Create workspace
        </Button>
        <Link component={RouterLink} to="/login" variant="body2" sx={{ textAlign: 'center' }}>
          Already have an account? Sign in
        </Link>
      </Stack>
    </AuthLayout>
  );
}
