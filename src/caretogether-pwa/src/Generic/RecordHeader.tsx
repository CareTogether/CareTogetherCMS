import { MoreVert } from '@mui/icons-material';
import {
  Box,
  Button,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { ButtonProps } from '@mui/material';
import { useRef } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { useInView } from '../Hooks/useInView';
import {
  MOBILE_BOTTOM_NAV_HEIGHT,
  SHELL_APP_BAR_HEIGHT,
} from '../Shell/shellLayoutConstants';
import { RecordActions } from './RecordActions';
import { RECORD_HEADER_CONTROL_SIZE } from './recordActionLayout';

type RecordHeaderProps = {
  title: ReactNode;
  titleVariant: 'h4' | 'h5';
  actions: Omit<ComponentProps<typeof RecordActions>, 'showTabletDock'>;
  menu?: Pick<
    ButtonProps,
    'aria-label' | 'aria-controls' | 'aria-expanded' | 'onClick'
  >;
  subtitle?: ReactNode;
};

export function RecordHeader({
  title,
  titleVariant,
  actions,
  menu,
  subtitle,
}: RecordHeaderProps) {
  const theme = useTheme();
  const isTablet = useMediaQuery(theme.breakpoints.between('sm', 'lg'));
  const hasSideNavigation = useMediaQuery(theme.breakpoints.up('md'));
  const actionsRef = useRef<HTMLDivElement>(null);
  const appBarHeight = hasSideNavigation
    ? SHELL_APP_BAR_HEIGHT.md
    : SHELL_APP_BAR_HEIGHT.sm;
  const bottomNavHeight = hasSideNavigation ? 0 : MOBILE_BOTTOM_NAV_HEIGHT;
  const actionsInView = useInView(
    actionsRef,
    isTablet && (actions.canAddNotes || actions.canUploadDocuments),
    `-${appBarHeight} 0px -${bottomNavHeight}px 0px`
  );

  return (
    <Box component="header" sx={{ width: '100%', py: 1 }}>
      <Box
        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
      >
        <Typography
          component="h1"
          variant={titleVariant}
          sx={{
            flex: { xs: '1 1 0px', sm: '1 1 auto' },
            maxWidth: '100%',
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: 2,
            overflow: 'hidden',
            overflowWrap: 'anywhere',
            minWidth: 0,
            mr: 'auto',
            fontWeight: titleVariant === 'h5' ? 600 : undefined,
          }}
        >
          {title}
        </Typography>
        <Box
          ref={actionsRef}
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexShrink: 0,
            gap: 1,
            ml: 'auto',
          }}
        >
          <RecordActions
            {...actions}
            showTabletDock={isTablet && !actionsInView}
          />
          {menu && (
            <Button
              {...menu}
              aria-haspopup="menu"
              variant="outlined"
              size="small"
              sx={(theme) => ({
                width: RECORD_HEADER_CONTROL_SIZE,
                minWidth: 0,
                height: RECORD_HEADER_CONTROL_SIZE,
                p: 0,
                [theme.breakpoints.down('sm')]: {
                  width: 44,
                  height: 44,
                  borderColor: 'primary.main',
                },
              })}
            >
              <MoreVert fontSize="small" />
            </Button>
          )}
        </Box>
      </Box>
      {subtitle && (
        <Box sx={{ display: { xs: 'block', sm: 'none' }, mt: 0.5 }}>
          {subtitle}
        </Box>
      )}
    </Box>
  );
}
