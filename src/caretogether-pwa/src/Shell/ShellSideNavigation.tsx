import {
  Dashboard as DashboardIcon,
  Diversity3 as Diversity3Icon,
  Inbox,
  Insights as InsightsIcon,
  People as PeopleIcon,
  PermPhoneMsg as PermPhoneMsgIcon,
  Settings as SettingsIcon,
  Support as SupportIcon,
  Handshake as HandshakeIcon,
} from '@mui/icons-material';
import {
  Badge,
  Box,
  Divider,
  Drawer,
  List,
  Skeleton,
  Stack,
  useTheme,
} from '@mui/material';
import { useFeatureFlagsLoadable } from '../Model/ConfigurationModel';
import { Copyright } from './Copyright';
import { Version } from './Version';
import { useGlobalPermissionsLoadable } from '../Model/SessionModel';
import { Permission } from '../GeneratedClient';
import {
  useSelectedLocationContext,
  useVisibleReferralsLoadable,
} from '../Model/Data';
import { useQueueItemsCountLoadable } from '../Model/QueueModel';
import Feedback from './Feedback';
import { useAtomValue } from 'jotai';
import { reportSubmenuItemsAtom } from '../Model/UI';
import { ListItemLink } from './ListItemLink';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import WhatsNew from './WhatsNew';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { REFERRALS_FEATURE_FLAG } from '../featureFlags';
import { SHELL_DRAWER_TOP_OFFSET } from './shellLayoutConstants';

interface SideNavigationMenuProps {
  open: boolean;
  v2DesktopPresentation: boolean;
}
function SideNavigationMenu({
  open,
  v2DesktopPresentation,
}: SideNavigationMenuProps) {
  const flags = useFeatureFlagsLoadable();
  const permissions = useGlobalPermissionsLoadable();

  const appNavigate = useAppNavigate();

  const context = useSelectedLocationContext();
  const locationPrefix = `/org/${context?.organizationId}/${context?.locationId}`;

  const queueItemsCount = useQueueItemsCountLoadable();

  const reportSubmenuItems = useAtomValue(reportSubmenuItemsAtom);

  const referralsEnabled = useFeatureFlagEnabled(REFERRALS_FEATURE_FLAG);
  const visibleReferrals = useVisibleReferralsLoadable();
  const canAccessReferrals =
    permissions(Permission.CreateV1Referral) ||
    permissions(Permission.ViewV1Referral) ||
    (visibleReferrals?.length ?? 0) > 0;
  const collapsed = !open;

  return (
    <List
      aria-label="secondary navigation"
      sx={{
        '& .MuiListItem-root.Mui-selected': { color: '#ffff' },
        '& .MuiListItem-root.Mui-selected svg': { color: '#ffff' },
        ...(v2DesktopPresentation && { pt: 3 }),
      }}
    >
      {flags === null ? (
        <>
          <Stack spacing={1} sx={{ p: 1 }}>
            <Stack direction="row">
              <Skeleton variant="circular" width={30} height={30} />
              {open && (
                <Skeleton
                  variant="rounded"
                  width={100}
                  height={24}
                  sx={{ marginLeft: 2, marginTop: 0.5 }}
                />
              )}
            </Stack>
            <Stack direction="row">
              <Skeleton variant="circular" width={30} height={30} />
              {open && (
                <Skeleton
                  variant="rounded"
                  width={100}
                  height={24}
                  sx={{ marginLeft: 2, marginTop: 0.5 }}
                />
              )}
            </Stack>
          </Stack>
        </>
      ) : (
        <>
          <ListItemLink
            className="ph-unmask"
            to={`${locationPrefix}`}
            primary="Dashboard"
            icon={<DashboardIcon />}
            collapsed={collapsed}
            v2DesktopPresentation={v2DesktopPresentation}
          />
          <ListItemLink
            className="ph-unmask"
            to={`${locationPrefix}/inbox`}
            primary="Inbox"
            icon={
              <Badge badgeContent={queueItemsCount} color="secondary">
                <Inbox />
              </Badge>
            }
            collapsed={collapsed}
            v2DesktopPresentation={v2DesktopPresentation}
          />
          {canAccessReferrals && referralsEnabled && (
            <ListItemLink
              className="ph-unmask"
              to={`${locationPrefix}/referrals`}
              primary="Referrals"
              icon={<PermPhoneMsgIcon />}
              collapsed={collapsed}
              v2DesktopPresentation={v2DesktopPresentation}
            />
          )}

          {permissions(Permission.AccessPartneringFamiliesScreen) && (
            <ListItemLink
              className="ph-unmask"
              to={`${locationPrefix}/clients`}
              primary="Clients"
              icon={<HandshakeIcon />}
              collapsed={collapsed}
              v2DesktopPresentation={v2DesktopPresentation}
            />
          )}
          {permissions(Permission.AccessVolunteersScreen) && (
            <ListItemLink
              className="ph-unmask"
              to={`${locationPrefix}/volunteers`}
              primary="Volunteers"
              icon={<PeopleIcon />}
              collapsed={collapsed}
              v2DesktopPresentation={v2DesktopPresentation}
            />
          )}
          {permissions(Permission.AccessOrganizationsScreen) && (
            <ListItemLink
              className="ph-unmask"
              to={`${locationPrefix}/organizations`}
              primary="Organizations"
              icon={<Diversity3Icon />}
              collapsed={collapsed}
              v2DesktopPresentation={v2DesktopPresentation}
            />
          )}

          {permissions(Permission.AccessReportsScreen) && (
            <ListItemLink
              className="ph-unmask"
              to={`${locationPrefix}/reports`}
              primary="Reports"
              icon={<InsightsIcon />}
              subitems={reportSubmenuItems}
              defaultOpen
              collapsed={collapsed}
              v2DesktopPresentation={v2DesktopPresentation}
            />
          )}

          {(permissions(Permission.AccessSettingsScreen) ||
            permissions(Permission.AccessSupportScreen)) && (
            <Divider sx={v2DesktopPresentation ? { my: 3 } : undefined} />
          )}

          {permissions(Permission.AccessSettingsScreen) && (
            <ListItemLink
              className="ph-unmask"
              to={`${locationPrefix}/settings`}
              primary="Settings"
              icon={<SettingsIcon sx={{ color: '#fff8' }} />}
              collapsed={collapsed}
              v2DesktopPresentation={v2DesktopPresentation}
              {...(open && {
                subitems: [
                  {
                    label: 'Roles',
                    isActive: location.pathname.includes('/settings/roles'),
                    onClick: () => appNavigate.settingsRoles(),
                  },
                  {
                    label: 'Locations',
                    isActive: location.pathname.includes('/settings/locations'),
                    onClick: () => appNavigate.settingsLocations(),
                  },
                ],
              })}
            />
          )}

          {permissions(Permission.AccessSupportScreen) && (
            <ListItemLink
              className="ph-unmask"
              to={`${locationPrefix}/support`}
              primary="Support"
              icon={<SupportIcon />}
              collapsed={collapsed}
              v2DesktopPresentation={v2DesktopPresentation}
            />
          )}
          <WhatsNew
            collapsed={collapsed}
            v2DesktopPresentation={v2DesktopPresentation}
          />
        </>
      )}
    </List>
  );
}

