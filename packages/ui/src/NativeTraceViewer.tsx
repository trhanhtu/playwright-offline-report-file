import React, { useState, useCallback, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { useHash } from './hooks/useHash';
import { useTraceParser } from './hooks/useTraceParser';
import { useScreencastUrls } from './hooks/useScreencastUrls';
import { ActionList } from './components/trace-viewer/ActionList';
import { TimelineScrubber } from './components/trace-viewer/TimelineScrubber';
import { ActionDetailsTab } from './components/trace-viewer/ActionDetailsTab';
import { SourceTab } from './components/trace-viewer/SourceTab';
import { ConsoleTab } from './components/trace-viewer/ConsoleTab';
import { NetworkTab } from './components/trace-viewer/NetworkTab';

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
  const { actions, actionTreeRoots, screencastFrames, consoleLogs, networkEvents, sourceFiles, traceStartTime, traceDuration } = useTraceParser(zip);
  const screencastUrls = useScreencastUrls(screencastFrames, zip, queryResource);
  const { params, updateHash } = useHash();

  const activeTab = (params.get('traceTab') as 'details' | 'console' | 'network' | 'source') || 'details';
  const setActiveTab = (tab: string) => updateHash({ traceTab: tab });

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
    if (e.key === '1') { setActiveTab('details'); return; }
    if (e.key === '2') { setActiveTab('console'); return; }
    if (e.key === '3') { setActiveTab('network'); return; }
    if (e.key === '4') { setActiveTab('source'); return; }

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

  const tabs: { key: 'details' | 'console' | 'network' | 'source'; label: string }[] = [
    { key: 'details', label: 'Action Details' },
    { key: 'console', label: `Console (${consoleLogs.length})` },
    { key: 'network', label: `Network (${networkEvents.length})` },
    { key: 'source', label: 'Source' },
  ];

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
            ↑↓ navigate · 1 details · 2 console · 3 network · 4 source · Esc close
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

        {/* Right Pane: Content Tabs */}
        <div className="vbox" style={{ overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column' }}>
          {/* Tab Strip */}
          <div
            className="tabbed-pane-tab-strip"
            style={{
              display: 'flex',
              gap: '20px',
              paddingLeft: '20px',
              borderBottom: '1px solid var(--color-border-default)',
              background: 'var(--color-canvas-subtle)',
              flex: 'none',
            }}
          >
            {tabs.map(({ key, label }) => (
              <div
                key={key}
                onClick={() => setActiveTab(key)}
                style={{
                  cursor: 'pointer',
                  borderBottom: activeTab === key ? '2px solid var(--color-accent-emphasis)' : 'none',
                  fontWeight: activeTab === key ? 'bold' : 'normal',
                  padding: '10px 0',
                  color: 'var(--color-fg-default)',
                }}
              >
                {label}
              </div>
            ))}
          </div>

          {/* Tab Content */}
          <div style={{ flex: 1, overflowY: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {activeTab === 'details' && (
              <div style={{ padding: '20px', overflowY: 'auto', flex: 1, minHeight: 0 }}>
                <ActionDetailsTab
                  selectedAction={selectedAction}
                  screencastFrames={screencastFrames}
                  screencastUrls={screencastUrls}
                />
              </div>
            )}

            {activeTab === 'console' && (
              <div style={{ padding: '15px', overflowY: 'hidden', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                <ConsoleTab
                  consoleLogs={consoleLogs}
                  selectedAction={selectedAction}
                  actions={actions}
                  setSelectedAction={setSelectedAction}
                />
              </div>
            )}

            {activeTab === 'network' && (
              <div style={{ padding: '15px', overflowY: 'hidden', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                <NetworkTab
                  networkEvents={networkEvents}
                  zip={zip}
                  queryResource={queryResource}
                  selectedAction={selectedAction}
                  actions={actions}
                  setSelectedAction={setSelectedAction}
                />
              </div>
            )}

            {activeTab === 'source' && (
              <SourceTab
                sourceFiles={sourceFiles}
                selectedAction={selectedAction}
                queryResource={queryResource}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(modalContent, document.body);
};
