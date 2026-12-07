import { useState } from 'react';
import { Menu as MenuIcon, MenuOpen } from '@mui/icons-material';
import {
  AppBar,
  Box,
  Divider,
  IconButton,
  Skeleton,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { ShellContextSwitcher } from './ShellContextSwitcher';
import {
  screenTitleComponentState,
  screenTitleState,
} from './ShellScreenTitle';
import { useAtomValue } from 'jotai';
import { ShellSearchBar } from './ShellSearchBar';
import { ShellUserProfileMenu } from './ShellUserProfileMenu';
import { ShellFullscreenToggle } from './ShellFullscreenToggle';
import { SHELL_APP_BAR_HEIGHT } from './shellLayoutConstants';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG } from '../featureFlags';

const V2_SEARCH_WIDTH = 350;
const V2_LOGO_SIZE = 32;
const V2_LOGO_DIVIDER_HEIGHT = 24;

interface ShellAppBarProps {
  menuDrawerOpen: boolean;
  setMenuDrawerOpen: (value: boolean) => void;
  drawerWidth: string;
}

export function ShellAppBar({
  menuDrawerOpen,
  setMenuDrawerOpen,
  drawerWidth,
}: ShellAppBarProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const isV2 =
    useFeatureFlagEnabled(FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG) === true;
  const isV2Desktop = isV2 && isDesktop;
  const toggleLabel = menuDrawerOpen ? 'Collapse sidebar' : 'Expand sidebar';

  const [openMobileSearch, setOpenMobileSearch] = useState(true);

  const screenTitle = useAtomValue(screenTitleState);
  const screenTitleComponent = useAtomValue(screenTitleComponentState);

  return (
    <AppBar
      position="fixed"
      sx={{
        zIndex: 1201,
        backgroundColor: theme.palette.primary.main,
        paddingLeft: 0,
        minHeight: SHELL_APP_BAR_HEIGHT,
        ...(isV2Desktop && {
          backgroundColor: theme.palette.background.paper,
          color: theme.palette.primary.main,
        }),
      }}
    >
      <Toolbar
        variant={isDesktop && !isV2 ? 'dense' : 'regular'}
        disableGutters={isV2Desktop}
        sx={{
          paddingLeft: isDesktop ? 0 : undefined,
          display: 'flex',
          justifyContent: 'center',
          minHeight: SHELL_APP_BAR_HEIGHT,
          ...(isV2Desktop && {
            // Equal side columns keep the search centered on the full bar width;
            // every column may shrink to zero, so the bar never overflows.
            display: 'grid',
            gridTemplateColumns: `minmax(0, 1fr) minmax(0, ${V2_SEARCH_WIDTH}px) minmax(0, 1fr)`,
            alignItems: 'center',
            columnGap: 2,
            paddingLeft: 5,
            paddingRight: 5,
            boxSizing: 'border-box',
          }),
        }}
      >
        {isV2Desktop && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: 1.5,
              minWidth: 0,
            }}
          >
            <Tooltip title={toggleLabel}>
              <IconButton
                size="small"
                color="inherit"
                aria-label={toggleLabel}
                aria-expanded={menuDrawerOpen}
                onClick={() => setMenuDrawerOpen(!menuDrawerOpen)}
                sx={{ flexShrink: 0 }}
              >
                {menuDrawerOpen ? <MenuOpen /> : <MenuIcon />}
              </IconButton>
            </Tooltip>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                flexShrink: 0,
              }}
            >
              <Box
                component="img"
                src="/logo192.png"
                alt="CareTogether"
                sx={{
                  display: 'block',
                  width: V2_LOGO_SIZE,
                  height: V2_LOGO_SIZE,
                }}
              />
              {/* The image alt already names the product, so screen readers skip the wordmark. */}
              <Typography
                aria-hidden
                component="span"
                noWrap
                sx={{
                  display: { xs: 'none', lg: 'block' },
                  fontSize: theme.typography.pxToRem(20),
                  fontWeight: 600,
                  color: theme.palette.primary.main,
                }}
              >
                CareTogether
              </Typography>
            </Box>
            <Divider
              orientation="vertical"
              sx={{ height: V2_LOGO_DIVIDER_HEIGHT, flexShrink: 0 }}
            />
            <Box
              sx={{
                minWidth: 0,
                maxWidth: theme.spacing(28),
                flex: '0 1 auto',
                '& .MuiInputBase-input.MuiSelect-select': {
                  ...theme.typography.body2,
                  fontWeight: theme.typography.fontWeightBold,
                  backgroundColor: 'transparent',
                  color: theme.palette.primary.main,
                },
                '& .MuiTypography-root': {
                  ...theme.typography.body2,
                  fontWeight: theme.typography.fontWeightBold,
                  color: theme.palette.primary.main,
                },
                '& .MuiInputBase-input.MuiSelect-select.Mui-disabled': {
                  color: theme.palette.text.disabled,
                  WebkitTextFillColor: theme.palette.text.disabled,
                },
                '& .MuiInputBase-root .MuiSelect-icon': {
                  color: theme.palette.primary.main,
                },
                '& .MuiInputBase-root:hover': {
                  backgroundColor: theme.palette.action.hover,
                },
                '& .MuiInputBase-root:focus-within': {
                  outline: `2px solid ${theme.palette.primary.main}`,
                  outlineOffset: 2,
                },
              }}
            >
              <ShellContextSwitcher
                contained
                showOrganization={false}
                v2DesktopPresentation
              />
            </Box>
          </Box>
        )}
        {isDesktop && !isV2 && (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            {menuDrawerOpen ? (
              <Box
                sx={{
                  width: drawerWidth,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'flex-start',
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                  <ShellContextSwitcher contained />
                </Box>
                <IconButton
                  size={isDesktop ? 'medium' : 'large'}
                  color="inherit"
                  aria-label="close drawer"
                  sx={{ flexShrink: 0 }}
                  onClick={() => setMenuDrawerOpen(!menuDrawerOpen)}
                >
                  <MenuOpen />
                </IconButton>
              </Box>
            ) : (
              <IconButton
                size={isDesktop ? 'medium' : 'large'}
                color="inherit"
                aria-label="open drawer"
                sx={{ marginRight: 2 }}
                onClick={() => setMenuDrawerOpen(!menuDrawerOpen)}
              >
                <MenuIcon />
              </IconButton>
            )}
            {screenTitle && (
              <Typography
                variant="h6"
                component="h3"
                noWrap
                sx={{
                  display: {
                    xs: openMobileSearch ? 'none' : 'block',
                    md: 'block',
                  },
                  marginLeft: menuDrawerOpen ? 3 : 1,
                }}
              >
                {screenTitle}
              </Typography>
            )}
            {screenTitleComponent}
            {!screenTitle && (
              <Skeleton
                variant="text"
                sx={{ fontSize: theme.typography.h6, marginLeft: 1 }}
                width={200}
              />
            )}
          </Box>
        )}
        <Box
          sx={
            isV2Desktop
              ? { width: '100%', minWidth: 0 }
              : { flexGrow: 1, display: 'flex', justifyContent: 'center' }
          }
        >
          <ShellSearchBar
            v2DesktopPresentation={isV2Desktop}
            openMobileSearch={openMobileSearch}
            setOpenMobileSearch={setOpenMobileSearch}
          />
        </Box>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexShrink: 0,
            ...(isV2Desktop && {
              justifyContent: 'flex-end',
              gap: 1.5,
              minWidth: 0,
            }),
          }}
        >
          <ShellFullscreenToggle />
          <ShellUserProfileMenu v2DesktopPresentation={isV2Desktop} />
        </Box>
      </Toolbar>
    </AppBar>
  );
}
