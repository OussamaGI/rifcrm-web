import { useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, List, ListItem, ListItemText, Stack, Typography,
} from '@mui/material';
import FileUploadOutlined from '@mui/icons-material/FileUploadOutlined';
import { errorMessage } from '../api/client';
import { useImportRecords } from '../api/records';
import type { ImportResult, ModuleDef } from '../api/types';
import { useNotify } from '../components/Notifier';
import { useFullScreenDialog } from '../components/useFullScreenDialog';

/**
 * Two-step CSV import: the file is first validated on the server (dry run),
 * then imported once the user has reviewed the preview.
 */
export function ImportDialog({ module, open, onClose }: { module: ModuleDef; open: boolean; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  const notify = useNotify();
  const importer = useImportRecords(module.name);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setFile(null);
    setPreview(null);
    setError(null);
    onClose();
  };

  const choose = async (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setError(null);
    setPreview(null);
    try {
      setPreview(await importer.mutateAsync({ file: f, dryRun: true }));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const runImport = async () => {
    if (!file) return;
    try {
      const result = await importer.mutateAsync({ file, dryRun: false });
      notify(`Imported ${result.created} ${module.displayName.toLowerCase()}${result.failed ? `; ${result.failed} row(s) skipped` : ''}`, result.failed ? 'warning' : 'success');
      close();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const fieldLabel = (name: string) => (name === 'ownerId' ? 'Owner' : (module.fields.find((f) => f.name === name)?.label ?? name));
  const sample = module.fields.filter((f) => !f.readOnly).slice(0, 4).map((f) => f.label).join(', ');

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>Import {module.displayName.toLowerCase()}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          Upload a CSV file whose first row holds column names matching field labels (e.g. {sample}). Add an "Owner Email" column to assign owners;
          related records can be given by name. Nothing is saved until you confirm.
        </DialogContentText>
        <Button component="label" variant="outlined" startIcon={<FileUploadOutlined />} loading={importer.isPending && !preview}>
          {file ? 'Choose another file' : 'Choose CSV file'}
          <input hidden type="file" accept=".csv,text/csv" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
        </Button>
        {file && <Typography variant="body2" sx={{ mt: 1 }} color="text.secondary">{file.name}</Typography>}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

        {preview && (
          <Stack spacing={2} sx={{ mt: 2 }}>
            <Alert severity={preview.failed ? 'warning' : 'success'}>
              {preview.created} of {preview.total} row(s) are ready to import{preview.failed ? `; ${preview.failed} have errors and will be skipped` : ''}.
            </Alert>
            <Box>
              <Typography variant="subtitle2" gutterBottom>Columns</Typography>
              <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {preview.columns.mapped.map((c) => <Chip key={c.column} size="small" color="primary" variant="outlined" label={`${c.column} → ${fieldLabel(c.field)}`} />)}
                {preview.columns.ignored.map((c) => <Chip key={c} size="small" label={`${c} (ignored)`} />)}
              </Stack>
            </Box>
            {preview.errors.length > 0 && (
              <Box>
                <Typography variant="subtitle2">Rows with errors</Typography>
                <List dense sx={{ maxHeight: 220, overflow: 'auto' }}>
                  {preview.errors.map((e) => (
                    <ListItem key={e.row} disableGutters>
                      <ListItemText primary={`Row ${e.row}`} secondary={e.errors.map((x) => (x.path ? `${fieldLabel(x.path)}: ${x.message}` : x.message)).join(' · ')} />
                    </ListItem>
                  ))}
                </List>
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        <Button variant="contained" disabled={!preview || preview.created === 0} loading={importer.isPending && !!preview} onClick={runImport}>
          Import {preview?.created ?? ''} {module.displayName.toLowerCase()}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
