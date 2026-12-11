import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

export function useInView(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  rootMargin: string
) {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof IntersectionObserver === 'undefined')
      return;

    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, enabled, rootMargin]);

  return inView;
}
