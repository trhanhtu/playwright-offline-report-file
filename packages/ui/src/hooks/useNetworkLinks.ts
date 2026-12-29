import { useMemo } from 'react';
import { parseXLinks, type XLinkDef, type LinkType } from '../components/trace-viewer/network/networkUtils';

export interface GlobalLinkOccurrence {
  eventId: string;
  path: string;
  type: LinkType;
}

export interface NetworkLinksRegistry {
  globalVariables: Record<string, GlobalLinkOccurrence[]>;
  localLinks: Record<string, XLinkDef[]>;
}

export function useNetworkLinks(networkEvents: any[]): NetworkLinksRegistry {
  return useMemo(() => {
    const registry: NetworkLinksRegistry = {
      globalVariables: {},
      localLinks: {},
    };

    for (const evt of networkEvents) {
      if (!evt.id) continue;
      
      const links = parseXLinks(evt.requestHeaders);
      if (links.length === 0) continue;
      
      registry.localLinks[evt.id] = links;

      for (const link of links) {
        const isLhsGlobal = link.lhs.startsWith('$');
        const isRhsGlobal = link.rhs.startsWith('$');

        if (isLhsGlobal && !isRhsGlobal) {
          if (!registry.globalVariables[link.lhs]) registry.globalVariables[link.lhs] = [];
          registry.globalVariables[link.lhs].push({ eventId: evt.id, path: link.rhs, type: link.type });
        } else if (isRhsGlobal && !isLhsGlobal) {
          if (!registry.globalVariables[link.rhs]) registry.globalVariables[link.rhs] = [];
          registry.globalVariables[link.rhs].push({ eventId: evt.id, path: link.lhs, type: link.type });
        } else if (isLhsGlobal && isRhsGlobal) {
          if (!registry.globalVariables[link.lhs]) registry.globalVariables[link.lhs] = [];
          registry.globalVariables[link.lhs].push({ eventId: evt.id, path: link.rhs, type: link.type });
          
          if (!registry.globalVariables[link.rhs]) registry.globalVariables[link.rhs] = [];
          registry.globalVariables[link.rhs].push({ eventId: evt.id, path: link.lhs, type: link.type });
        }
      }
    }

    return registry;
  }, [networkEvents]);
}

export function getActiveLinksForRoot(
  evtId: string, 
  root: string, // e.g. 'request.body', 'response.body', 'request.params'
  registry?: NetworkLinksRegistry
) {
  if (!registry) return [];
  const local = registry.localLinks[evtId] || [];
  const results: { pathPattern: string; type: LinkType; varName?: string }[] = [];
  
  for (const l of local) {
    if (l.lhs.startsWith(root + '.')) {
      results.push({ pathPattern: l.lhs.slice(root.length + 1), type: l.type, varName: l.rhs });
    }
    if (l.rhs.startsWith(root + '.')) {
      results.push({ pathPattern: l.rhs.slice(root.length + 1), type: l.type, varName: l.lhs });
    }
  }

  for (const [varName, occs] of Object.entries(registry.globalVariables)) {
    for (const occ of occs) {
      if (occ.eventId === evtId && occ.path.startsWith(root + '.')) {
        results.push({ pathPattern: occ.path.slice(root.length + 1), type: occ.type, varName });
      }
    }
  }
  
  return results;
}
