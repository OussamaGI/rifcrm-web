import { LinearProgress } from '@mui/material';
import { useModules } from '../../api/records';
import { PageHeader } from '../../components/PageHeader';
import { FunctionsTab } from './FunctionsTab';

/** /settings/functions: every function, whatever runs it (UX-23). Also a tab of the Automation page. */
export function FunctionsPage() {
  const modules = useModules();
  return (
    <>
      <PageHeader title="Functions" />
      {modules.isLoading ? <LinearProgress /> : <FunctionsTab modules={modules.data ?? []} />}
    </>
  );
}
