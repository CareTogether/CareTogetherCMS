import { alpha, createTheme } from '@mui/material/styles';
import { amber } from '@mui/material/colors';
import { buttonClasses } from '@mui/material/Button';
import { drawerClasses } from '@mui/material/Drawer';
import {
  DESKTOP_BOTTOM_SAFE_AREA,
  MOBILE_BOTTOM_SAFE_AREA,
} from './Shell/shellLayoutConstants';

export const theme = createTheme({
  palette: {
    primary: {
      main: '#00838f',
    },
    secondary: amber /*{
      main: amber//'#ffc400'
    }*/,
  },
  typography: {
    h2: {
      fontSize: '1.5rem',
      fontWeight: 600,
      lineHeight: 1.5,
      letterSpacing: '0.0075em',
    },
    h3: {
      fontSize: '1.17rem',
      fontWeight: 700,
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: ({ ownerState, theme }) => {
          if (
            ownerState.variant !== 'text' ||
            ownerState.color !== 'secondary'
          )
            return {};

          return {
            padding:
              ownerState.size === 'small'
                ? '3px 9px'
                : ownerState.size === 'large'
                  ? '7px 21px'
                  : '5px 15px',
            border: `1px solid ${theme.palette.secondary.main}`,
            '--variant-textColor': theme.palette.text.primary,
            '@media (hover: hover)': {
              '&:hover': {
                '--variant-textBg': alpha(theme.palette.secondary.main, 0.12),
              },
            },
            [`&.${buttonClasses.disabled}`]: {
              borderColor: theme.palette.action.disabledBackground,
            },
          };
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        root: ({ theme }) => ({
          [`&.${drawerClasses.anchorRight} .${drawerClasses.paper}, &.${drawerClasses.anchorBottom} .${drawerClasses.paper}`]:
            {
              paddingBottom: `${MOBILE_BOTTOM_SAFE_AREA}px`,
              [theme.breakpoints.up('md')]: {
                paddingBottom: `${DESKTOP_BOTTOM_SAFE_AREA}px`,
              },
            },
        }),
      },
    },
  },
});
