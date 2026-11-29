import { Box, FormControl, FormLabel, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import { MODULE_ICONS } from '../../../crm/ModuleIcon';

const label = (name: string) => name.replace(/_/g, ' ');

/** Grid of module icons; arrow keys move between them (ToggleButtonGroup). */
export function IconPicker({ value, onChange, disabled }: { value: string; onChange: (icon: string) => void; disabled?: boolean }) {
  return (
    <FormControl component="fieldset" disabled={disabled}>
      <FormLabel component="legend" sx={{ mb: 1 }}>Icon</FormLabel>
      <ToggleButtonGroup exclusive value={value} onChange={(_, v: string | null) => v && onChange(v)} size="small" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        {Object.entries(MODULE_ICONS).map(([name, Icon]) => (
          <ToggleButton key={name} value={name} aria-label={label(name)} disabled={disabled} sx={{ border: 1, borderColor: 'divider', borderRadius: '8px !important' }}>
            <Tooltip title={label(name)}>
              <Box component="span" sx={{ display: 'flex' }}><Icon fontSize="small" /></Box>
            </Tooltip>
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </FormControl>
  );
}
