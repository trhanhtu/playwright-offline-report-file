import React from 'react';
import { useSourceFrame } from '../../hooks/useSourceFrame';

interface SourceTabProps {
  sourceFiles: Record<string, string>;
  selectedAction: any;
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>;
}

// ── SourceLineView ─────────────────────────────────────────────────────────

interface SourceLineViewProps {
  code: string;
  activeLine: number | null;
  activeFilePath: string | null;
  activeLineRef: React.RefObject<HTMLDivElement>;
}

const SourceLineView: React.FC<SourceLineViewProps> = ({ code, activeLine, activeFilePath, activeLineRef }) => (
  <div className="vbox" style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
    <div
      style={{
        padding: '10px 15px',
        background: 'var(--color-canvas-subtle)',
        borderBottom: '1px solid var(--color-border-default)',
        fontSize: '12px',
        color: 'var(--color-fg-muted)',
        display: 'flex',
        justifyContent: 'space-between',
      }}
    >
      <span title={activeFilePath || ''} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {activeFilePath}
      </span>
      <span style={{ minWidth: '60px', textAlign: 'right' }}>Line {activeLine}</span>
    </div>
    <div style={{ flex: 1, overflowY: 'auto', background: 'var(--color-canvas-default)', padding: '10px 0' }}>
      <div style={{ display: 'table', width: '100%', borderSpacing: 0 }}>
        {code.split('\n').map((lineText, idx) => {
          const lineNum = idx + 1;
          const isActive = lineNum === activeLine;
          return (
            <div
              key={lineNum}
              ref={isActive ? activeLineRef : null}
              style={{ display: 'table-row', background: isActive ? 'var(--color-accent-subtle)' : 'transparent' }}
            >
              <div
                style={{
                  display: 'table-cell',
                  width: '40px',
                  minWidth: '40px',
                  padding: '0 10px',
                  textAlign: 'right',
                  userSelect: 'none',
                  color: isActive ? 'var(--color-fg-default)' : 'var(--color-fg-muted)',
                  borderRight: '1px solid var(--color-border-default)',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                }}
              >
                {lineNum}
              </div>
              <div
                style={{
                  display: 'table-cell',
                  paddingLeft: '15px',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  color: 'var(--color-fg-default)',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                }}
              >
                {lineText || ' '}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

// ── CallStackPanel ─────────────────────────────────────────────────────────

interface CallStackPanelProps {
  stack: any[];
  selectedFrameIndex: number;
  onSelectFrame: (idx: number) => void;
}

const CallStackPanel: React.FC<CallStackPanelProps> = ({ stack, selectedFrameIndex, onSelectFrame }) => (
  <div
    className="vbox"
    style={{
      width: '300px',
      flex: 'none',
      borderLeft: '1px solid var(--color-border-default)',
      background: 'var(--color-canvas-subtle)',
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{
        padding: '10px 15px',
        fontWeight: 'bold',
        fontSize: '12px',
        color: 'var(--color-fg-muted)',
        borderBottom: '1px solid var(--color-border-default)',
      }}
    >
      Call Stack
    </div>
    <div style={{ padding: '5px 0' }}>
      {stack.map((frame: any, idx: number) => {
        const isSelected = idx === selectedFrameIndex;
        const isNodeModules = frame.file?.includes('node_modules');
        const fileBasename = frame.file ? frame.file.split(/[/\\]/).pop() : 'unknown';
        return (
          <div
            key={idx}
            onClick={() => onSelectFrame(idx)}
            style={{
              padding: '8px 15px',
              cursor: 'pointer',
              fontSize: '12px',
              background: isSelected ? 'var(--color-accent-subtle)' : 'transparent',
              borderLeft: isSelected ? '3px solid var(--color-accent-emphasis)' : '3px solid transparent',
              color: isSelected || !isNodeModules ? 'var(--color-fg-default)' : 'var(--color-fg-muted)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ fontWeight: isSelected ? 'bold' : 'normal', wordBreak: 'break-all' }}>
              {frame.function || '<anonymous>'}
            </div>
            <div style={{ opacity: 0.8, fontSize: '11px', display: 'flex', justifyContent: 'space-between' }}>
              <span title={frame.file} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {fileBasename}
              </span>
              <span>
                {frame.line}:{frame.column}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

// ── SourceTab ──────────────────────────────────────────────────────────────

export const SourceTab: React.FC<SourceTabProps> = ({ sourceFiles, selectedAction, queryResource }) => {
  const {
    activeFilePath,
    activeLine,
    selectedFrameIndex,
    setSelectedFrameIndex,
    code,
    activeLineRef,
  } = useSourceFrame(selectedAction, sourceFiles, queryResource);

  if (!selectedAction) {
    return (
      <div style={{ color: 'var(--color-fg-muted)', textAlign: 'center', marginTop: '100px' }}>
        Select an action to view source code.
      </div>
    );
  }

  if (!activeFilePath) {
    return (
      <div style={{ color: 'var(--color-fg-muted)', textAlign: 'center', marginTop: '100px' }}>
        No user source code location found for this action.
      </div>
    );
  }

  if (!code) {
    return (
      <div style={{ color: 'var(--color-fg-muted)', textAlign: 'center', marginTop: '100px' }}>
        <div>Source file not bundled in trace.</div>
        <div style={{ fontSize: '11px', marginTop: '10px' }}>{activeFilePath}</div>
      </div>
    );
  }

  return (
    <div className="hbox" style={{ height: '100%', overflow: 'hidden', display: 'flex', flex: 1 }}>
      <SourceLineView code={code} activeLine={activeLine} activeFilePath={activeFilePath} activeLineRef={activeLineRef} />
      {selectedAction.stack && selectedAction.stack.length > 0 && (
        <CallStackPanel
          stack={selectedAction.stack}
          selectedFrameIndex={selectedFrameIndex}
          onSelectFrame={setSelectedFrameIndex}
        />
      )}
    </div>
  );
};
