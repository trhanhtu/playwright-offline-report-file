import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useHash } from './useHash';

// ── Types ──────────────────────────────────────────────────────────────────

export type JsFilterState = {
  expr: string;
  error: string | null;
};

// ── Hook ───────────────────────────────────────────────────────────────────
/**
 * Filters `items` using a JS boolean expression.
 * The item is bound to `varName` inside the expression.
 *
 * Example: varName='log'  expr='log.type === "error"'
 * Example: varName='evt'  expr='evt.status >= 400 && evt.url.includes("/api/")'
 */
export function useJsFilter<T>(items: T[], varName: string, hashKey?: string) {
  const { params, updateHash } = useHash();
  const defaultExpr = hashKey ? (params.get(hashKey) || '') : '';

  const [expr, setExpr] = useState(defaultExpr);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedExpr, setDebouncedExpr] = useState(defaultExpr);

  // Sync hash changes back to state
  useEffect(() => {
    if (hashKey) {
      const val = params.get(hashKey) || '';
      if (val !== expr) {
        setExpr(val);
        setDebouncedExpr(val);
      }
    }
  }, [hashKey, params]);

  const handleChange = useCallback((value: string) => {
    setExpr(value);
    if (hashKey) updateHash({ [hashKey]: value || null });
    setError(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setDebouncedExpr(value), 150);
  }, [hashKey, updateHash]);

  const filtered = useMemo(() => {
    const trimmed = debouncedExpr.trim();
    if (!trimmed) return items;
    try {
      const fn = new Function(varName, `"use strict"; return !!(${trimmed});`);
      const result = items.filter((item) => {
        try {
          return fn(item);
        } catch {
          return false;
        }
      });
      setError(null);
      return result;
    } catch (e: any) {
      setError(String(e?.message ?? e));
      return items;
    }
  }, [items, debouncedExpr, varName]);

  const clear = useCallback(() => {
    setExpr('');
    if (hashKey) updateHash({ [hashKey]: null });
    setDebouncedExpr('');
    setError(null);
  }, [hashKey, updateHash]);

  return { expr, error, filtered, handleChange, clear };
}
