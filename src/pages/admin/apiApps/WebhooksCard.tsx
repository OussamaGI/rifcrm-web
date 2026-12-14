import { Link as RouterLink } from 'react-router';
import { Alert, Box, Button, Card, CardContent, CardHeader, Chip, Divider, LinearProgress, Link, Stack, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import { errorMessage } from '../../../api/client';
import { useModules } from '../../../api/records';
import { useWebhooks } from '../../../api/webhooks';
import { useAuth } from '../../../auth/AuthContext';
import { describeEvents, describeModules, lastDeliveryChip, MAX_WEBHOOKS_PER_APP } from '../webhooks/helpers';

/** The webhooks of a server app, on its page. They are managed under Settings → Webhooks (API-21). */
export function WebhooksCard({ appId }: { appId: string }) {
  const { can } = useAuth();
  const allowed = can('webhooks:read');
  const hooks = useWebhooks(appId, allowed);
  const modules = useModules();
  if (!allowed) return null;
  const list = hooks.data ?? [];
  const canAdd = can('webhooks:create') && can('api_apps:update') && list.length < MAX_WEBHOOKS_PER_APP;

  return (
    <Card variant="outlined">
      <CardHeader title="Webhooks" slotProps={{ title: { variant: 'h6', component: 'h2' } }}
        subheader="Requests RifCRM sends to this app's server when records change. Only records the app can read are sent."
        sx={{ '& .MuiCardHeader-subheader': { typography: 'body2' } }}
        action={canAdd && <Button component={RouterLink} to={`/settings/webhooks/new?appId=${appId}`} startIcon={<Add />}>New webhook</Button>} />
      <CardContent sx={{ pt: 0 }}>
        {hooks.isLoading && <LinearProgress />}
        {hooks.isError && <Alert severity="error">{errorMessage(hooks.error)}</Alert>}
        {hooks.data && !list.length && <Typography color="text.secondary">No webhooks for this app.</Typography>}
        <Stack divider={<Divider />} spacing={1.5}>
          {list.map((h) => {
            const chip = h.lastDelivery ? lastDeliveryChip(h.lastDelivery) : null;
            return (
              <Box key={h.id}>
                <Link component={RouterLink} to={`/settings/webhooks/${h.id}`} sx={{ fontWeight: 600 }}>{h.name}</Link>
                <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{h.url}</Typography>
                <Typography variant="body2">{describeModules(h, modules.data)}: {describeEvents(h)}</Typography>
                <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
                  <Chip size="small" variant="outlined" label={h.active ? 'Active' : 'Off'} color={h.active ? 'success' : 'default'} />
                  {chip ? <Chip size="small" variant="outlined" color={chip.color} label={chip.label} /> : <Typography variant="caption" color="text.secondary">Nothing sent yet</Typography>}
                  {!!h.failedLast24h && <Chip size="small" color="error" label={`${h.failedLast24h} failed in 24 h`} />}
                </Stack>
              </Box>
            );
          })}
        </Stack>
        <Typography variant="body2" sx={{ mt: 2 }}>
          <Link component={RouterLink} to="/settings/webhooks">All webhooks</Link>
        </Typography>
      </CardContent>
    </Card>
  );
}
