import React from 'react';

// Extend the Window interface for our injected state
declare global {
  interface Window {
    __OFFLINE_REPORT_STATE__?: {
      version?: string;
      createdAt?: string;
      totalChunks?: number;
      compressedSize?: number;
      uncompressedSize?: number;
      chunkPrefix?: string;
      [key: string]: unknown;
    };
  }
}

export const App: React.FC = () => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-canvas-default)', color: 'var(--color-fg-default)' }}>
      <header style={{ padding: '16px', borderBottom: '1px solid var(--color-border-default)' }}>
        <h1 style={{ fontSize: '20px', margin: 0, fontWeight: 600 }}>Playwright Offline Report</h1>
      </header>
      <main style={{ flex: 1, padding: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--color-fg-muted)' }}>
          Playwright Offline Report Viewer Initializing...
        </div>
      </main>
    </div>
  );
};

export default App;
