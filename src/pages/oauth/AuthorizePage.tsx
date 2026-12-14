import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Alert, Box, Button, CircularProgress, Link, List, ListItem, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import { useAuthorizeDecision, useAuthorizeRequest } from '../../api/apiApps';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { AuthLayout } from '../auth/AuthLayout';
import { leaveTo } from './leave';

/** "a, b or c" */
const orList = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`);

const PARAMS = ['response_type', 'client_id', 'redirect_uri', 'scope', 'state', 'code_challenge', 'code_challenge_method'] as const;

/**
 * /oauth/authorize: the consent page of the authorization code flow (API-7).
 * An app sends people here; they approve or deny it, and are sent back to the
 * app's redirect URI with a code or an error.
 */
export function AuthorizePage() {
  const { search } = useLocation();
  const { user, logout } = useAuth();
  const request = useAuthorizeRequest(search);
  const decide = useAuthorizeDecision();
  const [leaving, setLeaving] = useState(false);
  const autoApproved = useRef(false);

  const params = Object.fromEntries(
    PARAMS.flatMap((k) => {
      const v = new URLSearchParams(search).get(k);
      return v === null ? [] : [[k, v]];
    }),
  ) as Record<string, string>;

  // Errors show in the page through decide.error.
  const answer = (decision: 'allow' | 'deny') =>
    decide.mutate({ ...params, decision }, {
      onSuccess: ({ redirectTo }) => {
        setLeaving(true);
        leaveTo(redirectTo);
      },
    });

  const data = request.data;
  // Access approved before is not asked for again.
  useEffect(() => {
    if (data?.status === 'consent' && data.alreadyApproved && !autoApproved.current) {
      autoApproved.current = true;
      answer('allow');
    }
  }, [data]);

  if (request.isLoading) {
    return <AuthLayout title="Checking the request…"><CircularProgress aria-label="Loading" /></AuthLayout>;
  }
  if (request.isError || !data) {
    return (
      <AuthLayout title="This link doesn't work">
        <Alert severity="error">{errorMessage(request.error)}</Alert>
        <Button href="/" sx={{ mt: 2 }}>Go to RifCRM</Button>
      </AuthLayout>
    );
  }
  if (data.status === 'error') {
    return (
      <AuthLayout title={`${data.app.name} can't connect`}>
        <Alert severity="error">{data.description}</Alert>
        <Button variant="outlined" sx={{ mt: 2 }} onClick={() => { setLeaving(true); leaveTo(data.redirectTo); }} disabled={leaving}>
          Back to {data.app.name}
        </Button>
      </AuthLayout>
    );
  }
  if (leaving || (data.alreadyApproved && !decide.isError)) {
    return (
      <AuthLayout title={`Returning to ${data.app.name}…`}>
        <CircularProgress aria-label="Returning to the app" />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={`${data.app.name} wants to access your RifCRM account`}
      subtitle={<>In <strong>{data.organization.name}</strong>, as {user?.firstName} {user?.lastName} ({user?.email}).{' '}
        <Link component="button" type="button" onClick={() => void logout()} sx={{ verticalAlign: 'baseline' }}>Not you?</Link></>}
    >
      <Stack spacing={2}>
        {data.app.description && <Typography variant="body2" color="text.secondary">{data.app.description}</Typography>}
        <Box>
          <Typography sx={{ fontWeight: 600 }}>It will be able to:</Typography>
          <List dense aria-label="Requested access" disablePadding>
            {data.access.map((line) => (
              <ListItem key={line.label} disableGutters alignItems="flex-start">
                <ListItemIcon sx={{ minWidth: 32, mt: 0.5 }}><CheckCircleOutlined fontSize="small" color="success" /></ListItemIcon>
                <ListItemText
                  primary={<><strong>{line.label}:</strong> {line.detail}</>}
                  secondary={line.missing.length > 0 ? `You can't ${orList(line.missing)} yourself, so the app can't either.` : undefined}
                />
              </ListItem>
            ))}
          </List>
        </Box>
        <Typography variant="body2" color="text.secondary">
          The app acts as you and never gets more access than you have. Everything it does is recorded in the audit log.
          You can remove it at any time in <strong>Profile → Connected apps</strong>.
        </Typography>
        {decide.isError && <Alert severity="error">{errorMessage(decide.error)}</Alert>}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <Button onClick={() => answer('deny')} disabled={decide.isPending}>Deny</Button>
          <Button variant="contained" onClick={() => answer('allow')} loading={decide.isPending}>Allow</Button>
        </Stack>
      </Stack>
    </AuthLayout>
  );
}
