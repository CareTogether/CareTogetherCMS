import { Note } from '../GeneratedClient';
import { useDirectoryModel } from '../Model/DirectoryModel';

export const approveNoteTitle =
  'Do you want to approve and finalize this note?';

export function useApproveNote(familyId: string, note: Note) {
  const directoryModel = useDirectoryModel();

  return async () => {
    await directoryModel.approveNote(
      familyId,
      note.id!,
      note.contents!,
      note.backdatedTimestampUtc,
      note.accessLevel
    );
  };
}
