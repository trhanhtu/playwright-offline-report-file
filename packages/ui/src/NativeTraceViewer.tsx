import React, { useState, useCallback, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { useHash } from './hooks/useHash';
import { useTraceParser, stripAnsi } from './hooks/useTraceParser';
import { useScreencastUrls } from './hooks/useScreencastUrls';
import { ActionList } from './components/trace-viewer/ActionList';
import { TimelineScrubber } from './components/trace-viewer/TimelineScrubber';

export interface NativeTraceViewerProps {
  zip: Record<string, Uint8Array>;
  onClose: () => void;
  /** On-demand resource fetcher — queries SQLite directly by sha1 to avoid pre-loading large response bodies */
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>;
  testTitle?: string;
}

const MIN_PANE_WIDTH = 180;
const MAX_PANE_WIDTH = 700;
const DEFAULT_PANE_WIDTH = 350;

export const NativeTraceViewer: React.FC<NativeTraceViewerProps> = ({ zip, onClose, queryResource, testTitle }) => {
  const { actions, actionTreeRoots, screencastFrames, traceStartTime, traceDuration } = useTraceParser(zip);
  const screencastUrls = useScreencastUrls(screencastFrames, zip, queryResource);
  const { params, updateHash } = useHash();

  const selectedActionIdx = params.has('actionIdx') ? parseInt(params.get('actionIdx')!, 10) : -1;
  const selectedAction = selectedActionIdx >= 0 && selectedActionIdx < actions.length ? actions[selectedActionIdx] : null;

  const setSelectedAction = useCallback((updater: any) => {
    if (typeof updater === 'function') {
      const currentIdx = params.has('actionIdx') ? parseInt(params.get('actionIdx')!, 10) : -1;
      const current = currentIdx >= 0 && currentIdx < actions.length ? actions[currentIdx] : null;
      const nextAction = updater(current);
      const idx = nextAction ? actions.indexOf(nextAction) : -1;
      updateHash({ actionIdx: idx >= 0 ? idx.toString() : null });
      return;
    }
    const idx = updater ? actions.indexOf(updater) : -1;
    updateHash({ actionIdx: idx >= 0 ? idx.toString() : null });
  }, [actions, updateHash, params]);

  // ── Resizable pane ──────────────────────────────────────────────────────────
  const [leftWidth, setLeftWidth] = useState(DEFAULT_PANE_WIDTH);
  const isDragging = useRef(false);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(DEFAULT_PANE_WIDTH);

  const handleDividerMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;
    dragStartX.current = e.clientX;
    dragStartWidth.current = leftWidth;

    const onMouseMove = (ev: MouseEvent) => {
      if (!isDragging.current) return;
      const delta = ev.clientX - dragStartX.current;
      const next = Math.max(MIN_PANE_WIDTH, Math.min(MAX_PANE_WIDTH, dragStartWidth.current + delta));
      setLeftWidth(next);
    };
    const onMouseUp = () => {
      isDragging.current = false;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }, [leftWidth]);

  // ── Keyboard navigation ────────────────────────────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape') { onClose(); return; }

    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && actions.length > 0) {
      e.preventDefault();
      setSelectedAction((prev: any) => {
        const idx = prev ? actions.indexOf(prev) : -1;
        if (e.key === 'ArrowDown') return actions[Math.min(actions.length - 1, idx + 1)];
        if (e.key === 'ArrowUp') return actions[Math.max(0, idx - 1)];
        return actions[0];
      });
    }
  }, [actions, onClose, setSelectedAction]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const modalContent = (
    <div
      ref={containerRef}
      tabIndex={-1}
      style={{
        position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column',
        backgroundColor: 'var(--color-canvas-default)', color: 'var(--color-fg-default)', zIndex: 10000,
        outline: 'none',
      }}
    >
      {/* Header */}
      <div className="hbox" style={{ flex: 'none', padding: '10px 20px', borderBottom: '1px solid var(--color-border-default)', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-canvas-subtle)', display: 'flex' }}>
        <h3 style={{ margin: 0, color: 'var(--color-fg-default)' }}>
          Native Trace Viewer (Offline){testTitle ? ` - ${testTitle}` : ''}
          <span style={{ fontSize: '11px', color: 'var(--color-fg-muted)', fontWeight: 'normal', marginLeft: '16px' }}>
            ↑↓ navigate · Esc close
          </span>
        </h3>
        <button onClick={onClose} className="button" style={{ background: 'var(--color-btn-danger-bg, #da3633)', color: '#fff', border: 'none', borderRadius: '4px', padding: '4px 12px', cursor: 'pointer' }}>Close Trace</button>
      </div>

      {/* Timeline Scrubber */}
      <TimelineScrubber
        actions={actions}
        screencastFrames={screencastFrames}
        screencastUrls={screencastUrls}
        traceStartTime={traceStartTime}
        traceDuration={traceDuration}
        selectedAction={selectedAction}
        setSelectedAction={setSelectedAction}
      />

      {/* Body */}
      <div className="hbox" style={{ overflow: 'hidden', flex: 1, display: 'flex' }}>
        {/* Left Pane: Action List (resizable) */}
        <ActionList
          actions={actionTreeRoots}
          flatActions={actions}
          selectedAction={selectedAction}
          setSelectedAction={setSelectedAction}
          width={leftWidth}
        />

        {/* Drag divider */}
        <div
          onMouseDown={handleDividerMouseDown}
          style={{
            width: '5px',
            flex: 'none',
            background: 'var(--color-border-default)',
            cursor: 'col-resize',
            transition: 'background 0.15s',
            position: 'relative',
            zIndex: 1,
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-accent-emphasis)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'var(--color-border-default)')}
          title="Drag to resize"
        />

        {/* Right Pane: Action Details Overview */}
        <div className="vbox" style={{ overflow: 'auto', flex: 1, padding: '20px', display: 'flex', flexDirection: 'column' }}>
          {selectedAction ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <h2 style={{ margin: '0 0 8px 0', color: 'var(--color-fg-default)', wordBreak: 'break-all' }}>
                  {selectedAction.apiName}
                </h2>
                <div style={{ color: 'var(--color-fg-muted)', fontSize: '13px' }}>
                  Wall Time: {selectedAction.startTime} to {selectedAction.endTime} ({Math.round(selectedAction.endTime - selectedAction.startTime)}ms)
                </div>
              </div>

              {selectedAction.error && (
                <div style={{ border: '1px solid var(--color-danger-emphasis)', borderRadius: '6px', padding: '12px', background: 'var(--color-danger-subtle)' }}>
                  <h4 style={{ margin: '0 0 8px 0', color: 'var(--color-danger-fg)' }}>Error</h4>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'monospace', color: 'var(--color-danger-fg)' }}>
                    {stripAnsi(selectedAction.error.stack || selectedAction.error.message)}
                  </pre>
                </div>
              )}

              {selectedAction.params && Object.keys(selectedAction.params).length > 0 && (
                <div>
                  <h4 style={{ margin: '0 0 8px 0', color: 'var(--color-fg-muted)' }}>Parameters</h4>
                  <pre style={{ margin: 0, padding: '12px', background: 'var(--color-canvas-subtle)', border: '1px solid var(--color-border-default)', borderRadius: '6px', whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: '13px' }}>
                    {JSON.stringify(selectedAction.params, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          ) : (
            <div style={{ color: 'var(--color-fg-muted)', textAlign: 'center', marginTop: '100px' }}>
              Select an action from the list or scrubber to inspect details.
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(modalContent, document.body);
};
