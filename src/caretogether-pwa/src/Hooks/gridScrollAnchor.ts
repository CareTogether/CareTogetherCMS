export type GridScrollAnchor<RowId> = {
  rowId: RowId;
  /** How far the grid is scrolled past the top of the row. */
  offset: number;
};

/** Finds the row at the top of a grid scrolled to `top`. */
export function findScrollAnchor<RowId>(
  rowIds: readonly RowId[],
  rowPositions: readonly number[],
  top: number
): GridScrollAnchor<RowId> | undefined {
  if (top <= 0) return undefined;

  const index = rowPositions.findLastIndex((position) => position <= top);
  const rowId = rowIds[index];
  if (rowId === undefined) return undefined;

  return { rowId, offset: top - rowPositions[index] };
}

/** Finds the scroll position that puts the anchor's row back where it was. */
export function scrollTopForAnchor<RowId>(
  rowIds: readonly RowId[],
  rowPositions: readonly number[],
  anchor: GridScrollAnchor<RowId>
): number | undefined {
  const position = rowPositions[rowIds.indexOf(anchor.rowId)];
  return position === undefined ? undefined : position + anchor.offset;
}
