/** What each widget type needs (mirrors SHAPE in rifcrm-api/src/modules/dashboards/widgets.ts). */
import type { ReportDefinition, Widget, WidgetType } from '../../api/types';

export interface TypeMeta {
  label: string;
  description: string;
  dims: [number, number];
  measures: [number, number];
  dimLabels: string[];
  measureLabels: string[];
}

export const TYPE_META: Record<WidgetType, TypeMeta> = {
  bar: { label: 'Bar chart', description: 'Compare values across groups', dims: [1, 2], measures: [1, 1], dimLabels: ['Bars by', 'Split by (optional)'], measureLabels: ['Value'] },
  line: { label: 'Line chart', description: 'A trend over time', dims: [1, 2], measures: [1, 1], dimLabels: ['Along', 'One line per (optional)'], measureLabels: ['Value'] },
  area: { label: 'Area chart', description: 'A trend over time, filled', dims: [1, 2], measures: [1, 1], dimLabels: ['Along', 'One area per (optional)'], measureLabels: ['Value'] },
  pie: { label: 'Pie chart', description: 'Shares of a whole', dims: [1, 1], measures: [1, 1], dimLabels: ['Slices by'], measureLabels: ['Value'] },
  donut: { label: 'Donut chart', description: 'Shares of a whole, with the total', dims: [1, 1], measures: [1, 1], dimLabels: ['Slices by'], measureLabels: ['Value'] },
  funnel: { label: 'Funnel', description: 'How records move through stages', dims: [1, 1], measures: [1, 1], dimLabels: ['Stages'], measureLabels: ['Value'] },
  heatmap: { label: 'Heat map', description: 'Intensity across two groupings', dims: [2, 2], measures: [1, 1], dimLabels: ['Rows', 'Columns'], measureLabels: ['Colour by'] },
  bubble: { label: 'Bubble chart', description: 'Three measures per group', dims: [1, 1], measures: [3, 3], dimLabels: ['One bubble per'], measureLabels: ['Horizontal (x)', 'Vertical (y)', 'Size'] },
  pivot: { label: 'Pivot table', description: 'Rows × columns with totals', dims: [1, 2], measures: [1, 1], dimLabels: ['Rows', 'Columns (optional)'], measureLabels: ['Cells'] },
  summary: { label: 'Summary', description: 'One headline figure', dims: [0, 0], measures: [1, 1], dimLabels: [], measureLabels: ['Figure'] },
  table: { label: 'Table', description: 'The first rows of a report', dims: [0, 0], measures: [0, 0], dimLabels: [], measureLabels: [] },
};

export const WIDTH_LABELS = { third: 'A third', half: 'Half', full: 'Full width' } as const;
export const WIDTH_COLUMNS = { third: 2, half: 3, full: 6 } as const;

/** Problems that keep a widget from being saved, in words. */
export function widgetProblems(w: Omit<Widget, 'id'>): string[] {
  const meta = TYPE_META[w.type];
  const out: string[] = [];
  if (!w.title.trim()) out.push('Give the widget a title.');
  if (!w.reportId && !w.query?.module) out.push('Choose a report or a module.');
  if (w.type === 'table' && !w.reportId) out.push('A table shows the rows of a report: choose one.');
  if (w.dimensions.length < meta.dims[0]) out.push(`Choose ${meta.dims[0] === 1 ? 'what to group by' : 'both groupings'}.`);
  if (w.measures.length < meta.measures[0]) out.push('Choose the measures.');
  if (w.measures.some((m) => m.fn !== 'count' && !m.field)) out.push('Choose the field of each measure.');
  if (w.options.compare && !w.options.compare.field) out.push('Choose the date to compare on.');
  return out;
}

/**
 * A widget built from a report: its grouping (as many columns as the type
 * takes) and its first summary, or the record count.
 */
export function widgetFromReport(report: { id: string; name: string; definition?: ReportDefinition }, type: WidgetType): Omit<Widget, 'id'> {
  const def = report.definition;
  const meta = TYPE_META[type];
  const dims = (def?.groupBy ?? []).slice(0, meta.dims[1]).map(({ source, field, interval }) => ({ source, field, ...(interval ? { interval } : {}) }));
  const summary = def?.summaries[0];
  const first = summary ? { fn: summary.fn, source: summary.source, field: summary.field } : { fn: 'count' as const };
  const measures = meta.measures[1] === 0 ? [] : type === 'bubble' ? [{ fn: 'count' as const }, first, first] : [first];
  return { title: report.name, type, width: type === 'table' ? 'full' : 'half', reportId: report.id, dimensions: dims, measures, options: type === 'table' ? { limit: 10 } : {} };
}
