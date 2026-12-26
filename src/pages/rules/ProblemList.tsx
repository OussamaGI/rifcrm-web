import { Alert, Box, Typography } from '@mui/material';

/** The reasons a rule wasn't saved, as a list. */
export function ProblemList({ problems, title }: { problems: string[]; title: string }) {
  if (!problems.length) return null;
  return (
    <Alert severity="error">
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{title}</Typography>
      <Box component="ul" sx={{ m: 0, pl: 2 }}>{problems.map((p, i) => <li key={i}>{p}</li>)}</Box>
    </Alert>
  );
}
