import type { SyntheticEvent } from 'react';
import {
  GridCellEditStopReasons,
  GridEditSingleSelectCell,
  useGridApiContext,
  type GridRenderEditCellParams,
} from '@mui/x-data-grid-premium';

/** The option a menu click picked, as Select renders it on the item's data-value. */
function pickedOption(event: SyntheticEvent) {
  return (event.target as Element | null)
    ?.closest('[data-value]')
    ?.getAttribute('data-value');
}

/**
 * Single-select editor that commits as soon as an option is picked, and ends the edit
 * when its menu closes without a new value. The grid's own editor only sets the value
 * and, in cell mode, leaves its menu open until the edit ends. This page keeps cells
 * in edit mode on focus out, so picking the current option or clicking outside left
 * the menu stuck open.
 */
export function CommitOnSelectEditCell(props: GridRenderEditCellParams) {
  const apiRef = useGridApiContext();
  const { id, field, value } = props;

  function handleClose(event: SyntheticEvent) {
    const picked = pickedOption(event);
    // A new option commits through onValueChange.
    if (picked !== undefined && picked !== null && picked !== String(value))
      return;
    if (apiRef.current.getCellMode(id, field) !== 'edit') return;
    // Nothing changed, so end the edit the way Escape does. The grid only stops
    // editing when the event comes with the stop.
    apiRef.current.publishEvent(
      'cellEditStop',
      {
        ...apiRef.current.getCellParams(id, field),
        reason: GridCellEditStopReasons.escapeKeyDown,
      },
      event
    );
  }

  return (
    <GridEditSingleSelectCell
      {...props}
      onValueChange={async () => {
        await apiRef.current.stopCellEditMode({ id, field });
      }}
      // The grid's select passes onClose to its menu only (outside clicks and
      // Escape); picking an option closes through the Select's own onClose.
      slotProps={{
        root: { onClose: handleClose, material: { onClose: handleClose } },
      }}
    />
  );
}
