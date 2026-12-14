import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import { useFullScreenDialog } from '../../../components/useFullScreenDialog';

/** A value shown in monospace with a copy button. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be unavailable (insecure context); the value stays selectable.
    }
  };
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
        <Typography sx={{ fontFamily: 'monospace', fontSize: 14, wordBreak: 'break-all', userSelect: 'all', minWidth: 0 }}>{value}</Typography>
        <Tooltip title={copied ? 'Copied' : 'Copy'}>
          <IconButton size="small" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
            <ContentCopy fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  );
}

interface Props {
  open: boolean;
  title: string;
  clientId: string;
  secret: string;
  onClose: () => void;
  /** Labels and advice for other kinds of secret (webhooks). */
  idLabel?: string;
  secretLabel?: string;
  note?: string;
}

/** Shows a new client secret once. It cannot be displayed again. */
export function SecretDialog({ open, title, clientId, secret, onClose, idLabel = 'Client ID', secretLabel = 'Client secret', note }: Props) {
  const fullScreen = useFullScreenDialog();
  return (
    <Dialog open={open} fullScreen={fullScreen} maxWidth="sm" fullWidth aria-labelledby="secret-dialog-title">
      <DialogTitle id="secret-dialog-title">{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Alert severity="warning">Copy the {secretLabel.toLowerCase()} now and keep it somewhere safe. You won't be able to see it again.</Alert>
          <CopyField label={idLabel} value={clientId} />
          <CopyField label={secretLabel} value={secret} />
          <Typography variant="body2" color="text.secondary">
            {note ?? 'Keep the secret on the server that calls RifCRM. Never put it in a web page or a mobile app.'}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={onClose}>I've copied the secret</Button>
      </DialogActions>
    </Dialog>
  );
}
