import * as yup from 'yup';

/** Client-side mirror of the server password policy (server remains authoritative). */
export const PASSWORD_RULES: { label: string; test: (v: string) => boolean }[] = [
  { label: 'At least 8 characters', test: (v) => v.length >= 8 },
  { label: 'A lowercase letter', test: (v) => /[a-z]/.test(v) },
  { label: 'An uppercase letter', test: (v) => /[A-Z]/.test(v) },
  { label: 'A number', test: (v) => /[0-9]/.test(v) },
  { label: 'A special character', test: (v) => /[^A-Za-z0-9]/.test(v) },
];

export const passwordSchema = yup
  .string()
  .required('Password is required')
  .max(72, 'Password is too long')
  .test('strength', 'Password does not meet the requirements', (v) => PASSWORD_RULES.every((r) => r.test(v ?? '')));

export const emailSchema = yup.string().trim().required('Email is required').email('Enter a valid email address');

export const nameSchema = (label: string) => yup.string().trim().required(`${label} is required`).max(100);

export const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();
