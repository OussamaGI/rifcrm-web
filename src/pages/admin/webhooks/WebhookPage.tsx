import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, CardHeader, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Link, Menu, MenuItem, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import MoreVert from '@mui/icons-material/MoreVert';
import { errorMessage } from '../../../api/client';
import { useModules } from '../../../api/records';
import type { ModuleDef, Webhook, WebhookDelivery, WebhookWithSecret } from '../../../api/types';
import { useDeleteWebhook, useResendDelivery, useRotateWebhookSecret, useTestWebhook, useWebhook, useWebhookDeliveries } from '../../../api/webhooks';
import { useAuth } from '../../../auth/AuthContext';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useNotify } from '../../../components/Notifier';
import { PageHeader } from '../../../components/PageHeader';
import { useFullScreenDialog } from '../../../components/useFullScreenDialog';
import { describeFilter } from '../../../crm/filters';
import { formatWhen } from '../apiApps/helpers';
import { SecretDialog } from '../apiApps/SecretDialog';
import { describeEvents, describeModules, paramFields, STATUS_CHIPS } from './helpers';

const STATUSES = ['delivered', 'failed', 'pending', 'skipped'] as const;
const cardTitle = { title: { variant: 'h6', component: 'h2' } } as const;

const pretty = (body: string) => {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
};

/** What happened on the last attempt, in a few words. */
function outcome(d: WebhookDelivery) {
  if (d.status === 'delivered') return `${d.responseStatus} in ${d.durationMs} ms`;
  if (d.status === 'pending' && d.attempts === 0) return 'Not sent yet';
  return d.error ?? '—';
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
      <Box sx={{ typography: 'body1', overflowWrap: 'anywhere' }}>{children}</Box>
    </Box>
  );
}

/** The webhook's settings, in words. */
function SettingsCard({ hook, modules }: { hook: Webhook; modules: ModuleDef[] | undefined }) {
  const single = hook.modules.length === 1 ? modules?.find((m) => m.name === hook.modules[0]) : undefined;
  const labels = new Map(single ? paramFields(single).map((f) => [f.name, f.label]) : []);
  return (
    <Card variant="outlined">
      <CardHeader title="Settings" slotProps={cardTitle} />
      <CardContent sx={{ pt: 0 }}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
          <Detail label="URL"><Box component="span" sx={{ fontFamily: 'monospace', fontSize: 14 }}>{hook.url}</Box></Detail>
          <Detail label="Kind">{hook.app ? <>Webhook of the app <Link component={RouterLink} to={`/settings/api-apps/${hook.app.id}`}>{hook.app.name}</Link>{hook.app.active ? '' : ' (off)'}</> : 'General webhook'}</Detail>
          <Detail label="Sent when">{describeModules(hook, modules)}: {describeEvents(hook)}</Detail>
          <Detail label="Criteria">
            {hook.criteria.length && single ? hook.criteria.map((c) => describeFilter(single, c)).join('; ') : 'None: every record is sent'}
          </Detail>
          <Detail label="Sends">
            {hook.payload === 'event' ? 'Standard event (the whole record)' : (
              <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {hook.params.map((p) => (
                  <li key={p.key}>
                    <code>{p.key}</code>: {p.kind === 'field' ? (labels.get(p.value) ?? p.value) : <>“{p.value}”</>}
                  </li>
                ))}
              </Box>
            )}
          </Detail>
          <Detail label="Custom headers">{hook.headerNames.length ? hook.headerNames.join(', ') : 'None'}</Detail>
          <Detail label="Signing secret">ends in <code>{hook.secretHint}</code></Detail>
          {hook.description && <Detail label="Description">{hook.description}</Detail>}
        </Box>
      </CardContent>
    </Card>
  );
}

