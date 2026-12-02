import { CloudUpload, NoteAdd } from '@mui/icons-material';
import {
  Box,
  Button,
  GlobalStyles,
  Stack,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { ReactNode } from 'react';
import { useKeyboardOpen } from '../Hooks/useKeyboardOpen';
import {
  RECORD_ACTION_DOCK_HEIGHT,
  RECORD_HEADER_CONTROL_SIZE,
  recordActionBottomClearance,
  recordActionDockBottom,
  recordActionSideNavBottomClearance,
  recordActionSideNavDockBottom,
} from './recordActionLayout';

type RecordActionsProps = {
  canAddNotes: boolean;
  canUploadDocuments: boolean;
  onAddNote: () => void;
  onUploadDocuments: () => void;
  extra?: ReactNode;
  showTabletDock?: boolean;
};

export function RecordActions({
  canAddNotes,
  canUploadDocuments,
  onAddNote,
  onUploadDocuments,
  extra,
  showTabletDock = false,
}: RecordActionsProps) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const keyboardOpen = useKeyboardOpen();
  const hasDockActions = canAddNotes || canUploadDocuments;
  const showDock =
    hasDockActions && (isPhone || (showTabletDock && !keyboardOpen));

  const buttons = (
    <>
      {canAddNotes && (
        <Button
          className="ph-unmask"
          data-record-action="note"
          variant="outlined"
          size="small"
          startIcon={<NoteAdd />}
          onClick={onAddNote}
          sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
        >
          Add note
        </Button>
      )}
      {canUploadDocuments && (
        <Button
          className="ph-unmask"
          data-record-action="upload"
          variant="outlined"
          size="small"
          startIcon={<CloudUpload />}
          onClick={onUploadDocuments}
          sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
        >
          Upload
        </Button>
      )}
    </>
  );

  return (
    <>
      {!isPhone && (hasDockActions || extra) && (
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            flexShrink: 0,
            visibility: showDock ? 'hidden' : 'visible',
            gap: 1,
            '& > .MuiButton-root': { height: RECORD_HEADER_CONTROL_SIZE },
          }}
        >
          {buttons}
          {extra}
        </Stack>
      )}
      {showDock && (
        <>
          <GlobalStyles
            styles={{
              html: {
                scrollPaddingBottom: recordActionBottomClearance,
                [theme.breakpoints.up('md')]: {
                  scrollPaddingBottom: recordActionSideNavBottomClearance,
                },
              },
            }}
          />
          <Box
            data-record-action-dock
            role="toolbar"
            aria-label="Record actions"
            hidden={keyboardOpen}
            sx={{
              position: 'fixed',
              insetInlineStart: 'var(--shell-content-inline-offset, 0px)',
              insetInlineEnd: 0,
              bottom: {
                xs: recordActionDockBottom,
                md: recordActionSideNavDockBottom,
              },
              zIndex: theme.zIndex.appBar - 1,
              height: RECORD_ACTION_DOCK_HEIGHT,
              boxSizing: 'border-box',
              display: keyboardOpen ? 'none' : 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 1,
              alignItems: 'center',
              py: 1,
              px: 2,
              bgcolor: 'background.paper',
              borderTop: 1,
              borderColor: 'divider',
              ...(!isPhone && {
                '@media (prefers-reduced-motion: no-preference)': {
                  animation: 'record-action-dock-enter 150ms ease-out',
                  '@keyframes record-action-dock-enter': {
                    from: { opacity: 0 },
                    to: { opacity: 1 },
                  },
                },
              }),
              '& > .MuiButton-root': {
                height: RECORD_HEADER_CONTROL_SIZE,
                color: 'primary.dark',
                borderColor: 'currentColor',
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  inset: '-4px 0',
                },
                '&:only-child': { gridColumn: '1 / -1' },
              },
            }}
          >
            {buttons}
          </Box>
        </>
      )}
    </>
  );
}
