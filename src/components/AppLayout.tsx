import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import {
  AppBar, Box, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem,
  Toolbar, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import PeopleOutline from '@mui/icons-material/PeopleOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import WidgetsOutlined from '@mui/icons-material/WidgetsOutlined';
import AutoModeOutlined from '@mui/icons-material/AutoModeOutlined';
import InsightsOutlined from '@mui/icons-material/InsightsOutlined';
import { useModules } from '../api/records';
import { useAuth } from '../auth/AuthContext';
import { ModuleIcon } from '../crm/ModuleIcon';
import { NotificationBell } from './NotificationBell';
import { UserAvatar } from './UserAvatar';
import { fullName } from '../utils/validation';

const DRAWER_WIDTH = 240;

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  permission?: string;
}

const MAIN: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: <DashboardOutlined /> },
  { to: '/reports', label: 'Reports', icon: <InsightsOutlined />, permission: 'reports:read' },
];
const ADMIN: NavItem[] = [
  { to: '/users', label: 'Users', icon: <PeopleOutline />, permission: 'users:read' },
  { to: '/roles', label: 'Roles & Permissions', icon: <AdminPanelSettingsOutlined />, permission: 'roles:read' },
  { to: '/settings/modules', label: 'Modules & Fields', icon: <WidgetsOutlined />, permission: 'modules:read' },
  { to: '/settings/automation', label: 'Automation', icon: <AutoModeOutlined />, permission: 'automation:read' },
  { to: '/hierarchy', label: 'Reporting Hierarchy', icon: <AccountTreeOutlined />, permission: 'hierarchy:read' },
  { to: '/organization', label: 'Organization', icon: <BusinessOutlined />, permission: 'organization:update' },
  { to: '/audit-log', label: 'Audit Log', icon: <HistoryOutlined />, permission: 'audit_logs:read' },
];

export function AppLayout() {
  const { user, logout, can } = useAuth();
  const navigate = useNavigate();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const modules = useModules();
  // The API only returns modules the user can read.
  const moduleItems: NavItem[] = (modules.data ?? []).map((m) => ({ to: `/${m.name}`, label: m.displayName, icon: <ModuleIcon name={m.icon} /> }));

  const renderItems = (items: NavItem[]) =>
    items
      .filter((i) => !i.permission || can(i.permission))
      .map((item) => (
        <ListItemButton
          key={item.to}
          component={NavLink}
          to={item.to}
          end={item.to === '/'}
          onClick={() => setMobileOpen(false)}
          sx={{ borderRadius: 2, mx: 1, '&.active': { bgcolor: 'action.selected', color: 'primary.main', '& svg': { color: 'primary.main' } } }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
          <ListItemText primary={item.label} />
        </ListItemButton>
      ));

  const adminItems = renderItems(ADMIN);
  const drawer = (
    <Box component="nav" aria-label="Main navigation">
      <Toolbar>
        <Typography variant="h6" sx={{ fontWeight: 700, color: 'primary.main' }}>
          RifCRM
        </Typography>
      </Toolbar>
      <Divider />
      <List>{renderItems(MAIN)}</List>
      {moduleItems.length > 0 && (
        <List subheader={<ListSubheader sx={{ bgcolor: 'transparent' }}>Sales</ListSubheader>}>{renderItems(moduleItems)}</List>
      )}
      {adminItems.length > 0 && (
        <List subheader={<ListSubheader sx={{ bgcolor: 'transparent' }}>Administration</ListSubheader>}>{adminItems}</List>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider', width: { md: `calc(100% - ${DRAWER_WIDTH}px)` }, ml: { md: `${DRAWER_WIDTH}px` } }}>
        <Toolbar>
          {!isDesktop && (
            <IconButton edge="start" aria-label="Open navigation" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
          )}
          <Box sx={{ flexGrow: 1 }} />
          <NotificationBell />
          <Tooltip title="Account">
            <IconButton aria-label="Account menu" onClick={(e) => setMenuAnchor(e.currentTarget)}>
              {user && <UserAvatar user={user} size={34} />}
            </IconButton>
          </Tooltip>
          <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)} anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }} transformOrigin={{ horizontal: 'right', vertical: 'top' }}>
            {user && (
              <Box sx={{ px: 2, py: 1 }}>
                <Typography sx={{ fontWeight: 600 }}>{fullName(user)}</Typography>
                <Typography variant="body2" color="text.secondary">{user.email}</Typography>
              </Box>
            )}
            <Divider />
            <MenuItem onClick={() => { setMenuAnchor(null); navigate('/profile'); }}>My profile</MenuItem>
            <MenuItem onClick={async () => { setMenuAnchor(null); await logout(); navigate('/login'); }}>Sign out</MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={isDesktop ? 'permanent' : 'temporary'}
          open={isDesktop || mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' } }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, sm: 3 }, width: { md: `calc(100% - ${DRAWER_WIDTH}px)` }, bgcolor: 'background.default' }}>
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
}
