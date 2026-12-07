import { createTheme } from '@mui/material/styles';
import type { ThemeOptions, TypographyStyle } from '@mui/material/styles';
import { theme } from './theme';

export type V2PaletteTokens = {
  contentBg: string;
  selectedRow: string;
  outlinedBorder: string;
  inputBorder: string;
};

declare module '@mui/material/styles' {
  // Optional because the root (V1) theme does not define these tokens.
  interface Palette {
    v2?: V2PaletteTokens;
  }
  interface PaletteOptions {
    v2?: V2PaletteTokens;
  }
  interface TypographyVariants {
    pageTitle?: TypographyStyle;
  }
  interface TypographyVariantsOptions {
    pageTitle?: TypographyStyle;
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    pageTitle: true;
  }
}

const fontFamily = '"Inter", "Helvetica", "Arial", sans-serif';

const v2PaletteTokens: V2PaletteTokens = {
  contentBg: '#F6FCFC',
  selectedRow: '#E5F5F6',
  outlinedBorder: '#83B2B5',
  inputBorder: '#C4C4C4',
};

/** V2 on tablet/mobile: Inter typography with the root palette. */
export const v2TypographyTheme = createTheme(theme, {
  palette: {
    v2: v2PaletteTokens,
  },
  typography: {
    fontFamily,
    ...Object.fromEntries(
      Object.entries(theme.typography)
        .filter(
          ([, value]) =>
            typeof value === 'object' &&
            value !== null &&
            'fontFamily' in value &&
            value.fontFamily !== 'inherit'
        )
        .map(([variant, value]) => [variant, { ...value, fontFamily }])
    ),
    pageTitle: { ...theme.typography.h4, fontFamily },
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: { fontFamily },
      },
    },
  },
});

const primaryMain = '#07666C';

const v2DesktopThemeOptions: ThemeOptions = {
  palette: {
    primary: v2TypographyTheme.palette.augmentColor({
      color: { main: primaryMain, dark: '#054E53', contrastText: '#FFFFFF' },
    }),
    text: {
      primary: '#212121',
      secondary: '#666666',
    },
    divider: '#E0E0E0',
    background: {
      default: '#FFFFFF',
      paper: '#FFFFFF',
    },
  },
  typography: {
    body2: {
      fontSize: '0.875rem',
      fontWeight: 400,
      lineHeight: 20 / 14,
    },
    h6: {
      fontSize: '1.25rem',
      fontWeight: 500,
    },
    subtitle1: {
      fontSize: '1rem',
      fontWeight: 600,
    },
    pageTitle: {
      fontSize: '2.5rem',
      fontWeight: 500,
      lineHeight: 1.2,
      color: primaryMain,
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 999,
          textTransform: 'none',
          fontWeight: theme.typography.fontWeightMedium,
          '&.MuiButton-outlined.MuiButton-colorPrimary': {
            '--variant-outlinedBorder': theme.palette.v2?.outlinedBorder,
            '--variant-outlinedColor': theme.palette.primary.main,
            '@media (hover: hover)': {
              '&:hover': {
                '--variant-outlinedBorder': theme.palette.primary.main,
              },
            },
          },
        }),
      },
    },
    // Tab colors come from the palette: inactive = text.secondary,
    // active text and indicator = primary.main (MUI defaults).
    MuiTab: {
      styleOverrides: {
        root: ({ theme }) => ({
          fontSize: theme.typography.pxToRem(14),
          fontWeight: theme.typography.fontWeightMedium,
          textTransform: 'uppercase',
        }),
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: { height: 2 },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        notchedOutline: ({ theme }) => ({
          borderColor: theme.palette.v2?.inputBorder,
        }),
      },
    },
    MuiBreadcrumbs: {
      styleOverrides: {
        li: ({ theme }) => ({
          '& .MuiLink-root': { color: theme.palette.primary.main },
        }),
      },
    },
  },
};

/** V2 on desktop: the CareTogether UI v2 palette, type scale and component defaults. */
export const v2DesktopTheme = createTheme(
  v2TypographyTheme,
  v2DesktopThemeOptions
);
