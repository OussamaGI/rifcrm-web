import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, CardHeader, CircularProgress, Divider, IconButton, Link, List, ListItemButton, ListItemText, Stack,
  Tooltip, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowBack from '@mui/icons-material/ArrowBack';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Edit from '@mui/icons-material/Edit';
import TransformOutlined from '@mui/icons-material/TransformOutlined';
import { errorCode, errorMessage } from '../api/client';
import { useDeleteRecord, useModules, useRecord, useRelated } from '../api/records';
import type { CrmRecord, ModuleDef, RecordData, RecordRef, RelatedGroup } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useNotify } from '../components/Notifier';
import { UserAvatar } from '../components/UserAvatar';
import { NotFoundPage } from '../pages/NotFoundPage';
import { fullName } from '../utils/validation';
import { ConvertLeadDialog } from './ConvertLeadDialog';
import { FieldValue } from './FieldValue';
import { formatDateTime, listColumns } from './fields';
import { ModuleIcon } from './ModuleIcon';
import { RecordFormDialog } from './RecordFormDialog';
import { FunctionButtons } from './FunctionButtons';
import { useRecordTransitions } from '../api/blueprints';
import { BlueprintBars, BlueprintHistoryCard } from './BlueprintBar';
import { ChangeLayoutDialog } from './ChangeLayoutDialog';
import { NotesCard } from './NotesCard';
import { evaluateLayout } from './rules';

const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

