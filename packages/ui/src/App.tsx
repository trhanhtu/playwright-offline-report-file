import React, { useState } from 'react';
import { useApp } from './hooks/useApp';
import { HeaderNav } from './components/HeaderNav';
import { GlobalHeader } from './components/GlobalHeader';

export const App: React.FC = () => {
  const {
    isReady,
    error,
    stats,
    filter,
    setFilter,
    searchQuery,
    setSearchQuery,
    filteredTests,
    expandedTestId,
  } = useApp();

  const [isDeepSearch, setIsDeepSearch] = useState(false);
  const [isSearchExpanded, setIsSearchExpanded] = useState(true);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-canvas-default)', color: 'var(--color-fg-default)' }}>
      <GlobalHeader />
      <HeaderNav
        stats={stats}
        filter={filter}
        setFilter={setFilter}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        isDeepSearch={isDeepSearch}
        setIsDeepSearch={setIsDeepSearch}
        isDetailView={!!expandedTestId}
        isSearchExpanded={isSearchExpanded}
        setIsSearchExpanded={setIsSearchExpanded}
      />
      <main style={{ flex: 1, padding: '16px', overflow: 'auto' }}>
        {error ? (
          <div style={{ color: 'var(--color-danger-fg)', padding: '16px', border: '1px solid var(--color-danger-emphasis)', borderRadius: '6px' }}>
            <strong>Error:</strong> {error}
          </div>
        ) : !isReady ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '200px', color: 'var(--color-fg-muted)' }}>
            Loading report data...
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: '12px', color: 'var(--color-fg-muted)', fontSize: '13px' }}>
              Showing {filteredTests.length} of {stats.all} tests
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filteredTests.map((test) => (
                <div
                  key={test.test_id}
                  style={{
                    padding: '10px 14px',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: '6px',
                    backgroundColor: 'var(--color-canvas-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 500 }}>{test.title}</span>
                    <span style={{ fontSize: '12px', color: 'var(--color-fg-muted)' }}>{test.file_name}</span>
                  </div>
                  <span style={{ fontSize: '12px', textTransform: 'uppercase', fontWeight: 600 }}>{test.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
