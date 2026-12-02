import { Box } from '@mui/material';
import type { ReactNode } from 'react';

export function DrawerFooter({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        borderTop: 1,
        borderColor: 'divider',
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        gap: 2,
        justifyContent: 'flex-end',
        px: 3,
        pt: 2,
        pb: 'calc(16px + env(safe-area-inset-bottom))',
        backgroundColor: 'background.paper',
        '& > .MuiButton-root': { minHeight: { xs: 44, sm: 'auto' } },
      }}
    >
      {children}
    </Box>
  );
}
