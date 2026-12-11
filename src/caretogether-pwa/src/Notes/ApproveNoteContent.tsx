import { Divider, Typography } from '@mui/material';
import { format } from 'date-fns';
import { PersonName } from '../Families/PersonName';
import { Note } from '../GeneratedClient';
import { useNoteAuthorLookup } from '../Model/DirectoryModel';

export function ApproveNoteContent({ note }: { note: Note }) {
  const noteAuthorLookup = useNoteAuthorLookup();

  return (
    <>
      <Typography variant="body2" component="p">
        <PersonName person={noteAuthorLookup(note)} /> -&nbsp;
        {format(note.lastEditTimestampUtc, 'MM/dd/yyyy hh:mm aa')}
      </Typography>
      {note.backdatedTimestampUtc && (
        <Typography variant="body2" component="p">
          Backdated to:{' '}
          {format(note.backdatedTimestampUtc!, 'MM/dd/yyyy hh:mm aa')}
        </Typography>
      )}
      <Divider />
      <Typography>{note.contents}</Typography>
    </>
  );
}
