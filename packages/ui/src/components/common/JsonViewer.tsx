import { useState, useRef, useCallback } from 'react';
import { CopyablePre } from './CopyablePre';

export type LinkType = 'positive' | 'negative';

export interface ActiveLink {
  pathPattern: string;
  type: LinkType;
  varName?: string;
}

// ── Pure helpers ───────────────────────────────────────────────────────────

type QueryResult = { ok: true; result: string } | { ok: false; error: string };

function tryParseJson(text: string): { ok: true; data: unknown } | { ok: false } {
  try { return { ok: true, data: JSON.parse(text) }; }
  catch { return { ok: false }; }
}

function evalQuery(expr: string, data: unknown): QueryResult {
  try {
    const fn = new Function('data', '$', `"use strict"; return (${expr});`);
    const raw = fn(data, data);
    const result = raw === undefined ? 'undefined' : typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
    return { ok: true, result };
  } catch (e: any) {
    return { ok: false, error: String(e?.message ?? e) };
  }
}

// ── Custom hook ────────────────────────────────────────────────────────────

function useJsonQuery(data: unknown) {
  const [queryOpen, setQueryOpen]   = useState(false);
  const [queryExpr, setQueryExpr]   = useState('');
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const openQuery = useCallback(() => {
    setQueryOpen(true);
    setQueryExpr('');
    setQueryResult(null);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  const closeQuery = useCallback(() => {
    setQueryOpen(false);
    setQueryExpr('');
    setQueryResult(null);
  }, []);

  const runQuery = useCallback(() => {
    if (!queryExpr.trim()) { setQueryResult(null); return; }
    setQueryResult(evalQuery(queryExpr.trim(), data));
  }, [queryExpr, data]);

  const handleChange = useCallback((value: string) => {
    setQueryExpr(value);
    setQueryResult(null);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter')  runQuery();
    if (e.key === 'Escape') closeQuery();
  }, [runQuery, closeQuery]);

  const toggleQuery = useCallback(() => {
    if (queryOpen) closeQuery(); else openQuery();
  }, [queryOpen, openQuery, closeQuery]);

  return { queryOpen, queryExpr, queryResult, inputRef, toggleQuery, runQuery, handleChange, handleKeyDown };
}

function useCopyFlash(text: string) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }, [text]);
  return { copied, copy };
}

// ── Small render-only sub-components ───────────────────────────────────────

function QueryResultSuccess({ result, onCopy, copied }: { result: string; onCopy: () => void; copied: boolean }) {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <span style={{ fontSize: '10px', color: 'var(--color-success-fg, #3fb950)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Result</span>
        <button
          onClick={onCopy}
          style={{ background: 'none', border: '1px solid var(--color-border-default, #30363d)', borderRadius: '4px', padding: '1px 7px', fontSize: '10px', cursor: 'pointer', color: copied ? 'var(--color-icon-success, #3fb950)' : 'var(--color-fg-muted, #8b949e)' }}
        >
          {copied ? 'Copied!' : 'Copy result'}
        </button>
      </div>
      <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'monospace', fontSize: '12px', color: 'var(--color-fg-default, #c9d1d9)', background: 'var(--color-canvas-default, #0d1117)', padding: '8px 10px', borderRadius: '4px', border: '1px solid var(--color-success-fg, #3fb950)', maxHeight: '300px', overflowY: 'auto' }}>
        {result}
      </pre>
    </>
  );
}

function QueryResultError({ error }: { error: string }) {
  return (
    <div style={{ fontFamily: 'monospace', fontSize: '12px', color: 'var(--color-danger-fg, #f85149)', background: 'var(--color-danger-subtle, rgba(248, 81, 73, 0.1))', border: '1px solid var(--color-danger-fg, #f85149)', borderRadius: '4px', padding: '6px 10px' }}>
      ⚠ {error}
    </div>
  );
}

function QueryResultView({ result, onCopyResult }: { result: QueryResult; onCopyResult: () => void; }) {
  const { copied, copy } = useCopyFlash(result.ok ? result.result : '');
  const handleCopy = useCallback(() => { copy(); onCopyResult(); }, [copy, onCopyResult]);
  if (!result.ok) return <QueryResultError error={result.error} />;
  return <QueryResultSuccess result={result.result} onCopy={handleCopy} copied={copied} />;
}

