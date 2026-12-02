import React from 'react';

export const GlobalHeader: React.FC = () => {
  const state = (typeof window !== 'undefined' ? window.__OFFLINE_REPORT_STATE__ : undefined) || {};
  const createdAt = state.createdAt ? new Date(state.createdAt) : new Date();
  const duration = typeof state.duration === 'number' ? state.duration : 0;
  const projectRoot = (state.projectRoot as string) || 'Playwright Offline Report';

  const formattedDuration = duration
    ? (() => {
        const totalSeconds = Math.floor(duration / 1000);
        const m = Math.floor(totalSeconds / 60);
        const s = totalSeconds % 60;
        const ms = duration % 1000;
        if (m > 0) return `${m}m ${s}s`;
        if (s > 0) return `${s}.${Math.floor(ms / 100)}s`;
        return `${duration}ms`;
      })()
    : '0s';

  return (
    <div className="header-view">
      <div className="hbox header-superheader" style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--color-border-muted)' }}>
        <div className="test-file-header-info">
          <div data-testid="project-name" style={{ fontWeight: 600, fontSize: '15px', color: 'var(--color-fg-default)' }}>
            {projectRoot}
          </div>
        </div>
        <div style={{ flex: '1 1 auto' }}></div>
        <div data-testid="overall-time" style={{ marginRight: '16px', color: 'var(--color-fg-muted)', fontSize: '13px' }}>
          {createdAt.toLocaleString()}
        </div>
        <div data-testid="overall-duration" style={{ color: 'var(--color-fg-muted)', fontSize: '13px' }}>
          Total duration: <strong>{formattedDuration}</strong>
        </div>
      </div>
    </div>
  );
};
