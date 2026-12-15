import { UpdateDialog } from '../Generic/UpdateDialog';
import { Note } from '../GeneratedClient';
import { ApproveNoteContent } from './ApproveNoteContent';
import { approveNoteTitle, useApproveNote } from './useApproveNote';

interface ApproveNoteDialogProps {
  familyId: string;
  note: Note;
  onClose: () => void;
}

export function ApproveNoteDialog({
  familyId,
  note,
  onClose,
}: ApproveNoteDialogProps) {
  const approve = useApproveNote(familyId, note);

  return (
    <UpdateDialog
      title={approveNoteTitle}
      onClose={onClose}
      onSave={approve}
      saveLabel="Approve"
    >
      <ApproveNoteContent note={note} />
    </UpdateDialog>
  );
}
