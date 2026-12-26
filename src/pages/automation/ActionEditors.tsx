import { Link as RouterLink } from 'react-router';
import { Alert, Box, Button, Checkbox, FormControlLabel, IconButton, Link, ListItemText, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import type { CreateRecordAction, EmailConfig, EmailTemplate, FieldUpdateConfig, FieldUpdateDef, MappingDef, ModuleDef, RecordRef } from '../../api/types';
import { UserInput } from '../../crm/UserInput';
import { DATE_TYPES, compatible, requiredToMap, writableFields } from './helpers';
import { ValueInput } from './ValueInput';

const row = { display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 1.4fr) auto' }, alignItems: 'start' } as const;

type FieldUpdateAction = FieldUpdateConfig;
type EmailAction = EmailConfig;
type CreateAction = CreateRecordAction;

/** AUT-4: settings of a saved field update — fields of the record that fired the workflow. */
export function FieldUpdateEditor({ module, action, onChange }: { module: ModuleDef; action: FieldUpdateAction; onChange: (a: FieldUpdateAction) => void }) {
  const fields = writableFields(module);
  const dates = module.fields.filter((f) => DATE_TYPES.has(f.type));
  const set = (i: number, patch: Partial<FieldUpdateDef>) => onChange({ ...action, updates: action.updates.map((u, j) => (j === i ? { ...u, ...patch } : u)) });
  return (
    <Stack spacing={1.5}>
      {action.updates.map((u, i) => {
        const field = module.fields.find((f) => f.name === u.field);
        const sources = field ? module.fields.filter((f) => f.name !== field.name && compatible(field, f)) : [];
        return (
          <Box key={i} sx={row}>
            <TextField select size="small" label="Field" value={u.field} onChange={(e) => set(i, { field: e.target.value, mode: 'value', value: undefined, sourceField: undefined })}
              slotProps={{ htmlInput: { 'aria-label': `Field ${i + 1}` } }}>
              {fields.map((f) => <MenuItem key={f.name} value={f.name} disabled={action.updates.some((x, j) => j !== i && x.field === f.name)}>{f.label}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Set to" value={u.mode} disabled={!field} onChange={(e) => set(i, { mode: e.target.value as FieldUpdateDef['mode'], value: undefined, sourceField: undefined, base: 'today', days: 0 })}>
              <MenuItem value="value">A value</MenuItem>
              <MenuItem value="field">Another field</MenuItem>
              <MenuItem value="clear" disabled={field?.required}>Empty</MenuItem>
              {field && DATE_TYPES.has(field.type) && <MenuItem value="relative">Days from a date</MenuItem>}
            </TextField>
            <Box sx={{ minWidth: 0, display: 'grid' }}>
              {field && u.mode === 'value' && <ValueInput field={field} value={u.value} onChange={(value) => set(i, { value })} />}
              {field && u.mode === 'field' && (
                <TextField select size="small" label="Copy from" value={u.sourceField ?? ''} onChange={(e) => set(i, { sourceField: e.target.value })}>
                  {sources.length ? sources.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>) : <MenuItem disabled value="">No compatible field</MenuItem>}
                </TextField>
              )}
              {field && u.mode === 'relative' && (
                <Stack direction="row" spacing={1}>
                  <TextField size="small" type="number" label="Days" value={u.days ?? 0} onChange={(e) => set(i, { days: Number(e.target.value) })} sx={{ width: 100 }}
                    helperText="Negative = before" />
                  <TextField select size="small" label="From" value={u.base ?? 'today'} onChange={(e) => set(i, { base: e.target.value })} sx={{ flex: 1 }}>
                    <MenuItem value="today">Today</MenuItem>
                    {dates.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
                  </TextField>
                </Stack>
              )}
            </Box>
            <Tooltip title="Remove">
              <span>
                <IconButton aria-label={`Remove update ${i + 1}`} disabled={action.updates.length === 1} onClick={() => onChange({ ...action, updates: action.updates.filter((_, j) => j !== i) })}><Close /></IconButton>
              </span>
            </Tooltip>
          </Box>
        );
      })}
      <Box><Button size="small" startIcon={<Add />} onClick={() => onChange({ ...action, updates: [...action.updates, { field: '', mode: 'value' }] })}>Add field</Button></Box>
    </Stack>
  );
}

/** AUT-6: settings of a saved email notification — email a template to the record's email fields and/or its owner. */
export function EmailEditor({ module, action, templates, onChange }: { module: ModuleDef; action: EmailAction; templates: EmailTemplate[]; onChange: (a: EmailAction) => void }) {
  const own = templates.filter((t) => t.module === module.name);
  const emailFields = module.fields.filter((f) => f.type === 'email');
  return (
    <Stack spacing={1.5}>
      {own.length === 0 && (
        <Alert severity="info">
          {module.displayName} has no email template yet. <Link component={RouterLink} to="/settings/automation?tab=templates">Create one</Link>, then come back.
        </Alert>
      )}
      <TextField select size="small" label="Email template" value={own.some((t) => t.id === action.templateId) ? action.templateId : ''} onChange={(e) => onChange({ ...action, templateId: e.target.value })}>
        {own.map((t) => <MenuItem key={t.id} value={t.id}><ListItemText primary={t.name} secondary={t.subject} /></MenuItem>)}
      </TextField>
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>Send to</Typography>
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 2 }}>
          {emailFields.map((f) => (
            <FormControlLabel key={f.name} label={f.label} control={
              <Checkbox size="small" checked={action.recipientFields.includes(f.name)}
                onChange={(e) => onChange({ ...action, recipientFields: e.target.checked ? [...action.recipientFields, f.name] : action.recipientFields.filter((x) => x !== f.name) })} />
            } />
          ))}
          <FormControlLabel label="The record's owner" control={<Checkbox size="small" checked={action.toOwner} onChange={(e) => onChange({ ...action, toOwner: e.target.checked })} />} />
        </Stack>
        {emailFields.length === 0 && <Typography variant="caption" color="text.secondary">{module.displayName} has no email field; only the owner can be emailed.</Typography>}
      </Box>
    </Stack>
  );
}

/** AUT-7: create a record in another module, mapping each field to a value or a field of the triggering record. */
export function CreateRecordEditor({ module, modules, action, onChange, n }: { module: ModuleDef; modules: ModuleDef[]; action: CreateAction; onChange: (a: CreateAction) => void; n: number }) {
  const target = modules.find((m) => m.name === action.module);
  const links = target?.fields.filter((f) => f.type === 'reference' && f.options.targetModules?.includes(module.name)) ?? [];
  const required = target ? requiredToMap(target) : [];
  const mapped = new Set([...action.mappings.map((m) => m.field), ...(action.linkField ? [action.linkField] : [])]);
  const missing = required.filter((f) => !mapped.has(f.name));
  const set = (i: number, patch: Partial<MappingDef>) => onChange({ ...action, mappings: action.mappings.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  const pickModule = (name: string) => {
    const m = modules.find((x) => x.name === name);
    const link = m?.fields.find((f) => f.type === 'reference' && f.options.targetModules?.includes(module.name));
    // Start with the fields that must be set.
    onChange({ ...action, module: name, linkField: link?.name ?? null, mappings: m ? requiredToMap(m).filter((f) => f.name !== link?.name).map((f) => ({ field: f.name, mode: 'value' as const })) : [] });
  };

  return (
    <Stack spacing={1.5}>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(3, minmax(0, 1fr))' } }}>
        <TextField select size="small" label="Module" value={action.module} onChange={(e) => pickModule(e.target.value)} slotProps={{ htmlInput: { 'aria-label': `Action ${n} module` } }}>
          {modules.map((m) => <MenuItem key={m.name} value={m.name}>{m.displayName}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Link it to the record" value={action.linkField ?? ''} disabled={!links.length} onChange={(e) => onChange({ ...action, linkField: e.target.value || null })}
          helperText={target && !links.length ? `${target.displayName} has no field linking to ${module.displayName}` : undefined}>
          <MenuItem value="">Don't link</MenuItem>
          {links.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Owner" value={action.owner.mode} onChange={(e) => onChange({ ...action, owner: { mode: e.target.value as 'record_owner' | 'user' | 'rules' } })}>
          <MenuItem value="record_owner">The record's owner</MenuItem>
          <MenuItem value="user">A specific user</MenuItem>
          <MenuItem value="rules">The assignment rules</MenuItem>
        </TextField>
      </Box>
      {action.owner.mode === 'rules' && (
        <Typography variant="caption" color="text.secondary">The target module's active assignment rule chooses the owner; if no entry matches, it is the triggering record's owner.</Typography>
      )}
      {action.owner.mode === 'user' && (
        <UserInput label="Owner of the new record" value={action.owner.userId ? ({ id: action.owner.userId, module: 'users', title: null } as RecordRef) : null}
          onChange={(r) => onChange({ ...action, owner: { mode: 'user', userId: r?.id } })} />
      )}
      {target && (
        <>
          <Typography variant="body2" color="text.secondary">Fields of the new {target.singularName.toLowerCase()}</Typography>
          {action.mappings.map((m, i) => {
            const field = target.fields.find((f) => f.name === m.field);
            const sources = field ? module.fields.filter((f) => compatible(field, f)) : [];
            return (
              <Box key={i} sx={row}>
                <TextField select size="small" label="Field" value={m.field} onChange={(e) => set(i, { field: e.target.value, value: undefined, sourceField: undefined })}
                  slotProps={{ htmlInput: { 'aria-label': `Action ${n} target field ${i + 1}` } }}>
                  {writableFields(target).filter((f) => f.name !== action.linkField).map((f) => (
                    <MenuItem key={f.name} value={f.name} disabled={action.mappings.some((x, j) => j !== i && x.field === f.name)}>{f.label}{required.includes(f) ? ' *' : ''}</MenuItem>
                  ))}
                </TextField>
                <TextField select size="small" label="Set from" value={m.mode} disabled={!field} onChange={(e) => set(i, { mode: e.target.value as MappingDef['mode'], value: undefined, sourceField: undefined })}>
                  <MenuItem value="value">A value</MenuItem>
                  <MenuItem value="field">{module.singularName} field</MenuItem>
                </TextField>
                <Box sx={{ minWidth: 0, display: 'grid' }}>
                  {field && m.mode === 'value' && <ValueInput field={field} value={m.value} onChange={(value) => set(i, { value })} />}
                  {field && m.mode === 'field' && (
                    <TextField select size="small" label={`${module.singularName} field`} value={m.sourceField ?? ''} onChange={(e) => set(i, { sourceField: e.target.value })}>
                      {sources.length ? sources.map((f) => <MenuItem key={f.name} value={f.name}>{f.label}</MenuItem>) : <MenuItem disabled value="">No compatible field</MenuItem>}
                    </TextField>
                  )}
                </Box>
                <Tooltip title="Remove">
                  <IconButton aria-label={`Remove mapping ${i + 1}`} onClick={() => onChange({ ...action, mappings: action.mappings.filter((_, j) => j !== i) })}><Close /></IconButton>
                </Tooltip>
              </Box>
            );
          })}
          {missing.length > 0 && <Alert severity="warning">Set these required fields: {missing.map((f) => f.label).join(', ')}</Alert>}
          <Box><Button size="small" startIcon={<Add />} onClick={() => onChange({ ...action, mappings: [...action.mappings, { field: '', mode: 'value' }] })}>Add field</Button></Box>
        </>
      )}
    </Stack>
  );
}
