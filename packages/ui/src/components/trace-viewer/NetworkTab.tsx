import { useEffect, useState } from 'react';
import { useNetworkFilter } from '../../hooks/useNetworkTabHooks';
import { useNetworkPhase } from '../../hooks/useNetworkPhase';
import { useNetworkBodyLoader } from '../../hooks/useNetworkBodyLoader';
import { useNetworkGrouping, findGroupForEvent } from '../../hooks/useNetworkGrouping';
import { useNetworkState } from '../../hooks/useNetworkState';
import { useNetworkLinks } from '../../hooks/useNetworkLinks';

import { NetworkFilterBar } from './network/NetworkFilterBar';
import { NetworkEventList } from './network/NetworkEventList';
import { NetworkDetailPanel } from './network/NetworkDetailPanel';
import { NetworkFlowView } from './network/NetworkFlowView';

export interface NetworkTabProps {
  networkEvents: any[];
  zip: Record<string, Uint8Array>;
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>;
  selectedAction?: any;
  actions?: any[];
  setSelectedAction?: (action: any) => void;
  onJumpToAction?: (action: any) => void;
}

export const NetworkTab = ({ networkEvents, zip, queryResource, selectedAction, actions, setSelectedAction, onJumpToAction }: NetworkTabProps) => {
  const { expr, error, filterType, setFilterType, filtered, handleChange, clear } = useNetworkFilter(networkEvents);
  const hookRanges = useNetworkPhase(actions);
  
  const { 
    selectedNetworkEvent, 
    networkDetailTab, 
    setNetworkDetailTab, 
    expandedGroups, 
    handleSelectEvent, 
    expandGroup,
    expandGroupAndSelect,
    closeDetailPanel 
  } = useNetworkState(networkEvents);

  const groupedFiltered = useNetworkGrouping(filtered, expandedGroups);
  const linkRegistry = useNetworkLinks(networkEvents);
  const hasXLinks = Object.keys(linkRegistry.localLinks).length > 0 || Object.keys(linkRegistry.globalVariables).length > 0;
  const [viewMode, setViewMode] = useState<'list' | 'flow'>('list');
  const effectiveViewMode = hasXLinks ? viewMode : 'list';

  useEffect(() => {
    if (!selectedAction) return;
    const correlated = networkEvents.find(evt => {
      const t = evt._monotonicTime || (typeof evt.timestamp === 'string' ? new Date(evt.timestamp).getTime() : evt.timestamp) || 0;
      return t >= selectedAction.startTime && t <= selectedAction.endTime;
    });
    if (!correlated) return;

    const groupId = findGroupForEvent(filtered, correlated.id);
    if (!groupId) return;
    expandGroup(groupId);
  }, [selectedAction, networkEvents, filtered, expandGroup]);

  const jumpToEvent = (eventId: string) => {
    const target = networkEvents.find(e => e.id === eventId);
    if (!target) return;

    const isFilteredOut = !filtered.some(e => e.id === eventId);
    if (isFilteredOut) {
      clear();
      setFilterType('All');
    }

    const currentFiltered = isFilteredOut ? networkEvents : filtered;
    const groupId = findGroupForEvent(currentFiltered, eventId);
    setViewMode('list');
    expandGroupAndSelect(eventId, groupId || undefined);
  };

  const { responseBodyCache, requestBodyCache, getRawBodyText } = useNetworkBodyLoader({
    selectedNetworkEvent,
    networkDetailTab,
    zip,
    queryResource,
  });

  if (networkEvents.length === 0) {
    return (
      <div style={{ color: 'var(--color-fg-muted, #8b949e)', textAlign: 'center', marginTop: '100px' }}>
        No network events recorded in trace.
      </div>
    );
  }

  return (
    <div className="vbox" style={{ gap: '10px', flex: 1, minHeight: 0, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <NetworkFilterBar
        expr={expr}
        error={error}
        filterType={filterType}
        setFilterType={setFilterType}
        filteredEvents={filtered}
        networkEvents={networkEvents}
        actions={actions}
        queryResource={queryResource}
        onExprChange={handleChange}
        onExprClear={clear}
        hasXLinks={hasXLinks}
        viewMode={effectiveViewMode}
        setViewMode={setViewMode}
      />
      <div className="hbox" style={{ overflow: 'hidden', border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px', background: 'var(--color-canvas-default, #0d1117)', flex: 1, minHeight: 0, display: 'flex' }}>
        {effectiveViewMode === 'flow' ? (
          <NetworkFlowView
            networkEvents={networkEvents}
            filteredEvents={filtered}
            linkRegistry={linkRegistry}
            onSelectEvent={jumpToEvent}
            onResetFilter={() => { clear(); setFilterType('All'); }}
          />
        ) : (
          <>
            <NetworkEventList
              events={groupedFiltered}
              selectedEvent={selectedNetworkEvent}
              selectedAction={selectedAction}
              actions={actions}
              hookRanges={hookRanges}
              onSelect={handleSelectEvent}
              onSetSelectedAction={setSelectedAction}
              onJumpToAction={onJumpToAction}
            />
            {selectedNetworkEvent && (
              <NetworkDetailPanel
                evt={selectedNetworkEvent}
                networkDetailTab={networkDetailTab}
                setNetworkDetailTab={setNetworkDetailTab}
                onClose={closeDetailPanel}
                responseBodyCache={responseBodyCache}
                requestBodyCache={requestBodyCache}
                getRawBodyText={getRawBodyText}
                linkRegistry={linkRegistry}
                onJumpToEvent={jumpToEvent}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
