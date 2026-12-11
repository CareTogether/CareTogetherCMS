import { useId, useRef, useState } from 'react';
import { Box, Button, Drawer, Typography } from '@mui/material';
import { Note } from '../GeneratedClient';
import { useBackdrop } from '../Hooks/useBackdrop';
import { ApproveNoteContent } from './ApproveNoteContent';
import { approveNoteTitle, useApproveNote } from './useApproveNote';
import { CancelButton } from '../Generic/CancelButton';
import { drawerTitleSx } from './drawerTitleSx';

interface ApproveNoteDrawerProps {
  familyId: string;
  note: Note;
  onClose: () => void;
}

export function ApproveNoteDrawer({
  familyId,
  note,
  onClose,
}: ApproveNoteDrawerProps) {
  const approve = useApproveNote(familyId, note);
  const withBackdrop = useBackdrop();
  const titleId = useId();
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    try {
      await withBackdrop(async () => {
        await approve();
        onClose();
      });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <Drawer
      anchor="right"
      open
      onClose={() => {
        if (!submitting.current) onClose();
      }}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': titleId,
          sx: {
            width: { xs: '100%', sm: 600 },
            top: 45,
            height: 'calc(100% - 45px)',
            display: 'flex',
          },
        },
      }}
    >
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 3 }}>
        <Typography id={titleId} variant="h6" sx={[{ mb: 2 }, drawerTitleSx]}>
          {approveNoteTitle}
        </Typography>
        <ApproveNoteContent note={note} />
      </Box>
      <Box
        sx={{
          borderTop: 1,
          borderColor: 'divider',
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 1,
          justifyContent: 'flex-end',
          p: 2,
          pb: 'calc(16px + env(safe-area-inset-bottom))',
          backgroundColor: 'background.paper',
        }}
      >
        <CancelButton onClick={onClose} disabled={saving}>
          Cancel
        </CancelButton>
        <Button
          onClick={save}
          variant="contained"
          color="primary"
          disabled={saving}
        >
          Approve
        </Button>
      </Box>
    </Drawer>
  );
}
