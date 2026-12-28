import { useMemo } from 'react';

// ── Types ──────────────────────────────────────────────────────────────────

export interface HookRanges {
  before: { start: number; end: number } | null;
  after:  { start: number; end: number } | null;
}

export type Phase = 'before' | 'test' | 'after';

// ── Hooks ──────────────────────────────────────────────────────────────────

/**
 * Derives before/after hook time ranges from the flat actions list.
 * Looks for root-level actions (no parentId) whose title matches "Before Hooks" / "After Hooks".
 */
export function useNetworkPhase(actions?: any[]): HookRanges {
  return useMemo(() => {
    const before = actions?.find(a => !a.parentId && /before hooks/i.test(a.apiName));
    const after  = actions?.find(a => !a.parentId && /after hooks/i.test(a.apiName));
    return {
      before: before ? { start: before.startTime, end: before.endTime } : null,
      after:  after  ? { start: after.startTime,  end: after.endTime  } : null,
    };
  }, [actions]);
}

/**
 * Returns which lifecycle phase a network event belongs to based on its monotonic timestamp.
 */
export function usePhase(evtTime: number, hookRanges: HookRanges): Phase {
  return useMemo(() => {
    if (evtTime === 0) return 'test';
    if (hookRanges.before && evtTime >= hookRanges.before.start && evtTime <= hookRanges.before.end) return 'before';
    if (hookRanges.after  && evtTime >= hookRanges.after.start  && evtTime <= hookRanges.after.end)  return 'after';
    return 'test';
  }, [evtTime, hookRanges]);
}
