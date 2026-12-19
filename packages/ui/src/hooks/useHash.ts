import { useState, useEffect, useCallback, useMemo } from 'react';

function parseHash(rawHash: string): URLSearchParams {
  const clean = rawHash.replace(/^#\/?/, '');
  try {
    return new URLSearchParams(clean);
  } catch {
    return new URLSearchParams();
  }
}

export function useHash() {
  const [hash, setHash] = useState(() => window.location.hash.replace(/^#\/?/, ''));

  useEffect(() => {
    const handleHashChange = () => {
      setHash(window.location.hash.replace(/^#\/?/, ''));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const updateHash = useCallback((newParams: Record<string, string | null>) => {
    const currentRaw = window.location.hash.replace(/^#\/?/, '');
    const currentParams = parseHash(currentRaw);
    let changed = false;

    for (const [key, value] of Object.entries(newParams)) {
      if (value === null) {
        if (currentParams.has(key)) {
          currentParams.delete(key);
          changed = true;
        }
        continue;
      }

      if (currentParams.get(key) !== value) {
        currentParams.set(key, value);
        changed = true;
      }
    }

    if (changed) {
      window.location.hash = currentParams.toString();
    }
  }, []);

  const params = useMemo(() => parseHash(hash), [hash]);

  return { hash, updateHash, params };
}
