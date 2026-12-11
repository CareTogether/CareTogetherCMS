import { Button, ButtonProps } from '@mui/material';
import { buttonClasses } from '@mui/material/Button';
import { alpha } from '@mui/material/styles';

export type CancelButtonProps = Omit<ButtonProps, 'variant' | 'color'>;

export function CancelButton({
  children = 'Cancel',
  sx,
  ...props
}: CancelButtonProps) {
  return (
    <Button
      {...props}
      variant="outlined"
      color="secondary"
      sx={[
        (theme) => ({
          '--variant-outlinedColor': theme.palette.text.primary,
          '--variant-outlinedBorder': theme.palette.secondary.main,
          '@media (hover: hover)': {
            '&:hover': {
              '--variant-outlinedBg': alpha(theme.palette.secondary.main, 0.12),
            },
          },
          [`&.${buttonClasses.focusVisible}`]: {
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: 2,
          },
        }),
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {children}
    </Button>
  );
}
