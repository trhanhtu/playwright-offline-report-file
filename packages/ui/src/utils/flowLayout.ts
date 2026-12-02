export type FlowStatus = 'pass' | 'fail' | 'warn' | 'neutral';
export type FlowDirection = 'LR' | 'TD';

export interface FlowNode {
  id: string;
  label: string;
  sublabel?: string;
  status?: FlowStatus;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  status?: FlowStatus;
  dashed?: boolean;
}

export interface PositionedFlowNode extends FlowNode {
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
}

export interface RoutedFlowEdge extends FlowEdge {
  id: string;
  d: string;
  lx: number;
  ly: number;
  isBackEdge: boolean;
}

export interface FlowLayoutResult {
  width: number;
  height: number;
  nodes: PositionedFlowNode[];
  edges: RoutedFlowEdge[];
}

const NODE_W = 168;
const NODE_H = 54;
const GAP_X = 64;
const GAP_Y = 44;
const PAD = 28;

function ensureAllNodes(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  const map = new Map<string, FlowNode>();
  for (const n of nodes) {
    if (n.id && !map.has(n.id)) map.set(n.id, n);
  }
  for (const e of edges) {
    if (e.from && !map.has(e.from)) map.set(e.from, { id: e.from, label: e.from, status: 'neutral' });
    if (e.to && !map.has(e.to)) map.set(e.to, { id: e.to, label: e.to, status: 'neutral' });
  }
  return Array.from(map.values());
}

function buildAdjacency(nodeList: FlowNode[], edges: FlowEdge[]) {
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const n of nodeList) {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  }
  for (const e of edges) {
    if (e.from === e.to) continue;
    if (!adj.has(e.from) || !inDegree.has(e.to)) continue;
    adj.get(e.from)!.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
  }

  return { adj, inDegree };
}

function relaxNeighbors(
  u: string,
  adj: Map<string, string[]>,
  inDegree: Map<string, number>,
  layerMap: Map<string, number>,
  queue: string[]
): void {
  const uLayer = layerMap.get(u) || 0;
  for (const v of adj.get(u) || []) {
    const prevLayer = layerMap.get(v) || 0;
    if (uLayer + 1 > prevLayer) layerMap.set(v, uLayer + 1);
    const nextDeg = (inDegree.get(v) || 0) - 1;
    inDegree.set(v, nextDeg);
    if (nextDeg === 0) queue.push(v);
  }
}

function assignCycleFallback(
  nodeList: FlowNode[],
  adj: Map<string, string[]>,
  inDegree: Map<string, number>,
  layerMap: Map<string, number>,
  visited: Set<string>
): void {
  const remaining = nodeList.filter(n => !visited.has(n.id));
  remaining.sort((a, b) => (inDegree.get(a.id) || 0) - (inDegree.get(b.id) || 0));

  for (const n of remaining) {
    if (visited.has(n.id)) continue;
    visited.add(n.id);
    if (!layerMap.has(n.id)) layerMap.set(n.id, 0);
    const queue: string[] = [n.id];
    while (queue.length > 0) {
      const u = queue.shift()!;
      for (const v of adj.get(u) || []) {
        if (visited.has(v)) continue;
        visited.add(v);
        layerMap.set(v, (layerMap.get(u) || 0) + 1);
        queue.push(v);
      }
    }
  }
}

function assignLayers(nodeList: FlowNode[], edges: FlowEdge[]): Map<string, number> {
  const { adj, inDegree } = buildAdjacency(nodeList, edges);
  const layerMap = new Map<string, number>();
  const visited = new Set<string>();
  const queue: string[] = [];

  for (const n of nodeList) {
    if ((inDegree.get(n.id) || 0) === 0) {
      layerMap.set(n.id, 0);
      queue.push(n.id);
    }
  }

  while (queue.length > 0) {
    const u = queue.shift()!;
    visited.add(u);
    relaxNeighbors(u, adj, inDegree, layerMap, queue);
  }

  if (visited.size < nodeList.length) {
    assignCycleFallback(nodeList, adj, inDegree, layerMap, visited);
  }
  return layerMap;
}

function positionNodes(
  nodeList: FlowNode[],
  layerMap: Map<string, number>,
  direction: FlowDirection
): { positioned: PositionedFlowNode[]; posMap: Map<string, PositionedFlowNode>; width: number; height: number } {
  const buckets = new Map<number, FlowNode[]>();
  let maxLayer = 0;

  for (const n of nodeList) {
    const l = layerMap.get(n.id) || 0;
    if (l > maxLayer) maxLayer = l;
    if (!buckets.has(l)) buckets.set(l, []);
    buckets.get(l)!.push(n);
  }

  const positioned: PositionedFlowNode[] = [];
  const posMap = new Map<string, PositionedFlowNode>();
  let maxRight = 0;
  let maxBottom = 0;

  for (let l = 0; l <= maxLayer; l += 1) {
    const group = buckets.get(l) || [];
    for (let idx = 0; idx < group.length; idx += 1) {
      const n = group[idx];
      const x = direction === 'LR' ? PAD + l * (NODE_W + GAP_X) : PAD + idx * (NODE_W + GAP_X);
      const y = direction === 'LR' ? PAD + idx * (NODE_H + GAP_Y) : PAD + l * (NODE_H + GAP_Y);
      const item: PositionedFlowNode = { ...n, x, y, width: NODE_W, height: NODE_H, layer: l };
      positioned.push(item);
      posMap.set(n.id, item);
      if (x + NODE_W > maxRight) maxRight = x + NODE_W;
      if (y + NODE_H > maxBottom) maxBottom = y + NODE_H;
    }
  }

  return {
    positioned,
    posMap,
    width: Math.max(320, maxRight + PAD),
    height: Math.max(140, maxBottom + PAD),
  };
}

