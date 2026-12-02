import { useEffect } from 'react';
import { useDetailPanelActions } from '../../../hooks/useNetworkTabHooks';
import { DETAIL_TABS, type DetailTab } from './networkUtils';
import { HeadersPanel, PayloadPanel, BodyView, QueryParamsPanel } from './NetworkSubPanels';
import { VariablesPanel } from './VariablesPanel';
import type { NetworkLinksRegistry } from '../../../hooks/useNetworkLinks';

export interface NetworkDetailPanelProps {
  evt: any;
  networkDetailTab: DetailTab;
  setNetworkDetailTab: (tab: DetailTab) => void;
  onClose: () => void;
  responseBodyCache: any;
  requestBodyCache: any;
  getRawBodyText: (sha1: string | null) => Promise<string | null>;
  linkRegistry?: NetworkLinksRegistry;
  onJumpToEvent?: (eventId: string) => void;
}

export function NetworkDetailPanel({
  evt,
  networkDetailTab,
  setNetworkDetailTab,
  onClose,
  responseBodyCache,
  requestBodyCache,
  getRawBodyText,
  linkRegistry,
  onJumpToEvent,
}: NetworkDetailPanelProps) {
  const {
    handleCopyCurl,
    handleCopyFetch,
    handleCopyPlaywright,
    handleCopyMarkdown,
    copiedCurl,
    copiedFetch,
    copiedPlaywright,
    copiedMd,
  } = useDetailPanelActions(
    evt,
    requestBodyCache,
    responseBodyCache,
    getRawBodyText,
  );

  const localVars = linkRegistry?.localLinks[evt.id] || [];
  let globalCount = 0;
  if (linkRegistry) {
    for (const occs of Object.values(linkRegistry.globalVariables)) {
      if (occs.some(o => o.eventId === evt.id)) {
        globalCount++;
      }
    }
  }
  const totalCount = localVars.length + globalCount;

  useEffect(() => {
    const handleExpand = () => {
      setNetworkDetailTab('variables');
    };
    window.addEventListener('expand-link-summary', handleExpand);
    return () => {
      window.removeEventListener('expand-link-summary', handleExpand);
    };
  }, [setNetworkDetailTab]);

  return (
    <div className="vbox" style={{ flex: '0 0 50%', borderLeft: '1px solid var(--color-border-default, #30363d)', overflow: 'hidden', minHeight: 0, height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Toolbar */}
      <div className="toolbar" style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--color-border-default, #30363d)', background: 'var(--color-canvas-subtle, #161b22)', flex: 'none', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', height: '100%', alignItems: 'center' }}>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-fg-muted, #8b949e)', padding: '6px 10px', fontSize: '16px' }} title="Close">✕</button>
          <div style={{ display: 'flex', height: '100%' }}>
            {DETAIL_TABS.map(tab => {
              let label: string = tab === 'params' ? 'Params' : tab.charAt(0).toUpperCase() + tab.slice(1);
              if (tab === 'variables' && totalCount > 0) {
                label = `Variables (${totalCount})`;
              }
              const isSelected = networkDetailTab === tab;
              return (
                <div 
                  key={tab} 
                  onClick={() => setNetworkDetailTab(tab)} 
                  className={isSelected ? 'tabbed-pane-tab selected' : 'tabbed-pane-tab'} 
                  style={{
                    cursor: 'pointer',
                    padding: '8px 14px',
                    borderBottom: isSelected ? '2px solid var(--color-accent-emphasis, #1f6feb)' : 'none',
                    fontWeight: isSelected ? 'bold' : 'normal',
                    color: isSelected ? 'var(--color-fg-default, #c9d1d9)' : 'var(--color-fg-muted, #8b949e)',
                    fontSize: '12px',
                  }}
                >
                  <div className="tabbed-pane-tab-label">{label}</div>
                </div>
              );
            })}
          </div>
        </div>
        <div style={{ display: 'flex', height: '100%', alignItems: 'center', paddingRight: '10px', gap: '6px' }}>
          <button 
            onClick={handleCopyCurl} 
            title="Copy as cURL" 
            style={{ 
              background: copiedCurl ? 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))' : 'none', 
              border: `1px solid ${copiedCurl ? 'var(--color-success-fg, #3fb950)' : 'var(--color-border-default, #30363d)'}`, 
              borderRadius: '4px', 
              cursor: 'pointer', 
              padding: '2px 8px', 
              fontSize: '11px', 
              color: copiedCurl ? 'var(--color-success-fg, #3fb950)' : 'var(--color-fg-muted, #8b949e)',
              fontWeight: copiedCurl ? 600 : 'normal',
              transition: 'all 0.15s ease'
            }}
          >
            {copiedCurl ? 'Copied!' : 'cURL'}
          </button>
          <button 
            onClick={handleCopyFetch} 
            title="Copy as Fetch code" 
            style={{ 
              background: copiedFetch ? 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))' : 'none', 
              border: `1px solid ${copiedFetch ? 'var(--color-success-fg, #3fb950)' : 'var(--color-border-default, #30363d)'}`, 
              borderRadius: '4px', 
              cursor: 'pointer', 
              padding: '2px 8px', 
              fontSize: '11px', 
              color: copiedFetch ? 'var(--color-success-fg, #3fb950)' : 'var(--color-fg-muted, #8b949e)',
              fontWeight: copiedFetch ? 600 : 'normal',
              transition: 'all 0.15s ease'
            }}
          >
            {copiedFetch ? 'Copied!' : 'Fetch'}
          </button>
          <button 
            onClick={handleCopyPlaywright} 
            title="Copy as Playwright API request" 
            style={{ 
              background: copiedPlaywright ? 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))' : 'none', 
              border: `1px solid ${copiedPlaywright ? 'var(--color-success-fg, #3fb950)' : 'var(--color-border-default, #30363d)'}`, 
              borderRadius: '4px', 
              cursor: 'pointer', 
              padding: '2px 8px', 
              fontSize: '11px', 
              color: copiedPlaywright ? 'var(--color-success-fg, #3fb950)' : 'var(--color-fg-muted, #8b949e)',
              fontWeight: copiedPlaywright ? 600 : 'normal',
              transition: 'all 0.15s ease'
            }}
          >
            {copiedPlaywright ? 'Copied!' : 'Playwright'}
          </button>
          <button 
            onClick={handleCopyMarkdown} 
            title="Copy Markdown Replay" 
            style={{ 
              background: copiedMd ? 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))' : 'none', 
              border: `1px solid ${copiedMd ? 'var(--color-success-fg, #3fb950)' : 'var(--color-border-default, #30363d)'}`, 
              borderRadius: '4px', 
              cursor: 'pointer', 
              padding: '2px 8px', 
              fontSize: '11px', 
              color: copiedMd ? 'var(--color-success-fg, #3fb950)' : 'var(--color-fg-muted, #8b949e)',
              fontWeight: copiedMd ? 600 : 'normal',
              transition: 'all 0.15s ease'
            }}
          >
            {copiedMd ? 'Copied!' : 'MD'}
          </button>
        </div>
      </div>
      
      {/* Scrollable content */}
      <div style={{ flex: 1, overflow: 'auto', minHeight: 0, background: 'var(--color-canvas-default, #0d1117)' }}>
        {networkDetailTab === 'headers' && <HeadersPanel evt={evt} />}
        {networkDetailTab === 'payload' && <PayloadPanel evt={evt} requestBodyCache={requestBodyCache} kind="request" linkRegistry={linkRegistry} />}
        {networkDetailTab === 'response' && (
          <div style={{ padding: '15px' }}>
            <BodyView evt={evt} cache={responseBodyCache} kind="response" linkRegistry={linkRegistry} />
          </div>
        )}
        {networkDetailTab === 'params' && <QueryParamsPanel evt={evt} linkRegistry={linkRegistry} />}
        {networkDetailTab === 'variables' && (
          <VariablesPanel 
            evt={evt} 
            linkRegistry={linkRegistry} 
            onJumpToEvent={onJumpToEvent} 
          />
        )}
      </div>
    </div>
  );
}
