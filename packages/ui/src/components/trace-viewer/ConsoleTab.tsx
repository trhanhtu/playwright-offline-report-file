import React, { useState, useRef, useCallback, useMemo } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useJsFilter } from '../../hooks/useJsFilter';
import { useHash } from '../../hooks/useHash';
import { JsFilterBar } from '../common/JsFilterBar';
import { AnsiText } from '../AnsiText';

// ── Constants ──────────────────────────────────────────────────────────────

const TRUNCATE_CHARS = 300;
const ESTIMATED_ROW_HEIGHT = 36;

type LogType = 'all' | 'log' | 'warning' | 'error';

const LOG_TYPES: { key: LogType; label: string }[] = [
  { key: 'all',     label: 'All'     },
  { key: 'log',     label: 'Log'     },
  { key: 'warning', label: 'Warning' },
  { key: 'error',   label: 'Error'   },
];

// ── Pure helpers ───────────────────────────────────────────────────────────

function formatTime(time: number): string {
  if (time > 1000000000000) return new Date(time).toISOString().split('T')[1].slice(0, -1);
  return `${time}ms`;
}

function matchesTypeFilter(log: any, filterType: LogType): boolean {
  if (filterType === 'all') return true;
  if (filterType === 'log')     return log.type !== 'error' && log.type !== 'warning';
  if (filterType === 'warning') return log.type === 'warning';
  if (filterType === 'error')   return log.type === 'error';
  return true;
}

function logColor(type: string): string {
  if (type === 'error')   return 'var(--color-danger-fg, #f85149)';
  if (type === 'warning') return 'var(--color-attention-fg, #d29922)';
  return 'var(--color-fg-default, #c9d1d9)';
}

function logBg(type: string, isWithinAction: boolean): string {
  if (isWithinAction) return 'var(--color-checks-line-selected-bg, rgba(56, 139, 253, 0.15))';
  if (type === 'error')   return 'var(--color-danger-subtle, rgba(248, 81, 73, 0.1))';
  if (type === 'warning') return 'var(--color-attention-subtle, rgba(210, 153, 34, 0.1))';
  return 'transparent';
}

// ── Custom hooks ───────────────────────────────────────────────────────────

function useConsoleFilter(consoleLogs: any[]) {
  const { params, updateHash } = useHash();
  const filterType = (params.get('consoleFilterType') as LogType) || 'all';

  const setFilterType = (type: LogType) => {
    updateHash({ consoleFilterType: type === 'all' ? null : type });
  };

  const counts = useMemo(() => ({
    all:     consoleLogs.length,
    log:     consoleLogs.filter(l => l.type !== 'error' && l.type !== 'warning').length,
    warning: consoleLogs.filter(l => l.type === 'warning').length,
    error:   consoleLogs.filter(l => l.type === 'error').length,
  }), [consoleLogs]);

  const byType = useMemo(() =>
    consoleLogs.filter(log => matchesTypeFilter(log, filterType)),
    [consoleLogs, filterType]
  );

  const { expr, error, filtered, handleChange, clear } = useJsFilter(byType, 'log', 'consoleLogFilter');

  return { expr, error, filterType, setFilterType, counts, filtered, handleChange, clear };
}

// ── Sub-components ─────────────────────────────────────────────────────────

function FilterPill({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        padding: '2px 10px', cursor: 'pointer', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold',
        background: active ? 'var(--color-accent-emphasis, #1f6feb)' : 'transparent',
        color: active ? 'var(--color-fg-on-emphasis, #ffffff)' : 'var(--color-fg-muted, #8b949e)',
      }}
    >
      {label} <span style={{ fontWeight: 'normal', opacity: 0.8 }}>{count}</span>
    </div>
  );
}

