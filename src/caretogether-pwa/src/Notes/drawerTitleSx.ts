import type { Theme } from '@mui/material/styles';

export const drawerTitleSx = (theme: Theme) => ({
  [theme.breakpoints.down('sm')]: { fontSize: '1.125rem', lineHeight: 1.3 },
});
