import type { GridRowId } from '@mui/x-data-grid-premium';

type GridRow = { id: GridRowId };

export function sameGridRowIds(left: GridRow[], right: GridRow[]) {
  return (
    left.length === right.length &&
    left.every((row, index) => row.id === right[index].id)
  );
}

/** The rows that differ from what the grid shows, to send through updateRows. */
export function changedGridRows<R extends GridRow>(
  rows: R[],
  shown: (id: GridRowId) => R | null | undefined,
  same: (left: R, right: R) => boolean
) {
  return rows.filter((row) => {
    const current = shown(row.id);
    return !current || (current !== row && !same(current, row));
  });
}
