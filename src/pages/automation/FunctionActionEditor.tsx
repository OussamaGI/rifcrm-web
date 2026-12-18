import { Link as RouterLink } from 'react-router';
import { Alert, FormControlLabel, Link, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import { useFunctions } from '../../api/functions';
import type { FunctionAction, ModuleDef } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';

/** The Run function action (FN-9): a published function of the workflow's module. */
export function FunctionActionEditor({ n, module, action, deleteOnly, onChange }: { n: number; module: ModuleDef; action: FunctionAction; deleteOnly: boolean; onChange: (a: FunctionAction) => void }) {
  const { can } = useAuth();
  const allowed = can('functions:read');
  const fns = useFunctions(allowed);
  if (!allowed) return <Alert severity="info">Seeing functions needs the Functions permission; this action is kept as it is.</Alert>;
  const options = (fns.data ?? []).filter((f) => f.category === 'automation' && f.module === module.name);
  const chosen = options.find((f) => f.id === action.functionId);
  return (
    <Stack spacing={1.5}>
      <TextField select size="small" label="Function" value={action.functionId} onChange={(e) => onChange({ ...action, functionId: e.target.value })}
        helperText={options.length ? 'Automation functions of this module. It runs on the record with the Admin role, whoever made the change.' : `No automation functions for ${module.displayName} yet: create one under Functions.`}
        slotProps={{ htmlInput: { 'aria-label': `Action ${n} function` } }}>
        {options.map((f) => (
          <MenuItem key={f.id} value={f.id} disabled={!f.publishedVersion}>
            {f.label}{f.publishedVersion ? ` (version ${f.publishedVersion})` : ' (not published)'}{f.active ? '' : ' · off'}
          </MenuItem>
        ))}
      </TextField>
      <FormControlLabel
        control={<Switch checked={action.applyUpdates} disabled={deleteOnly} onChange={(e) => onChange({ ...action, applyUpdates: e.target.checked })} />}
        label={`Apply the updates it returns to the ${module.singularName.toLowerCase()}`}
      />
      {deleteOnly && <Typography variant="caption" color="text.secondary">A deleted record can't be updated; the function still receives it.</Typography>}
      {chosen && (
        <Typography variant="body2">
          <Link component={RouterLink} to={`/settings/automation/functions/${chosen.id}`}>Open “{chosen.label}”</Link>
          {chosen.hasDraftChanges && chosen.publishedVersion ? ' · its draft has unpublished changes' : ''}
        </Typography>
      )}
    </Stack>
  );
}
