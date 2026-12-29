import React from 'react';
import { useNetworkFlow } from '../../../hooks/useNetworkFlow';
import type { NetworkLinksRegistry } from '../../../hooks/useNetworkLinks';
import { FlowGraph } from '../../common/FlowGraph';

export interface NetworkFlowViewProps {
  networkEvents: any[];
  filteredEvents: any[];
  linkRegistry: NetworkLinksRegistry;
  onSelectEvent: (eventId: string) => void;
  onResetFilter: () => void;
}

export const NetworkFlowView: React.FC<NetworkFlowViewProps> = ({
  networkEvents,
  filteredEvents,
  linkRegistry,
  onSelectEvent,
  onResetFilter,
}) => {
  const { nodes, edges, totalLinkedCount, visibleLinkedCount } = useNetworkFlow(
    networkEvents,
    filteredEvents,
    linkRegistry
  );

  const isFiltered = filteredEvents.length < networkEvents.length;

  return (
    <div id="network-flow-view" style={{ flex: 1, overflow: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '12px', color: 'var(--color-fg-muted, #8b949e)' }}>
        <span>
          Showing <strong>{visibleLinkedCount}</strong> of <strong>{totalLinkedCount}</strong> x-link requests. Click any node to inspect request details.
        </span>
        {isFiltered && (
          <button
            type="button"
            onClick={onResetFilter}
            style={{ padding: '2px 10px', fontSize: '11px', borderRadius: '4px', border: '1px solid var(--color-btn-border, #30363d)', background: 'var(--color-btn-bg, #21262d)', color: 'var(--color-btn-text, #c9d1d9)', cursor: 'pointer' }}
          >
            Reset filter
          </button>
        )}
      </div>

      {nodes.length === 0 ? (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--color-fg-muted, #8b949e)', border: '1px dashed var(--color-border-default, #30363d)', borderRadius: '6px', fontSize: '13px' }}>
          No x-link requests match the current filter.
        </div>
      ) : (
        <FlowGraph
          nodes={nodes}
          edges={edges}
          direction="LR"
          title="x-link Request Flow"
          onNodeClick={onSelectEvent}
        />
      )}
    </div>
  );
};
