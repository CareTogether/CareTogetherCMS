import {
  GridEditSingleSelectCell,
  useGridApiContext,
  type GridRenderEditCellParams,
} from '@mui/x-data-grid-premium';

/**
 * Single-select editor that commits as soon as an option is picked. The grid's own
 * editor only sets the value, and this page keeps a cell in edit mode on focus out,
 * so without this the cell would stay open until Enter.
 */
export function CommitOnSelectEditCell(props: GridRenderEditCellParams) {
  const apiRef = useGridApiContext();
  return (
    <GridEditSingleSelectCell
      {...props}
      onValueChange={async () => {
        await apiRef.current.stopCellEditMode({
          id: props.id,
          field: props.field,
        });
      }}
    />
  );
}
