import { useMemo } from 'react';
import type { NetworkLinksRegistry, GlobalLinkOccurrence } from './useNetworkLinks';
import { parseUrlParts } from '../components/trace-viewer/network/networkUtils';
import type { FlowEdge, FlowNode, FlowStatus } from '../utils/flowLayout';

export interface NetworkFlowResult {
  nodes: FlowNode[];
  edges: FlowEdge[];
  totalLinkedCount: number;
  visibleLinkedCount: number;
}

function getHttpStatus(status: unknown): FlowStatus {
  const code = Number(status);
  if (!Number.isFinite(code) || code <= 0) return 'neutral';
  if (code >= 400) return 'fail';
  if (code >= 300) return 'warn';
  if (code >= 200) return 'pass';
  return 'neutral';
}

function formatEndpointLabel(evt: any): string {
  const { urlPath } = parseUrlParts(evt.url || '');
  const cleanPath = urlPath.startsWith('/') ? urlPath : `/${urlPath}`;
  return `${evt.method || 'REQ'} ${cleanPath}`;
}

function formatNodeSublabel(evt: any, linkRegistry: NetworkLinksRegistry): string {
  const links = linkRegistry.localLinks[evt.id] || [];
  const localOnly = links.filter(l => !l.lhs.startsWith('$') && !l.rhs.startsWith('$'));
  const pos = localOnly.filter(l => l.type === 'positive').length;
  const neg = localOnly.filter(l => l.type === 'negative').length;
  const parts = [evt.status ? String(evt.status) : '—'];
  if (pos > 0) parts.push(`${pos} <=>`);
  if (neg > 0) parts.push(`${neg} <!=>`);
  return parts.join(' · ');
}

function collectLinkedIds(linkRegistry: NetworkLinksRegistry): Set<string> {
  const ids = new Set<string>(Object.keys(linkRegistry.localLinks));
  Object.values(linkRegistry.globalVariables).flat().forEach(occ => ids.add(occ.eventId));
  return ids;
}

function isProducerOccurrence(occ: GlobalLinkOccurrence): boolean {
  return occ.type === 'positive' && occ.path.startsWith('response.');
}

function buildVarEdges(
  varName: string,
  occs: GlobalLinkOccurrence[],
  orderMap: Map<string, number>,
  visibleIds: Set<string>
): FlowEdge[] {
  const sorted = [...occs].sort((a, b) => {
    const orderDiff = (orderMap.get(a.eventId) ?? 0) - (orderMap.get(b.eventId) ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (isProducerOccurrence(a) ? 1 : 0) - (isProducerOccurrence(b) ? 1 : 0);
  });
  if (sorted.length < 2) return [];

  const firstProducer = sorted.find(isProducerOccurrence) || sorted[0];
  let activeProducer = firstProducer;
  const edges: FlowEdge[] = [];

  for (const occ of sorted) {
    if (occ === activeProducer) continue;
    if (occ.eventId !== activeProducer.eventId && visibleIds.has(activeProducer.eventId) && visibleIds.has(occ.eventId)) {
      const isNeg = occ.type === 'negative';
      edges.push({
        from: activeProducer.eventId,
        to: occ.eventId,
        label: isNeg ? `${varName} <!=>` : varName,
        status: isNeg ? 'fail' : 'pass',
        dashed: isNeg,
      });
    }
    if (isProducerOccurrence(occ) && occ.eventId !== activeProducer.eventId) {
      activeProducer = occ;
    }
  }

  return edges;
}

export function useNetworkFlow(
  networkEvents: any[],
  filteredEvents: any[],
  linkRegistry: NetworkLinksRegistry
): NetworkFlowResult {
  return useMemo(() => {
    const linkedIds = collectLinkedIds(linkRegistry);
    const filteredIds = new Set(filteredEvents.map(e => e.id));
    const orderMap = new Map<string, number>();
    networkEvents.forEach((e, idx) => {
      if (e.id) orderMap.set(e.id, idx);
    });

    const visibleEvents = networkEvents.filter(e => e.id && linkedIds.has(e.id) && filteredIds.has(e.id));
    const visibleIds = new Set(visibleEvents.map(e => e.id as string));

    const nodes: FlowNode[] = visibleEvents.map(evt => ({
      id: evt.id,
      label: formatEndpointLabel(evt),
      sublabel: formatNodeSublabel(evt, linkRegistry),
      status: getHttpStatus(evt.status),
    }));

    const edges: FlowEdge[] = [];
    for (const [varName, occs] of Object.entries(linkRegistry.globalVariables)) {
      edges.push(...buildVarEdges(varName, occs, orderMap, visibleIds));
    }

    return {
      nodes,
      edges,
      totalLinkedCount: linkedIds.size,
      visibleLinkedCount: visibleEvents.length,
    };
  }, [networkEvents, filteredEvents, linkRegistry]);
}
