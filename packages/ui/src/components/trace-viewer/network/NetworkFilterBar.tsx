import { JsFilterBar } from '../../common/JsFilterBar';
import { GenerateScriptButton } from '../GenerateScriptButton';
import { FILTER_TYPES } from './networkUtils';

function TypeFilterPill({ type, active, onClick }: { type: string; active: boolean; onClick: () => void }) {
  return (
    <div
      title={type}
      onClick={onClick}
      style={{
        padding: '2px 10px', cursor: 'pointer', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold',
        whiteSpace: 'nowrap', flexShrink: 0,
        background: active ? 'var(--color-accent-emphasis, #1f6feb)' : 'transparent',
        color: active ? 'var(--color-fg-on-emphasis, #ffffff)' : 'var(--color-fg-muted, #8b949e)',
      }}
    >
      {type}
    </div>
  );
}

export function NetworkFilterBar({
  expr, error, filterType, setFilterType, filteredEvents, networkEvents, actions, queryResource, onExprChange, onExprClear,
  hasXLinks, viewMode, setViewMode,
}: {
  expr: string; error: string | null;
  filterType: string; setFilterType: (v: string) => void;
  filteredEvents: any[]; networkEvents: any[];
  actions?: any[];
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>;
  onExprChange: (v: string) => void;
  onExprClear: () => void;
  hasXLinks?: boolean;
  viewMode?: 'list' | 'flow';
  setViewMode?: (mode: 'list' | 'flow') => void;
}) {
  return (
    <div className="network-filters" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 15px', background: 'var(--color-canvas-subtle, #161b22)', border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px', flexShrink: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div style={{ flex: 1 }}>
          <JsFilterBar
            expr={expr}
            error={error}
            placeholder="evt.status >= 400  |  evt.url.includes('/api/')  |  evt.method === 'POST'"
            onChange={onExprChange}
            onClear={onExprClear}
            resultCount={filteredEvents.length}
            totalCount={networkEvents.length}
          />
        </div>
        {hasXLinks && setViewMode && (
          <div style={{ display: 'inline-flex', border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px', overflow: 'hidden', flexShrink: 0 }}>
            {(['list', 'flow'] as const).map(mode => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  style={{
                    padding: '4px 10px', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer',
                    background: active ? 'var(--color-accent-emphasis, #1f6feb)' : 'var(--color-canvas-default, #0d1117)',
                    color: active ? 'var(--color-fg-on-emphasis, #ffffff)' : 'var(--color-fg-muted, #8b949e)',
                  }}
                >
                  {mode === 'list' ? 'List' : 'Flow View'}
                </button>
              );
            })}
          </div>
        )}
        <GenerateScriptButton filteredEvents={filteredEvents} actions={actions} queryResource={queryResource} />
      </div>
      <div className="network-filters-resource-types" style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', flexShrink: 0 }}>
        {FILTER_TYPES.map(type => (
          <TypeFilterPill key={type} type={type} active={filterType === type} onClick={() => setFilterType(type)} />
        ))}
      </div>
    </div>
  );
}
