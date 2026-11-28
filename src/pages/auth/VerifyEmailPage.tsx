import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { Alert, Button, CircularProgress, Stack } from '@mui/material';
import { api, errorMessage } from '../../api/client';
import { AuthLayout } from './AuthLayout';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; message?: string }>({ status: 'loading' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // tokens are single-use; avoid StrictMode double-submit
    started.current = true;
    if (!token) return setState({ status: 'error', message: 'This verification link is missing its token.' });
    api
      .post('/auth/verify-email', { token })
      .then(() => setState({ status: 'ok' }))
      .catch((err) => setState({ status: 'error', message: errorMessage(err) }));
  }, [token]);

  return (
    <AuthLayout title="Email verification">
      <Stack spacing={3} sx={{ alignItems: 'stretch' }}>
        {state.status === 'loading' && <CircularProgress sx={{ alignSelf: 'center' }} aria-label="Verifying" />}
        {state.status === 'ok' && <Alert severity="success">Your email is verified. You can now sign in.</Alert>}
        {state.status === 'error' && <Alert severity="error">{state.message}</Alert>}
        {state.status !== 'loading' && (
          <Button component={RouterLink} to="/login" variant="contained">
            Go to sign in
          </Button>
        )}
      </Stack>
    </AuthLayout>
  );
}
