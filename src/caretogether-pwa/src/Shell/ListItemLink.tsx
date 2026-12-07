import React from 'react';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import { useMatch } from 'react-router';
import {
  Link as RouterLink,
  LinkProps as RouterLinkProps,
} from 'react-router-dom';
import { DistributiveOmit } from '@mui/types';
import {
  Box,
  Collapse,
  Divider,
  List,
  ListItemButton,
  ListItemButtonProps,
  Tooltip,
} from '@mui/material';
import type { Theme } from '@mui/material';
import {
  ExpandLess,
  ExpandMore,
} from '@mui/icons-material';

function TruncatedTooltip({
  children,
  title,
}: {
  children: React.ReactElement;
  title: string;
}) {
  const [showTooltip, setShowTooltip] = React.useState(false);

  const handleMouseEnter = (event: React.MouseEvent<HTMLElement>) => {
    const textElement = event.currentTarget.querySelector(
      '.MuiListItemText-primary'
    ) as HTMLElement;
    if (textElement) {
      setShowTooltip(textElement.offsetWidth < textElement.scrollWidth);
    }
  };

  return (
    <Tooltip title={showTooltip ? title : ''} placement="right" arrow>
      <Box
        onMouseEnter={handleMouseEnter}
        sx={{
          minWidth: 0,
          flex: 1,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        {children}
      </Box>
    </Tooltip>
  );
}

const V2_LABEL_SLOT_PROPS = {
  primary: { variant: 'body2', component: 'span' },
} as const;

/**
 * V2 desktop rows with an expand chevron: hover, active and keyboard focus
 * cover the whole row (link + chevron), like the rows without one.
 */
const v2FullRowStateSx = (selected: boolean) => (theme: Theme) => ({
  ...(selected && {
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    '& .MuiDivider-root': { borderColor: 'transparent' },
  }),
  '&:hover': {
    backgroundColor: selected
      ? theme.palette.primary.main
      : theme.palette.v2?.selectedRow,
  },
  '&:has(.Mui-focusVisible)': {
    outline: `2px solid ${
      selected ? theme.palette.primary.contrastText : theme.palette.primary.main
    }`,
    outlineOffset: -2,
  },
  // The row draws the focus ring, so the link part doesn't draw its own.
  '&& .MuiListItemButton-root.Mui-focusVisible': { outline: 'none' },
});

interface ListItemLinkCollapsibleProps {
  icon?: React.ReactElement;
  primary: string;
  to?: string;
  subitems?: {
    label: string;
    isActive: boolean;
    onClick: () => void;
  }[];
  defaultOpen?: boolean;
  className?: string;
  paddingLeft?: number;
  collapsed?: boolean;
  darkColor?: boolean;
  v2DesktopPresentation?: boolean;
  buttonProps?: Omit<ListItemButtonProps, 'onClick' | 'selected' | 'sx'> &
    Record<string, unknown>;
}

export function ListItemLink(props: ListItemLinkCollapsibleProps) {
  const {
    icon,
    primary,
    to,
    subitems,
    defaultOpen,
    className,
    paddingLeft = 1.5,
    collapsed = false,
    darkColor,
    v2DesktopPresentation = false,
    buttonProps,
  } = props;

  const match = useMatch(to ?? '');
  const selected = !!match;

  const renderLink = React.useMemo(
    () =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      React.forwardRef<any, DistributiveOmit<RouterLinkProps, 'to'>>(
        (itemProps, ref) => (
          <RouterLink to={to ?? ''} ref={ref} {...itemProps} />
        )
      ),
    [to]
  );
  const [collapsibleOpen, setCollapsibleOpen] = React.useState(
    defaultOpen || false
  );

  const hasSubitems = !collapsed && subitems && subitems.length > 0;

  // TODO: Those names are a bit confusing, we should rename them
  const desktopColor = selected ? '#fff' : '#fff8';
  const mobileColor = '#555';
  const color = darkColor ? mobileColor : desktopColor;

  const expandedPaddingLeft = v2DesktopPresentation ? 3 : paddingLeft;
  const expandedIconWidth = v2DesktopPresentation ? 36 : 40;
  const iconJustify =
    v2DesktopPresentation && !collapsed ? 'flex-start' : 'center';
  const labelSlotProps = v2DesktopPresentation
    ? V2_LABEL_SLOT_PROPS
    : undefined;
  const labelFontWeight = v2DesktopPresentation ? 500 : undefined;
  const showV2FullRowState = v2DesktopPresentation && Boolean(hasSubitems);

  return (
    <>
      <li className={className}>
        <Box
          sx={[
            { display: 'flex', alignItems: 'center' },
            showV2FullRowState && v2FullRowStateSx(selected),
          ]}
        >
          <ListItemButton
            component={to ? renderLink : 'button'}
            selected={selected}
            aria-label={collapsed ? primary : undefined}
            sx={{
              paddingLeft: collapsed ? 0 : expandedPaddingLeft,
              paddingRight: collapsed ? 0 : undefined,
              minHeight: v2DesktopPresentation ? 56 : 48,
              flexGrow: 1,
              color,
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
            }}
            {...buttonProps}
          >
            {icon ? (
              <ListItemIcon
                sx={{
                  color,
                  minWidth: collapsed ? 0 : expandedIconWidth,
                  mr: collapsed || v2DesktopPresentation ? 0 : 1,
                  justifyContent: iconJustify,
                  flexShrink: 0,
                }}
              >
                {icon}
              </ListItemIcon>
            ) : null}

            {!collapsed && (
              <TruncatedTooltip title={primary}>
                <ListItemText
                  primary={primary}
                  slotProps={labelSlotProps}
                  sx={{
                    color,
                    // Ensure the text container allows truncation
                    minWidth: 0,
                    flex: 1,
                    my: 0,
                    '& .MuiListItemText-primary': {
                      fontWeight: labelFontWeight,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    },
                  }}
                />
              </TruncatedTooltip>
            )}
          </ListItemButton>

          {hasSubitems && (
            <>
              <Divider orientation="vertical" flexItem />
              <Box
                onClick={() => setCollapsibleOpen((prev) => !prev)}
                sx={{ px: 1.5, cursor: 'pointer' }}
              >
                {collapsibleOpen ? <ExpandLess /> : <ExpandMore />}
              </Box>
            </>
          )}
        </Box>
      </li>
      <Collapse
        in={hasSubitems && collapsibleOpen}
        timeout="auto"
        unmountOnExit
      >
        <List component="div" disablePadding>
          {subitems?.map((item) => (
            <li className="ph-unmask" key={item.label}>
              <ListItemButton
                selected={item.isActive}
                sx={{ paddingLeft: 1.5 }}
                onClick={item.onClick}
              >
                <TruncatedTooltip title={item.label}>
                  <ListItemText
                    primary={item.label}
                    slotProps={labelSlotProps}
                    sx={{
                      marginLeft: 6,
                      color: item.isActive ? '#fff' : '#fff8',
                      // Ensure the text container allows truncation
                      minWidth: 0,
                      flex: 1,
                      '& .MuiListItemText-primary': {
                        fontWeight: labelFontWeight,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      },
                    }}
                  />
                </TruncatedTooltip>
              </ListItemButton>
            </li>
          ))}
        </List>
      </Collapse>
    </>
  );
}
