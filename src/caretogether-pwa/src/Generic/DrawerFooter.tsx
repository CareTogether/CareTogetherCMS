import { Box } from '@mui/material';
import type { ReactNode } from 'react';

export function DrawerFooter({ children }: { children: ReactNode }) {
  return (
    <Box
      data-drawer-footer
      sx={(theme) => ({
        borderTop: 1,
        borderColor: 'divider',
        display: 'flex',
        flexShrink: 0,
        gap: 1,
        justifyContent: 'flex-end',
        p: 2,
        pb: 'env(safe-area-inset-bottom)',
        backgroundColor: 'background.paper',
        [theme.breakpoints.down('sm')]: {
          flexDirection: 'column',
          gap: 0.5,
          pt: 0.5,
          pb: `max(${theme.spacing(0.5)}, env(safe-area-inset-bottom, 0px))`,
          '& > .MuiButton-root': {
            minHeight: 44,
            minWidth: 0,
            overflowWrap: 'anywhere',
            textAlign: 'center',
          },
          '& > .MuiButton-text:first-of-type': {
            alignSelf: 'center',
          },
        },
      })}
    >
      {children}
    </Box>
  );
}
