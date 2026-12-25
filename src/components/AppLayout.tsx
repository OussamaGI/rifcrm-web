import { useState } from 'react';
import { Link as RouterLink, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  AppBar, Box, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem,
  Toolbar, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import InsightsOutlined from '@mui/icons-material/InsightsOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import { useModules } from '../api/records';
import { useAuth } from '../auth/AuthContext';
import { ModuleIcon } from '../crm/ModuleIcon';
import { NotificationBell } from './NotificationBell';
import { UserAvatar } from './UserAvatar';
import { fullName } from '../utils/validation';
import { SettingsNav } from '../pages/settings/SettingsNav';
import { visibleSettings } from '../pages/settings/sections';

/** Pages shown full width, with the navigation behind the menu button (the blueprint designer). */
const FULL_PAGE = [/^\/settings\/blueprints\/[^/]+$/, /^\/settings\/wizards\/[^/]+$/];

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

export function AppLayout() {
  const { user, logout, can } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hasSettings = visibleSettings(can).length > 0;
  const inSettings = pathname === '/settings' || pathname.startsWith('/settings/');
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  // The navigation is pinned on wide screens, except on full-page views.
  const fullPage = FULL_PAGE.some((re) => re.test(pathname));
  const pinned = isDesktop && !fullPage;
  const shift = fullPage ? {} : { md: `calc(100% - ${DRAWER_WIDTH}px)` };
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
          className={item.to === '/' && pathname.startsWith('/dashboards/') ? 'active' : undefined}
          onClick={() => setMobileOpen(false)}
          sx={{ borderRadius: 2, mx: 1, '&.active': { bgcolor: 'action.selected', color: 'primary.main', '& svg': { color: 'primary.main' } } }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
          <ListItemText primary={item.label} />
        </ListItemButton>
      ));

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
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider', width: shift, ml: fullPage ? 0 : { md: `${DRAWER_WIDTH}px` } }}>
        <Toolbar>
          {!pinned && (
            <IconButton edge="start" aria-label="Open navigation" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
          )}
          <Box sx={{ flexGrow: 1 }} />
          <NotificationBell />
          {hasSettings && (
            <Tooltip title="Settings">
              <IconButton
                component={RouterLink}
                to="/settings"
                aria-label="Settings"
                aria-current={inSettings ? 'page' : undefined}
                color={inSettings ? 'primary' : 'default'}
              >
                <SettingsOutlined />
              </IconButton>
            </Tooltip>
          )}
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

      <Box sx={{ width: fullPage ? 0 : { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={pinned ? 'permanent' : 'temporary'}
          open={pinned || mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' } }}
        >
          {/* Settings has its own navigation, with a search (UX-22). */}
          {inSettings && hasSettings ? <SettingsNav onNavigate={() => setMobileOpen(false)} /> : drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, sm: 3 }, width: shift, bgcolor: 'background.default' }}>
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
}
