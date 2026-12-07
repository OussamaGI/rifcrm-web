import { Link as RouterLink, Outlet, useLocation } from 'react-router';
import { Box, Breadcrumbs, Card, CardActionArea, CardContent, Link, Stack, Typography } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { Forbidden } from '../../components/Forbidden';
import { PageHeader } from '../../components/PageHeader';
import { SETTINGS_SECTIONS, visibleSettings } from './sections';

/** /settings: one card per administration page the user can open. */
export function SettingsPage() {
  const { can } = useAuth();
  const groups = visibleSettings(can);
  if (groups.length === 0) return <Forbidden />;
  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your organization, its users and how RifCRM works for them." />
      <Stack spacing={4}>
        {groups.map((g) => {
          // aria-labelledby takes a space-separated list of ids, so the id has no spaces.
          const headingId = `settings-${g.title.toLowerCase().replace(/\W+/g, '-')}`;
          return (
          <Box component="section" key={g.title} aria-labelledby={headingId}>
            <Typography id={headingId} variant="overline" component="h2" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              {g.title}
            </Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' } }}>
              {g.sections.map((s) => (
                <Card key={s.path} variant="outlined">
                  <CardActionArea component={RouterLink} to={`/settings/${s.path}`} sx={{ height: '100%' }}>
                    <CardContent>
                      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
                        <Box sx={{ color: 'primary.main', display: 'flex', pt: 0.25 }}>{s.icon}</Box>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 600 }}>{s.label}</Typography>
                          <Typography variant="body2" color="text.secondary">{s.description}</Typography>
                        </Box>
                      </Stack>
                    </CardContent>
                  </CardActionArea>
                </Card>
              ))}
            </Box>
          </Box>
          );
        })}
      </Stack>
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
