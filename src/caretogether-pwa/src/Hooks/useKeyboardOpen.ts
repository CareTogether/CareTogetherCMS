import { useEffect, useState } from 'react';

export function useKeyboardOpen() {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const updateKeyboardOpen = () => {
      setKeyboardOpen(viewport.height < window.innerHeight * 0.75);
    };

    updateKeyboardOpen();
    viewport.addEventListener('resize', updateKeyboardOpen);
    return () => viewport.removeEventListener('resize', updateKeyboardOpen);
  }, []);

  return keyboardOpen;
}
