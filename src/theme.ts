import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  cssVariables: true,
  palette: {
    primary: { main: '#1f5eff' },
    background: { default: '#f6f7fb' },
  },
  shape: { borderRadius: 10 },
  typography: { fontFamily: '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', button: { textTransform: 'none', fontWeight: 600 } },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiTextField: { defaultProps: { variant: 'outlined' } },
    MuiCard: { styleOverrides: { root: { borderRadius: 12 } } },
    // Positioned, so visually hidden (absolute) labels inside a scrolling table cannot widen the page.
    MuiTableContainer: { styleOverrides: { root: { position: 'relative' } } },
    // Phones: dialogs use more of the screen (default margins are 32px).
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme }) => ({
          [theme.breakpoints.down('sm')]: {
            '&:not(.MuiDialog-paperFullScreen)': { margin: theme.spacing(2) },
            '&.MuiDialog-paperFullWidth:not(.MuiDialog-paperFullScreen)': { width: `calc(100% - ${theme.spacing(4)})` },
          },
        }),
      },
    },
  },
});
