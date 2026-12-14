import { Link as RouterLink, useNavigate } from 'react-router';
import { Alert, Box, Button, Card, Chip, LinearProgress, Link, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import { errorMessage } from '../../../api/client';
import { useModules } from '../../../api/records';
import { useWebhooks } from '../../../api/webhooks';
import { useAuth } from '../../../auth/AuthContext';
import { PageHeader } from '../../../components/PageHeader';
import { describeEvents, describeModules, lastDeliveryChip } from './helpers';

/** /settings/webhooks: every webhook of the organization, general and app (API-21). */
export function WebhooksPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const hooks = useWebhooks();
  const modules = useModules();
  const list = hooks.data ?? [];

  return (
    <>
      <PageHeader
        title="Webhooks"
        subtitle="Tell other software when records change: RifCRM sends a signed POST request to the address you choose."
        actions={can('webhooks:create') && <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/settings/webhooks/new')}>New webhook</Button>}
      />
      <Card variant="outlined">
        {hooks.isLoading && <LinearProgress />}
        {hooks.isError && <Alert severity="error">{errorMessage(hooks.error)}</Alert>}
        {hooks.data && !list.length && (
          <Box sx={{ p: 3 }}>
            <Typography sx={{ fontWeight: 600 }}>No webhooks yet</Typography>
            <Typography variant="body2" color="text.secondary">
              A webhook can send the full record, or only the values you pick, to a tool such as Zapier or n8n, or to the server of one of your API apps.
            </Typography>
          </Box>
        )}
        {!!list.length && (
          <TableContainer>
            <Table aria-label="Webhooks">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Sends</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>For</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {list.map((h) => {
                  const chip = h.lastDelivery ? lastDeliveryChip(h.lastDelivery) : null;
                  return (
                    <TableRow key={h.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/settings/webhooks/${h.id}`)}>
                      <TableCell sx={{ maxWidth: 320 }}>
                        <Link component={RouterLink} to={`/settings/webhooks/${h.id}`} onClick={(e) => e.stopPropagation()} sx={{ fontWeight: 600 }}>{h.name}</Link>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{h.url}</Typography>
                      </TableCell>
                      <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                        <Typography variant="body2">{describeModules(h, modules.data)}: {describeEvents(h)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {h.payload === 'custom' ? `${h.params.length} custom parameter${h.params.length === 1 ? '' : 's'}` : 'Standard event'}
                          {h.criteria.length ? ` · ${h.criteria.length} criteri${h.criteria.length === 1 ? 'on' : 'a'}` : ''}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{h.app ? `App: ${h.app.name}` : 'General'}</TableCell>
                      <TableCell>
                        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                          <Chip size="small" variant="outlined" label={h.active ? 'Active' : 'Off'} color={h.active ? 'success' : 'default'} />
                          {chip && <Chip size="small" variant="outlined" color={chip.color} label={chip.label} sx={{ display: { xs: 'none', lg: 'inline-flex' } }} />}
                          {!!h.failedLast24h && <Chip size="small" color="error" label={`${h.failedLast24h} failed in 24 h`} />}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </>
  );
}
