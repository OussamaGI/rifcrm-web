import { Box, Button, Typography } from '@mui/material';
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <Box sx={{ textAlign: 'center', py: 10 }}>
      <Typography variant="h4">Page not found</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>The page you're looking for doesn't exist.</Typography>
      <Button component={Link} to="/" variant="outlined">Back to dashboard</Button>
    </Box>
  );
}
