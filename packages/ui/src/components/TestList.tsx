import React, { useState, useMemo, useCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { StatusIcon } from './common/StatusIcon';

// ── Types ──────────────────────────────────────────────────────────────────

type VirtualItem =
  | { kind: 'group-header'; file: string; count: number; collapsed: boolean }
  | { kind: 'test'; test: any };

// ── Pure helpers ───────────────────────────────────────────────────────────

const parseTags = (raw: string): string[] => {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map((t: string) => t.replace('@', '')) : [];
  } catch { return []; }
};

const msToString = (ms: number): string => {
  if (!ms) return '0ms';
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const remainingSecs = Math.round(s % 60);
  return `${m}m ${remainingSecs}s`;
};

// ── useGroupedVirtualItems hook ────────────────────────────────────────────

function useGroupedVirtualItems(filteredTests: any[], collapsedGroups: Set<string>): VirtualItem[] {
  return useMemo(() => {
    const byFile = new Map<string, any[]>();
    for (const test of filteredTests) {
      const file = test.file_name || 'unknown';
      if (!byFile.has(file)) byFile.set(file, []);
      byFile.get(file)!.push(test);
    }
    
    return Array.from(byFile.entries()).flatMap(([file, tests]) => {
      const collapsed = collapsedGroups.has(file);
      const header: VirtualItem = { kind: 'group-header', file, count: tests.length, collapsed };
      if (collapsed) return [header];
      return [header, ...tests.map(test => ({ kind: 'test' as const, test }))];
    });
  }, [filteredTests, collapsedGroups]);
}

// ── Sub-components ─────────────────────────────────────────────────────────

function GroupHeader({ item, virtualStart, rowRef, dataIndex, onToggle }: {
  item: Extract<VirtualItem, { kind: 'group-header' }>;
  virtualStart: number;
  rowRef: (el: Element | null) => void;
  dataIndex: number;
  onToggle: () => void;
}) {
  const shortFile = item.file.split(/[/\\]/).pop() ?? item.file;
  return (
    <div
      data-index={dataIndex}
      ref={rowRef}
      onClick={onToggle}
      style={{
        position: 'absolute', top: 0, left: 0, width: '100%',
        transform: `translateY(${virtualStart}px)`,
        boxSizing: 'border-box',
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '6px 12px',
        background: 'var(--color-canvas-subtle)',
        borderBottom: '1px solid var(--color-border-default)',
        cursor: 'pointer',
        userSelect: 'none',
        fontWeight: 'bold',
        fontSize: '12px',
        color: 'var(--color-fg-muted)',
      }}
    >
      <span style={{ fontSize: '10px' }}>{item.collapsed ? '▶' : '▼'}</span>
      <span title={item.file} style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shortFile}</span>
      <span style={{ fontWeight: 'normal', opacity: 0.7 }}>{item.count}</span>
    </div>
  );
}

interface TestRowProps {
  test: any;
  isExpanded: boolean;
  virtualStart: number;
  rowRef: (el: Element | null) => void;
  dataIndex: number;
  setExpandedTestId: (id: number | null) => void;
  setSearchQuery: (q: string) => void;
}

