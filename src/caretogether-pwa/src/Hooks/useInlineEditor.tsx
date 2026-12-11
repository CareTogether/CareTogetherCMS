import { Button, IconButton, Tooltip } from '@mui/material';
import {
  Edit as EditIcon,
  Save as SaveIcon,
  Undo as UndoIcon,
} from '@mui/icons-material';
import { ReactElement, useState } from 'react';
import { useBackdrop } from './useBackdrop';

export interface IInlineEditor<T> {
  value: T | undefined;
  setValue: React.Dispatch<React.SetStateAction<T | undefined>>;
  editing: boolean;
  setEditing: React.Dispatch<React.SetStateAction<boolean>>;
  editButton: false | ReactElement;
  cancelButton: false | ReactElement;
  saveButton: false | ReactElement;
}

type InlineEditorControl<T> = Pick<
  IInlineEditor<T>,
  'value' | 'editing' | 'setValue' | 'setEditing'
> & { pending: boolean };

export function useInlineEditor<T, U>(
  onSave: (value: T) => Promise<U>,
  savedValue?: T,
  validate?: (value?: T) => boolean,
  control?: InlineEditorControl<T>
): IInlineEditor<T> {
  const withBackdrop = useBackdrop();

  const [localEditing, setLocalEditing] = useState(false);
  const [localValue, setLocalValue] = useState(savedValue);
  const editing = control ? control.editing : localEditing;
  const value = control ? control.value : localValue;
  const setValue = control?.setValue ?? setLocalValue;
  const setEditing = control?.setEditing ?? setLocalEditing;

  async function saveChanges() {
    await withBackdrop(async () => {
      await onSave(value as T);
      if (!control) setEditing(false);
    });
  }
  function cancelEditing() {
    setEditing(false);
    if (!control) setValue(savedValue);
  }

  return {
    value,
    setValue,
    editing,
    setEditing,
    editButton: !editing && (
      <Tooltip enterDelay={800} title="Edit">
        <IconButton
          aria-label="Edit"
          onClick={() => setEditing(true)}
          size="small"
          sx={{ height: 44, width: 44 }}
        >
          <EditIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    ),
    cancelButton: editing && (
      <Button
        disabled={control?.pending}
        onClick={() => cancelEditing()}
        variant="contained"
        size="small"
        startIcon={<UndoIcon />}
        color="secondary"
        sx={{ margin: 1 }}
      >
        Cancel
      </Button>
    ),
    saveButton: editing && (
      <Button
        disabled={
          control?.pending ||
          value === savedValue ||
          typeof value === 'undefined' ||
          (typeof validate !== 'undefined' && !validate(value))
        }
        onClick={saveChanges}
        variant="contained"
        size="small"
        startIcon={<SaveIcon />}
        sx={{ margin: 1 }}
      >
        Save
      </Button>
    ),
  };
}
