/**
 * The owner of a record form (AUT-25): on new records of a module with an
 * active assignment rule it starts as "Assigned by the rules"; turning that
 * off lets people choose the owner, which then wins over the rules.
 */
import { Box, FormControlLabel, Switch, Typography } from '@mui/material';
import type { CrmRecord, ModuleDef, RecordRef } from '../api/types';
import { UserInput } from './UserInput';

export function OwnerField({ module, creating, byRules, onByRules, owner, onOwner, canPick, helperText }: {
  module: ModuleDef;
  creating: boolean;
  byRules: boolean;
  onByRules: (v: boolean) => void;
  owner: RecordRef | null;
  onOwner: (o: RecordRef | null) => void;
  canPick: boolean;
  helperText: string;
}) {
  const rule = creating ? module.assignmentRule : null;
  if (!rule && !canPick) return null;
  return (
    <Box>
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5 }}>Ownership</Typography>
      {rule && (
        <FormControlLabel sx={{ mb: byRules ? 0 : 1.5 }} control={<Switch checked={byRules} disabled={!canPick} onChange={(e) => onByRules(e.target.checked)} />}
          label={<><Typography variant="body2">Assigned by the rules</Typography><Typography variant="caption" color="text.secondary">“{rule.name}” chooses the owner in turn when the record is saved</Typography></>} />
      )}
      {canPick && !(rule && byRules) && <UserInput label="Owner" value={owner} onChange={onOwner} disableClearable helperText={helperText} />}
    </Box>
  );
}

/** Whether a new record's form leaves the owner to the assignment rules. */
export const ownerByRulesDefault = (module: ModuleDef, creating: boolean) => creating && !!module.assignmentRule;

/** The message after saving a new record, naming who the rules gave it to (AUT-25). */
export function createdMessage(module: ModuleDef, saved: CrmRecord): string {
  const owner = saved.owner ? `${saved.owner.firstName} ${saved.owner.lastName}`.trim() : null;
  if (saved.visible === false) return `${module.singularName} created and assigned to ${owner ?? 'someone else'}. You can't see their records, so it isn't shown.`;
  if (saved.assignedBy && owner) return `${module.singularName} created and assigned to ${owner}`;
  return `${module.singularName} created`;
}
