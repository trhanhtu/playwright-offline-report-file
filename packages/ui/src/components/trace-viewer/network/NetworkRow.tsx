import React, { useCallback } from 'react';
import { useRowTiming, useCorrelatedAction } from '../../../hooks/useNetworkTabHooks';
import { usePhase, type HookRanges } from '../../../hooks/useNetworkPhase';
import { parseUrlParts, getTypeLabel, getCustomStyles } from './networkUtils';
import { PhaseBadge, TypeBadge, JumpArrow } from './NetworkBadges';
import { RenderUrl } from './NetworkHelpers';

export interface NetworkRowProps {
  evt: any;
  orderNumber: number;
  isLast: boolean;
  isSelected: boolean;
  selectedAction?: any;
  actions?: any[];
  hookRanges: HookRanges;
  onSelect: () => void;
  onSetSelectedAction?: (action: any) => void;
  onJumpToAction?: (action: any) => void;
  virtualStart: number;
  rowRef: (el: Element | null) => void;
  dataIndex: number;
}

export const NetworkRow = React.memo(function NetworkRow({
  evt, orderNumber, isLast, isSelected, selectedAction, actions, hookRanges,
  onSelect, onSetSelectedAction, onJumpToAction, virtualStart, rowRef, dataIndex,
}: NetworkRowProps) {
  const handleGroupKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect();
    }
  }, [onSelect]);

  if (evt.isGroup) {
    return (
      <div
        role="button"
        tabIndex={0}
        data-index={dataIndex}
        ref={rowRef}
        onClick={onSelect}
        onKeyDown={handleGroupKeyDown}
        style={{
          position: 'absolute', top: 0, left: 0, width: '100%',
          transform: `translateY(${virtualStart}px)`,
          boxSizing: 'border-box',
          display: 'flex', alignItems: 'center',
          borderBottom: isLast ? 'none' : '1px solid var(--color-border-default, #30363d)',
          background: 'var(--color-canvas-subtle, #161b22)', cursor: 'pointer',
          padding: '8px 12px', color: 'var(--color-fg-muted, #8b949e)', fontWeight: 'bold'
        }}
      >
        <span style={{ marginRight: '8px', transform: evt.expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.1s', display: 'inline-block' }}>▶</span>
        <span>{evt.events.length} requests to {evt.method} {evt.urlPath}</span>
      </div>
    );
  }

  const isError = evt.status >= 400;
  const evtTime = useRowTiming(evt);
  const correlated = useCorrelatedAction(evtTime, actions);
  const isWithinAction = !!(selectedAction && evtTime >= selectedAction.startTime && evtTime <= selectedAction.endTime);
  const phase = usePhase(evtTime, hookRanges);
  const { urlPath, urlQuery } = parseUrlParts(evt.url);
  const typeLabel = getTypeLabel(evt);
  const { customBg, customColor } = getCustomStyles(evt);

  const handleClick = useCallback(() => {
    onSelect();
    if (correlated) onSetSelectedAction?.(correlated);
  }, [onSelect, correlated, onSetSelectedAction]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  }, [handleClick]);

  const handleJump = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (correlated) onJumpToAction?.(correlated);
  }, [correlated, onJumpToAction]);

  const rowBg = isSelected
    ? 'var(--color-checks-line-selected-bg, rgba(56, 139, 253, 0.15))'
    : isWithinAction ? 'var(--color-neutral-subtle, rgba(110, 118, 129, 0.1))'
    : customBg ? customBg
    : isError ? 'var(--color-danger-subtle, rgba(248, 81, 73, 0.1))'
    : 'transparent';

  const rowBorderLeft = isSelected
    ? '3px solid var(--color-accent-emphasis, #1f6feb)'
    : isWithinAction ? '3px solid var(--color-accent-fg, #58a6ff)'
    : '3px solid transparent';
    
  const rowColor = customColor ? customColor : (isError ? 'var(--color-danger-fg, #f85149)' : 'var(--color-fg-default, #c9d1d9)');

  return (
    <div
      id={`net-row-${evt.id || dataIndex}`}
      className={`network-event-row ${isSelected ? 'selected' : ''}`}
      role="button"
      tabIndex={0}
      data-index={dataIndex}
      ref={rowRef}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      style={{
        position: 'absolute', top: 0, left: 0, width: '100%',
        transform: `translateY(${virtualStart}px)`,
        boxSizing: 'border-box',
        display: 'flex',
        borderBottom: isLast ? 'none' : '1px solid var(--color-border-default, #30363d)',
        background: rowBg, cursor: 'pointer', borderLeft: rowBorderLeft,
        color: rowColor
      }}
    >
      <div style={{ width: '36px', padding: '8px 8px', color: customColor || 'var(--color-fg-subtle, #6e7681)', textAlign: 'right', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{orderNumber}</div>
      <div style={{ width: '60px', padding: '8px 6px', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        <PhaseBadge phase={phase} />
      </div>
      <div style={{ flex: 1, padding: '8px 12px', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, color: rowColor }} title={evt.url}>
        <RenderUrl urlPath={urlPath} urlQuery={urlQuery} isError={isError} />
      </div>
      <div style={{ width: '60px', padding: '8px 12px', color: customColor || 'var(--color-fg-muted, #8b949e)', flexShrink: 0 }}>{evt.method}</div>
      <div style={{ width: '60px', padding: '8px 12px', color: isError && !customColor ? 'var(--color-danger-fg, #f85149)' : (customColor || 'var(--color-fg-muted, #8b949e)'), flexShrink: 0 }}>{evt.status}</div>
      <div style={{ width: '55px', padding: '8px 6px', flexShrink: 0 }}><TypeBadge label={typeLabel} /></div>
      <div style={{ width: '100px', padding: '8px 12px', color: customColor || 'var(--color-fg-muted, #8b949e)', flexShrink: 0 }}>{evt.duration}</div>
      <div style={{ width: '70px', padding: '8px 12px', color: customColor || 'var(--color-fg-muted, #8b949e)', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
        <span>{evt.size}</span>
        {correlated && onJumpToAction && <JumpArrow onClick={handleJump} />}
      </div>
    </div>
  );
});
