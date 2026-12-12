import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { Alert, Box, Breadcrumbs, Button, Chip, LinearProgress, Link, Stack, Typography } from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import DashboardCustomizeOutlined from '@mui/icons-material/DashboardCustomizeOutlined';
import Edit from '@mui/icons-material/Edit';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import Refresh from '@mui/icons-material/Refresh';
import { errorMessage } from '../../../api/client';
import { downloadReport, useDeleteReport, useDuplicateReport, useRunReport } from '../../../api/customReports';
import { useAuth } from '../../../auth/AuthContext';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useNotify } from '../../../components/Notifier';
import { PageHeader } from '../../../components/PageHeader';
import { formatDateTime } from '../../../crm/fields';
import { ReportResultView } from './ReportResultView';
import { AddToDashboardDialog } from './AddToDashboardDialog';
import { useCustomReport } from '../../../api/customReports';

const SHARING = { private: 'Only me', org: 'Everyone', roles: 'Specific roles' } as const;

/** /reports/:id — runs a saved custom report. */
export function ReportViewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotify();
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const run = useRunReport(id, page);
  const remove = useDeleteReport();
  const duplicate = useDuplicateReport();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [adding, setAdding] = useState(false);
  // The full report (with its definition and the dashboards that use it).
  const full = useCustomReport(id);

  if (run.isError) return <Alert severity="error">{errorMessage(run.error)}</Alert>;
  if (!run.data?.report) return <LinearProgress />;
  const { report } = run.data;

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadReport(report);
    } catch (e) {
      notify(errorMessage(e), 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Breadcrumbs aria-label="Breadcrumb" sx={{ mb: 1.5 }}>
        <Link component={RouterLink} to="/reports" underline="hover" color="inherit">Reports</Link>
        <Typography color="text.primary" aria-current="page">{report.name}</Typography>
      </Breadcrumbs>
      <PageHeader
        title={report.name}
        subtitle={report.description}
        actions={
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {report.canEdit && <Button variant="contained" startIcon={<Edit />} component={RouterLink} to={`/reports/${report.id}/edit`}>Edit</Button>}
            {(can('dashboards:create') || can('dashboards:update')) && full.data && <Button startIcon={<DashboardCustomizeOutlined />} onClick={() => setAdding(true)}>Add to dashboard</Button>}
            {can('reports:export') && <Button variant="outlined" startIcon={<FileDownloadOutlined />} onClick={exportCsv} loading={exporting}>Export CSV</Button>}
            {can('reports:create') && (
              <Button startIcon={<ContentCopy />} loading={duplicate.isPending}
                onClick={() => duplicate.mutate(report.id, { onSuccess: (copy) => { notify('Report duplicated'); navigate(`/reports/${copy.id}/edit`); }, onError: (e) => notify(errorMessage(e), 'error') })}>
                Duplicate
              </Button>
            )}
            {report.canDelete && <Button color="error" startIcon={<DeleteOutline />} onClick={() => setConfirmDelete(true)}>Delete</Button>}
          </Stack>
        }
      />
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
        <Chip size="small" label={`${run.data.meta.total.toLocaleString()} ${run.data.meta.total === 1 ? 'row' : 'rows'}`} />
        <Chip size="small" variant="outlined" label={SHARING[report.visibility]} />
        <Typography variant="body2" color="text.secondary">
          By {report.owner.firstName} {report.owner.lastName} · as of {formatDateTime(run.data.generatedAt)}
        </Typography>
        <Button size="small" startIcon={<Refresh />} onClick={() => run.refetch()} loading={run.isFetching}>Refresh</Button>
      </Stack>
      {!!full.data?.usedBy?.length && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Used on {full.data.usedBy.map((d, i) => <span key={d.id}>{i > 0 && ', '}<Link component={RouterLink} to={`/dashboards/${d.id}`}>{d.name}</Link></span>)}
          {full.data.usedByOthers ? ` and ${full.data.usedByOthers} other ${full.data.usedByOthers === 1 ? 'dashboard' : 'dashboards'}` : ''}. A report used by a dashboard cannot be deleted.
        </Typography>
      )}
      {run.isFetching && <LinearProgress sx={{ mb: 1 }} />}
      <Box>
        <ReportResultView result={run.data} name={report.name} onPage={setPage} />
      </Box>
      {full.data && <AddToDashboardDialog report={full.data} open={adding} onClose={() => setAdding(false)} />}
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this report?"
        message={`“${report.name}” will be deleted for everyone it is shared with.`}
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          remove.mutate(report.id, {
            onSuccess: () => { notify('Report deleted'); navigate('/reports'); },
            onError: (e) => { notify(errorMessage(e), 'error'); setConfirmDelete(false); },
          })
        }
      />
    </>
  );
}
