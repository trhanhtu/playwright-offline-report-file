import { useRef, useEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { NetworkRow } from './NetworkRow';
import type { HookRanges } from '../../../hooks/useNetworkPhase';
import { COLUMNS } from './networkUtils';

function ColumnHeader({ width, label }: { width: string; label: string }) {
  const isNum = label === '#';
  return (
    <div style={{
      width: width === 'flex-1' ? undefined : width,
      flex: width === 'flex-1' ? 1 : undefined,
      padding: isNum ? '8px 8px' : '8px 12px',
      fontWeight: 'bold',
      color: 'var(--color-fg-muted, #8b949e)',
      textAlign: isNum ? 'right' : undefined,
      fontSize: '12px',
    }}>
      {label}
    </div>
  );
}

interface NetworkEventListProps {
  events: any[];
  selectedEvent: any;
  selectedAction?: any;
  actions?: any[];
  hookRanges: HookRanges;
  onSelect: (evt: any) => void;
  onSetSelectedAction?: (action: any) => void;
  onJumpToAction?: (action: any) => void;
}

function getEventTimestamp(evt: any): number {
  if (evt._monotonicTime) return evt._monotonicTime;
  if (typeof evt.timestamp === 'string') return new Date(evt.timestamp).getTime();
  return evt.timestamp || 0;
}

function matchesAction(evt: any, action: any): boolean {
  if (!action) return false;
  if (evt.isGroup && Array.isArray(evt.events)) {
    return evt.events.some((child: any) => matchesAction(child, action));
  }
  const time = getEventTimestamp(evt);
  return time >= action.startTime && time <= action.endTime;
}

export function NetworkEventList({ events, selectedEvent, selectedAction, actions, hookRanges, onSelect, onSetSelectedAction, onJumpToAction }: NetworkEventListProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: events.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 36,
    overscan: 10,
  });

  useEffect(() => {
    if (selectedEvent) {
      const index = events.findIndex(e => e.id === selectedEvent.id || (e.isGroup && e.events?.some((ge: any) => ge.id === selectedEvent.id)));
      if (index < 0) return;
      virtualizer.scrollToIndex(index, { align: 'center', behavior: 'auto' });
      return;
    }

    if (selectedAction) {
      const index = events.findIndex(e => matchesAction(e, selectedAction));
      if (index < 0) return;
      virtualizer.scrollToIndex(index, { align: 'center', behavior: 'auto' });
    }
  }, [selectedEvent?.id, selectedAction?.startTime, selectedAction?.endTime, events, virtualizer]);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
      <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border-default, #30363d)', background: 'var(--color-canvas-subtle, #161b22)', flex: 'none' }}>
        {COLUMNS.map(([w, label]) => <ColumnHeader key={label} width={w} label={label} />)}
      </div>
      <div ref={parentRef} style={{ flex: 1, overflow: 'auto', position: 'relative', minHeight: 0 }}>
        <div style={{ height: `${virtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
          {virtualizer.getVirtualItems().map(item => {
            const evt = events[item.index];
            return (
              <NetworkRow
                key={evt.id || item.index}
                evt={evt}
                orderNumber={item.index + 1}
                isLast={item.index === events.length - 1}
                isSelected={evt === selectedEvent}
                selectedAction={selectedAction}
                actions={actions}
                hookRanges={hookRanges}
                onSelect={() => onSelect(evt)}
                onSetSelectedAction={onSetSelectedAction}
                onJumpToAction={onJumpToAction}
                virtualStart={item.start}
                rowRef={virtualizer.measureElement}
                dataIndex={item.index}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