function LogText({ text, expanded, onToggle }: { text: string; expanded: boolean; onToggle: () => void }) {
  const isTruncatable = text.length > TRUNCATE_CHARS;
  const display = isTruncatable && !expanded ? text.slice(0, TRUNCATE_CHARS) : text;

  return (
    <span style={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
      <AnsiText text={display} />
      {isTruncatable && !expanded && <span>…</span>}
      {isTruncatable && (
        <button
          onClick={e => { e.stopPropagation(); onToggle(); }}
          style={{
            marginLeft: '6px', background: 'none', border: 'none', padding: 0,
            cursor: 'pointer', fontSize: '11px',
            color: 'var(--color-accent-fg, #58a6ff)', textDecoration: 'underline',
          }}
        >
          {expanded ? '▲ Show less' : '▶ Show more'}
        </button>
      )}
    </span>
  );
}

function LocationBadge({ location }: { location: any }) {
  if (!location?.url) return null;
  return (
    <span style={{ color: 'var(--color-accent-fg, #58a6ff)', flex: 'none', fontSize: '11px' }}>
      {location.url.split('/').pop()}:{location.lineNumber}
    </span>
  );
}

// ── ConsoleLogRow ──────────────────────────────────────────────────────────

interface ConsoleLogRowProps {
  log: any;
  isLast: boolean;
  isWithinAction: boolean;
  canJump: boolean;
  rowRef: (el: Element | null) => void;
  virtualStart: number;
  onJump: () => void;
}

const ConsoleLogRow = React.memo(function ConsoleLogRow({
  log, isLast, isWithinAction, canJump, rowRef, virtualStart, onJump,
}: ConsoleLogRowProps) {
  const [expanded, setExpanded] = useState(false);
  const toggleExpanded = useCallback(() => setExpanded(v => !v), []);

  const text = String(log.renderText ?? '');

  return (
    <div
      data-index={log._virtualIndex}
      ref={rowRef}
      onClick={canJump ? onJump : undefined}
      style={{
        position: 'absolute', top: 0, left: 0, width: '100%',
        transform: `translateY(${virtualStart}px)`,
        boxSizing: 'border-box',
        padding: '8px 12px',
        borderBottom: isLast ? 'none' : '1px solid var(--color-border-default, #30363d)',
        cursor: canJump ? 'pointer' : 'default',
        fontFamily: 'monospace',
        fontSize: '12px',
        color: logColor(log.type),
        background: logBg(log.type, isWithinAction),
        borderLeft: isWithinAction ? '3px solid var(--color-accent-emphasis, #1f6feb)' : '3px solid transparent',
        display: 'flex',
        gap: '15px',
      }}
    >
      <span style={{ color: 'var(--color-fg-muted, #8b949e)', width: '80px', flex: 'none', fontSize: '11px' }}>
        {formatTime(log.time)}
      </span>
      <LogText text={text} expanded={expanded} onToggle={toggleExpanded} />
      <LocationBadge location={log.location} />
    </div>
  );
});

// ── VirtualConsoleList ─────────────────────────────────────────────────────

function VirtualConsoleList({ logs, selectedAction, actions, setSelectedAction }: {
  logs: any[];
  selectedAction?: any;
  actions?: any[];
  setSelectedAction?: (a: any) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: logs.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    overscan: 10,
  });

  const findCorrelatedAction = useCallback((log: any) => {
    if (!actions) return null;
    return actions.find(a => log.time >= a.startTime && log.time <= a.endTime) ?? null;
  }, [actions]);

  const handleJump = useCallback((log: any) => {
    const match = findCorrelatedAction(log);
    if (match) setSelectedAction?.(match);
  }, [findCorrelatedAction, setSelectedAction]);

  return (
    <div
      ref={parentRef}
      style={{ overflowY: 'auto', flex: 1, border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px', background: 'var(--color-canvas-default, #0d1117)', position: 'relative' }}
    >
      <div style={{ height: `${virtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
        {virtualizer.getVirtualItems().map(vItem => {
          const log = logs[vItem.index];
          const isWithinAction = !!(selectedAction && log.time >= selectedAction.startTime && log.time <= selectedAction.endTime);
          const correlated = findCorrelatedAction(log);
          return (
            <ConsoleLogRow
              key={vItem.key}
              log={{ ...log, _virtualIndex: vItem.index }}
              isLast={vItem.index === logs.length - 1}
              isWithinAction={isWithinAction}
              canJump={!!correlated && !!setSelectedAction}
              rowRef={virtualizer.measureElement}
              virtualStart={vItem.start}
              onJump={() => handleJump(log)}
            />
          );
        })}
      </div>
    </div>
  );
}

// ── ConsoleTab ─────────────────────────────────────────────────────────────

export const ConsoleTab = ({
  consoleLogs,
  selectedAction,
  actions,
  setSelectedAction,
}: {
  consoleLogs: any[];
  selectedAction?: any;
  actions?: any[];
  setSelectedAction?: (action: any) => void;
}) => {
  const { expr, error, filterType, setFilterType, counts, filtered, handleChange, clear } = useConsoleFilter(consoleLogs);

  if (consoleLogs.length === 0) {
    return <div style={{ color: 'var(--color-fg-muted, #8b949e)', textAlign: 'center', marginTop: '100px' }}>No console logs recorded in trace.</div>;
  }

  return (
    <div className="vbox" style={{ gap: '10px', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Filter bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 15px', background: 'var(--color-canvas-subtle, #161b22)', border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px', flex: 'none' }}>
        <JsFilterBar
          expr={expr}
          error={error}
          placeholder="log.type === 'error'  |  /timeout/i.test(log.renderText)  |  log.time > 5000"
          onChange={handleChange}
          onClear={clear}
          resultCount={filtered.length}
          totalCount={consoleLogs.length}
        />
        <div style={{ display: 'flex', gap: '5px' }}>
          {LOG_TYPES.map(({ key, label }) => (
            <FilterPill key={key} label={label} count={counts[key]} active={filterType === key} onClick={() => setFilterType(key)} />
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ color: 'var(--color-fg-muted, #8b949e)', textAlign: 'center', marginTop: '60px' }}>No logs match the current filter.</div>
      ) : (
        <VirtualConsoleList
          logs={filtered}
          selectedAction={selectedAction}
          actions={actions}
          setSelectedAction={setSelectedAction}
        />
      )}
    </div>
  );
};
