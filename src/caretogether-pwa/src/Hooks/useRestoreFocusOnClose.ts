import { useEffect, useRef, type RefObject } from 'react';

function isVisibleAndEnabled(element: HTMLElement) {
  const { top, right, bottom, left } = element.getBoundingClientRect();

  return (
    !element.matches(':disabled') &&
    getComputedStyle(element).visibility === 'visible' &&
    bottom > 0 &&
    right > 0 &&
    top < window.innerHeight &&
    left < window.innerWidth
  );
}

export function useRestoreFocusOnClose(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  selector: string
) {
  const wasOpen = useRef(open);

  useEffect(() => {
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    const container = containerRef.current;
    if (!closed || !container) return;
    if (container.contains(document.activeElement)) return;

    Array.from(container.querySelectorAll<HTMLElement>(selector))
      .find(isVisibleAndEnabled)
      ?.focus();
  }, [open, containerRef, selector]);
}
