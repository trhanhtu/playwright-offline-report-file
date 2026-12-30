import React, { useState } from 'react';
import { useNetworkScriptGenerator } from '../../hooks/useNetworkScriptGenerator';

interface GenerateScriptButtonProps {
  filteredEvents: any[];
  actions?: any[];
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>;
}

export const GenerateScriptButton: React.FC<GenerateScriptButtonProps> = ({
  filteredEvents,
  actions = [],
  queryResource
}) => {
  const { isGenerating, generateScript } = useNetworkScriptGenerator(queryResource);
  const [format, setFormat] = useState<'fetch' | 'playwright'>('fetch');

  const handleGenerate = () => {
    if (filteredEvents.length === 0) {
      alert("No network events match the current filter.");
      return;
    }
    generateScript(filteredEvents, actions, format);
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: 'auto', flexShrink: 0 }}>
      <select
        value={format}
        onChange={(e) => setFormat(e.target.value as 'fetch' | 'playwright')}
        disabled={isGenerating}
        style={{
          background: 'var(--color-canvas-default, #0d1117)',
          border: '1px solid var(--color-border-default, #30363d)',
          borderRadius: '4px',
          color: 'var(--color-fg-default, #c9d1d9)',
          padding: '3px 6px',
          fontSize: '11px',
          cursor: isGenerating ? 'not-allowed' : 'pointer',
        }}
        title="Script Replay Format"
      >
        <option value="fetch">Fetch (Node.js)</option>
        <option value="playwright">Playwright API</option>
      </select>
      <button
        onClick={handleGenerate}
        disabled={isGenerating}
        style={{
          background: isGenerating ? 'var(--color-neutral-muted, rgba(110, 118, 129, 0.4))' : 'var(--color-btn-primary-bg, #238636)',
          border: '1px solid var(--color-btn-primary-border, rgba(240, 246, 252, 0.1))',
          borderRadius: '6px',
          padding: '4px 12px',
          fontSize: '12px',
          fontWeight: 'bold',
          cursor: isGenerating ? 'not-allowed' : 'pointer',
          color: isGenerating ? 'var(--color-fg-muted, #8b949e)' : 'var(--color-btn-primary-text, #ffffff)',
          whiteSpace: 'nowrap',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        {isGenerating && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ animation: 'spin 1s linear infinite' }}>
            <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="12" />
          </svg>
        )}
        <span>{isGenerating ? 'Generating...' : 'Generate API Script'}</span>
      </button>
    </div>
  );
};
