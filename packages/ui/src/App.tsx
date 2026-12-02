import React from 'react';
import { HeaderNav } from './components/HeaderNav';
import { TestList } from './components/TestList';
import { GlobalHeader } from './components/GlobalHeader';
import { TestDetailView } from './components/TestDetailView';
import { useApp } from './hooks/useApp';

const DbError: React.FC<{ error: string }> = ({ error }) => (
  <div className="test-error-container p-3" style={{ border: '1px solid var(--color-danger-emphasis)' }}>
    <h4 style={{ margin: '0 0 10px 0', color: 'var(--color-danger-fg)' }}>Database Error</h4>
    <pre className="test-error-text" style={{ margin: 0 }}>{error}</pre>
  </div>
);

const DbLoading: React.FC = () => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', width: '100%', color: 'var(--color-fg-muted)' }}>
    Loading Database...
  </div>
);

export const App: React.FC = () => {
  const {
    isReady,
    error,
    query,
    filteredTests,
    stats,
    expandedTestId,
    setExpandedTestId,
    expandedTest,
    searchQuery,
    setSearchQuery,
    filter,
    setFilter,
    isDeepSearch,
    setIsDeepSearch,
    isSearching,
    isSearchExpanded,
    setIsSearchExpanded,
  } = useApp();

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-canvas-default)', color: 'var(--color-fg-default)' }}>
      <GlobalHeader />
      <HeaderNav
        stats={stats}
        filter={filter}
        setFilter={setFilter}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        isDeepSearch={isDeepSearch}
        setIsDeepSearch={setIsDeepSearch}
        isSearching={isSearching}
        isDetailView={!!expandedTestId}
        isSearchExpanded={isSearchExpanded}
        setIsSearchExpanded={setIsSearchExpanded}
      />

      <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {error ? (
          <DbError error={error} />
        ) : !isReady ? (
          <DbLoading />
        ) : !expandedTestId ? (
          <TestList
            filteredTests={filteredTests}
            expandedTestId={expandedTestId}
            setExpandedTestId={setExpandedTestId}
            setSearchQuery={setSearchQuery}
          />
        ) : (
          <TestDetailView
            test={expandedTest}
            query={query}
            onClose={() => setExpandedTestId(null)}
          />
        )}
      </main>
    </div>
  );
};

export default App;