function QueryBar({ queryExpr, queryResult, inputRef, onRun, onChange, onKeyDown }: {
  queryExpr: string;
  queryResult: QueryResult | null;
  inputRef: React.RefObject<HTMLInputElement>;
  onRun: () => void;
  onChange: (v: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  const hasExpr = queryExpr.trim().length > 0;
  const noop = useCallback(() => {}, []);

  return (
    <div style={{ background: 'var(--color-canvas-subtle, #161b22)', border: '1px solid var(--color-border-default, #30363d)', borderRadius: '4px', padding: '8px 10px', marginBottom: '6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ fontSize: '10px', color: 'var(--color-fg-muted, #8b949e)', letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 'bold' }}>
        JavaScript Query — <code style={{ textTransform: 'none', fontWeight: 'normal', fontSize: '11px' }}>data</code> or <code style={{ textTransform: 'none', fontWeight: 'normal', fontSize: '11px' }}>$</code> = parsed JSON · Enter to run · Esc to close
      </div>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        <span style={{ fontFamily: 'monospace', fontSize: '13px', color: 'var(--color-accent-fg, #58a6ff)', flexShrink: 0 }}>&gt;</span>
        <input
          ref={inputRef}
          value={queryExpr}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="data.items?.length  |  $.users.find(u => u.id === 1)  |  Object.keys(data)"
          spellCheck={false}
          style={{ flex: 1, fontFamily: 'monospace', fontSize: '12px', padding: '4px 8px', borderRadius: '4px', border: '1px solid var(--color-border-default, #30363d)', background: 'var(--color-canvas-default, #0d1117)', color: 'var(--color-fg-default, #c9d1d9)', outline: 'none' }}
        />
        <button
          onClick={onRun}
          disabled={!hasExpr}
          style={{ background: 'var(--color-accent-emphasis, #1f6feb)', border: 'none', borderRadius: '4px', padding: '4px 12px', fontSize: '11px', cursor: hasExpr ? 'pointer' : 'default', color: 'var(--color-fg-on-emphasis, #ffffff)', opacity: hasExpr ? 1 : 0.5, flexShrink: 0 }}
        >
          Run
        </button>
      </div>
      {queryResult && <QueryResultView result={queryResult} onCopyResult={noop} />}
    </div>
  );
}

// ── JsonViewer ─────────────────────────────────────────────────────────────
// Falls back to plain CopyablePre for non-JSON text.

export function JsonViewer({ text, title, activeLinks = [] }: { text: string; title?: string; activeLinks?: ActiveLink[] }) {
  const parsed = tryParseJson(text);
  if (!parsed.ok) return <CopyablePre text={text} title={title} />;
  return <JsonQueryPanel text={text} title={title} data={parsed.data} activeLinks={activeLinks} />;
}

// ── JsonTree (Recursive renderer for highlighting) ─────────────────────────

function normalizePattern(pattern: string): string[] {
  return pattern
    .replace(/\["([^"]+)"\]/g, '.$1')
    .replace(/\['([^']+)'\]/g, '.$1')
    .replace(/\[(\d+)\]/g, '.$1')
    .replace(/\[\*\]/g, '.*')
    .split('.')
    .filter(Boolean);
}

function matchPath(patternParts: string[], path: string[]): boolean {
  if (patternParts.length !== path.length) return false;
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i] !== '*' && patternParts[i] !== path[i]) return false;
  }
  return true;
}

function JsonNode({ value, path, links }: { value: any, path: string[], links: { patternParts: string[], type: LinkType, varName?: string }[] }) {
  const match = links.find(l => matchPath(l.patternParts, path));
  
  let content;
  if (value === null) content = <span style={{ color: 'var(--color-danger-fg, #f85149)' }}>null</span>;
  else if (typeof value === 'boolean') content = <span style={{ color: 'var(--color-danger-fg, #f85149)' }}>{value.toString()}</span>;
  else if (typeof value === 'number') content = <span style={{ color: 'var(--color-attention-fg, #d29922)' }}>{value}</span>;
  else if (typeof value === 'string') content = <span style={{ color: 'var(--color-success-fg, #3fb950)' }}>"{value}"</span>;
  else if (Array.isArray(value)) {
    if (value.length === 0) content = <span>[]</span>;
    else content = (
      <span>
        [
        <div style={{ paddingLeft: '16px' }}>
          {value.map((v, i) => <div key={i}><JsonNode value={v} path={[...path, String(i)]} links={links} />{i < value.length - 1 ? ',' : ''}</div>)}
        </div>
        ]
      </span>
    );
  } else if (typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 0) content = <span>{'{'} {'}'}</span>;
    else content = (
      <span>
        {'{'}
        <div style={{ paddingLeft: '16px' }}>
          {keys.map((k, i) => (
            <div key={k}>
              <span style={{ color: 'var(--color-accent-fg, #58a6ff)' }}>"{k}"</span>: <JsonNode value={value[k]} path={[...path, k]} links={links} />{i < keys.length - 1 ? ',' : ''}
            </div>
          ))}
        </div>
        {'}'}
      </span>
    );
  }

  if (match) {
    const bg = match.type === 'positive' ? 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))' : 'var(--color-danger-subtle, rgba(248, 81, 73, 0.15))';
    const color = match.type === 'negative' ? 'var(--color-danger-fg, #f85149)' : undefined;
    
    return (
      <span 
        style={{ background: bg, color, cursor: 'pointer', borderRadius: '4px', padding: '2px 4px', border: '1px solid transparent', transition: 'all 0.2s' }} 
        title={match.varName ? `Linked to ${match.varName} - Click to see details` : 'Linked Variable - Click to see details'}
        onClick={(e) => {
          e.stopPropagation();
          window.dispatchEvent(new CustomEvent('expand-link-summary'));
        }}
        onMouseOver={(e) => e.currentTarget.style.borderColor = 'currentColor'}
        onMouseOut={(e) => e.currentTarget.style.borderColor = 'transparent'}
      >
        {content}
      </span>
    );
  }
  return content;
}

