/** List columns: field names plus the record's owner and timestamps (list views, UX-18). */
import type { ModuleDef } from '../api/types';
import { listColumns } from './fields';

export const SYSTEM_COLUMNS: Record<string, string> = { owner: 'Owner', createdAt: 'Created', updatedAt: 'Last modified' };

/** Every column a view can show, fields first (labels A–Z). */
export const columnOptions = (module: ModuleDef) => [
  ...[...module.fields].sort((a, b) => a.label.localeCompare(b.label)).map((f) => f.name),
  ...Object.keys(SYSTEM_COLUMNS),
];

export const columnLabel = (module: ModuleDef, column: string) => SYSTEM_COLUMNS[column] ?? module.fields.find((f) => f.name === column)?.label ?? column;

/** The columns shown without a view (or for a view without columns): the admin's list fields, owner and last modified. */
export const defaultColumns = (module: ModuleDef) => [...listColumns(module).map((f) => f.name), 'owner', 'updatedAt'];
