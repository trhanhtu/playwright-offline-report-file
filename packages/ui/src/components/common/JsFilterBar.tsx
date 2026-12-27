import React from 'react';

export interface JsFilterBarProps {
  expr: string;
  error: string | null;
  placeholder: string;
  onChange: (value: string) => void;
  onClear: () => void;
  resultCount: number;
  totalCount: number;
}

export const JsFilterBar: React.FC<JsFilterBarProps> = ({
  expr,
  error,
  placeholder,
  onChange,
  onClear,
  resultCount,
  totalCount,
}) => {
  const hasExpr = expr.trim().length > 0;
  const isFiltered = hasExpr && resultCount !== totalCount;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {/* Monospace JS function prompt */}
        <span style={{ fontFamily: 'monospace', fontSize: '13px', color: 'var(--color-accent-fg)', flexShrink: 0 }}>ƒ</span>
        <div style={{ flex: 1, position: 'relative' }}>
          <input
            type="text"
            spellCheck={false}
            value={expr}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              fontFamily: 'monospace',
              fontSize: '12px',
              padding: '4px 8px',
              borderRadius: '4px',
              border: `1px solid ${error ? 'var(--color-danger-fg)' : 'var(--color-border-default)'}`,
              background: 'var(--color-canvas-default)',
              color: 'var(--color-fg-default)',
              outline: 'none',
            }}
          />
        </div>
        {hasExpr && (
          <button
            onClick={onClear}
            title="Clear filter"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-fg-muted)',
              fontSize: '14px',
              padding: '0 4px',
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        )}
        <span
          style={{
            fontSize: '11px',
            color: isFiltered ? 'var(--color-accent-fg)' : 'var(--color-fg-muted)',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {resultCount} / {totalCount}
        </span>
      </div>
      {error && (
        <div style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--color-danger-fg)', paddingLeft: '20px' }}>
          ⚠ {error}
        </div>
      )}
    </div>
  );
};
