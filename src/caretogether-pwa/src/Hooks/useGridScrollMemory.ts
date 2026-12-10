import {
  gridExpandedSortedRowIdsSelector,
  type GridApiPremium,
  type GridRowId,
} from '@mui/x-data-grid-premium';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import {
  findScrollAnchor,
  scrollTopForAnchor,
  type GridScrollAnchor,
} from './gridScrollAnchor';

type GridScrollPosition = {
  top: number;
  left: number;
  anchor?: GridScrollAnchor<GridRowId>;
};

// Kept in memory only: positions survive in-app navigation, not a page reload.
const savedGridScrollPositions = new Map<string, GridScrollPosition>();

// Enough for the grid to render and measure the rows around the position.
const restoreFrames = 30;

const userScrollEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

function readScrollPosition(apiRef: RefObject<GridApiPremium | null>) {
  const api = apiRef.current;
  if (!api) return undefined;

  const { top, left } = api.getScrollPosition();
  const anchor = findScrollAnchor(
    gridExpandedSortedRowIdsSelector(apiRef),
    api.state.rowsMeta.positions,
    top
  );
  return { top, left, anchor };
}

function scrollTo(
  apiRef: RefObject<GridApiPremium | null>,
  { top, left, anchor }: GridScrollPosition
) {
  const api = apiRef.current;
  if (!api) return;

  const anchorTop =
    anchor &&
    scrollTopForAnchor(
      gridExpandedSortedRowIdsSelector(apiRef),
      api.state.rowsMeta.positions,
      anchor
    );
  api.scroll({ top: anchorTop ?? top, left });
}

/**
 * Remembers a data grid's own scroll position under the page path and `name`,
 * and restores it when the user comes back to the page with the browser's back
 * or forward button. Opening the page from a link or the menu starts at the top.
 *
 * Rows with automatic height have only an estimated height until they render,
 * so the same pixel position can show different rows after the grid remounts.
 * The position is therefore remembered by the row at the top, and reapplied
 * for a few frames while the grid measures the rows around it.
 *
 * Grids with `autoHeight` only scroll sideways themselves. Their vertical
 * scroll belongs to the window, which the browser restores on its own.
 *
 * `ready` must be true only once the grid has its rows, so the empty grid
 * shown while loading neither restores too early nor overwrites the saved
 * position with zero.
 */
export function useGridScrollMemory(
  apiRef: RefObject<GridApiPremium | null>,
  name: string | undefined,
  ready: boolean
) {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const key = name && `${pathname}:${name}`;
  // A screen can stay mounted while its key changes, such as when navigating
  // from one family to another.
  const visitedKey = useRef<string>(undefined);

  // Rows may be measured, and so shift, after the last scroll event. Save once
  // more on leaving, in a layout effect because the grid is still in the DOM.
  useLayoutEffect(() => {
    if (!key || !ready) return;

    return () => {
      if (visitedKey.current !== key) return;
      const position = readScrollPosition(apiRef);
      if (position) savedGridScrollPositions.set(key, position);
    };
  }, [apiRef, key, ready]);

  useEffect(() => {
    if (!key || !ready) return;
    const api = apiRef.current;
    if (!api) return;

    const isNewVisit = visitedKey.current !== key;
    const saved = savedGridScrollPositions.get(key);
    const shouldRestore =
      isNewVisit && navigationType === 'POP' && saved !== undefined;
    if (isNewVisit && !shouldRestore) {
      visitedKey.current = key;
      savedGridScrollPositions.delete(key);
    }

    let framesLeft = shouldRestore ? restoreFrames : 0;
    let frame = 0;

    function restoreOnNextFrame() {
      frame = requestAnimationFrame(() => {
        if (!saved || framesLeft <= 0) {
          // Only now, so a restore cut short by the effect running again
          // starts over.
          visitedKey.current = key;
          return;
        }
        framesLeft -= 1;
        scrollTo(apiRef, saved);
        restoreOnNextFrame();
      });
    }
    if (shouldRestore) restoreOnNextFrame();

    const unsubscribe = api.subscribeEvent('scrollPositionChange', () => {
      if (framesLeft > 0) return;
      const position = readScrollPosition(apiRef);
      if (position) savedGridScrollPositions.set(key, position);
    });

    const stopRestoring = () => {
      framesLeft = 0;
    };
    userScrollEvents.forEach((event) =>
      window.addEventListener(event, stopRestoring, { passive: true })
    );

    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      userScrollEvents.forEach((event) =>
        window.removeEventListener(event, stopRestoring)
      );
    };
  }, [apiRef, key, navigationType, ready]);
}
