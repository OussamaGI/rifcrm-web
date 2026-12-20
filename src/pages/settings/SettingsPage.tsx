import { Link as RouterLink, Outlet, useLocation } from 'react-router';
import { Box, Breadcrumbs, Card, Link, List, ListItem, ListItemButton, ListItemIcon, ListItemText, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { Forbidden } from '../../components/Forbidden';
import { SettingsSearchBox, useSettingsSearch } from './SettingsSearch';
import { SETTINGS_SECTIONS, searchSettings, visibleSettings } from './sections';

/** /settings: one card per group, listing the administration pages the user can open (UX-21). */
export function SettingsPage() {
  const { can } = useAuth();
  // On desktop the search is in the side navigation; on phones that is behind the menu button, so the page has its own (UX-22).
  const isDesktop = useMediaQuery(useTheme().breakpoints.up('md'));
  const search = useSettingsSearch();
  const all = visibleSettings(can);
  if (all.length === 0) return <Forbidden />;
  const searching = !isDesktop && search.searching;
  const groups = isDesktop ? searchSettings(all, '') : search.groups;
  return (
    <>
      {/* The design has no visible title; screen readers still need one. */}
      <h1 className="sr-only">Settings</h1>
      {!isDesktop && <Box sx={{ maxWidth: { sm: 420 }, mb: 2 }}><SettingsSearchBox search={search} /></Box>}
      <Box
        sx={{
          display: 'grid',
          rowGap: { xs: 2, md: 4 },
          // Up to the design's 76px between cards, less on narrower screens so the labels fit.
          columnGap: { xs: 2, md: 3, lg: 'clamp(24px, calc(21.7vw - 236px), 76px)' },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
          maxWidth: 1440,
          mx: 'auto',
          px: { md: 1.5 },
          pt: { md: 5 },
        }}
      >
        {groups.map((g) => {
          // aria-labelledby takes a space-separated list of ids, so the id has no spaces.
          const headingId = `settings-${g.title.toLowerCase().replace(/\W+/g, '-')}`;
          return (
            <Card
              key={g.title}
              component="section"
              aria-labelledby={headingId}
              elevation={0}
              sx={{ borderRadius: 0, boxShadow: '0 4px 4px rgba(0, 0, 0, 0.25)', minHeight: { md: 182 } }}
            >
              <Typography id={headingId} component="h2" variant="subtitle1" sx={{ fontWeight: 600, px: 2, pt: 2, pb: 0.5 }}>
                {g.title}
              </Typography>
              <List dense disablePadding sx={{ pb: 1 }}>
                {g.sections.map((s) => (
                  <ListItem key={s.path} disablePadding sx={{ display: 'block' }}>
                    <Tooltip title={s.description} describeChild placement="bottom-start">
                      <ListItemButton component={RouterLink} to={`/settings/${s.path}`} sx={{ py: { xs: 1, md: 0.5 } }}>
                        <ListItemIcon sx={{ minWidth: 32, color: 'primary.main', '& svg': { fontSize: 20 } }}>{s.icon}</ListItemIcon>
                        <ListItemText primary={s.label} />
                      </ListItemButton>
                    </Tooltip>
                    {searching && s.features.map((f) => (
                      <ListItemButton key={f.label} component={RouterLink} to={`/settings/${s.path}${f.suffix ?? ''}`} sx={{ py: { xs: 0.75, md: 0.25 }, pl: 6 }}>
                        <ListItemText primary={f.label} slotProps={{ primary: { variant: 'body2', color: 'text.secondary' } }} />
                      </ListItemButton>
                    ))}
                  </ListItem>
                ))}
              </List>
            </Card>
          );
        })}
      </Box>
    </>
  );
}

/** Wraps the pages under /settings/<section> with a breadcrumb back to Settings. */
export function SettingsSectionLayout() {
  const { pathname } = useLocation();
  const [, , segment, ...rest] = pathname.split('/');
  const section = SETTINGS_SECTIONS.find((s) => s.path === segment);
  return (
    <>
      <Breadcrumbs aria-label="Breadcrumb" sx={{ mb: 1.5 }}>
        <Link component={RouterLink} to="/settings" underline="hover" color="inherit">Settings</Link>
        {section && (rest.length > 0
          ? <Link component={RouterLink} to={`/settings/${section.path}`} underline="hover" color="inherit">{section.label}</Link>
          : <Typography color="text.primary" aria-current="page">{section.label}</Typography>)}
      </Breadcrumbs>
      <Outlet />
    </>
  );
}
