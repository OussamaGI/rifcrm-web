import { Link as RouterLink, Navigate, useLocation, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, CardActionArea, CardContent, Chip, InputAdornment, LinearProgress, Link, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Groups from '@mui/icons-material/GroupsOutlined';
import Search from '@mui/icons-material/Search';
import { errorMessage } from '../../api/client';
import { useCustomReports } from '../../api/customReports';
import { useModules } from '../../api/records';
import { useAuth } from '../../auth/AuthContext';
import { PageHeader } from '../../components/PageHeader';
import { formatDate } from '../../crm/fields';

const SHARING = { private: 'Only me', org: 'Everyone', roles: 'Specific roles' } as const;
/** Query params of the team report, which used to live at /reports. */
const TEAM_PARAMS = ['range', 'from', 'to', 'scope', 'interval', 'view'];

/** /reports: the built-in team report and the custom reports the user can open. */
export function ReportsHomePage() {
  const { can } = useAuth();
  const { search: query } = useLocation();
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const reports = useCustomReports(search);
  const modules = useModules();
  const nameOf = (m: string) => modules.data?.find((x) => x.name === m)?.displayName ?? m;

  if (TEAM_PARAMS.some((p) => params.has(p))) return <Navigate to={`/reports/team${query}`} replace />;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Built-in reports and the custom reports shared with you."
        actions={can('reports:create') ? <Button variant="contained" startIcon={<Add />} component={RouterLink} to="/reports/new">New report</Button> : undefined}
      />

      <Typography variant="overline" component="h2" color="text.secondary">Built-in</Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, mb: 4, mt: 1 }}>
        <Card variant="outlined">
          <CardActionArea component={RouterLink} to="/reports/team" sx={{ height: '100%' }}>
            <CardContent>
              <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
                <Groups color="primary" />
                <Box>
                  <Typography sx={{ fontWeight: 600 }}>Team performance</Typography>
                  <Typography variant="body2" color="text.secondary">Leads, pipeline, tasks and activities per person, with trends over time.</Typography>
                </Box>
              </Stack>
            </CardContent>
          </CardActionArea>
        </Card>
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
        <Typography variant="overline" component="h2" color="text.secondary">Custom reports</Typography>
        <TextField
          size="small"
          placeholder="Search reports"
          value={search}
          onChange={(e) => setParams(e.target.value ? { search: e.target.value } : {}, { replace: true })}
          slotProps={{ htmlInput: { 'aria-label': 'Search reports' }, input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }}
        />
      </Stack>
      {reports.isLoading && <LinearProgress />}
      {reports.isError && <Alert severity="error">{errorMessage(reports.error)}</Alert>}
      {reports.data && (
        <TableContainer component={Card} variant="outlined">
          <Table aria-label="Custom reports">
            <TableHead>
              <TableRow>
                <TableCell>Report</TableCell>
                <TableCell>Modules</TableCell>
                <TableCell>Owner</TableCell>
                <TableCell>Shared with</TableCell>
                <TableCell>Modified</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {reports.data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>
                    <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                      {search ? 'No report matches your search.' : can('reports:create') ? 'No custom reports yet. Create one with New report.' : 'No custom reports are shared with you yet.'}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {reports.data.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ maxWidth: 360 }}>
                    <Link component={RouterLink} to={`/reports/${r.id}`} sx={{ fontWeight: 600 }}>{r.name}</Link>
                    <Typography variant="body2" color="text.secondary" noWrap title={r.description}>{r.description}</Typography>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      {r.modules.map((m, i) => <Chip key={`${m}-${i}`} size="small" variant={i === 0 ? 'filled' : 'outlined'} label={nameOf(m)} />)}
                    </Stack>
                  </TableCell>
                  <TableCell>{r.isOwner ? 'Me' : `${r.owner.firstName} ${r.owner.lastName}`}</TableCell>
                  <TableCell>{SHARING[r.visibility]}</TableCell>
                  <TableCell>{formatDate(r.updatedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </>
  );
}
