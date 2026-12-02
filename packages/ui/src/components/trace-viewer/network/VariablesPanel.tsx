import type { NetworkLinksRegistry } from '../../../hooks/useNetworkLinks';
import type { XLinkDef } from './networkUtils';

export interface VariablesPanelProps {
  evt: any;
  linkRegistry?: NetworkLinksRegistry;
  onJumpToEvent?: (eventId: string) => void;
  networkEvents?: any[];
}

function LocalAssertionRow({ link, index }: { link: XLinkDef; index: number }) {
  const isPositive = link.type === 'positive';
  
  return (
    <tr 
      id={`local-assertion-${index}`}
      style={{ 
        borderBottom: '1px solid var(--color-border-subtle, #21262d)', 
        background: 'var(--color-canvas-default, #0d1117)',
        fontSize: '12px'
      }}
    >
      <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: 'var(--color-accent-fg, #58a6ff)', wordBreak: 'break-all', verticalAlign: 'middle' }}>
        {link.lhs}
      </td>
      <td style={{ padding: '8px 12px', textAlign: 'center', width: '90px', verticalAlign: 'middle' }}>
        {isPositive ? (
          <span 
            style={{ 
              color: 'var(--color-success-fg, #3fb950)', 
              background: 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))',
              padding: '2px 8px',
              borderRadius: '12px',
              fontWeight: 600, 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '4px',
              fontSize: '11px'
            }}
            title="Must Match (<=>)"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            <span>&lt;=&gt;</span>
          </span>
        ) : (
          <span 
            style={{ 
              color: 'var(--color-danger-fg, #f85149)', 
              background: 'var(--color-danger-subtle, rgba(248, 81, 73, 0.15))',
              padding: '2px 8px',
              borderRadius: '12px',
              fontWeight: 600, 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '4px',
              fontSize: '11px'
            }}
            title="Must Not Match (<!=>)"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            <span>&lt;!=&gt;</span>
          </span>
        )}
      </td>
      <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: 'var(--color-accent-fg, #58a6ff)', wordBreak: 'break-all', verticalAlign: 'middle' }}>
        {link.rhs}
      </td>
    </tr>
  );
}

