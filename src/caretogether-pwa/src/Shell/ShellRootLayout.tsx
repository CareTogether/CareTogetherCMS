import {
  Box,
  Container,
  GlobalStyles,
  Snackbar,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { ShellBottomNavigation } from './ShellBottomNavigation';
import { ShellAppBar } from './ShellAppBar';
import { ShellSideNavigation } from './ShellSideNavigation';
import { useLocalStorage } from '../Hooks/useLocalStorage';
import { useFeaturebase } from '../Hooks/useFeaturebase';
import React from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG } from '../featureFlags';
import { v2DesktopTheme, v2TypographyTheme } from '../v2TypographyTheme';
import { ProgressBackdrop } from './ProgressBackdrop';
import { useGlobalSnackBar } from '../Hooks/useGlobalSnackBar';
import {
  COLLAPSED_DRAWER_WIDTH,
  DESKTOP_BOTTOM_SAFE_AREA,
  EXPANDED_DRAWER_WIDTH,
  MOBILE_BOTTOM_SAFE_AREA,
  SHELL_APP_BAR_HEIGHT,
  V2_DESKTOP_APP_BAR_HEIGHT,
  V2_EXPANDED_DRAWER_WIDTH,
} from './shellLayoutConstants';

// V1 keeps the root theme. The UI v2 palette, type scale and component
// defaults apply to V2 on desktop only; V2 tablet/mobile keep the Inter theme.
function selectShellTheme(
  rootTheme: Theme,
  isV2: boolean,
  isDesktop: boolean
) {
  if (!isV2) return rootTheme;
  return isDesktop ? v2DesktopTheme : v2TypographyTheme;
}

function ShellRootLayout({ children }: React.PropsWithChildren) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const isV2 =
    useFeatureFlagEnabled(FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG) === true;

  return (
    <ThemeProvider theme={selectShellTheme(theme, isV2, isDesktop)}>
      {isV2 && isDesktop && (
        <GlobalStyles
          styles={(v2Theme) => ({
            body: { fontFamily: v2Theme.typography.fontFamily },
          })}
        />
      )}
      <ShellLayoutContent isV2={isV2}>{children}</ShellLayoutContent>
    </ThemeProvider>
  );
}

function ShellLayoutContent({
  children,
  isV2,
}: React.PropsWithChildren<{ isV2: boolean }>) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  const [menuDrawerOpen, setMenuDrawerOpen] = useLocalStorage(
    'menuDrawerOpen',
    isDesktop
  );

  const expandedDrawerWidth = isV2
    ? V2_EXPANDED_DRAWER_WIDTH
    : EXPANDED_DRAWER_WIDTH;
  const drawerWidth = menuDrawerOpen
    ? expandedDrawerWidth
    : COLLAPSED_DRAWER_WIDTH;

  const { message, resetSnackBar } = useGlobalSnackBar();

  // Initialize Featurebase across the entire app

  useFeaturebase();

  return (
    <Box
      sx={{
        flexGrow: 1,
        fontFamily: theme.typography.fontFamily,
        ...(isV2 && {
          '--shell-desktop-app-bar-height': `${V2_DESKTOP_APP_BAR_HEIGHT}px`,
        }),
      }}
    >
      <ShellAppBar
        menuDrawerOpen={menuDrawerOpen}
        setMenuDrawerOpen={setMenuDrawerOpen}
        drawerWidth={drawerWidth + 'px'}
      />
      {isDesktop && (
        <ShellSideNavigation
          open={menuDrawerOpen}
          width={drawerWidth}
          isV2={isV2}
        />
      )}
      <Box
        sx={{
          flexGrow: 1,
          marginLeft: isDesktop ? drawerWidth + 'px' : undefined,
          ...(isV2 && {
            isolation: 'isolate',
            '&::before': {
              content: '""',
              position: 'fixed',
              top: SHELL_APP_BAR_HEIGHT,
              left: isDesktop ? drawerWidth : 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'v2.contentBg',
              pointerEvents: 'none',
              zIndex: -1,
            },
          }),
        }}
      >
        <Container
          maxWidth={false}
          sx={{
            marginTop: SHELL_APP_BAR_HEIGHT,
            px: { xs: 2, sm: 3 },
            paddingBottom: {
              xs: `${MOBILE_BOTTOM_SAFE_AREA}px`,
              md: `${DESKTOP_BOTTOM_SAFE_AREA}px`,
            },
            backgroundColor: isV2 ? 'transparent' : '#fff',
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
