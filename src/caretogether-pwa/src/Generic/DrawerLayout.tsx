import { Box, Button, type ButtonProps } from '@mui/material';
import type { ComponentProps, ReactNode } from 'react';

/** The scrolling content of a drawer, above its `DrawerFooter`. */
export function DrawerBody({
  belowAppBar = false,
  children,
}: {
  /** Keeps the content clear of the app bar, for drawers that span the full screen height. */
  belowAppBar?: boolean;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        ...(belowAppBar ? { p: 2, pt: { xs: 7, sm: 8, md: 6 } } : { p: 3 }),
      }}
    >
      {children}
    </Box>
  );
}

/** Wraps a `DrawerBody` and `DrawerFooter` in a form, so the footer can submit it. */
export function DrawerForm(props: ComponentProps<'form'>) {
  return (
    <Box
      component="form"
      {...props}
      sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
    />
  );
}

export function DrawerCancelButton(
  props: Pick<ButtonProps, 'className' | 'disabled' | 'onClick'>
) {
  return (
    <Button color="primary" variant="outlined" {...props}>
      Cancel
    </Button>
  );
}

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
          pt: 1,
          pb: `max(${theme.spacing(1)}, env(safe-area-inset-bottom, 0px))`,
          '& > .MuiButton-root': {
            minHeight: 44,
            minWidth: 0,
            overflowWrap: 'anywhere',
            textAlign: 'center',
          },
        },
      })}
    >
      {children}
    </Box>
  );
}
