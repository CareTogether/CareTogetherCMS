import { MouseEvent, useState } from 'react';
import {
  AccountCircle as AccountCircleIcon,
  KeyboardArrowDown,
  Science as ScienceIcon,
  Logout as LogoutIcon,
} from '@mui/icons-material';
import {
  Avatar,
  Box,
  ButtonBase,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { logoutAsync, useAccountInfo } from '../Authentication/Auth';
import { useScopedTrace } from '../Hooks/useScopedTrace';
import { useCurrentLocationLoadable } from '../Model/Data';
import { usePersonAndFamilyLookup } from '../Model/DirectoryModel';
import { personNameString } from '../Families/PersonName';
import { EarlyAccessFeaturesDialog } from './EarlyAccessFeaturesDialog';
import {
  shellUserInitials,
  shellUserRoleLabel,
  shellUserRoleTooltip,
} from './shellUserSummary';

const V2_AVATAR_SIZE = 40;
const V2_USER_TEXT_MAX_WIDTH = 200;

function useShellUserSummary() {
  const currentLocation = useCurrentLocationLoadable();
  const personAndFamilyLookup = usePersonAndFamilyLookup();
  const accountInfo = useAccountInfo();

  const { person } = personAndFamilyLookup(currentLocation?.personId);
  const name = person ? personNameString(person) : accountInfo?.name?.trim();

  return {
    name: name || undefined,
    roleLabel: shellUserRoleLabel(currentLocation?.roles),
    roleTooltip: shellUserRoleTooltip(currentLocation?.roles),
  };
}

interface UserMenuTriggerProps {
  open: boolean;
  onClick: (event: MouseEvent<HTMLElement>) => void;
}

function ShellUserMenuTriggerV2({ open, onClick }: UserMenuTriggerProps) {
  const theme = useTheme();
  const { name, roleLabel, roleTooltip } = useShellUserSummary();
  const initials = shellUserInitials(name);

  return (
    // describeChild keeps "user account" as the accessible name.
    <Tooltip title={roleTooltip} describeChild>
      <ButtonBase
        data-tour="user-profile-menu"
        aria-label="user account"
        aria-controls={open ? 'user-menu' : undefined}
        aria-haspopup="true"
        aria-expanded={open ? 'true' : undefined}
        onClick={onClick}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          minWidth: 0,
          px: 1,
          py: 0.5,
          borderRadius: 1,
          textAlign: 'left',
          '&:hover': { backgroundColor: theme.palette.action.hover },
          '&.Mui-focusVisible': {
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: 2,
          },
        }}
      >
        <Avatar
          sx={{
            width: V2_AVATAR_SIZE,
            height: V2_AVATAR_SIZE,
            flexShrink: 0,
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            fontSize: theme.typography.pxToRem(16),
            fontWeight: theme.typography.fontWeightMedium,
          }}
        >
          {initials || undefined}
        </Avatar>
        {name && (
          // Below lg the bar is too narrow: show the avatar and chevron only.
          <Box
            sx={{
              display: { xs: 'none', lg: 'block' },
              minWidth: 0,
              maxWidth: V2_USER_TEXT_MAX_WIDTH,
            }}
          >
            <Typography
              variant="body1"
              color="primary"
              noWrap
              sx={{ lineHeight: 1.25 }}
            >
              {name}
            </Typography>
            {roleLabel && (
              <Typography
                noWrap
                sx={{
                  fontSize: theme.typography.pxToRem(13),
                  fontWeight: theme.typography.fontWeightRegular,
                  lineHeight: 1.4,
                  color: 'text.primary',
                }}
              >
                {roleLabel}
              </Typography>
            )}
          </Box>
        )}
        <KeyboardArrowDown sx={{ flexShrink: 0, color: 'primary.main' }} />
      </ButtonBase>
    </Tooltip>
  );
}

interface ShellUserProfileMenuProps {
  v2DesktopPresentation?: boolean;
}

export function ShellUserProfileMenu({
  v2DesktopPresentation = false,
}: ShellUserProfileMenuProps) {
  const trace = useScopedTrace('ShellUserProfileMenu');
  const [anchorElement, setAnchorElement] = useState<null | HTMLElement>(null);
  const [betaFeaturesOpen, setBetaFeaturesOpen] = useState(false);
  const open = Boolean(anchorElement);

  const handleMenuOpen = (event: MouseEvent<HTMLElement>) => {
    setAnchorElement(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorElement(null);
  };

  const handleLogoutClick = async () => {
    handleMenuClose();

    try {
      await logoutAsync();
    } catch (error) {
      trace(`Failed to sign out. Error: ${error}`);
    }
  };

  const handleBetaFeaturesClick = () => {
    handleMenuClose();
    setBetaFeaturesOpen(true);
  };

  return (
    <>
      {v2DesktopPresentation ? (
        <ShellUserMenuTriggerV2 open={open} onClick={handleMenuOpen} />
      ) : (
        <IconButton
          data-tour="user-profile-menu"
          size="large"
          edge="end"
          aria-label="user account"
          aria-controls={open ? 'user-menu' : undefined}
          aria-haspopup="true"
          aria-expanded={open ? 'true' : undefined}
          onClick={handleMenuOpen}
          color="inherit"
        >
          <AccountCircleIcon />
        </IconButton>
      )}
      <Menu
        id="user-menu"
        anchorEl={anchorElement}
        open={open}
        onClose={handleMenuClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem onClick={handleBetaFeaturesClick}>
          <ListItemIcon>
            <ScienceIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Beta Features</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleLogoutClick}>
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Log out</ListItemText>
        </MenuItem>
      </Menu>
      <EarlyAccessFeaturesDialog
        open={betaFeaturesOpen}
        onClose={() => setBetaFeaturesOpen(false)}
      />
    </>
  );
}
