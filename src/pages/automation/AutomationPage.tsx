import { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Link, Menu, MenuItem, Stack, Switch, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import DataObject from '@mui/icons-material/DataObject';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import { previewTemplate, useDeleteTemplate, useEmailTemplates, useSaveTemplate, useSaveWorkflow, useSavedActions, useWorkflows } from '../../api/automation';
import { errorDetails, errorMessage } from '../../api/client';
import { useModules } from '../../api/records';
import type { EmailTemplate, ModuleDef, TemplatePreview, Workflow } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useFullScreenDialog } from '../../components/useFullScreenDialog';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { formatDateTime } from '../../crm/fields';
import { STATUS_COLOR, STATUS_LABEL, describeAction, describeTrigger, mergeFields } from './helpers';
import { SavedActionsTab } from './SavedActions';
import { FunctionsTab } from './FunctionsTab';
import { AssignmentRulesTab } from './AssignmentRulesTab';
import { useFunctions } from '../../api/functions';

function WorkflowsTab({ modules }: { modules: ModuleDef[] }) {
  const { can } = useAuth();
  const workflows = useWorkflows();
  const saved = useSavedActions();
  const fns = useFunctions(can('functions:read'));
  const save = useSaveWorkflow();
  const notify = useNotify();
  const navigate = useNavigate();
  const moduleOf = (w: Workflow) => modules.find((m) => m.name === w.module);

  const toggle = async (w: Workflow) => {
    try {
      await save.mutateAsync({ id: w.id, payload: { isActive: !w.isActive } });
      notify(`${w.name} ${w.isActive ? 'switched off' : 'switched on'}`);
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography color="text.secondary">Workflows run actions when records change or when a date on them arrives.</Typography>
        {can('automation:create') && <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/settings/automation/workflows/new')}>New workflow</Button>}
      </Stack>
      <Card variant="outlined">
        {workflows.isLoading && <LinearProgress />}
        {workflows.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(workflows.error)}</Alert>}
        <TableContainer>
          <Table size="small" aria-label="Workflows">
            <TableHead>
              <TableRow>
                <TableCell>Workflow</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>When</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Then</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Last run</TableCell>
                <TableCell align="right">Active</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(workflows.data ?? []).map((w) => (
                <TableRow key={w.id} hover>
                  <TableCell>
                    <Link component={RouterLink} to={`/settings/automation/workflows/${w.id}`} sx={{ fontWeight: 600 }}>{w.name}</Link>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{w.moduleName}</Typography>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{describeTrigger(w.trigger, moduleOf(w))}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>{w.actions.map((a) => describeAction(a, modules, saved.data ?? [], fns.data ?? [])).join(' · ')}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' }, whiteSpace: 'nowrap' }}>
                    {w.lastRun ? <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Chip size="small" color={STATUS_COLOR[w.lastRun.status]} label={STATUS_LABEL[w.lastRun.status]} /><span>{formatDateTime(w.lastRun.createdAt)}</span></Stack> : '—'}
                  </TableCell>
                  <TableCell align="right">
                    <Switch checked={w.isActive} disabled={!can('automation:update') || save.isPending} onChange={() => toggle(w)} slotProps={{ input: { 'aria-label': `Active: ${w.name}` } }} />
                  </TableCell>
                </TableRow>
              ))}
              {workflows.isSuccess && !workflows.data.length && (
                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 6, color: 'text.secondary' }}>No workflows yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </>
  );
}

