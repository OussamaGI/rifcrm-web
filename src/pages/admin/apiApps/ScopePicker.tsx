import { Checkbox, FormControlLabel, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import type { ScopeResource } from '../../../api/types';
import { expand } from '../permissionMatrix';
import { ACTION_LABELS, ACTION_ORDER, SCOPE_GROUPS } from './helpers';

interface Props {
  catalog: ScopeResource[];
  value: string[];
  onChange: (scopes: string[]) => void;
}

/** Stores a fully granted resource as "resource:*", except single-action ones, which read better spelled out. */
function compactScopes(selected: Set<string>, catalog: ScopeResource[]): string[] {
  return catalog
    .flatMap(({ resource, actions }) => {
      const granted = actions.filter((a) => selected.has(`${resource}:${a}`));
      return granted.length === actions.length && actions.length > 1 ? [`${resource}:*`] : granted.map((a) => `${resource}:${a}`);
    })
    .sort();
}

/** Scope matrix for an API app: one row per resource, one checkbox per action. */
export function ScopePicker({ catalog, value, onChange }: Props) {
  const everything = value.includes('*');
  const selected = expand(value, catalog);
  const set = (next: Set<string>) => onChange(compactScopes(next, catalog));

  const toggle = (perm: string) => {
    const next = new Set(selected);
    if (next.has(perm)) next.delete(perm);
    else next.add(perm);
    set(next);
  };
  const toggleRow = ({ resource, actions }: ScopeResource) => {
    const next = new Set(selected);
    const all = actions.every((a) => next.has(`${resource}:${a}`));
    actions.forEach((a) => (all ? next.delete(`${resource}:${a}`) : next.add(`${resource}:${a}`)));
    set(next);
  };

  return (
    <Stack spacing={1}>
      <FormControlLabel
        control={<Checkbox checked={everything} onChange={(e) => onChange(e.target.checked ? ['*'] : [])} />}
        label={
          <span>
            Full access
            <Typography component="span" variant="body2" color="text.secondary"> (everything below, and modules added later)</Typography>
          </span>
        }
      />
      <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 1, maxHeight: 420 }}>
        <Table size="small" stickyHeader aria-label="Scopes">
          <TableHead>
            <TableRow>
              <TableCell>Resource</TableCell>
              {ACTION_ORDER.map((a) => (
                <TableCell key={a} align="center" sx={{ whiteSpace: 'nowrap' }}>{ACTION_LABELS[a]}</TableCell>
              ))}
              <TableCell align="center">All</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {SCOPE_GROUPS.flatMap(({ group, title }) => {
              const items = catalog.filter((c) => c.group === group);
              if (!items.length) return [];
              return [
                <TableRow key={group}>
                  <TableCell colSpan={ACTION_ORDER.length + 2} sx={{ bgcolor: 'action.hover', fontWeight: 600 }}>{title}</TableCell>
                </TableRow>,
                ...items.map((item) => {
                  const rowAll = item.actions.every((a) => everything || selected.has(`${item.resource}:${a}`));
                  return (
                    <TableRow key={item.resource} hover>
                      <TableCell>{item.label}</TableCell>
                      {ACTION_ORDER.map((a) => {
                        if (!item.actions.includes(a)) return <TableCell key={a} align="center" sx={{ color: 'text.disabled' }}>—</TableCell>;
                        const perm = `${item.resource}:${a}`;
                        return (
                          <TableCell key={a} align="center" padding="checkbox">
                            <Checkbox size="small" checked={everything || selected.has(perm)} disabled={everything} onChange={() => toggle(perm)}
                              slotProps={{ input: { 'aria-label': `${item.label}: ${ACTION_LABELS[a]}` } }} />
                          </TableCell>
                        );
                      })}
                      <TableCell align="center" padding="checkbox">
                        <Checkbox size="small" checked={rowAll} disabled={everything} onChange={() => toggleRow(item)}
                          slotProps={{ input: { 'aria-label': `${item.label}: all` } }} />
                      </TableCell>
                    </TableRow>
                  );
                }),
              ];
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
