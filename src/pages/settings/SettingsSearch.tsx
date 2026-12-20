import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, IconButton, InputAdornment, TextField, Typography } from '@mui/material';
import Close from '@mui/icons-material/Close';
import Search from '@mui/icons-material/Search';
import { useAuth } from '../../auth/AuthContext';
import { searchSettings, visibleSettings } from './sections';

/** The settings search (UX-22), shared by the Settings page and the Settings side navigation. */
export function useSettingsSearch(onOpen?: () => void) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const groups = searchSettings(visibleSettings(can), query);
  const pages = groups.flatMap((g) => g.sections);

  /** Call when a page is opened from the list. */
  const opened = () => {
    setQuery('');
    onOpen?.();
  };
  const openFirst = () => {
    const first = pages[0];
    if (!searching || !first) return;
    // Unless the page's own name matches, a matching feature is what was looked for.
    navigate(`/settings/${first.path}${first.byName ? '' : (first.features[0]?.suffix ?? '')}`);
    opened();
  };
  return { query, setQuery, searching, groups, count: pages.length, opened, openFirst };
}

export function SettingsSearchBox({ search }: { search: ReturnType<typeof useSettingsSearch> }) {
  const { query, setQuery, searching, count, openFirst } = search;
  return (
    <Box role="search">
      <TextField
        size="small"
        fullWidth
        placeholder="Search settings"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') openFirst();
          // Escape clears the search first; only an empty search lets it close the drawer on phones.
          if (e.key === 'Escape' && query) {
            e.stopPropagation();
            setQuery('');
          }
        }}
        sx={{ '& .MuiOutlinedInput-root': { bgcolor: 'background.paper' } }}
        slotProps={{
          htmlInput: { 'aria-label': 'Search settings' },
          input: {
            startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>,
            endAdornment: query && (
              <InputAdornment position="end">
                <IconButton size="small" edge="end" aria-label="Clear search" onClick={() => setQuery('')}><Close fontSize="small" /></IconButton>
              </InputAdornment>
            ),
          },
        }}
      />
      <Typography role="status" variant="body2" color="text.secondary" className={count ? 'sr-only' : undefined} sx={count ? undefined : { py: 1 }}>
        {!searching ? '' : count ? `${count} ${count === 1 ? 'page' : 'pages'} found` : `No settings match “${query.trim()}”.`}
      </Typography>
    </Box>
  );
}
