import { Box, Card, CardActionArea, CardContent, CardHeader, Chip, Divider, LinearProgress, List, ListItem, ListItemAvatar, ListItemButton, ListItemText, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { Link } from 'react-router';
import PeopleOutline from '@mui/icons-material/PeopleOutlined';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import PersonOutline from '@mui/icons-material/PersonOutlined';
import { useModules, useRecords } from '../api/records';
import { useActivityFeed, useTeamReport } from '../api/reports';
import type { FeedItem } from '../api/types';
import { timeAgo } from '../components/NotificationBell';
import { UserAvatar } from '../components/UserAvatar';
import { formatMoney, formatMoneyMap } from '../utils/money';
import { presetRange } from './reports/ranges';
import type { ModuleDef } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/PageHeader';
import { FieldValue } from '../crm/FieldValue';
import { formatDate } from '../crm/fields';
import { ModuleIcon } from '../crm/ModuleIcon';
import { DashboardSwitcher, HOME } from './dashboards/DashboardSwitcher';

const SHORTCUTS = [
  { to: '/settings/users', title: 'Users', text: 'Invite teammates and manage access', icon: <PeopleOutline color="primary" />, permission: 'users:read' },
  { to: '/settings/roles', title: 'Roles & Permissions', text: 'Control what each role can do', icon: <AdminPanelSettingsOutlined color="primary" />, permission: 'roles:read' },
  { to: '/settings/hierarchy', title: 'Reporting Hierarchy', text: 'See who reports to whom', icon: <AccountTreeOutlined color="primary" />, permission: 'hierarchy:read' },
  { to: '/profile', title: 'My Profile', text: 'Update your details and password', icon: <PersonOutline color="primary" /> },
];

const OPEN_STAGES = ['Prospecting', 'Qualification', 'Proposal', 'Negotiation'];
const OPEN_TASKS = 'Not Started,In Progress';

/** Number of records the user can see in a module. */
function ModuleCount({ module }: { module: ModuleDef }) {
  const count = useRecords(module.name, { limit: 1 });
  return (
    <Card variant="outlined">
      <CardActionArea component={Link} to={`/${module.name}`} sx={{ height: '100%' }}>
        <CardContent>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography color="text.secondary">{module.displayName}</Typography>
            <ModuleIcon name={module.icon} color="primary" />
          </Stack>
          <Typography variant="h4" sx={{ fontWeight: 600, mt: 1 }}>
            {count.isLoading ? <Skeleton width={48} /> : (count.data?.meta.total ?? '—')}
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

function MyTasks({ module }: { module: ModuleDef }) {
  const tasks = useRecords('tasks', { scope: 'mine', status: OPEN_TASKS, sort: 'dueDate', limit: 6 });
  const priority = module.fields.find((f) => f.name === 'priority');
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Card variant="outlined">
      <CardHeader title="My open tasks" subheader={tasks.data ? `${tasks.data.meta.total} open` : undefined} slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
      <Divider />
      {tasks.isLoading && <LinearProgress />}
      <List dense disablePadding>
        {tasks.data?.data.map((t) => {
          const due = typeof t.data.dueDate === 'string' ? t.data.dueDate : null;
          return (
            <ListItemButton key={t.id} component={Link} to={`/tasks/${t.id}`}>
              <ListItemText
                primary={t.title}
                secondary={[due && `Due ${formatDate(`${due}T00:00:00`)}`, t.refs.relatedTo?.title].filter(Boolean).join(' · ') || undefined}
                slotProps={{ secondary: { color: due && due < today ? 'error' : undefined } }}
              />
              {priority && <FieldValue field={priority} record={t} dense />}
            </ListItemButton>
          );
        })}
        {tasks.data?.data.length === 0 && <Typography sx={{ p: 2 }} color="text.secondary">Nothing due. Nice work.</Typography>}
      </List>
    </Card>
  );
}

function Pipeline() {
  const opps = useRecords('opportunities', { stage: OPEN_STAGES.join(','), limit: 100, sort: 'closeDate' });
  const byStage = OPEN_STAGES.map((stage) => {
    const items = (opps.data?.data ?? []).filter((o) => o.data.stage === stage);
    const totals = new Map<string, number>();
    for (const o of items) {
      const currency = (o.data.currency as string) ?? 'USD';
      totals.set(currency, (totals.get(currency) ?? 0) + Number(o.data.amount ?? 0));
    }
    return { stage, count: items.length, totals: [...totals.entries()] };
  });
  const max = Math.max(1, ...byStage.map((s) => s.count));
  const money = formatMoney;
  return (
    <Card variant="outlined">
      <CardHeader
        title="Open pipeline"
        subheader={opps.data ? `${opps.data.meta.total} open opportunit${opps.data.meta.total === 1 ? 'y' : 'ies'}` : undefined}
        action={<Chip component={Link} to={`/opportunities?stage=${encodeURIComponent(OPEN_STAGES.join(','))}`} clickable size="small" label="View" />}
        slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }}
      />
      <Divider />
      {opps.isLoading && <LinearProgress />}
      <CardContent>
        <Stack spacing={1.5}>
          {byStage.map((s) => (
            <Box key={s.stage}>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2">{s.stage} <Typography component="span" variant="body2" color="text.secondary">({s.count})</Typography></Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.totals.map(([c, n]) => money(c, n)).join(' · ') || '—'}</Typography>
              </Stack>
              <LinearProgress variant="determinate" value={(s.count / max) * 100} sx={{ mt: 0.5, height: 6, borderRadius: 3 }} aria-label={`${s.stage}: ${s.count}`} />
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** This month's figures for the user's reports (managers only: hidden when nobody reports to the user). */
function TeamSnapshot() {
  const report = useTeamReport({ ...presetRange('this_month'), scope: 'team' });
  const members = report.data?.members ?? [];
  if (report.isSuccess && members.length < 2) return null;
  return (
    <Card variant="outlined">
      <CardHeader
        title="My team this month"
        subheader={report.data ? `${members.length - 1} report${members.length === 2 ? '' : 's'}` : undefined}
        action={<Chip component={Link} to="/reports" clickable size="small" label="Reports" />}
        slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }}
      />
      <Divider />
      {report.isLoading && <LinearProgress />}
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small" aria-label="Team this month">
          <TableHead>
            <TableRow>
              <TableCell>User</TableCell>
              <TableCell align="right">Won</TableCell>
              <TableCell align="right">Pipeline</TableCell>
              <TableCell align="right">Overdue</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {members.slice(0, 8).map((m) => (
              <TableRow key={m.user.id}>
                <TableCell sx={{ pl: 2 + Math.min(m.depth, 4) * 2 }}>{m.user.firstName} {m.user.lastName}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatMoneyMap(m.opportunities?.wonAmount)}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatMoneyMap(m.opportunities?.openAmount)}</TableCell>
                <TableCell align="right" sx={{ color: m.tasks?.overdue ? 'error.main' : undefined }}>{m.tasks?.overdue ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
    </Card>
  );
}

const VERBS: Record<FeedItem['action'], string> = {
  'record.created': 'created',
  'record.updated': 'updated',
  'record.deleted': 'deleted',
  'lead.converted': 'converted',
};

function RecentActivity() {
  const feed = useActivityFeed('team', 8);
  return (
    <Card variant="outlined">
      <CardHeader title="Recent activity" subheader="Changes by you and your team" slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
      <Divider />
      {feed.isLoading && <LinearProgress />}
      <List dense disablePadding>
        {feed.data?.map((e) => {
          const who = e.actor ? `${e.actor.firstName} ${e.actor.lastName}` : 'Someone';
          const noun = e.action === 'lead.converted' ? 'lead' : e.module.singularName.toLowerCase();
          const what = e.record.title ? `${VERBS[e.action]} ${noun} ${e.record.title}` : `${VERBS[e.action]} a ${noun}`;
          const secondary = [e.changedFields.length ? e.changedFields.join(', ') : null, timeAgo(e.createdAt)].filter(Boolean).join(' · ');
          const content = (
            <>
              <ListItemAvatar sx={{ minWidth: 44 }}>{e.actor ? <UserAvatar user={e.actor} size={30} /> : <ModuleIcon name={e.module.icon} />}</ListItemAvatar>
              <ListItemText primary={`${who} ${what}`} secondary={secondary} />
            </>
          );
          return e.record.exists ? (
            <ListItemButton key={e.id} component={Link} to={`/${e.module.name}/${e.record.id}`}>{content}</ListItemButton>
          ) : (
            <ListItem key={e.id}>{content}</ListItem>
          );
        })}
        {feed.data?.length === 0 && <Typography sx={{ p: 2 }} color="text.secondary">No recent changes.</Typography>}
      </List>
    </Card>
  );
}

export function DashboardPage() {
  const { user, can } = useAuth();
  const modules = useModules();
  if (!user) return null;
  const tasksModule = modules.data?.find((m) => m.name === 'tasks');
  const hasOpportunities = modules.data?.some((m) => m.name === 'opportunities');
  const shortcuts = SHORTCUTS.filter((s) => !s.permission || can(s.permission));
  return (
    <>
      <DashboardSwitcher current={HOME} />
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="Here is what is happening across your records." />
      <Stack direction="row" useFlexGap spacing={1} sx={{ mb: 3, flexWrap: 'wrap' }}>
        {user.roles.map((r) => <Chip key={r.id} label={r.displayName} color="primary" variant="outlined" />)}
      </Stack>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' }, mb: 3 }}>
        {modules.data?.map((m) => <ModuleCount key={m.name} module={m} />)}
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, mb: 3, alignItems: 'start' }}>
        {tasksModule && <MyTasks module={tasksModule} />}
        {hasOpportunities && <Pipeline />}
        {can('reports:read') && <TeamSnapshot />}
        {can('reports:read') && <RecentActivity />}
      </Box>

      <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>Shortcuts</Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
        {shortcuts.map((s) => (
          <Card key={s.to} variant="outlined">
            <CardActionArea component={Link} to={s.to} sx={{ height: '100%' }}>
              <CardContent>
                {s.icon}
                <Typography variant="h6" sx={{ mt: 1 }}>{s.title}</Typography>
                <Typography variant="body2" color="text.secondary">{s.text}</Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Box>
    </>
  );
}
