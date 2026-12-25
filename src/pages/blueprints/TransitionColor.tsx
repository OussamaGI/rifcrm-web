/** Colour of a transition: a row of swatches plus a custom colour (BP-2). */
import { useId } from 'react';
import { Box, ButtonBase, Stack, Tooltip, Typography } from '@mui/material';
import Check from '@mui/icons-material/Check';
import { DEFAULT_TRANSITION_COLOR, textOn, TRANSITION_COLORS } from './flow';

interface Props {
  /** #rrggbb, or null for the default blue. */
  value: string | null | undefined;
  onChange: (color: string | null) => void;
  disabled?: boolean;
}

const SIZE = 26;

export function TransitionColor({ value, onChange, disabled }: Props) {
  const labelId = useId();
  const current = (value || DEFAULT_TRANSITION_COLOR).toLowerCase();
  const custom = !TRANSITION_COLORS.some((c) => c.value === current);
  const swatch = (color: string, selected: boolean) => ({
    width: SIZE, height: SIZE, borderRadius: '50%', bgcolor: color, color: textOn(color),
    outline: selected ? '2px solid' : 'none', outlineColor: 'text.primary', outlineOffset: 2,
    '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
  });
  return (
    <Box>
      <Typography variant="body2" id={labelId} sx={{ mb: 1 }}>Colour</Typography>
      <Stack direction="row" useFlexGap role="radiogroup" aria-labelledby={labelId} sx={{ flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
        {TRANSITION_COLORS.map((c) => {
          const selected = c.value === current;
          return (
            <Tooltip key={c.value} title={c.value === DEFAULT_TRANSITION_COLOR ? `${c.name} (default)` : c.name}>
              <ButtonBase
                role="radio"
                aria-checked={selected}
                aria-label={c.name}
                disabled={disabled}
                // The default colour is stored as "no colour", so a later change of default applies to it.
                onClick={() => onChange(c.value === DEFAULT_TRANSITION_COLOR ? null : c.value)}
                sx={swatch(c.value, selected)}
              >
                {selected && <Check sx={{ fontSize: 18 }} />}
              </ButtonBase>
            </Tooltip>
          );
        })}
        <Tooltip title="Custom colour">
          <Box
            component="label"
            sx={{ ...swatch(custom ? current : '#ffffff', custom), position: 'relative', display: 'grid', placeItems: 'center', border: custom ? 0 : 1, borderColor: 'divider', cursor: disabled ? 'default' : 'pointer', fontSize: 16, fontWeight: 700 }}
          >
            {custom ? <Check sx={{ fontSize: 18 }} /> : '+'}
            <Box
              component="input"
              type="color"
              role="radio"
              aria-checked={custom}
              aria-label="Custom colour"
              disabled={disabled}
              value={current}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value.toLowerCase())}
              sx={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'inherit', p: 0, border: 0 }}
            />
          </Box>
        </Tooltip>
      </Stack>
    </Box>
  );
}
