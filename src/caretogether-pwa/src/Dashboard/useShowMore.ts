import { Children, useId, useState, type ReactNode } from 'react';

export function useShowMore(children: ReactNode, initialVisibleCount = 5) {
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const items = Children.toArray(children);

  return {
    listId,
    expanded,
    hiddenCount: items.length - initialVisibleCount,
    visibleItems: expanded ? items : items.slice(0, initialVisibleCount),
    toggle: () => setExpanded((show) => !show),
  };
}

export type ShowMore = ReturnType<typeof useShowMore>;
