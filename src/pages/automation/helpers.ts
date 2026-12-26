/** Pure helpers for the automation pages (mirror the API rules in automation/definitions.ts). */
import type { EmailTemplate, FieldDef, FieldType, ModuleDef, RunStatus, SavedAction, SavedActionType, WorkflowAction, WorkflowTrigger } from '../../api/types';

const TEXTUAL = new Set<FieldType>(['text', 'textarea', 'email', 'phone', 'url']);
const NUMERIC = new Set<FieldType>(['integer', 'decimal', 'currency']);
export const DATE_TYPES = new Set<FieldType>(['date', 'datetime']);

/** Whether a value of `source` can be copied into `target`. */
export function compatible(target: FieldDef, source: FieldDef): boolean {
  if (target.type === source.type) {
    if (target.type !== 'reference') return true;
    return (source.options.targetModules ?? []).every((m) => target.options.targetModules?.includes(m));
  }
  if (target.type === 'text' || target.type === 'textarea') return TEXTUAL.has(source.type) || source.type === 'picklist' || NUMERIC.has(source.type) || DATE_TYPES.has(source.type);
  if (NUMERIC.has(target.type)) return NUMERIC.has(source.type);
  if (DATE_TYPES.has(target.type)) return DATE_TYPES.has(source.type);
  if (target.type === 'picklist') return source.type === 'picklist' || source.type === 'text';
  return false;
}

/** Fields an action can write: not read-only. */
export const writableFields = (m: ModuleDef) => m.fields.filter((f) => !f.readOnly);

/** Required fields of a target module that a create action must set. */
export const requiredToMap = (m: ModuleDef) => m.fields.filter((f) => f.required && !f.readOnly && (f.defaultValue === null || f.defaultValue === undefined));

const label = (m: ModuleDef | undefined, name: string) => (name === 'ownerId' ? 'Owner' : (m?.fields.find((f) => f.name === name)?.label ?? name));

const EVENT_WORDS = { create: 'created', update: 'updated', delete: 'deleted' } as const;

/** "When a lead is created or updated (Lead Status changes)" / "1 day before Expected Close Date, at 09:00". */
export function describeTrigger(t: WorkflowTrigger, m: ModuleDef | undefined): string {
  const noun = m?.singularName.toLowerCase() ?? 'record';
  if (t.type === 'record') {
    const events = t.events.map((e) => EVENT_WORDS[e]);
    const list = events.length > 1 ? `${events.slice(0, -1).join(', ')} or ${events.at(-1)}` : events[0];
    const fields = t.fields?.length ? ` (${t.fields.map((f) => label(m, f)).join(', ')} changes)` : '';
    return `When a ${noun} is ${list}${fields}`;
  }
  const unit = t.amount === 1 ? t.unit.slice(0, -1) : t.unit;
  const when = t.amount === 0 ? 'On' : `${t.amount} ${unit} ${t.direction}`;
  const field = m?.fields.find((f) => f.name === t.field);
  return `${when} ${label(m, t.field)}${field?.type === 'date' ? `, at ${t.time ?? '09:00'}` : ''}`;
}

export const ACTION_LABELS: Record<WorkflowAction['type'], string> = {
  field_update: 'Update fields',
  email: 'Send an email',
  create_record: 'Create a record',
  function: 'Run a function',
  assign: 'Assign with rules',
};

/** Labels of action outcomes in run histories: blueprint runs also send to webhooks. */
export const RESULT_LABELS: Record<WorkflowAction['type'] | 'webhook', string> = { ...ACTION_LABELS, webhook: 'Send to a webhook' };

/** Plural names of the saved action types, for tabs and pickers. */
export const SAVED_LABELS: Record<SavedActionType, { one: string; many: string }> = {
  field_update: { one: 'field update', many: 'Field updates' },
  email: { one: 'email notification', many: 'Email notifications' },
};

/** One line per workflow step: the saved action's name, or the record to create. */
export function describeAction(a: WorkflowAction, modules: ModuleDef[], saved: SavedAction[], functions: { id: string; label: string }[] = []): string {
  if (a.type === 'create_record') return `Create a ${modules.find((x) => x.name === a.module)?.singularName.toLowerCase() ?? a.module}`;
  if (a.type === 'function') return `Run ${functions.find((f) => f.id === a.functionId)?.label ?? 'a function'}`;
  if (a.type === 'assign') return 'Assign with the assignment rule';
  const s = saved.find((x) => x.id === a.actionId);
  return `${ACTION_LABELS[a.type]}: ${s?.name ?? '(deleted)'}`;
}

/** What a saved action does: "Priority Level, Notes" / "Welcome template to Email, owner". */
export function summarizeSaved(a: SavedAction, m: ModuleDef | undefined, templates: EmailTemplate[]): string {
  if (a.type === 'field_update') return `Sets ${a.config.updates.map((u) => label(m, u.field)).join(', ')}`;
  const to = [...a.config.recipientFields.map((f) => label(m, f)), ...(a.config.toOwner ? ['owner'] : [])];
  const template = templates.find((t) => t.id === a.config.templateId)?.name ?? 'a template';
  return `Sends “${template}” to ${to.join(', ')}`;
}

export const STATUS_COLOR: Record<RunStatus, 'default' | 'success' | 'error' | 'warning' | 'info'> = {
  pending: 'info',
  running: 'info',
  done: 'success',
  failed: 'error',
  skipped: 'warning',
};

export const STATUS_LABEL: Record<RunStatus, string> = {
  pending: 'Queued',
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
  skipped: 'Skipped',
};

/** Merge fields a template of the module can use. */
export const mergeFields = (m: ModuleDef) => [
  ...m.fields.map((f) => ({ name: f.name, label: f.label })),
  { name: 'record.title', label: 'Record title' },
  { name: 'record.link', label: 'Link to the record' },
  { name: 'owner.name', label: 'Owner name' },
  { name: 'owner.email', label: 'Owner email' },
  { name: 'organization.name', label: 'Organization name' },
];
