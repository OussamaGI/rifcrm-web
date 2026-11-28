import { Card, CardActionArea, CardContent, Chip, Stack, Typography, Box } from '@mui/material';
import { Link } from 'react-router';
import PeopleOutline from '@mui/icons-material/PeopleOutlined';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import PersonOutline from '@mui/icons-material/PersonOutlined';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/PageHeader';

const SHORTCUTS = [
  { to: '/users', title: 'Users', text: 'Invite teammates and manage access', icon: <PeopleOutline color="primary" />, permission: 'users:read' },
  { to: '/roles', title: 'Roles & Permissions', text: 'Control what each role can do', icon: <AdminPanelSettingsOutlined color="primary" />, permission: 'roles:read' },
  { to: '/hierarchy', title: 'Reporting Hierarchy', text: 'See who reports to whom', icon: <AccountTreeOutlined color="primary" />, permission: 'hierarchy:read' },
  { to: '/profile', title: 'My Profile', text: 'Update your details and password', icon: <PersonOutline color="primary" /> },
];

export function DashboardPage() {
  const { user, can } = useAuth();
  if (!user) return null;
  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="Sales modules (Leads, Contacts, Accounts, Opportunities…) arrive in the next phase." />
      <Stack direction="row" spacing={1} sx={{ mb: 3 }}>
        {user.roles.map((r) => <Chip key={r.id} label={r.displayName} color="primary" variant="outlined" />)}
      </Stack>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
        {SHORTCUTS.filter((s) => !s.permission || can(s.permission)).map((s) => (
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
