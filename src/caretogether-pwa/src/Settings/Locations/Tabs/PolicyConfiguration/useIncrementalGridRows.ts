import { useEffect, useState, type RefObject } from 'react';
import type { GridApiPremium } from '@mui/x-data-grid-premium';
import { changedGridRows, sameGridRowIds } from './policyGridRows';

/**
 * Returns the rows to pass to the grid. Replacing the rows prop makes the grid
 * re-render every row, which took a few hundred milliseconds per cell edit, so while
 * the same rows are shown in the same order the prop is kept and only the rows that
 * changed are sent through updateRows. `same` must be stable.
 */
export function useIncrementalGridRows<R extends { id: string }>(
  rows: R[],
  apiRef: RefObject<GridApiPremium | null>,
  same: (left: R, right: R) => boolean
) {
  const [gridRows, setGridRows] = useState(rows);
  const replace = gridRows !== rows && !sameGridRowIds(gridRows, rows);
  if (replace) setGridRows(rows);
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const changed = changedGridRows(rows, (id) => api.getRow<R>(id), same);
    if (changed.length) api.updateRows(changed);
  }, [apiRef, rows, same]);
  return replace ? rows : gridRows;
}