/** Create or edit an email template, with merge-field insertion and a live preview (AUT-5). */
function TemplateDialog({ open, template, modules, onClose }: { open: boolean; template: EmailTemplate | null; modules: ModuleDef[]; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  const save = useSaveTemplate();
  const notify = useNotify();
  const [values, setValues] = useState({ module: '', name: '', subject: '', body: '' });
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<TemplatePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [insertMenu, setInsertMenu] = useState<HTMLElement | null>(null);
  const [target, setTarget] = useState<'subject' | 'body'>('body');
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setValues(template ? { module: template.module, name: template.name, subject: template.subject, body: template.body } : { module: modules[0]?.name ?? '', name: '', subject: '', body: 'Hello {{firstName}},\n\n' });
    setError(null);
    setPreview(null);
  }, [open, template?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live preview, rendered by the API with a real record of the module.
  useEffect(() => {
    if (!open || !values.module || !values.subject || !values.body) return;
    const t = setTimeout(() => {
      previewTemplate({ module: values.module, subject: values.subject, body: values.body }).then(
        (p) => { setPreview(p); setPreviewError(null); },
        (e) => setPreviewError(errorMessage(e) + (errorDetails(e)[0] ? `: ${errorDetails(e)[0]!.message}` : '')),
      );
    }, 400);
    return () => clearTimeout(t);
  }, [open, values.module, values.subject, values.body]);

  const module = modules.find((m) => m.name === values.module);
  const insert = (name: string) => {
    const token = `{{${name}}}`;
    const el = target === 'body' ? bodyRef.current : subjectRef.current;
    const text = values[target];
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setValues({ ...values, [target]: text.slice(0, start) + token + text.slice(end) });
    setInsertMenu(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const onSave = async () => {
    try {
      await save.mutateAsync({ id: template?.id, payload: template ? { name: values.name.trim(), subject: values.subject, body: values.body } : { ...values, name: values.name.trim() } });
      notify(template ? 'Template saved' : 'Template created');
      onClose();
    } catch (err) {
      const details = errorDetails(err);
      setError(details.length ? details.map((d) => d.message).join('. ') : errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" fullScreen={fullScreen}>
      <DialogTitle>{template ? `Edit template “${template.name}”` : 'New email template'}</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Template name" required value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} sx={{ flex: 1 }} slotProps={{ htmlInput: { maxLength: 100 } }} />
              <TextField select label="Module" value={values.module} disabled={!!template} onChange={(e) => setValues({ ...values, module: e.target.value })} sx={{ minWidth: 180 }}>
                {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
              </TextField>
            </Stack>
            <TextField label="Subject" required value={values.subject} inputRef={subjectRef} onFocus={() => setTarget('subject')} onChange={(e) => setValues({ ...values, subject: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 200 } }} />
            <TextField label="Body" required multiline minRows={10} value={values.body} inputRef={bodyRef} onFocus={() => setTarget('body')} onChange={(e) => setValues({ ...values, body: e.target.value })}
              helperText="**bold**, *italic*, lines starting with “- ” make a list, a blank line starts a new paragraph. Links become clickable." />
            <Box>
              <Button size="small" startIcon={<DataObject />} disabled={!module} onClick={(e) => setInsertMenu(e.currentTarget)}>Insert merge field in {target}</Button>
              <Menu anchorEl={insertMenu} open={!!insertMenu} onClose={() => setInsertMenu(null)} slotProps={{ paper: { sx: { maxHeight: 360 } } }}>
                {module && mergeFields(module).map((f) => (
                  <MenuItem key={f.name} onClick={() => insert(f.name)}>
                    <Typography variant="body2" sx={{ flex: 1, mr: 2 }}>{f.label}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{`{{${f.name}}}`}</Typography>
                  </MenuItem>
                ))}
              </Menu>
            </Box>
          </Stack>
          <Stack spacing={1} sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2">Preview</Typography>
            {previewError && <Alert severity="warning">{previewError}</Alert>}
            {preview ? (
              <>
                <Typography variant="body2" color="text.secondary">{preview.record ? `With “${preview.record.title}”` : `No ${module?.displayName.toLowerCase()} yet: field names are shown in brackets`}</Typography>
                <Typography variant="body2">Subject: <strong>{preview.subject}</strong></Typography>
                <Box component="iframe" title="Email preview" sandbox="" srcDoc={preview.html} sx={{ width: '100%', minHeight: 280, flex: 1, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: '#fff' }} />
              </>
            ) : (
              <Typography variant="body2" color="text.secondary">Fill in the subject and body to see a preview.</Typography>
            )}
          </Stack>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" loading={save.isPending} disabled={!values.name.trim() || !values.subject.trim() || !values.body.trim() || !values.module} onClick={onSave}>
          {template ? 'Save template' : 'Create template'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function TemplatesTab({ modules }: { modules: ModuleDef[] }) {
  const { can } = useAuth();
  const templates = useEmailTemplates();
  const remove = useDeleteTemplate();
  const notify = useNotify();
  const [editing, setEditing] = useState<{ template: EmailTemplate | null } | null>(null);
  const [deleting, setDeleting] = useState<EmailTemplate | null>(null);
  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography color="text.secondary">Templates are sent by email notifications. Merge fields fill in each record's values.</Typography>
        {can('automation:create') && <Button variant="contained" startIcon={<Add />} onClick={() => setEditing({ template: null })}>New template</Button>}
      </Stack>
      <Card variant="outlined">
        {templates.isLoading && <LinearProgress />}
        <TableContainer>
          <Table size="small" aria-label="Email templates">
            <TableHead>
              <TableRow>
                <TableCell>Template</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Subject</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Used by</TableCell>
                <TableCell align="right"><span className="sr-only">Actions</span></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(templates.data ?? []).map((t) => (
                <TableRow key={t.id} hover>
                  <TableCell>
                    <Link component="button" onClick={() => setEditing({ template: t })} sx={{ fontWeight: 600, textAlign: 'left' }}>{t.name}</Link>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{t.moduleName}</Typography>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{t.subject}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{t.usedBy.length ? t.usedBy.map((w) => w.name).join(', ') : '—'}</TableCell>
                  <TableCell align="right">
                    {can('automation:delete') && (
                      <Tooltip title={t.usedBy.length ? 'Used by an email notification' : 'Delete'}>
                        <span><IconButton size="small" aria-label={`Delete ${t.name}`} disabled={t.usedBy.length > 0} onClick={() => setDeleting(t)}><DeleteOutline fontSize="small" /></IconButton></span>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {templates.isSuccess && !templates.data.length && (
                <TableRow><TableCell colSpan={4} align="center" sx={{ py: 6, color: 'text.secondary' }}>No email templates yet.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
      <TemplateDialog open={!!editing} template={editing?.template ?? null} modules={modules} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        destructive
        loading={remove.isPending}
        title={`Delete the template “${deleting?.name}”?`}
        message="This cannot be undone."
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutateAsync(deleting!.id).then(() => notify('Template deleted'), (e) => notify(errorMessage(e), 'error')).finally(() => setDeleting(null))}
      />
    </>
  );
}

const TABS = ['workflows', 'field-updates', 'email-notifications', 'templates', 'assignment', 'functions'] as const;

/** Settings → Automation: workflows, saved actions and email templates (Phase 6). */
export function AutomationPage() {
  const [params, setParams] = useSearchParams();
  const { can } = useAuth();
  const functions = can('functions:read');
  const tab = TABS.find((t) => t === params.get('tab') && (t !== 'functions' || functions)) ?? 'workflows';
  const modules = useModules();
  const all = modules.data ?? [];
  return (
    <>
      <PageHeader title="Automation" subtitle="Update fields, send emails, create records and assign new records automatically." />
      <Tabs value={tab} onChange={(_, v: string) => setParams(v === 'workflows' ? {} : { tab: v }, { replace: true })} variant="scrollable" allowScrollButtonsMobile
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="workflows" label="Workflows" />
        <Tab value="field-updates" label="Field updates" />
        <Tab value="email-notifications" label="Email notifications" />
        <Tab value="templates" label="Email templates" />
        <Tab value="assignment" label="Assignment rules" />
        {functions && <Tab value="functions" label="Functions" />}
      </Tabs>
      {modules.isLoading ? (
        <LinearProgress />
      ) : tab === 'workflows' ? (
        <WorkflowsTab modules={all} />
      ) : tab === 'field-updates' ? (
        <SavedActionsTab key="field_update" type="field_update" modules={all} />
      ) : tab === 'email-notifications' ? (
        <SavedActionsTab key="email" type="email" modules={all} />
      ) : tab === 'assignment' ? (
        <AssignmentRulesTab modules={all} />
      ) : tab === 'functions' ? (
        <FunctionsTab modules={all} />
      ) : (
        <TemplatesTab modules={all} />
      )}
    </>
  );
}
