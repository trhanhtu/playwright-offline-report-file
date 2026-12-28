import { useMemo } from 'react';
import { parseUrlParts } from '../components/trace-viewer/network/networkUtils';

export function getGroupId(evt: any) {
  return `group:${evt.id}`;
}

function createGroupEvent(evt: any, expandedGroups: Set<string>) {
  const { urlPath } = parseUrlParts(evt.url);
  const id = getGroupId(evt);
  return {
    isGroup: true,
    id,
    method: evt.method,
    urlPath,
    events: [evt],
    expanded: expandedGroups.has(id),
  };
}

function flushGroup(currentGroup: any | null, expandedGroups: Set<string>, result: any[]) {
  if (!currentGroup) return;
  
  if (currentGroup.events.length === 1) {
    result.push(currentGroup.events[0]);
    return;
  }
  
  result.push(currentGroup);
  
  if (expandedGroups.has(currentGroup.id)) {
    result.push(...currentGroup.events);
  }
}

function checkGroupContains(group: any | null, eventId: string): string | null {
  if (!group || group.events.length <= 1) return null;
  const match = group.events.some((e: any) => e.id === eventId);
  return match ? group.id : null;
}

export function findGroupForEvent(filteredEvents: any[], eventId: string): string | null {
  let currentGroup: any = null;

  for (const evt of filteredEvents) {
    const { urlPath } = parseUrlParts(evt.url);
    const isSameGroup = currentGroup && currentGroup.method === evt.method && currentGroup.urlPath === urlPath;
    
    if (isSameGroup) {
      currentGroup.events.push(evt);
      continue;
    }
    
    const matchedId = checkGroupContains(currentGroup, eventId);
    if (matchedId) return matchedId;
    
    currentGroup = {
      id: getGroupId(evt),
      method: evt.method,
      urlPath,
      events: [evt],
    };
  }

  return checkGroupContains(currentGroup, eventId);
}

export function useNetworkGrouping(filteredEvents: any[], expandedGroups: Set<string>) {
  return useMemo(() => {
    const result: any[] = [];
    let currentGroup: any = null;

    filteredEvents.forEach((evt) => {
      const { urlPath } = parseUrlParts(evt.url);
      
      const isSameGroup = currentGroup && currentGroup.method === evt.method && currentGroup.urlPath === urlPath;
      
      if (isSameGroup) {
        currentGroup.events.push(evt);
        return;
      }
      
      flushGroup(currentGroup, expandedGroups, result);
      currentGroup = createGroupEvent(evt, expandedGroups);
    });

    flushGroup(currentGroup, expandedGroups, result);
    return result;
  }, [filteredEvents, expandedGroups]);
}
