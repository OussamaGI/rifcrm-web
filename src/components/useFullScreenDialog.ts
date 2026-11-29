import { useMediaQuery, useTheme } from '@mui/material';

/** Form dialogs take the whole screen on phones, where a floating dialog leaves little room to type. */
export function useFullScreenDialog() {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.down('sm'));
}
