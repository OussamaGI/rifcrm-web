import { Chip, Link, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import type { CrmRecord, FieldDef } from '../api/types';
import { formatValue } from './fields';

/** Picklist values that read as status get a coloured chip. */
const TONE: Record<string, 'success' | 'warning' | 'error' | 'info' | 'default'> = {
  'Closed Won': 'success', Completed: 'success', Converted: 'success', Qualified: 'success', Active: 'success', Customer: 'success',
  'Closed Lost': 'error', Unqualified: 'error', Cancelled: 'error', Inactive: 'default', High: 'error',
  'In Progress': 'info', Contacted: 'info', Negotiation: 'warning', Proposal: 'info', Scheduled: 'info', Medium: 'warning',
};
const CHIP_FIELDS = new Set(['status', 'stage', 'priority', 'type']);

/** Renders one field of a record for lists and detail pages. */
export function FieldValue({ field, record, dense }: { field: FieldDef; record: CrmRecord; dense?: boolean }) {
  const value = record.data[field.name];
  const empty = <Typography component="span" variant="body2" color="text.disabled">—</Typography>;
  if (value === null || value === undefined || value === '') return empty;

  if (field.type === 'reference') {
    const ref = record.refs[field.name];
    if (!ref) return empty;
    if (!ref.title) return <Typography component="span" variant="body2" color="text.secondary">Restricted record</Typography>;
    return <Link component={RouterLink} to={`/${ref.module}/${ref.id}`} underline="hover" onClick={(e) => e.stopPropagation()}>{ref.title}</Link>;
  }
  if (field.type === 'picklist' && CHIP_FIELDS.has(field.name)) {
    return <Chip size="small" label={String(value)} color={TONE[String(value)] ?? 'default'} variant={dense ? 'outlined' : 'filled'} />;
  }
  if (field.type === 'multipicklist') {
    return <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>{(value as string[]).map((v) => <Chip key={v} size="small" label={v} />)}</Stack>;
  }
  const text = formatValue(field, value, record.data, record.refs[field.name]);
  if (field.type === 'email') return <Link href={`mailto:${text}`} onClick={(e) => e.stopPropagation()}>{text}</Link>;
  if (field.type === 'url') return <Link href={text} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{text.replace(/^https?:\/\//, '').replace(/\/$/, '')}</Link>;
  if (field.type === 'phone') return <Link href={`tel:${text.replace(/[^+0-9]/g, '')}`} onClick={(e) => e.stopPropagation()}>{text}</Link>;
  return (
    <Typography component="span" variant="body2" sx={field.type === 'textarea' && !dense ? { whiteSpace: 'pre-wrap' } : dense ? { display: 'block', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } : undefined}>
      {text}
    </Typography>
  );
}
