import { Drawer } from '@mui/material';
import { useState } from 'react';

export function useDrawer({ padded = true } = {}) {
  const [open, setOpen] = useState(false);

  return {
    openDrawer: () => setOpen(true),
    closeDrawer: () => setOpen(false),
    drawerFor: (
      children: React.ReactNode,
      requestClose: () => void = () => setOpen(false)
    ) => (
      <Drawer
        anchor="right"
        open={open}
        onClose={requestClose}
        slotProps={{
          paper: {
            sx: padded
              ? { padding: 2, paddingTop: { xs: 7, sm: 8, md: 6 } }
              : undefined,
          },
        }}
      >
        {children}
      </Drawer>
    ),
  };
}
