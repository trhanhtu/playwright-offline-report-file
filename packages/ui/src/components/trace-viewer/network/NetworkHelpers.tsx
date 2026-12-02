import React, { useState } from 'react';

export function MutedItalic({ children }: { children: React.ReactNode }) {
  return <div style={{ color: 'var(--color-fg-muted, #8b949e)', fontStyle: 'italic' }}>{children}</div>;
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontWeight: 'bold', fontSize: '11px', color: 'var(--color-fg-muted, #8b949e)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
      {children}
    </div>
  );
}

export function ExpandableSection({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  const [expanded, setExpanded] = useState(true);
  return (
    <div className={`expandable ${expanded ? 'expanded' : ''}`} style={{ flex: 'none', borderBottom: '1px solid var(--color-border-default, #30363d)' }}>
      <div 
        className="expandable-title" 
        onClick={() => setExpanded(!expanded)}
        style={{ padding: '6px 12px', fontWeight: 'bold', background: 'var(--color-canvas-subtle, #161b22)', fontSize: '12px', color: 'var(--color-fg-muted, #8b949e)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
      >
        <span style={{ marginRight: '6px', transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.1s', display: 'inline-block' }}>▶</span>
        <span className="network-request-details-header" style={{ color: 'var(--color-fg-default, #c9d1d9)' }}>
          {title}
          {count !== undefined && <span className="network-request-details-header-count" style={{ color: 'var(--color-fg-muted, #8b949e)', fontWeight: 'normal' }}> × {count}</span>}
        </span>
      </div>
      {expanded && <div className="expandable-content" style={{ padding: '8px 12px' }}>{children}</div>}
    </div>
  );
}

export function QueryParamPair({ pair, amp }: { pair: string; amp: boolean }) {
  const eqIdx = pair.indexOf('=');
  const ampEl = amp ? <span style={{ color: 'var(--color-attention-fg, #d29922)' }}>&amp;</span> : null;
  
  if (eqIdx === -1) {
    return <><span style={{ color: 'var(--color-success-fg, #3fb950)' }}>{pair}</span>{ampEl}</>;
  }
  
  return (
    <>
      <span style={{ color: 'var(--color-success-fg, #3fb950)' }}>{pair.substring(0, eqIdx)}</span>
      <span style={{ color: 'var(--color-fg-muted, #8b949e)' }}>=</span>
      <span>{pair.substring(eqIdx + 1)}</span>
      {ampEl}
    </>
  );
}

export function RenderUrl({ urlPath, urlQuery, isError }: { urlPath: string; urlQuery: string; isError: boolean }) {
  if (!urlQuery || isError) {
    return <>{urlPath + urlQuery}</>;
  }
  
  const paramsStr = urlQuery.substring(1);
  if (!paramsStr) {
    return <>{urlPath}<span style={{ color: 'var(--color-attention-fg, #d29922)' }}>?</span></>;
  }
  
  const pairs = paramsStr.split('&');
  return (
    <>
      {urlPath}
      <span style={{ color: 'var(--color-attention-fg, #d29922)' }}>?</span>
      {pairs.map((pair, idx) => (
        <React.Fragment key={idx}>
          <QueryParamPair pair={pair} amp={idx < pairs.length - 1} />
        </React.Fragment>
      ))}
    </>
  );
}