interface ShellSideNavigationProps {
  open: boolean;
  width: number;
  isV2?: boolean;
}
export function ShellSideNavigation({
  open,
  width,
  isV2 = false,
}: ShellSideNavigationProps) {
  const theme = useTheme();

  return (
    <Drawer
      variant="permanent"
      open={open}
      sx={{
        width: width,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        overflowX: 'hidden',
      }}
      slotProps={{
        paper: {
          sx: {
            width: width, // Force fixed width
            minWidth: width, // Prevent shrinking
            maxWidth: width, // Prevent expanding
            boxSizing: 'border-box',
            backgroundColor: isV2
              ? theme.palette.background.paper
              : theme.palette.primary.dark,
            color: isV2
              ? theme.palette.primary.main
              : theme.palette.primary.contrastText,
            overflowX: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          },
        },
      }}
    >
      <Box sx={{ height: SHELL_DRAWER_TOP_OFFSET, flexShrink: 0 }}>
        {/* Spacer for top app bar */}
      </Box>
      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          ...(isV2 && {
            '& .MuiListItemButton-root': {
              minWidth: 0,
              color: theme.palette.text.primary,
              '& .MuiListItemText-root': { color: 'inherit' },
              '& .MuiListItemIcon-root, & .MuiSvgIcon-root': {
                color: theme.palette.primary.main,
              },
              '&:hover': { backgroundColor: theme.palette.v2?.selectedRow },
              '&.Mui-focusVisible': {
                outline: `2px solid ${theme.palette.primary.main}`,
                outlineOffset: -2,
              },
              '&.Mui-selected': {
                backgroundColor: theme.palette.primary.main,
                color: theme.palette.primary.contrastText,
                '& .MuiListItemIcon-root, & .MuiSvgIcon-root': {
                  color: theme.palette.primary.contrastText,
                },
                '&:hover': { backgroundColor: theme.palette.primary.main },
                // Keep the focus ring visible against the teal active background.
                '&.Mui-focusVisible': {
                  backgroundColor: theme.palette.primary.main,
                  outlineColor: theme.palette.primary.contrastText,
                },
              },
              '&.Mui-disabled': {
                opacity: theme.palette.action.disabledOpacity,
                '& .MuiListItemText-root': {
                  color: theme.palette.text.disabled,
                },
              },
            },
          }),
        }}
      >
        <SideNavigationMenu open={open} v2DesktopPresentation={isV2} />
      </Box>
      {open && (
        <Box
          sx={{
            backgroundColor: isV2
              ? theme.palette.background.paper
              : theme.palette.primary.dark,
            borderTop: `1px solid ${theme.palette.divider}`,
            ...(isV2 && {
              '& .MuiTypography-root': { color: theme.palette.text.secondary },
              '& a': { color: `${theme.palette.primary.main} !important` },
            }),
          }}
        >
          <Stack className="ph-unmask" sx={{ alignItems: 'center', py: 2 }}>
            <Box sx={{ mb: 2 }}>
              <Feedback />
            </Box>
            <Version />
            <Copyright />
          </Stack>
        </Box>
      )}
    </Drawer>
  );
}
