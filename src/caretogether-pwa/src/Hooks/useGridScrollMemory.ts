import type { GridApiPremium } from '@mui/x-data-grid-premium';
import { useEffect, useRef, type RefObject } from 'react';
import { useNavigationType } from 'react-router-dom';

type GridScrollPosition = { top: number; left: number };

// Kept in memory only: positions survive in-app navigation, not a page reload.
const savedGridScrollPositions = new Map<string, GridScrollPosition>();

/**
 * Remembers a data grid's own scroll position under `key` and restores it
 * when the user comes back to the page with the browser's back or forward
 * button. Opening the page from a link or the menu starts at the top.
 *
 * `ready` must be true only once the grid has its rows, so the empty grid
 * shown while loading neither restores too early nor overwrites the saved
 * position with zero.
 */
export function useGridScrollMemory(
  apiRef: RefObject<GridApiPremium | null>,
  key: string | undefined,
  ready: boolean
) {
  const navigationType = useNavigationType();
  const restoreOnMount = useRef(navigationType === 'POP');
  const restored = useRef(false);

  useEffect(() => {
    if (!key || !ready) return;
    const api = apiRef.current;
    if (!api) return;

    if (!restored.current) {
      restored.current = true;
      const saved = savedGridScrollPositions.get(key);
      if (restoreOnMount.current && saved) {
        // Wait a frame so the virtual scroller has measured its content.
        requestAnimationFrame(() => api.scroll(saved));
      } else {
        savedGridScrollPositions.delete(key);
      }
    }

    return api.subscribeEvent('scrollPositionChange', ({ top, left }) => {
      savedGridScrollPositions.set(key, { top, left });
    });
  }, [apiRef, key, ready]);
}
