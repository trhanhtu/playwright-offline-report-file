import React from 'react';
import { useApp } from './hooks/useApp';

export const App: React.FC = () => {
  const { isReady, error, reportState, stats } = useApp();

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-canvas-default)', color: 'var(--color-fg-default)' }}>
      <header style={{ padding: '16px', borderBottom: '1px solid var(--color-border-default)' }}>
        <h1 style={{ fontSize: '20px', margin: 0, fontWeight: 600 }}>Playwright Offline Report</h1>
        {reportState && (
          <div style={{ fontSize: '12px', color: 'var(--color-fg-muted)', marginTop: '4px' }}>
            Version: {reportState.version} | Chunks: {reportState.totalChunks} | Created: {reportState.createdAt}
          </div>
        )}
      </header>
      <main style={{ flex: 1, padding: '16px' }}>
        {error ? (
          <div style={{ color: 'var(--color-danger-fg)', padding: '16px', border: '1px solid var(--color-danger-emphasis)', borderRadius: '6px' }}>
            <strong>Error:</strong> {error}
          </div>
        ) : !isReady ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '200px', color: 'var(--color-fg-muted)' }}>
            Loading and decompressing database chunks...
          </div>
        ) : (
          <div>
            <h3>Report Loaded Successfully</h3>
            <p>Total tests: {stats.all} (Passed: {stats.passed}, Failed: {stats.failed}, Flaky: {stats.flaky}, Skipped: {stats.skipped})</p>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
