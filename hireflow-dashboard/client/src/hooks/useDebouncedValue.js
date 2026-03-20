import { useEffect, useState } from 'react';

/**
 * Small utility hook to debounce rapidly changing values (like search text).
 * This reduces network chatter and keeps typing smooth on slower machines.
 */
export function useDebouncedValue(value, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

