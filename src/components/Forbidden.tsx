import { Box, Button, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Link } from 'react-router';

export function Forbidden() {
  return (
    <Box sx={{ textAlign: 'center', py: 10 }}>
      <LockOutlinedIcon sx={{ fontSize: 48, color: 'text.secondary' }} />
      <Typography variant="h5" sx={{ mt: 2 }}>
        You don't have access to this page
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
        Ask an administrator if you need access.
      </Typography>
      <Button component={Link} to="/" variant="outlined">
        Back to dashboard
      </Button>
    </Box>
  );
}
