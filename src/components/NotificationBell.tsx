import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Badge, Box, Button, Divider, IconButton, LinearProgress, List, ListItemButton, ListItemIcon, ListItemText, Popover, Stack, Tab, Tabs,
  Tooltip, Typography,
} from '@mui/material';
import NotificationsOutlined from '@mui/icons-material/NotificationsOutlined';
import AlarmOutlined from '@mui/icons-material/AlarmOutlined';
import AssignmentIndOutlined from '@mui/icons-material/AssignmentIndOutlined';
import CodeOffOutlined from '@mui/icons-material/CodeOffOutlined';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import PersonOffOutlined from '@mui/icons-material/PersonOffOutlined';
import { useMarkRead, useNotifications, useUnreadCount } from '../api/notifications';
import type { AppNotification } from '../api/types';
import { formatDateTime } from '../crm/fields';

const ICONS: Record<AppNotification['type'], React.ReactNode> = {
  'record.assigned': <AssignmentIndOutlined color="primary" />,
  'record.reminder': <AlarmOutlined color="warning" />,
  'function.disabled': <CodeOffOutlined color="error" />,
  'wizard.draft_expiring': <EditNoteOutlined color="warning" />,
  'assignment.unavailable': <PersonOffOutlined color="warning" />,
};

/** "5 min ago", falling back to the date after a week. */
export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)} d ago`;
  return formatDateTime(iso);
}

export function NotificationBell() {
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const count = useUnreadCount();
  const list = useNotifications(!!anchor, tab === 'unread');
  const markRead = useMarkRead();
  const unread = count.data ?? 0;

  const open = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate([n.id]);
    setAnchor(null);
    if (n.link) navigate(n.link);
  };

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={(e) => setAnchor(e.currentTarget)}>
          <Badge badgeContent={unread} color="error" max={99}>
            <NotificationsOutlined />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        slotProps={{ paper: { sx: { width: { xs: 'calc(100vw - 32px)', sm: 380 }, maxHeight: 520, display: 'flex', flexDirection: 'column' } } }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2, pt: 1.5 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Notifications</Typography>
          <Button size="small" disabled={!unread || markRead.isPending} onClick={() => markRead.mutate(undefined)}>Mark all read</Button>
        </Stack>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 1, minHeight: 40 }} aria-label="Notification filter">
          <Tab value="unread" label={`Unread${unread ? ` (${unread})` : ''}`} sx={{ minHeight: 40 }} />
          <Tab value="all" label="All" sx={{ minHeight: 40 }} />
        </Tabs>
        <Divider />
        {list.isFetching && <LinearProgress />}
        <Box sx={{ overflowY: 'auto' }}>
          <List dense disablePadding aria-label="Notifications list">
            {list.data?.data.map((n) => (
              <ListItemButton key={n.id} onClick={() => open(n)} sx={{ alignItems: 'flex-start', bgcolor: n.readAt ? undefined : 'action.hover' }}>
                <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>{ICONS[n.type] ?? <NotificationsOutlined />}</ListItemIcon>
                <ListItemText
                  primary={n.title}
                  secondary={[n.body, timeAgo(n.createdAt)].filter(Boolean).join(' · ')}
                  slotProps={{ primary: { sx: { fontWeight: n.readAt ? 400 : 600 } } }}
                />
              </ListItemButton>
            ))}
          </List>
          {list.data?.data.length === 0 && (
            <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>
              {tab === 'unread' ? "You're all caught up." : 'No notifications yet.'}
            </Typography>
          )}
        </Box>
      </Popover>
    </>
  );
}