const TestRow: React.FC<TestRowProps> = ({ test, isExpanded, virtualStart, rowRef, dataIndex, setExpandedTestId, setSearchQuery }) => {
  const currentTestId = test.test_id ?? test.id;
  const isFailed = test.status === 'failed' || test.status === 'unexpected';
  const tags = test.tags ? parseTags(test.tags) : [];

  return (
    <div
      id={`test-list-item-${currentTestId}`}
      data-testid="test-list-item"
      className="test-list-item"
      data-index={dataIndex}
      ref={rowRef}
      style={{
        position: 'absolute', top: 0, left: 0, width: '100%',
        transform: `translateY(${virtualStart}px)`,
        borderBottom: '1px solid var(--color-border-default)',
        boxSizing: 'border-box',
        backgroundColor: isExpanded ? 'var(--color-bg-overlay)' : 'var(--color-canvas-default)',
      }}
    >
      <div className={`chip ${isExpanded ? 'expanded' : ''}`} style={{ margin: 0, border: 'none', borderRadius: 0 }}>
        <div role="button" className={`chip-header expanded-${isExpanded}`} onClick={() => setExpandedTestId(isExpanded ? null : currentTestId)}>
          <span className="chip-header-allow-selection">{test.file_name || 'unknown'}</span>
        </div>
        <div className="chip-body chip-body-no-insets" style={{ display: 'block' }}>
          <div className={`test-file-test ${isFailed ? 'test-file-test-outcome-unexpected' : ''}`}>
            <div className="hbox" style={{ alignItems: 'flex-start' }}>
              <span 
                id={`test-file-test-status-icon-${currentTestId}`} 
                className="test-file-test-status-icon" 
                data-testid="test-file-test-status-icon"
                data-status={test.status}
                title={test.status}
              >
                <StatusIcon status={test.status} />
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, paddingBottom: '4px' }}>
                <a style={{ textDecoration: 'none', color: 'var(--color-fg-default)', cursor: 'pointer', wordWrap: 'break-word', whiteSpace: 'normal', lineHeight: '1.4' }} onClick={() => setExpandedTestId(isExpanded ? null : currentTestId)}>
                  <span className="test-file-title">{test.title}</span>
                </a>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', gap: '8px' }}>
                  <span className="label-row" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginLeft: 0 }}>
                    {test.project_name && (
                      <span className="label label-color-0" style={{ cursor: 'pointer', margin: 0 }} onClick={e => { e.stopPropagation(); setSearchQuery(test.project_name); }}>
                        {test.project_name}
                      </span>
                    )}
                    {test.retries > 0 && (
                      <span className="label" style={{ backgroundColor: 'var(--color-fg-subtle)', color: 'var(--color-canvas-default)', margin: 0 }}>
                        {test.retries} {test.retries === 1 ? 'retry' : 'retries'}
                      </span>
                    )}
                    {tags.map((tag, i) => (
                      <span key={i} className={`label label-color-${i % 6}`} style={{ cursor: 'pointer', margin: 0 }} onClick={e => { e.stopPropagation(); setSearchQuery(tag); }}>
                        {tag}
                      </span>
                    ))}
                  </span>
                  <span data-testid="test-duration" style={{ color: 'var(--color-fg-muted)', fontSize: '12px', flexShrink: 0 }}>
                    {msToString(test.duration)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── TestList ───────────────────────────────────────────────────────────────

export interface TestListProps {
  filteredTests: any[];
  expandedTestId: number | null;
  setExpandedTestId: (id: number | null) => void;
  setSearchQuery: (query: string) => void;
}

export const TestList: React.FC<TestListProps> = ({ filteredTests, expandedTestId, setExpandedTestId, setSearchQuery }) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const parentRef = React.useRef<HTMLDivElement>(null);

  const items = useGroupedVirtualItems(filteredTests, collapsedGroups);

  const toggleGroup = useCallback((file: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(file)) next.delete(file); else next.add(file);
      return next;
    });
  }, []);

  const rowVirtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: i => items[i]?.kind === 'group-header' ? 34 : 65,
    overscan: 10,
  });

  return (
    <div id="test-list-container" ref={parentRef} style={{ height: '100%', overflow: 'auto', flex: '1 1 auto', background: 'var(--color-canvas-subtle)' }}>
      <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
        {rowVirtualizer.getVirtualItems().map(vItem => {
          const item = items[vItem.index];

          if (item.kind === 'group-header') {
            return (
              <GroupHeader
                key={vItem.key}
                item={item}
                virtualStart={vItem.start}
                rowRef={rowVirtualizer.measureElement}
                dataIndex={vItem.index}
                onToggle={() => toggleGroup(item.file)}
              />
            );
          }

          const test = item.test;
          const currentTestId = test.test_id ?? test.id;
          return (
            <TestRow
              key={vItem.key}
              test={test}
              isExpanded={expandedTestId === currentTestId}
              virtualStart={vItem.start}
              rowRef={rowVirtualizer.measureElement}
              dataIndex={vItem.index}
              setExpandedTestId={setExpandedTestId}
              setSearchQuery={setSearchQuery}
            />
          );
        })}
      </div>
    </div>
  );
};