function GlobalVariableCard({ 
  varName, 
  occs, 
  currentEvtId, 
  onJumpToEvent 
}: { 
  varName: string; 
  occs: { eventId: string; path: string; type: 'positive' | 'negative' }[]; 
  currentEvtId: string;
  onJumpToEvent?: (eventId: string) => void;
}) {
  const sanitizedVarName = varName.replace(/[^a-zA-Z0-9_-]/g, '_');

  return (
    <div 
      id={`cross-request-var-${sanitizedVarName}`}
      style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        gap: '8px', 
        background: 'var(--color-canvas-subtle, #161b22)', 
        padding: '12px 14px', 
        borderRadius: '6px', 
        border: '1px solid var(--color-border-default, #30363d)' 
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontWeight: 'bold', color: 'var(--color-done-fg, #a371f7)', fontFamily: 'monospace', fontSize: '14px' }}>
            {varName}
          </span>
          <span style={{ background: 'var(--color-neutral-muted, rgba(110, 118, 129, 0.4))', color: 'var(--color-fg-muted, #8b949e)', borderRadius: '10px', padding: '1px 8px', fontSize: '11px', fontWeight: 500 }}>
            {occs.length} {occs.length === 1 ? 'occurrence' : 'occurrences'}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {occs.map((occ, i) => {
          const isCurrent = occ.eventId === currentEvtId;
          const btnId = `cross-request-btn-${sanitizedVarName}-${occ.eventId}`;

          return (
            <div 
              key={i} 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                gap: '10px',
                background: isCurrent ? 'var(--color-canvas-default, #0d1117)' : 'transparent',
                padding: '6px 10px',
                borderRadius: '4px',
                border: isCurrent ? '1px solid var(--color-accent-emphasis, #1f6feb)' : '1px solid transparent'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                <span style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--color-fg-muted, #8b949e)', flexShrink: 0 }}>
                  #{occ.eventId}
                </span>
                <span style={{ fontFamily: 'monospace', fontSize: '12px', color: 'var(--color-accent-fg, #58a6ff)', wordBreak: 'break-all' }}>
                  {occ.path}
                </span>
              </div>

              <button
                id={btnId}
                onClick={() => onJumpToEvent?.(occ.eventId)}
                disabled={isCurrent}
                style={{ 
                  background: isCurrent ? 'var(--color-accent-emphasis, #1f6feb)' : 'var(--color-canvas-default, #0d1117)', 
                  border: `1px solid ${isCurrent ? 'var(--color-accent-emphasis, #1f6feb)' : 'var(--color-border-default, #30363d)'}`, 
                  borderRadius: '12px', 
                  padding: '3px 10px', 
                  fontSize: '11px', 
                  cursor: isCurrent ? 'default' : 'pointer', 
                  color: isCurrent ? 'var(--color-fg-on-emphasis, #ffffff)' : 'var(--color-fg-default, #c9d1d9)', 
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  flexShrink: 0,
                  fontWeight: 500,
                  transition: 'all 0.15s ease'
                }}
              >
                {isCurrent ? (
                  <>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle></svg>
                    <span>Current Request</span>
                  </>
                ) : (
                  <>
                    <span>Jump to Request</span>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"></path><path d="M12 5l7 7-7 7"></path></svg>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function VariablesPanel({ evt, linkRegistry, onJumpToEvent }: VariablesPanelProps) {
  const localVars = linkRegistry?.localLinks[evt.id] || [];
  const activeGlobals = new Map<string, { eventId: string; path: string; type: 'positive' | 'negative' }[]>();

  if (linkRegistry) {
    for (const [varName, occs] of Object.entries(linkRegistry.globalVariables)) {
      if (occs.some(o => o.eventId === evt.id)) {
        activeGlobals.set(varName, occs);
      }
    }
  }

  const hasContent = localVars.length > 0 || activeGlobals.size > 0;

  if (!hasContent) {
    return (
      <div style={{ padding: '30px 20px', textAlign: 'center', color: 'var(--color-fg-muted, #8b949e)' }}>
        <p style={{ margin: 0, fontSize: '13px' }}>No linked variables or assertions registered for this request.</p>
        <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--color-fg-subtle, #6e7681)' }}>
          Requests can define relationships via <code>x-link</code> headers (e.g. <code>request.body.id &lt;=&gt; $ID</code>).
        </p>
      </div>
    );
  }

  return (
    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {localVars.length > 0 && (
        <div id="local-assertions" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontWeight: 600, fontSize: '12px', color: 'var(--color-fg-default, #c9d1d9)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
            <span>LOCAL ASSERTIONS ({localVars.length})</span>
          </div>

          <div style={{ border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-canvas-subtle, #161b22)', borderBottom: '1px solid var(--color-border-default, #30363d)', fontSize: '11px', color: 'var(--color-fg-muted, #8b949e)', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px', fontWeight: 600 }}>LHS Expression</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600, textAlign: 'center', width: '90px' }}>Relation</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600 }}>RHS Expression</th>
                </tr>
              </thead>
              <tbody>
                {localVars.map((link, i) => (
                  <LocalAssertionRow key={i} link={link} index={i} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeGlobals.size > 0 && (
        <div id="cross-request-variables" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontWeight: 600, fontSize: '12px', color: 'var(--color-fg-default, #c9d1d9)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
            <span>CROSS-REQUEST VARIABLES ({activeGlobals.size})</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {Array.from(activeGlobals.entries()).map(([varName, occs]) => (
              <GlobalVariableCard
                key={varName}
                varName={varName}
                occs={occs}
                currentEvtId={evt.id}
                onJumpToEvent={onJumpToEvent}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
