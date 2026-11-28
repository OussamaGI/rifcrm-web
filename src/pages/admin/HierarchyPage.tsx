import { useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  LinearProgress, Stack, TextField, Typography,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import ChevronRight from '@mui/icons-material/ChevronRight';
import SwapHoriz from '@mui/icons-material/SwapHoriz';
import { errorMessage } from '../../api/client';
import { useHierarchy, useSetManager } from '../../api/hooks';
import type { HierarchyNode } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { useNotify } from '../../components/Notifier';
import { PageHeader } from '../../components/PageHeader';
import { StatusChip } from '../../components/StatusChip';
import { UserAvatar } from '../../components/UserAvatar';
import { fullName } from '../../utils/validation';

const countAll = (n: HierarchyNode): number => n.reports.reduce((sum, r) => sum + 1 + countAll(r), 0);
const flatten = (nodes: HierarchyNode[]): HierarchyNode[] => nodes.flatMap((n) => [n, ...flatten(n.reports)]);

function Node({ node, depth, onMove, canMove }: { node: HierarchyNode; depth: number; onMove: (n: HierarchyNode) => void; canMove: boolean }) {
  const [open, setOpen] = useState(depth < 2);
  const total = countAll(node);
  return (
    <Box role="treeitem" aria-expanded={node.reports.length ? open : undefined} aria-label={fullName(node)}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', py: 1, pl: depth * 3, pr: 1, borderBottom: 1, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
        <IconButton size="small" onClick={() => setOpen((o) => !o)} disabled={!node.reports.length} aria-label={open ? 'Collapse' : 'Expand'} sx={{ visibility: node.reports.length ? 'visible' : 'hidden' }}>
          {open ? <ExpandMore /> : <ChevronRight />}
        </IconButton>
        <UserAvatar user={node} size={32} />
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{fullName(node)}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap>{node.jobTitle ?? node.email}</Typography>
        </Box>
        {node.status !== 'ACTIVE' && <StatusChip status={node.status} />}
        {total > 0 && <Chip size="small" label={`${node.reports.length} direct · ${total} total`} sx={{ display: { xs: 'none', sm: 'flex' } }} />}
        {canMove && (
          <Button size="small" startIcon={<SwapHoriz />} onClick={() => onMove(node)} aria-label={`Change manager for ${fullName(node)}`}>
            Move
          </Button>
        )}
      </Stack>
      <Collapse in={open} unmountOnExit>
        <Box role="group">
          {node.reports.map((r) => <Node key={r.id} node={r} depth={depth + 1} onMove={onMove} canMove={canMove} />)}
        </Box>
      </Collapse>
    </Box>
  );
}

export function HierarchyPage() {
  const { can } = useAuth();
  const tree = useHierarchy();
  const setManager = useSetManager();
  const notify = useNotify();
  const [moving, setMoving] = useState<HierarchyNode | null>(null);
  const [managerId, setManagerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const everyone = useMemo(() => flatten(tree.data ?? []), [tree.data]);
  // Exclude the person and everyone below them — choosing them would create a cycle.
  const candidates = useMemo(() => {
    if (!moving) return [];
    const blocked = new Set(flatten([moving]).map((n) => n.id));
    return everyone.filter((n) => !blocked.has(n.id));
  }, [moving, everyone]);

  const open = (n: HierarchyNode) => {
    setMoving(n);
    setManagerId(n.managerId);
    setError(null);
  };

  const save = async () => {
    if (!moving) return;
    try {
      await setManager.mutateAsync({ userId: moving.id, managerId });
      notify('Reporting line updated');
      setMoving(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <>
      <PageHeader title="Reporting hierarchy" subtitle="Managers can see their team's data. Use Move to change who someone reports to." />
      <Card variant="outlined">
        {tree.isLoading && <LinearProgress />}
        {tree.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(tree.error)}</Alert>}
        <Box role="tree" aria-label="Organization chart">
          {tree.data?.map((n) => <Node key={n.id} node={n} depth={0} onMove={open} canMove={can('hierarchy:update')} />)}
        </Box>
      </Card>

      <Dialog open={!!moving} onClose={() => setMoving(null)} fullWidth maxWidth="xs">
        <DialogTitle>Change manager</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <Typography>Who should <strong>{moving && fullName(moving)}</strong> report to?</Typography>
            <Autocomplete
              options={candidates}
              getOptionLabel={(n) => fullName(n)}
              value={candidates.find((c) => c.id === managerId) ?? null}
              onChange={(_, v) => setManagerId(v?.id ?? null)}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderInput={(params) => <TextField {...params} label="Manager" helperText="Leave empty for no manager (top level)" />}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMoving(null)}>Cancel</Button>
          <Button variant="contained" onClick={save} loading={setManager.isPending}>Save</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
