import { useMemo } from 'react';
import { computeFlowLayout, type FlowDirection, type FlowEdge, type FlowLayoutResult, type FlowNode } from '../utils/flowLayout';

export function useFlowLayout(
  nodes: FlowNode[],
  edges: FlowEdge[],
  direction: FlowDirection = 'LR'
): FlowLayoutResult {
  return useMemo(() => computeFlowLayout(nodes, edges, direction), [nodes, edges, direction]);
}
