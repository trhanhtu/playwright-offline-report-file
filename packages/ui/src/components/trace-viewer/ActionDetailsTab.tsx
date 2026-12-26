import React from 'react';
import { stripAnsi } from '../../hooks/useTraceParser';
import { CollapsibleChip } from '../common/CollapsibleChip';

export interface ActionDetailsTabProps {
  selectedAction: any;
  screencastFrames: any[];
  screencastUrls: Record<string, string>;
}

export const ActionDetailsTab: React.FC<ActionDetailsTabProps> = ({
  selectedAction,
  screencastFrames,
  screencastUrls,
}) => {
  if (!selectedAction) {
    return (
      <div style={{ color: 'var(--color-fg-muted)', textAlign: 'center', marginTop: '100px' }}>
        Select an action from the timeline to view details.
      </div>
    );
  }

  return (
    <div className="vbox" style={{ gap: '20px', display: 'flex', flexDirection: 'column' }}>
      <div>
        <h2 style={{ margin: '0 0 10px 0', color: 'var(--color-fg-default)', wordBreak: 'break-all' }}>
          {selectedAction.apiName}
        </h2>
        <div style={{ color: 'var(--color-fg-muted)', fontSize: '13px' }}>
          Wall Time: {selectedAction.startTime} to {selectedAction.endTime} ({Math.round(selectedAction.endTime - selectedAction.startTime)}ms)
        </div>
      </div>

      {/* Action Error */}
      {selectedAction.error && (
        <div
          className="test-error-container p-3"
          style={{
            border: '1px solid var(--color-danger-emphasis)',
            borderRadius: '6px',
            padding: '12px',
            background: 'var(--color-danger-subtle)',
          }}
        >
          <h4 style={{ margin: '0 0 10px 0', color: 'var(--color-danger-fg)' }}>Error</h4>
          <pre className="test-error-text" style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--color-danger-fg)', fontFamily: 'monospace' }}>
            {stripAnsi(selectedAction.error.stack || selectedAction.error.message)}
          </pre>
        </div>
      )}

      {/* Action Parameters */}
      {selectedAction.params && Object.keys(selectedAction.params).length > 0 && (
        <CollapsibleChip title="Parameters" defaultExpanded={true}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {Object.entries(selectedAction.params).map(([key, val]) => (
              <div key={key}>
                <span style={{ fontWeight: 'bold', fontSize: '12px', color: 'var(--color-fg-muted)' }}>{key}:</span>
                <pre
                  style={{
                    margin: '4px 0 0 0',
                    padding: '8px',
                    background: 'var(--color-canvas-subtle)',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: '4px',
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'monospace',
                    fontSize: '13px',
                    color: 'var(--color-fg-default)',
                    wordBreak: 'break-all',
                  }}
                >
                  {typeof val === 'string' ? val : JSON.stringify(val, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        </CollapsibleChip>
      )}

      {/* Related Screencast Frames */}
      <CollapsibleChip title="Screencast Frames" defaultExpanded={true}>
        {(() => {
          // Find screencast frames closest to the action end time
          const relatedFrames = screencastFrames.filter(
            (f) => f.timestamp >= selectedAction.startTime && f.timestamp <= selectedAction.endTime + 500
          );

          if (relatedFrames.length === 0) {
            // Fallback to the latest frame BEFORE the action
            const beforeFrames = screencastFrames
              .filter((f) => f.timestamp <= selectedAction.startTime)
              .sort((a, b) => b.timestamp - a.timestamp);
            if (beforeFrames.length > 0) relatedFrames.push(beforeFrames[0]);
          }

          if (relatedFrames.length === 0) {
            return (
              <div style={{ color: 'var(--color-fg-muted)', fontSize: '12px' }}>
                No visual frames recorded during this action in the trace.
              </div>
            );
          }

          const getFrameUrl = (frame: any): string | undefined => {
            if (!frame) return undefined;
            const candidates = [frame.sha1, frame.file, frame._file].filter(Boolean);
            for (const cand of candidates) {
              if (screencastUrls[cand]) return screencastUrls[cand];
              const bare = cand.replace(/\\/g, '/').replace(/^resources\//, '').replace(/^screencast\//, '');
              if (screencastUrls[bare]) return screencastUrls[bare];
            }
            return undefined;
          };

          return (
            <div className="hbox" style={{ gap: '10px', overflowX: 'auto', paddingBottom: '10px', display: 'flex' }}>
              {relatedFrames.map((frame, idx) => {
                const imgUrl = getFrameUrl(frame);
                return (
                  <div key={idx} style={{ flexShrink: 0, textAlign: 'center' }}>
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt="Screencast Frame"
                        style={{
                          maxHeight: '220px',
                          border: '1px solid var(--color-border-default)',
                          borderRadius: '4px',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '180px',
                          height: '130px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '1px solid var(--color-border-default)',
                          color: 'var(--color-fg-muted)',
                        }}
                      >
                        Image Missing
                      </div>
                    )}
                    <div style={{ fontSize: '11px', color: 'var(--color-fg-muted)', marginTop: '4px' }}>
                      +{Math.round(frame.timestamp - selectedAction.startTime)}ms
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </CollapsibleChip>
    </div>
  );
};
