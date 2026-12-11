import {
  Box,
  Container,
  Snackbar,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  recordActionBottomClearance,
  recordActionSideNavBottomClearance,
} from '../Generic/recordActionLayout';
import { ShellBottomNavigation } from './ShellBottomNavigation';
import { ShellAppBar } from './ShellAppBar';
import { ShellSideNavigation } from './ShellSideNavigation';
import { useLocalStorage } from '../Hooks/useLocalStorage';
import { useFeaturebase } from '../Hooks/useFeaturebase';
import React from 'react';
import { ProgressBackdrop } from './ProgressBackdrop';
import { useGlobalSnackBar } from '../Hooks/useGlobalSnackBar';
import {
  COLLAPSED_DRAWER_WIDTH,
  DESKTOP_BOTTOM_SAFE_AREA,
  EXPANDED_DRAWER_WIDTH,
  MOBILE_BOTTOM_NAV_HEIGHT,
  MOBILE_BOTTOM_SAFE_AREA,
  SHELL_APP_BAR_HEIGHT,
  SHELL_CONTENT_PADDING_X,
} from './shellLayoutConstants';

function ShellRootLayout({ children }: React.PropsWithChildren) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  const [menuDrawerOpen, setMenuDrawerOpen] = useLocalStorage(
    'menuDrawerOpen',
    isDesktop
  );

  const drawerWidth = menuDrawerOpen
    ? EXPANDED_DRAWER_WIDTH
    : COLLAPSED_DRAWER_WIDTH;

  const { message, resetSnackBar } = useGlobalSnackBar();

  // Initialize Featurebase across the entire app

  useFeaturebase();

  return (
    <Box
      sx={{
        flexGrow: 1,
        '--shell-content-inline-offset': isDesktop ? `${drawerWidth}px` : '0px',
        '--shell-bottom-navigation-height': isDesktop
          ? '0px'
          : `${MOBILE_BOTTOM_NAV_HEIGHT}px`,
        '--shell-bottom-clearance': isDesktop
          ? `${DESKTOP_BOTTOM_SAFE_AREA}px`
          : `${MOBILE_BOTTOM_SAFE_AREA}px`,
      }}
    >
      <ShellAppBar
        menuDrawerOpen={menuDrawerOpen}
        setMenuDrawerOpen={setMenuDrawerOpen}
        drawerWidth={drawerWidth + 'px'}
      />
      {isDesktop && (
        <ShellSideNavigation open={menuDrawerOpen} width={drawerWidth} />
      )}
      <Box
        sx={{
          flexGrow: 1,
          marginLeft: isDesktop ? drawerWidth + 'px' : undefined,
        }}
      >
        <Container
          maxWidth={false}
          sx={{
            marginTop: SHELL_APP_BAR_HEIGHT,
            px: {
              xs: `${SHELL_CONTENT_PADDING_X.xs}px`,
              sm: `${SHELL_CONTENT_PADDING_X.sm}px`,
            },
            paddingBottom: {
              xs: `${MOBILE_BOTTOM_SAFE_AREA}px`,
              md: `${DESKTOP_BOTTOM_SAFE_AREA}px`,
            },
            '&:has([data-record-action-dock])': {
              paddingBottom: {
                xs: recordActionBottomClearance,
                sm: `max(var(--shell-bottom-clearance), ${recordActionBottomClearance})`,
                md: `max(var(--shell-bottom-clearance), ${recordActionSideNavBottomClearance})`,
              },
            },
            backgroundColor: '#fff',
          }}
        >
          <React.Suspense
            fallback={
              <ProgressBackdrop opaque>
                <p>Loading...</p>
              </ProgressBackdrop>
            }
          >
            {children}
          </React.Suspense>
        </Container>
      </Box>
      {!isDesktop && <ShellBottomNavigation />}

      <Snackbar
        key={message}
        open={Boolean(message)}
        autoHideDuration={5000}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        message={message}
        onClose={resetSnackBar}
      />
    </Box>
  );
}

export default ShellRootLayout;
