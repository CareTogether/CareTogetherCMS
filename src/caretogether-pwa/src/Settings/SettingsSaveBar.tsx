import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import { saveBarStatus } from './saveBarStatus';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CHAT_BUTTON_INSET,
  CHAT_BUTTON_SIZE,
  MOBILE_BOTTOM_NAV_HEIGHT,
  SHELL_CONTENT_PADDING_X,
} from '../Shell/shellLayoutConstants';

/** The save bar's height: its padding and border around the 40px buttons. */
const SAVE_BAR_HEIGHT = 66;
/** The space between the save bar and the support chat button. */
const CHAT_BUTTON_GAP = 12;
const chatButtonClearance =
  CHAT_BUTTON_INSET + CHAT_BUTTON_SIZE + CHAT_BUTTON_GAP;

/**
 * Puts the save bar level with the support chat button, at the bottom of the
 * page, and keeps it clear of the button. When sticky, it stays at the bottom
 * of the screen while the page scrolls.
 */
export function SettingsSaveBarDock({
  sticky,
  children,
}: {
  sticky?: boolean;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        flex: '0 0 auto',
        pb: `${CHAT_BUTTON_INSET + CHAT_BUTTON_SIZE / 2 - SAVE_BAR_HEIGHT / 2}px`,
        pr: {
          xs: `${chatButtonClearance - SHELL_CONTENT_PADDING_X.xs}px`,
          sm: `${chatButtonClearance - SHELL_CONTENT_PADDING_X.sm}px`,
        },
        ...(sticky && {
          position: 'sticky',
          bottom: { xs: `${MOBILE_BOTTOM_NAV_HEIGHT}px`, md: 0 },
          zIndex: 3,
          pt: 1.5,
          bgcolor: 'background.default',
        }),
      }}
    >
      {children}
    </Box>
  );
}

export function SettingsSaveBar({
  dirty,
  saving,
  editing,
  error,
  saveSuccessId,
  onSave,
  onCancel,
}: {
  dirty: boolean;
  saving: boolean;
  editing?: boolean;
  error?: string;
  saveSuccessId?: number;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [recentSave, setRecentSave] = useState<number>();
  const consumedSave = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (saveSuccessId === undefined || dirty || saving || editing || error) {
      setRecentSave(undefined);
      return;
    }
    if (consumedSave.current === saveSuccessId) return;
    consumedSave.current = saveSuccessId;
    setRecentSave(saveSuccessId);
  }, [saveSuccessId, dirty, saving, editing, error]);
  useEffect(() => {
    if (recentSave === undefined) return;
    const timer = window.setTimeout(() => setRecentSave(undefined), 3000);
    return () => window.clearTimeout(timer);
  }, [recentSave]);
  const status = saveBarStatus({
    dirty,
    saving,
    editing,
    error,
    saved: recentSave !== undefined && recentSave === saveSuccessId,
  });
  return (
    <Stack spacing={1}>
      {error && <Alert severity="error">{error}</Alert>}
      <Box
        sx={{
          p: 1.5,
          border: 1,
          borderColor: 'divider',
          borderRadius: 2,
          bgcolor: 'background.paper',
        }}
      >
        <Stack
          direction="row"
          useFlexGap
          spacing={1.5}
          sx={{
            alignItems: 'center',
            // The status sits right beside the buttons it is about.
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
          }}
        >
          <Stack
            direction="row"
            spacing={0.75}
            sx={{
              alignItems: 'center',
              justifyContent: 'flex-end',
              minWidth: 0,
              minHeight: 20,
              flexBasis: { xs: '100%', sm: 'auto' },
            }}
          >
            <Box sx={{ width: 18, height: 18, flexShrink: 0 }}>
              {status.kind === 'saving' ? (
                <CircularProgress size={18} aria-label="Saving changes" />
              ) : status.kind === 'saved' ? (
                <CheckCircleOutlineIcon
                  sx={{ fontSize: 18, color: 'success.main' }}
                />
              ) : status.kind === 'error' ? (
                <ErrorOutlineIcon sx={{ fontSize: 18, color: 'error.main' }} />
              ) : status.kind !== 'clean' ? (
                <EditOutlinedIcon
                  sx={{ fontSize: 18, color: 'text.secondary' }}
                />
              ) : null}
            </Box>
            <Typography
              role="status"
              aria-label="Save status"
              aria-live="polite"
              aria-atomic="true"
              variant="body2"
              sx={{ fontWeight: 500 }}
            >
              {status.text || '\u00a0'}
            </Typography>
          </Stack>
          <Stack
            direction="row"
            spacing={1}
            sx={{
              flexShrink: 0,
              '& .MuiButton-root': { minHeight: 40 },
            }}
          >
            <Button
              variant="outlined"
              color="inherit"
              disabled={!dirty || saving}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              disableElevation
              loading={saving}
              loadingPosition="start"
              startIcon={<SaveOutlinedIcon />}
              disabled={!dirty || saving || editing}
              onClick={onSave}
              sx={{
                minWidth: 124,
                whiteSpace: 'nowrap',
                px: { xs: 1, sm: 2 },
                '& .MuiButton-startIcon': {
                  display: { xs: 'none', sm: 'inherit' },
                },
              }}
            >
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          </Stack>
        </Stack>
      </Box>
    </Stack>
  );
}
