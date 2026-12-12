import { useState } from 'react';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router';
import { Alert, Breadcrumbs, Chip, LinearProgress, Link, Stack, Typography } from '@mui/material';
import { errorMessage } from '../../api/client';
import { useWidgetRecords } from '../../api/dashboards';
import { PageHeader } from '../../components/PageHeader';
import { ReportResultView } from '../reports/custom/ReportResultView';

/** /dashboards/:id/widgets/:widgetId/records?keys=…: the records behind a chart mark (RPT-14). */
export function WidgetRecordsPage() {
  const { id, widgetId } = useParams();
  const [params] = useSearchParams();
  const [page, setPage] = useState(1);
  const records = useWidgetRecords(id, widgetId, params.get('keys'), page);
  const label = params.get('label');

  if (records.isError) return <Alert severity="error">{errorMessage(records.error)}</Alert>;
  if (!records.data) return <LinearProgress />;
  const r = records.data;
  return (
    <>
      <Breadcrumbs aria-label="Breadcrumb" sx={{ mb: 1.5 }}>
        <Link component={RouterLink} to="/" underline="hover" color="inherit">Dashboard</Link>
        <Link component={RouterLink} to={`/dashboards/${r.dashboard.id}`} underline="hover" color="inherit">{r.dashboard.name}</Link>
        <Typography color="text.primary" aria-current="page">{r.widget.title}</Typography>
      </Breadcrumbs>
      <PageHeader title={r.widget.title} subtitle={label ?? undefined} />
      <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center' }}>
        <Chip size="small" label={`${r.meta.total.toLocaleString()} ${r.meta.total === 1 ? 'record' : 'records'}`} />
        <Typography variant="body2" color="text.secondary">Only the records you can see.</Typography>
      </Stack>
      {records.isFetching && <LinearProgress sx={{ mb: 1 }} />}
      <ReportResultView result={r} name={r.widget.title} onPage={setPage} />
    </>
  );
}
