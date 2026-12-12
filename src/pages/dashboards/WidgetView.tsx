import type { ReportCell, Widget, WidgetData } from '../../api/types';
import { BarChart, BubbleChart, FunnelChart, HeatmapChart, LineChart, PieChart } from './charts/Charts';
import { ChartTable, PivotTable, RowsTable, SummaryTile } from './charts/Tables';

interface Props {
  widget: Widget;
  data: WidgetData;
  /** Show the figures as a table instead of the chart. */
  asTable?: boolean;
  onSelect?: (keys: ReportCell[]) => void;
}

/** Renders a widget's figures with the chart its type calls for. */
export function WidgetView({ widget, data, asTable, onSelect }: Props) {
  const label = widget.title;
  if (data.type === 'summary') return <SummaryTile data={data} />;
  if (data.type === 'table') return <RowsTable data={data} label={label} />;
  if (data.type === 'pivot') return <PivotTable data={data} label={label} onSelect={onSelect} />;
  if (asTable) return <ChartTable data={data} widget={widget} label={label} />;
  const props = { data, widget, label, onSelect };
  switch (data.type) {
    case 'bar': return <BarChart {...props} />;
    case 'line': return <LineChart {...props} />;
    case 'area': return <LineChart {...props} area />;
    case 'pie': return <PieChart {...props} />;
    case 'donut': return <PieChart {...props} donut />;
    case 'funnel': return <FunnelChart {...props} />;
    case 'heatmap': return <HeatmapChart {...props} />;
    case 'bubble': return <BubbleChart {...props} />;
    default: return null;
  }
}

/** Types whose figures are already a table. */
export const isTabular = (type: Widget['type']) => type === 'summary' || type === 'table' || type === 'pivot';
