import { useState } from 'react';

// ── CopyablePre ────────────────────────────────────────────────────────────

export function CopyablePre({ text, title }: { text: string; title?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {title && (
        <div style={{ fontWeight: 'bold', fontSize: '11px', color: 'var(--color-fg-muted, #8b949e)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {title}
        </div>
      )}
      <div style={{ position: 'absolute', top: title ? '25px' : '5px', right: '10px' }}>
        <button
          onClick={handleCopy}
          style={{
            background: 'var(--color-btn-bg, #21262d)',
            border: '1px solid var(--color-btn-border, #30363d)',
            borderRadius: '4px',
            padding: '2px 8px',
            fontSize: '11px',
            cursor: 'pointer',
            color: copied ? 'var(--color-icon-success, #3fb950)' : 'var(--color-btn-text, #c9d1d9)',
            fontWeight: copied ? 'bold' : 'normal',
          }}
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre style={{
        margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'monospace',
        fontSize: '12px', color: 'var(--color-fg-default, #c9d1d9)', background: 'var(--color-canvas-subtle, #161b22)',
        padding: '12px', borderRadius: '4px', border: '1px solid var(--color-border-default, #30363d)',
        maxHeight: '600px', overflowY: 'auto',
      }}>
        {text}
      </pre>
    </div>
  );
}
