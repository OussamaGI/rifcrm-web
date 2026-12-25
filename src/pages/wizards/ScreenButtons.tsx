/** The buttons of one wizard screen (WIZ-12): labels of the standard ones and up to 3 custom buttons. */
import { Box, Button, Card, CardContent, CardHeader, Divider, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import type { CrmFunction, WizardButton, WizardButtonAction, WizardScreen } from '../../api/types';
import { TransitionColor } from '../blueprints/TransitionColor';

export const MAX_BUTTONS = 3;

export const ACTION_LABELS: Record<WizardButtonAction, string> = {
  goto: 'Go to a screen',
  save: 'Save',
  save_new: 'Save and start a new one',
  draft: 'Save as draft',
  function: 'Save and run a function',
};

let seq = 0;
const newButtonId = () => `b${Date.now().toString(36)}${++seq}`;

interface Props {
  screen: WizardScreen;
  screens: WizardScreen[];
  functions: CrmFunction[];
  allowDrafts: boolean;
  readOnly?: boolean;
  onChange: (changes: Partial<WizardScreen>) => void;
}

export function ScreenButtons({ screen, screens, functions, allowDrafts, readOnly, onChange }: Props) {
  const setButton = (id: string, changes: Partial<WizardButton>) => onChange({ buttons: screen.buttons.map((b) => (b.id === id ? { ...b, ...changes } : b)) });
  const add = () =>
    onChange({ buttons: [...screen.buttons, { id: newButtonId(), label: 'Save now', color: null, position: 'after', action: 'save', screenId: null, functionId: null, confirm: null }] });
  const others = screens.filter((s) => s.id !== screen.id);
  const labels = screen.labels ?? {};
  const setLabel = (key: 'back' | 'next' | 'save' | 'cancel', value: string) => onChange({ labels: { ...labels, [key]: value || null } });

  return (
    <Card variant="outlined" component="section" aria-label="Buttons">
      <CardHeader title="Buttons" subheader="Rename the standard buttons of this screen, or add buttons of your own." slotProps={{ title: { variant: 'subtitle1', sx: { fontWeight: 600 } } }} />
      <Divider />
      <CardContent>
        <Stack spacing={2.5}>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr) minmax(0, 1fr)', md: 'repeat(4, minmax(0, 1fr))' } }}>
            {([['back', 'Back'], ['next', 'Next'], ['save', 'Save'], ['cancel', 'Cancel']] as const).map(([key, label]) => (
              <TextField key={key} size="small" label={`${label} button`} placeholder={label} value={labels[key] ?? ''} disabled={readOnly}
                onChange={(e) => setLabel(key, e.target.value)} slotProps={{ htmlInput: { maxLength: 30 }, inputLabel: { shrink: true } }} />
            ))}
          </Box>
          {screen.buttons.map((b, i) => (
            <Box key={b.id} component="fieldset" aria-label={`Custom button ${i + 1}`} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5, m: 0 }}>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <TextField size="small" label="Label" required value={b.label} disabled={readOnly} fullWidth error={!b.label.trim()}
                    onChange={(e) => setButton(b.id, { label: e.target.value })} slotProps={{ htmlInput: { maxLength: 30 } }} />
                  {!readOnly && (
                    <Tooltip title="Remove button">
                      <IconButton aria-label={`Remove button ${b.label || i + 1}`} onClick={() => onChange({ buttons: screen.buttons.filter((x) => x.id !== b.id) })}><DeleteOutline /></IconButton>
                    </Tooltip>
                  )}
                </Stack>
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
                  <TextField select size="small" label="What it does" value={b.action} disabled={readOnly}
                    onChange={(e) => setButton(b.id, { action: e.target.value as WizardButtonAction, screenId: null, functionId: null, confirm: null })}>
                    {(Object.keys(ACTION_LABELS) as WizardButtonAction[]).map((a) => (
                      <MenuItem key={a} value={a} disabled={a === 'draft' && !allowDrafts}>{ACTION_LABELS[a]}{a === 'draft' && !allowDrafts ? ' (drafts are off)' : ''}</MenuItem>
                    ))}
                  </TextField>
                  <TextField select size="small" label="Position" value={b.position} disabled={readOnly} onChange={(e) => setButton(b.id, { position: e.target.value as 'before' | 'after' })}>
                    <MenuItem value="before">Before Back and Next</MenuItem>
                    <MenuItem value="after">After Next and Save</MenuItem>
                  </TextField>
                  {b.action === 'goto' && (
                    <TextField select size="small" label="Screen" required value={others.some((s) => s.id === b.screenId) ? b.screenId : ''} disabled={readOnly} error={!b.screenId}
                      onChange={(e) => setButton(b.id, { screenId: e.target.value })} helperText="The current screen is checked first.">
                      {others.map((s) => <MenuItem key={s.id} value={s.id}>{s.name || 'Untitled screen'}</MenuItem>)}
                      {!others.length && <MenuItem disabled value="">Add another screen first</MenuItem>}
                    </TextField>
                  )}
                  {b.action === 'function' && (
                    <>
                      <TextField select size="small" label="Function" required value={functions.some((f) => f.id === b.functionId) ? b.functionId : ''} disabled={readOnly} error={!b.functionId}
                        onChange={(e) => setButton(b.id, { functionId: e.target.value })} helperText="Runs on the saved record with the Admin role.">
                        {functions.map((f) => <MenuItem key={f.id} value={f.id}>{f.label}{f.publishedVersion ? '' : ' (not published)'}</MenuItem>)}
                        {!functions.length && <MenuItem disabled value="">No automation functions for this module</MenuItem>}
                      </TextField>
                      <TextField size="small" label="Ask first (optional)" placeholder="Send the welcome email now?" value={b.confirm ?? ''} disabled={readOnly}
                        onChange={(e) => setButton(b.id, { confirm: e.target.value || null })} slotProps={{ htmlInput: { maxLength: 200 } }} />
                    </>
                  )}
                </Box>
                <TransitionColor value={b.color} onChange={(color) => setButton(b.id, { color })} disabled={readOnly} />
              </Stack>
            </Box>
          ))}
          {!readOnly && (
            <Box>
              <Button startIcon={<Add />} disabled={screen.buttons.length >= MAX_BUTTONS} onClick={add}>Add button</Button>
              {screen.buttons.length >= MAX_BUTTONS && <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>A screen can have {MAX_BUTTONS} custom buttons</Typography>}
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