// ── JsonQueryPanel ─────────────────────────────────────────────────────────

function JsonQueryPanel({ text, title, data, activeLinks = [] }: { text: string; title?: string; data: unknown; activeLinks?: ActiveLink[] }) {
  const { queryOpen, queryExpr, queryResult, inputRef, toggleQuery, runQuery, handleChange, handleKeyDown } = useJsonQuery(data);
  const { copied, copy } = useCopyFlash(text);

  const parsedLinks = activeLinks.map(l => ({ ...l, patternParts: normalizePattern(l.pathPattern) }));

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {title && (
        <div style={{ fontWeight: 'bold', fontSize: '11px', color: 'var(--color-fg-muted, #8b949e)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {title}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', justifyContent: 'flex-end' }}>
        <button
          onClick={toggleQuery}
          title="Run a JavaScript expression against the JSON (data / $)"
          style={{ background: queryOpen ? 'var(--color-accent-emphasis, #1f6feb)' : 'var(--color-btn-bg, #21262d)', border: `1px solid ${queryOpen ? 'var(--color-accent-emphasis, #1f6feb)' : 'var(--color-btn-border, #30363d)'}`, borderRadius: '4px', padding: '2px 8px', fontSize: '11px', cursor: 'pointer', color: queryOpen ? 'var(--color-fg-on-emphasis, #ffffff)' : 'var(--color-btn-text, #c9d1d9)', display: 'flex', alignItems: 'center', gap: '4px', fontFamily: 'monospace' }}
        >
          <span style={{ fontSize: '12px' }}>ƒ</span> JS Query
        </button>
        <button
          onClick={copy}
          style={{ background: 'var(--color-btn-bg, #21262d)', border: '1px solid var(--color-btn-border, #30363d)', borderRadius: '4px', padding: '2px 8px', fontSize: '11px', cursor: 'pointer', color: copied ? 'var(--color-icon-success, #3fb950)' : 'var(--color-btn-text, #c9d1d9)', fontWeight: copied ? 'bold' : 'normal' }}
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>

      {queryOpen && (
        <QueryBar queryExpr={queryExpr} queryResult={queryResult} inputRef={inputRef} onRun={runQuery} onChange={handleChange} onKeyDown={handleKeyDown} />
      )}

      <div style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'monospace', fontSize: '12px', color: 'var(--color-fg-default, #c9d1d9)', background: 'var(--color-canvas-subtle, #161b22)', padding: '12px', borderRadius: '4px', border: '1px solid var(--color-border-default, #30363d)', maxHeight: '600px', overflowY: 'auto' }}>
        {activeLinks.length > 0 ? (
          <JsonNode value={data} path={[]} links={parsedLinks} />
        ) : (
          <pre style={{ margin: 0 }}>{text}</pre>
        )}
      </div>
    </div>
  );
}