function Sections({ module, record }: { module: ModuleDef; record: CrmRecord }) {
  // Fields a layout rule hides for this record's values aren't shown (AUT-13).
  const hidden = module.layoutRules?.length ? evaluateLayout(module, module.layoutRules, record.data).hidden : new Set<string>();
  return (
    <Stack spacing={2}>
      {module.sections.map((section) => {
        const fields = section.fields.filter((n) => !hidden.has(n)).map((n) => module.fields.find((f) => f.name === n)!).filter(Boolean);
        if (!fields.length) return null;
        // Sections made only of system-maintained fields (e.g. lead conversion) appear once they have values.
        if (fields.every((f) => f.readOnly && isEmpty(record.data[f.name]))) return null;
        return (
          <Card key={section.name} variant="outlined">
            <CardHeader title={section.name} slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
            <Divider />
            <CardContent>
              <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                {fields.map((f) => (
                  <Box key={f.name} sx={{ gridColumn: f.type === 'textarea' ? '1 / -1' : undefined }}>
                    <Typography component="dt" variant="caption" color="text.secondary">{f.label}</Typography>
                    <Box component="dd" sx={{ m: 0, mt: 0.25 }}><FieldValue field={f} record={record} /></Box>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        );
      })}
    </Stack>
  );
}

function RelatedCard({ group, parent, showField, onAdd }: { group: RelatedGroup; parent: CrmRecord; showField: boolean; onAdd?: () => void }) {
  const modules = useModules();
  const module = modules.data?.find((m) => m.name === group.module.name);
  const secondary = (r: CrmRecord) =>
    module ? listColumns(module).filter((f) => f.name !== group.field.name && f.type !== 'reference').slice(0, 2).map((f) => r.data[f.name]).filter((v) => !isEmpty(v)).join(' · ') : '';
  const viewAll = `/${group.module.name}?${new URLSearchParams({ [group.field.name]: parent.id })}`;
  return (
    <Card variant="outlined">
      <CardHeader
        avatar={<ModuleIcon name={group.module.icon} color="primary" />}
        title={showField ? `${group.module.displayName} (${group.field.label})` : group.module.displayName}
        subheader={`${group.total} record${group.total === 1 ? '' : 's'}`}
        action={onAdd && <Tooltip title={`New ${group.module.singularName.toLowerCase()}`}><IconButton aria-label={`New ${group.module.singularName}`} onClick={onAdd}><Add /></IconButton></Tooltip>}
        slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }}
      />
      {group.records.length > 0 && (
        <>
          <Divider />
          <List dense disablePadding>
            {group.records.map((r) => (
              <ListItemButton key={r.id} component={RouterLink} to={`/${r.module}/${r.id}`}>
                <ListItemText primary={r.title} secondary={secondary(r) || undefined} />
              </ListItemButton>
            ))}
          </List>
          {group.total > group.records.length && (
            <Box sx={{ px: 2, py: 1 }}>
              <Link component={RouterLink} to={viewAll} state={{ filterLabel: `${group.field.label}: ${parent.title}` }}>View all {group.total}</Link>
            </Box>
          )}
        </>
      )}
    </Card>
  );
}

export function RecordDetailPage({ module }: { module: ModuleDef }) {
  const { id } = useParams();
  const { can } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const modules = useModules();
  const record = useRecord(module.name, id);
  const related = useRelated(module.name, id!);
  const blueprints = useRecordTransitions(module.name, id!);
  const [changingLayout, setChangingLayout] = useState(false);
  const remove = useDeleteRecord(module.name);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [converting, setConverting] = useState(false);
  const [quickAdd, setQuickAdd] = useState<{ module: ModuleDef; preset: RecordData; presetRefs: Record<string, RecordRef> } | null>(null);
  const perm = (action: string) => can(`${module.name}:${action}`);

  if (record.isLoading) return <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress /></Box>;
  if (record.isError) return errorCode(record.error) === 'NOT_FOUND' ? <NotFoundPage /> : <Alert severity="error">{errorMessage(record.error)}</Alert>;
  const r = record.data!;
  // BP-9: the field of a blueprint the record is in changes only through its transitions.
  const lockedFields = Object.fromEntries((blueprints.data ?? []).map((b) => [b.blueprint.field, `Changes through the blueprint "${b.blueprint.name}"`]));
  const isLead = module.name === 'leads';
  const converted = isLead && r.data.status === 'Converted';

  const isReadOnlyLink = (g: RelatedGroup) =>
    !!modules.data?.find((m) => m.name === g.module.name)?.fields.find((f) => f.name === g.field.name)?.readOnly;

  const startQuickAdd = (group: RelatedGroup) => {
    const target = modules.data?.find((m) => m.name === group.module.name);
    if (!target) return;
    setQuickAdd({ module: target, preset: { [group.field.name]: r.id }, presetRefs: { [group.field.name]: { id: r.id, module: module.name, title: r.title } } });
  };

  const doDelete = async () => {
    try {
      const result = await remove.mutateAsync(r.id);
      const extra = [result.deleted > 1 && `${result.deleted - 1} linked record(s) deleted`, result.unlinked && `${result.unlinked} link(s) cleared`].filter(Boolean).join(', ');
      notify(`${module.singularName} deleted${extra ? ` (${extra})` : ''}`);
      navigate(`/${module.name}`);
    } catch (err) {
      notify(errorMessage(err), 'error');
      setConfirmDelete(false);
    }
  };

  return (
    <>
      <Button component={RouterLink} to={`/${module.name}`} startIcon={<ArrowBack />} size="small" sx={{ mb: 1 }}>
        {module.displayName}
      </Button>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3, justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
          <ModuleIcon name={module.icon} color="primary" sx={{ fontSize: 36 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 600 }} noWrap>{r.title}</Typography>
            <Typography color="text.secondary">{module.singularName}</Typography>
          </Box>
        </Stack>
        <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
          <FunctionButtons module={module.name} recordId={r.id} />
          {isLead && !converted && perm('update') && can('contacts:create') && (
            <Button variant="outlined" startIcon={<TransformOutlined />} onClick={() => setConverting(true)}>Convert</Button>
          )}
          {perm('update') && <Button variant="contained" startIcon={<Edit />} onClick={() => setEditing(true)}>Edit</Button>}
          {perm('delete') && <Button color="error" startIcon={<DeleteOutlined />} onClick={() => setConfirmDelete(true)}>Delete</Button>}
        </Stack>
      </Stack>

      {converted && (
        <Alert severity="success" sx={{ mb: 2 }}>
          This lead was converted
          {typeof r.data.convertedAt === 'string' ? ` on ${formatDateTime(r.data.convertedAt)}` : ''}.{' '}
          {r.refs.convertedContactId?.title && <Link component={RouterLink} to={`/contacts/${r.refs.convertedContactId.id}`}>Open the contact</Link>}
        </Alert>
      )}

      {!!blueprints.data?.length && <BlueprintBars module={module} record={r} blueprints={blueprints.data} />}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 2fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Sections module={module} record={r} />
          <NotesCard module={module.name} recordId={r.id} canAdd={perm('update')} />
        </Stack>
        <Stack spacing={2}>
          <Card variant="outlined">
            <CardHeader title="Record info" slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
            <Divider />
            <CardContent>
              <Stack spacing={1.5}>
                <Box>
                  <Typography variant="caption" color="text.secondary">Owner</Typography>
                  {r.owner ? (
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.5 }}>
                      <UserAvatar user={r.owner} size={28} />
                      <Typography variant="body2">{fullName(r.owner)}</Typography>
                    </Stack>
                  ) : <Typography variant="body2" color="text.disabled">Unassigned</Typography>}
                </Box>
                {r.layout && (
                  <Box>
                    <Typography variant="caption" color="text.secondary">Layout</Typography>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
                      <Typography variant="body2">{r.layout.name}</Typography>
                      {can('modules:update') && <Link component="button" type="button" variant="body2" onClick={() => setChangingLayout(true)}>Change</Link>}
                    </Stack>
                  </Box>
                )}
                <Box>
                  <Typography variant="caption" color="text.secondary">Created</Typography>
                  <Typography variant="body2">{formatDateTime(r.createdAt)}{r.createdBy ? ` by ${fullName(r.createdBy)}` : ''}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Last modified</Typography>
                  <Typography variant="body2">{formatDateTime(r.updatedAt)}{r.updatedBy ? ` by ${fullName(r.updatedBy)}` : ''}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
          <BlueprintHistoryCard module={module} recordId={r.id} />
          {related.isError && <Alert severity="error">{errorMessage(related.error)}</Alert>}
          {related.data
            // Hide empty links maintained by the system (e.g. leads converted into this account).
            ?.filter((g) => g.total > 0 || !isReadOnlyLink(g))
            .map((g, _, groups) => (
              <RelatedCard
                key={`${g.module.name}.${g.field.name}`}
                group={g}
                parent={r}
                showField={groups.filter((x) => x.module.name === g.module.name).length > 1}
                onAdd={can(`${g.module.name}:create`) && !isReadOnlyLink(g) && !converted ? () => startQuickAdd(g) : undefined}
              />
            ))}
        </Stack>
      </Box>

      <RecordFormDialog module={module} open={editing} record={r} lockedFields={lockedFields} onClose={() => setEditing(false)} />
      {can('modules:update') && <ChangeLayoutDialog module={module} record={r} open={changingLayout} onClose={() => setChangingLayout(false)} />}
      {quickAdd && (
        <RecordFormDialog module={quickAdd.module} open preset={quickAdd.preset} presetRefs={quickAdd.presetRefs} onClose={() => setQuickAdd(null)} />
      )}
      {isLead && <ConvertLeadDialog lead={r} open={converting} onClose={() => setConverting(false)} />}
      <ConfirmDialog
        open={confirmDelete}
        destructive
        loading={remove.isPending}
        title={`Delete ${r.title}?`}
        message="This cannot be undone. Tasks and activities linked to it are deleted too; links from other records are cleared."
        confirmLabel="Delete"
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      />
    </>
  );
}
