import { Chip } from '@mui/material';
import type { UserStatus } from '../api/types';

const MAP: Record<UserStatus, { label: string; color: 'success' | 'warning' | 'default' }> = {
  ACTIVE: { label: 'Active', color: 'success' },
  INVITED: { label: 'Invited', color: 'warning' },
  DISABLED: { label: 'Deactivated', color: 'default' },
};

export const StatusChip = ({ status }: { status: UserStatus }) => (
  <Chip size="small" variant="outlined" label={MAP[status].label} color={MAP[status].color} />
);
