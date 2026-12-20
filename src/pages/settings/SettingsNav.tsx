import { Link as RouterLink, NavLink } from 'react-router';
import { Box, Divider, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Toolbar, Typography } from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import { SettingsSearchBox, useSettingsSearch } from './SettingsSearch';

const itemSx = { borderRadius: 2, mx: 1, py: 0.5, '&.active': { bgcolor: 'action.selected', color: 'primary.main', '& svg': { color: 'primary.main' } } };

/** Side navigation of the pages under /settings/…: every page by group, with a search (UX-22). */
export function SettingsNav({ onNavigate }: { onNavigate: () => void }) {
  const search = useSettingsSearch(onNavigate);
  const { groups, searching, opened } = search;

  return (
    <Box component="nav" aria-label="Settings navigation">
      <Toolbar>
        <Typography component={RouterLink} to="/" onClick={opened} aria-label="RifCRM, go to the dashboard" variant="h6" sx={{ fontWeight: 700, color: 'primary.main', textDecoration: 'none' }}>
          RifCRM
        </Typography>
      </Toolbar>
      <Divider />
      <List dense disablePadding sx={{ pt: 1 }}>
        <ListItemButton component={RouterLink} to="/" onClick={opened} sx={itemSx}>
          <ListItemIcon sx={{ minWidth: 36 }}><ArrowBack fontSize="small" /></ListItemIcon>
          <ListItemText primary="Back to CRM" />
        </ListItemButton>
      </List>
      <Box sx={{ px: 2, pt: 1, pb: 0.5 }}>
        <SettingsSearchBox search={search} />
      </Box>
      {groups.map((g) => (
        <List key={g.title} dense disablePadding sx={{ pb: 0.5 }} aria-label={g.title} subheader={<ListSubheader aria-hidden disableSticky sx={{ bgcolor: 'transparent', lineHeight: '32px' }}>{g.title}</ListSubheader>}>
          {g.sections.map((s) => (
            <Box component="li" key={s.path} sx={{ listStyle: 'none' }}>
              <ListItemButton component={NavLink} to={`/settings/${s.path}`} onClick={opened} sx={itemSx}>
                <ListItemIcon sx={{ minWidth: 36, '& svg': { fontSize: 20 } }}>{s.icon}</ListItemIcon>
                <ListItemText primary={s.label} />
              </ListItemButton>
              {/* While searching: the features of the page that match, each opening where it lives. */}
              {searching && s.features.map((f) => (
                <ListItemButton key={f.label} component={RouterLink} to={`/settings/${s.path}${f.suffix ?? ''}`} onClick={opened} sx={{ borderRadius: 2, mx: 1, py: 0.25, pl: 6.5 }}>
                  <ListItemText primary={f.label} slotProps={{ primary: { variant: 'body2', color: 'text.secondary' } }} />
                </ListItemButton>
              ))}
            </Box>
          ))}
        </List>
      ))}
    </Box>
  );
}
