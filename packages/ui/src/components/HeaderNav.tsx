import React, { useState, useEffect } from 'react';
import { StatusIcon } from './common/StatusIcon';
import { useDebounce } from '../hooks/useDebounce';

export interface HeaderNavProps {
  stats: {
    all: number;
    passed: number;
    failed: number;
    flaky: number;
    skipped: number;
  };
  filter: string | null;
  setFilter: (filter: string | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  isDeepSearch?: boolean;
  setIsDeepSearch?: (enabled: boolean) => void;
  isSearching?: boolean;
  isDetailView?: boolean;
  isSearchExpanded?: boolean;
  setIsSearchExpanded?: (expanded: boolean) => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  stats,
  filter,
  setFilter,
  searchQuery,
  setSearchQuery,
  isDeepSearch = false,
  setIsDeepSearch,
  isSearching = false,
  isSearchExpanded = true,
  setIsSearchExpanded,
}) => {
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const debouncedSearch = useDebounce(localSearch, 150);

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (debouncedSearch !== searchQuery) {
      setSearchQuery(debouncedSearch);
    }
  }, [debouncedSearch, setSearchQuery, searchQuery]);

  return (
    <div id="header-nav-container" className="pt-3" style={{ padding: '8px 16px', borderBottom: '1px solid var(--color-border-default)' }}>
      <div id="header-filter-nav" className="header-view-status-container ml-2 pl-2 d-flex" style={{ marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <nav style={{ display: 'flex', gap: '4px' }}>
          <a
            id="filter-all"
            className={`subnav-item ${!filter ? 'selected' : ''}`}
            onClick={() => setFilter(null)}
            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <span className="subnav-item-label">All</span>
            <span className="d-inline counter">{stats.all}</span>
          </a>
          <a
            id="filter-passed"
            className={`subnav-item ${filter === 'passed' ? 'selected' : ''}`}
            onClick={() => setFilter('passed')}
            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <StatusIcon status="passed" />
            <span className="subnav-item-label">Passed</span>
            <span className="d-inline counter">{stats.passed}</span>
          </a>
          <a
            id="filter-failed"
            className={`subnav-item ${filter === 'failed' ? 'selected' : ''}`}
            onClick={() => setFilter('failed')}
            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <StatusIcon status="failed" />
            <span className="subnav-item-label">Failed</span>
            <span className="d-inline counter">{stats.failed}</span>
          </a>
          <a
            id="filter-flaky"
            className={`subnav-item ${filter === 'flaky' ? 'selected' : ''}`}
            onClick={() => setFilter('flaky')}
            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <StatusIcon status="flaky" />
            <span className="subnav-item-label">Flaky</span>
            <span className="d-inline counter">{stats.flaky}</span>
          </a>
          <a
            id="filter-skipped"
            className={`subnav-item ${filter === 'skipped' ? 'selected' : ''}`}
            onClick={() => setFilter('skipped')}
            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <StatusIcon status="skipped" />
            <span className="subnav-item-label">Skipped</span>
            <span className="d-inline counter">{stats.skipped}</span>
          </a>
        </nav>
      </div>

      <div className="hbox" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {isSearchExpanded !== false ? (
          <>
            <form id="search-form" className="subnav-search" style={{ flex: 1, position: 'relative' }} onSubmit={(e) => e.preventDefault()}>
              <svg aria-hidden="true" height="16" viewBox="0 0 16 16" version="1.1" width="16" className="octicon subnav-search-icon" style={{ position: 'absolute', top: '10px', left: '10px', color: 'var(--color-fg-muted)' }}>
                <path fillRule="evenodd" d="M11.5 7a4.499 4.499 0 11-8.998 0A4.499 4.499 0 0111.5 7zm-.82 4.74a6 6 0 111.06-1.06l3.04 3.04a.75.75 0 11-1.06 1.06l-3.04-3.04z" />
              </svg>
              <input
                id="search-input"
                spellCheck="false"
                className="form-control subnav-search-input input-contrast width-full"
                aria-label="Search tests"
                placeholder="Search tests..."
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                style={{ width: '100%', paddingLeft: '32px', boxSizing: 'border-box' }}
              />
            </form>
            {setIsDeepSearch && (
              <label id="deep-search-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--color-fg-muted)', cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none' }}>
                <input
                  id="deep-search-checkbox"
                  type="checkbox"
                  checked={isDeepSearch}
                  onChange={(e) => setIsDeepSearch(e.target.checked)}
                />
                <span title="Search inside console logs and error messages (SQL query)">Deep search</span>
                {isSearching && (
                  <span style={{ fontSize: '11px', color: 'var(--color-accent-fg)' }}>searching...</span>
                )}
              </label>
            )}
            {setIsSearchExpanded && (
              <button
                onClick={() => setIsSearchExpanded(false)}
                title="Collapse search"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-fg-muted)', padding: '4px', display: 'flex', alignItems: 'center' }}
              >
                <svg aria-hidden="true" height="16" viewBox="0 0 16 16" version="1.1" width="16" className="octicon">
                  <path d="M4.22 8.78a.75.75 0 0 1 0-1.06l3.25-3.25a.75.75 0 0 1 1.06 1.06L6.06 8l2.47 2.47a.75.75 0 0 1-1.06 1.06l-3.25-3.25zm5.5-4.31a.75.75 0 0 1 1.06 0l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06-1.06L12.19 8l-2.47-2.47a.75.75 0 0 1 0-1.06z" />
                </svg>
              </button>
            )}
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={() => setIsSearchExpanded?.(true)}
              title="Expand search"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-fg-muted)', padding: '4px', display: 'flex', alignItems: 'center' }}
            >
              <svg aria-hidden="true" height="16" viewBox="0 0 16 16" version="1.1" width="16" className="octicon">
                <path fillRule="evenodd" d="M11.5 7a4.499 4.499 0 11-8.998 0A4.499 4.499 0 0111.5 7zm-.82 4.74a6 6 0 111.06-1.06l3.04 3.04a.75.75 0 11-1.06 1.06l-3.04-3.04z" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
