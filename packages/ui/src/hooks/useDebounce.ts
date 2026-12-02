import { useState, useEffect } from 'react';

/**
 * Hook to debounce any value (e.g. search queries) to reduce refiltering/re-rendering
 * frequency on large datasets in standalone single-bundle reports.
 */
export function useDebounce<T>(value: T, delayMs = 150): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delayMs]);

  return debouncedValue;
}