function computeParallelOffset(index: number, total: number): number {
  if (total <= 1) return 0;
  return (index - (total - 1) / 2) * 22;
}

function buildEdgeGeometry(
  edge: FlowEdge,
  src: PositionedFlowNode,
  dst: PositionedFlowNode,
  direction: FlowDirection,
  offset: number,
  index: number
): RoutedFlowEdge {
  if (src.id === dst.id) {
    const sx = src.x + src.width * 0.35;
    const ex = src.x + src.width * 0.65;
    const topY = src.y - 26 - Math.abs(offset);
    return {
      ...edge,
      id: `edge-${index}`,
      d: `M ${sx} ${src.y} C ${sx} ${topY}, ${ex} ${topY}, ${ex} ${src.y - 2}`,
      lx: src.x + src.width / 2,
      ly: topY + 6,
      isBackEdge: true,
    };
  }

  const isBackEdge = dst.layer <= src.layer;
  if (isBackEdge) {
    const sx = src.x + src.width / 2;
    const ex = dst.x + dst.width / 2;
    const archY = Math.min(src.y, dst.y) - 28 - Math.abs(offset);
    return {
      ...edge,
      id: `edge-${index}`,
      d: `M ${sx} ${src.y} C ${sx} ${archY}, ${ex} ${archY}, ${ex} ${dst.y - 2}`,
      lx: (sx + ex) / 2,
      ly: archY + 8,
      isBackEdge: true,
    };
  }

  if (direction === 'LR') {
    const sx = src.x + src.width;
    const sy = src.y + src.height / 2 + offset * 0.35;
    const ex = dst.x - 2;
    const ey = dst.y + dst.height / 2 + offset * 0.35;
    const dx = Math.max(24, (ex - sx) * 0.45);
    return {
      ...edge,
      id: `edge-${index}`,
      d: `M ${sx} ${sy} C ${sx + dx} ${sy + offset}, ${ex - dx} ${ey + offset}, ${ex} ${ey}`,
      lx: (sx + ex) / 2,
      ly: (sy + ey) / 2 + offset * 0.6,
      isBackEdge: false,
    };
  }

  const sx = src.x + src.width / 2 + offset * 0.35;
  const sy = src.y + src.height;
  const ex = dst.x + dst.width / 2 + offset * 0.35;
  const ey = dst.y - 2;
  const dy = Math.max(20, (ey - sy) * 0.45);
  return {
    ...edge,
    id: `edge-${index}`,
    d: `M ${sx} ${sy} C ${sx + offset} ${sy + dy}, ${ex + offset} ${ey - dy}, ${ex} ${ey}`,
    lx: (sx + ex) / 2 + offset * 0.6,
    ly: (sy + ey) / 2,
    isBackEdge: false,
  };
}

function routeEdges(
  edges: FlowEdge[],
  posMap: Map<string, PositionedFlowNode>,
  direction: FlowDirection
): RoutedFlowEdge[] {
  const pairTotals = new Map<string, number>();
  for (const e of edges) {
    const key = `${e.from}->${e.to}`;
    pairTotals.set(key, (pairTotals.get(key) || 0) + 1);
  }

  const pairSeen = new Map<string, number>();
  const routed: RoutedFlowEdge[] = [];

  for (let i = 0; i < edges.length; i += 1) {
    const e = edges[i];
    const src = posMap.get(e.from);
    const dst = posMap.get(e.to);
    if (!src || !dst) continue;
    const key = `${e.from}->${e.to}`;
    const seen = pairSeen.get(key) || 0;
    pairSeen.set(key, seen + 1);
    const offset = computeParallelOffset(seen, pairTotals.get(key) || 1);
    routed.push(buildEdgeGeometry(e, src, dst, direction, offset, i));
  }

  return routed;
}

/** Computes a cycle-safe layered SVG layout for directed flowcharts. */
export function computeFlowLayout(
  nodes: FlowNode[],
  edges: FlowEdge[],
  direction: FlowDirection = 'LR'
): FlowLayoutResult {
  const allNodes = ensureAllNodes(nodes, edges);
  if (allNodes.length === 0) {
    return { width: 320, height: 100, nodes: [], edges: [] };
  }

  const layerMap = assignLayers(allNodes, edges);
  const { positioned, posMap, width, height } = positionNodes(allNodes, layerMap, direction);
  const routedEdges = routeEdges(edges, posMap, direction);
  const minLabelY = routedEdges.reduce((min, e) => (e.isBackEdge ? Math.min(min, e.ly - 14) : min), 0);
  const extraTop = minLabelY < 0 ? Math.ceil(-minLabelY) + 8 : 0;

  if (extraTop === 0) {
    return { width, height, nodes: positioned, edges: routedEdges };
  }

  const shiftedNodes = positioned.map(n => ({ ...n, y: n.y + extraTop }));
  const shiftedPosMap = new Map<string, PositionedFlowNode>(shiftedNodes.map(n => [n.id, n]));
  return {
    width,
    height: height + extraTop,
    nodes: shiftedNodes,
    edges: routeEdges(edges, shiftedPosMap, direction),
  };
}