/** The body and details of one delivery. */
function DeliveryDialog({ delivery, onClose }: { delivery: WebhookDelivery | null; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  return (
    <Dialog open={!!delivery} onClose={onClose} fullScreen={fullScreen} maxWidth="md" fullWidth aria-labelledby="delivery-title">
      <DialogTitle id="delivery-title">{delivery?.eventType}</DialogTitle>
      <DialogContent dividers>
        {delivery && (
          <Stack spacing={2}>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
              <Typography variant="body2"><strong>Status:</strong> {STATUS_CHIPS[delivery.status].label}</Typography>
              <Typography variant="body2"><strong>Attempts:</strong> {delivery.attempts}</Typography>
              <Typography variant="body2"><strong>Last attempt:</strong> {formatWhen(delivery.lastAttemptAt)}</Typography>
              <Typography variant="body2"><strong>Next retry:</strong> {delivery.nextAttemptAt && delivery.status === 'pending' ? formatWhen(delivery.nextAttemptAt) : '—'}</Typography>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}><strong>Event ID:</strong> <code>{delivery.eventId}</code></Typography>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}><strong>Delivery ID:</strong> <code>{delivery.id}</code></Typography>
            </Box>
            {delivery.error && <Alert severity={delivery.status === 'skipped' ? 'info' : 'warning'}>{delivery.error}</Alert>}
            <Box>
              <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Body sent</Typography>
              {delivery.body ? (
                <Box component="pre" aria-label="Body sent" sx={{ m: 0, p: 1.5, bgcolor: 'action.hover', borderRadius: 1, overflow: 'auto', maxHeight: 420, fontSize: 13 }}>
                  {pretty(delivery.body)}
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary">Nothing was sent.</Typography>
              )}
            </Box>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

/** /settings/webhooks/:id: a webhook's settings and what was sent to it (API-20, API-21). */
export function WebhookPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const page = Number(params.get('page') ?? 0);
  const limit = Number(params.get('limit') ?? 20);
  const set = (values: Record<string, string>) => setParams((p) => { for (const [k, v] of Object.entries(values)) { if (v) p.set(k, v); else p.delete(k); } return p; }, { replace: true });

  const hook = useWebhook(id);
  const modules = useModules();
  const deliveries = useWebhookDeliveries(id, { page: page + 1, limit, status });
  const resend = useResendDelivery();
  const test = useTestWebhook();
  const rotate = useRotateWebhookSecret();
  const remove = useDeleteWebhook();
  const [open, setOpen] = useState<WebhookDelivery | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState<'delete' | 'rotate' | null>(null);
  const [secret, setSecret] = useState<WebhookWithSecret | null>(null);
  const canEdit = can('webhooks:update');

  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      notify(done);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  if (hook.isError) return <Alert severity="error">{errorMessage(hook.error)}</Alert>;
  if (!hook.data) return <LinearProgress />;
  const h = hook.data;

  const onConfirm = async () => {
    if (confirm === 'delete') {
      await run(async () => {
        await remove.mutateAsync(h.id);
        navigate(h.app ? `/settings/api-apps/${h.app.id}` : '/settings/webhooks');
      }, 'Webhook deleted');
    } else {
      await run(async () => setSecret(await rotate.mutateAsync(h.id)), 'Signing secret replaced');
    }
    setConfirm(null);
  };

  return (
    <>
      <PageHeader
        title={h.name}
        subtitle={h.description ?? undefined}
        actions={
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip size="small" variant="outlined" label={h.active ? 'Active' : 'Off'} color={h.active ? 'success' : 'default'} />
            {canEdit && <Button variant="outlined" onClick={() => navigate(`/settings/webhooks/${h.id}/edit`)}>Edit</Button>}
            {(canEdit || can('webhooks:delete')) && (
              <IconButton aria-label="More actions" onClick={(e) => setMenu(e.currentTarget)}><MoreVert /></IconButton>
            )}
          </Stack>
        }
      />
      <Typography variant="body2" sx={{ mb: 2 }}>
        <Link component={RouterLink} to="/settings/webhooks">All webhooks</Link>
        {h.app && <>{' · '}<Link component={RouterLink} to={`/settings/api-apps/${h.app.id}`}>{h.app.name}</Link></>}
      </Typography>
      <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
        {canEdit && <MenuItem onClick={() => { setMenu(null); void run(() => test.mutateAsync(h.id), 'Test event queued'); }}>Send test event</MenuItem>}
        {canEdit && <MenuItem onClick={() => { setMenu(null); setConfirm('rotate'); }}>Replace signing secret</MenuItem>}
        {can('webhooks:delete') && <MenuItem onClick={() => { setMenu(null); setConfirm('delete'); }} sx={{ color: 'error.main' }}>Delete</MenuItem>}
      </Menu>

      <Stack spacing={2}>
        <SettingsCard hook={h} modules={modules.data} />

        <Card variant="outlined">
          <CardHeader title="Deliveries" slotProps={cardTitle} sx={{ '& .MuiCardHeader-subheader': { typography: 'body2' } }}
            subheader="Kept for 30 days. Failed ones are retried for about 21 hours, then marked failed." />
          <CardContent sx={{ pt: 0 }}>
            <TextField select size="small" label="Status" value={status} onChange={(e) => set({ status: e.target.value, page: '' })} sx={{ mb: 2, minWidth: 200 }}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
              <MenuItem value="">All deliveries</MenuItem>
              {STATUSES.map((s) => <MenuItem key={s} value={s}>{STATUS_CHIPS[s].label}</MenuItem>)}
            </TextField>

            {deliveries.isLoading && <LinearProgress />}
            {deliveries.isError && <Alert severity="error">{errorMessage(deliveries.error)}</Alert>}
            {deliveries.data && (
              <>
                <TableContainer>
                  <Table size="small" aria-label="Deliveries">
                    <TableHead>
                      <TableRow>
                        <TableCell>When</TableCell>
                        <TableCell>Event</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Result</TableCell>
                        <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Attempts</TableCell>
                        <TableCell align="right" aria-label="Actions" />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {deliveries.data.data.map((d) => (
                        <TableRow key={d.id} hover>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {new Date(d.createdAt).toLocaleDateString()}
                            <Box component="span" sx={{ display: { xs: 'block', sm: 'inline' } }}>{' '}{new Date(d.createdAt).toLocaleTimeString()}</Box>
                          </TableCell>
                          <TableCell sx={{ overflowWrap: 'anywhere' }}>
                            <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: 13 }}>{d.eventType}</Typography>
                            {d.module && <Typography variant="caption" color="text.secondary">{d.module}</Typography>}
                          </TableCell>
                          <TableCell>
                            <Chip size="small" variant="outlined" label={STATUS_CHIPS[d.status].label} color={STATUS_CHIPS[d.status].color} />
                            {d.status === 'pending' && d.attempts > 0 && d.nextAttemptAt && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Retry {formatWhen(d.nextAttemptAt)}</Typography>
                            )}
                          </TableCell>
                          <TableCell sx={{ display: { xs: 'none', md: 'table-cell' }, overflowWrap: 'anywhere' }}>{outcome(d)}</TableCell>
                          <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{d.attempts}</TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Button size="small" onClick={() => setOpen(d)}>View</Button>
                            {canEdit && (d.status === 'failed' || d.status === 'skipped') && (
                              <Button size="small" onClick={() => run(() => resend.mutateAsync({ webhookId: h.id, deliveryId: d.id }), 'Delivery queued again')}>Resend</Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                      {deliveries.data.data.length === 0 && (
                        <TableRow><TableCell colSpan={6} sx={{ color: 'text.secondary' }}>No deliveries{status ? ' with this status' : ' yet'}.</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
                <TablePagination component="div" count={deliveries.data.meta.total} page={page} rowsPerPage={limit} rowsPerPageOptions={[20, 50, 100]}
                  onPageChange={(_, p) => set({ page: p ? String(p) : '' })} onRowsPerPageChange={(e) => set({ limit: e.target.value, page: '' })} />
              </>
            )}
          </CardContent>
        </Card>
      </Stack>

      <DeliveryDialog delivery={open} onClose={() => setOpen(null)} />
      {secret && (
        <SecretDialog open title="New signing secret" idLabel="Webhook URL" clientId={secret.url} secretLabel="Signing secret" secret={secret.secret}
          note="The receiver can use it to check the RifCRM-Signature header of each request (HMAC-SHA256)." onClose={() => setSecret(null)} />
      )}
      <ConfirmDialog
        open={!!confirm}
        destructive
        loading={remove.isPending || rotate.isPending}
        title={confirm === 'delete' ? 'Delete this webhook?' : 'Replace the signing secret?'}
        message={
          confirm === 'delete'
            ? 'No more requests are sent to it, and its delivery log is deleted.'
            : `The secret ending in ${h.secretHint} stops working at once: requests are signed with the new one, so update the receiver right away.`
        }
        confirmLabel={confirm === 'delete' ? 'Delete' : 'Replace'}
        onConfirm={onConfirm}
        onClose={() => setConfirm(null)}
      />
    </>
  );
}
