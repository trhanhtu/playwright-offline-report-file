import { useCallback, useMemo } from 'react';
import type { DetailTab } from '../components/trace-viewer/network/networkUtils';
import { useHash } from './useHash';

export function useNetworkState(networkEvents: any[]) {
  const { params, updateHash } = useHash();

  const netId = params.get('netId');
  const selectedNetworkEvent = useMemo(() => {
    if (!netId) return null;
    return networkEvents.find((e: any) => e.id === netId) || null;
  }, [netId, networkEvents]);

  const networkDetailTab = (params.get('netTab') as DetailTab) || 'headers';
  const setNetworkDetailTab = (tab: DetailTab) => updateHash({ netTab: tab === 'headers' ? null : tab });

  const expandedGroupsStr = params.get('netExpanded') || '';
  const expandedGroups = useMemo(() => new Set(expandedGroupsStr ? expandedGroupsStr.split(',') : []), [expandedGroupsStr]);

  const handleSelectEvent = useCallback((evt: any) => {
    if (evt.isGroup) {
      const next = new Set(expandedGroups);
      if (next.has(evt.id)) next.delete(evt.id);
      else next.add(evt.id);
      updateHash({ netExpanded: next.size > 0 ? Array.from(next).join(',') : null });
      return;
    }
    
    updateHash({ 
      netId: netId === evt.id ? null : evt.id,
      netTab: null, // reset tab to headers when selecting new event
    });
  }, [expandedGroups, netId, updateHash]);

  const expandGroupAndSelect = useCallback((evtId: string, groupIdToExpand?: string) => {
    const currentParam = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('netExpanded') || '';
    const current = new Set(currentParam ? currentParam.split(',') : []);
    if (groupIdToExpand) {
      current.add(groupIdToExpand);
    }
    updateHash({
      netId: evtId,
      netTab: null,
      netExpanded: current.size > 0 ? Array.from(current).join(',') : null,
    });
  }, [updateHash]);

  const expandGroup = useCallback((groupId: string) => {
    const currentParam = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('netExpanded') || '';
    const current = new Set(currentParam ? currentParam.split(',') : []);
    if (current.has(groupId)) return;
    current.add(groupId);
    updateHash({ netExpanded: Array.from(current).join(',') });
  }, [updateHash]);

  const closeDetailPanel = useCallback(() => {
    updateHash({ netId: null, netTab: null });
  }, [updateHash]);

  return {
    selectedNetworkEvent,
    networkDetailTab,
    setNetworkDetailTab,
    expandedGroups,
    handleSelectEvent,
    expandGroup,
    expandGroupAndSelect,
    closeDetailPanel,
  };
}
