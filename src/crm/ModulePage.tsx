import { Alert, Box, CircularProgress } from '@mui/material';
import { useParams } from 'react-router';
import { errorMessage } from '../api/client';
import { useModules } from '../api/records';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RecordDetailPage } from './RecordDetailPage';
import { RecordListPage } from './RecordListPage';

/**
 * Resolves /:module and /:module/:id against the module definitions the user
 * can read. Unknown or unreadable modules render "not found".
 */
export function ModulePage() {
  const { module: name, id } = useParams();
  const modules = useModules();
  if (modules.isLoading) return <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress /></Box>;
  if (modules.isError) return <Alert severity="error">{errorMessage(modules.error)}</Alert>;
  const module = modules.data?.find((m) => m.name === name);
  if (!module) return <NotFoundPage />;
  // Keyed by module so state (filters, selection) resets when switching modules.
  return id ? <RecordDetailPage key={`${module.name}/${id}`} module={module} /> : <RecordListPage key={module.name} module={module} />;
}
