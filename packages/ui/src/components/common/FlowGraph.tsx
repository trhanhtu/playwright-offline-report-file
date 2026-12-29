import React, { useId } from 'react';
import { useFlowLayout } from '../../hooks/useFlowLayout';
import type { FlowDirection, FlowEdge, FlowNode, FlowStatus, PositionedFlowNode, RoutedFlowEdge } from '../../utils/flowLayout';

export interface FlowGraphProps {
  nodes: FlowNode[];
  edges: FlowEdge[];
  direction?: FlowDirection;
  title?: string;
  onNodeClick?: (nodeId: string) => void;
}

const STATUS_STYLES: Record<FlowStatus, { bg: string; border: string; stroke: string }> = {
  pass: { bg: 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))', border: 'var(--color-success-fg, #3fb950)', stroke: 'var(--color-success-fg, #3fb950)' },
  fail: { bg: 'var(--color-danger-subtle, rgba(248, 81, 73, 0.15))', border: 'var(--color-danger-fg, #f85149)', stroke: 'var(--color-danger-fg, #f85149)' },
  warn: { bg: 'var(--color-attention-subtle, rgba(210, 153, 34, 0.15))', border: 'var(--color-attention-fg, #d29922)', stroke: 'var(--color-attention-fg, #d29922)' },
  neutral: { bg: 'var(--color-canvas-subtle, #161b22)', border: 'var(--color-border-default, #30363d)', stroke: 'var(--color-accent-fg, #58a6ff)' },
};

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function FlowDefs({ uid }: { uid: string }) {
  const statuses: FlowStatus[] = ['pass', 'fail', 'warn', 'neutral'];
  return (
    <defs>
      {statuses.map(st => (
        <marker
          key={st}
          id={`orf-arrow-${st}-${uid}`}
          markerWidth="8"
          markerHeight="8"
          refX="7"
          refY="4"
          orient="auto"
          markerUnits="strokeWidth"
        >
          <path d="M 0 1 L 7 4 L 0 7 z" fill={STATUS_STYLES[st].stroke} />
        </marker>
      ))}
    </defs>
  );
}

function FlowEdgePath({ edge, uid }: { edge: RoutedFlowEdge; uid: string }) {
  const st: FlowStatus = edge.status || 'neutral';
  const stroke = STATUS_STYLES[st].stroke;

  return (
    <g className="orf-flow-edge">
      <path
        d={edge.d}
        fill="none"
        stroke={stroke}
        strokeWidth={1.75}
        strokeDasharray={edge.dashed ? '5 3' : undefined}
        markerEnd={`url(#orf-arrow-${st}-${uid})`}
      />
    </g>
  );
}

function FlowEdgeLabel({ edge }: { edge: RoutedFlowEdge }) {
  if (!edge.label) return null;
  const text = truncateText(edge.label, 22);
  const pillW = Math.max(36, text.length * 6.5 + 12);
  const st: FlowStatus = edge.status || 'neutral';

  return (
    <g transform={`translate(${edge.lx}, ${edge.ly})`}>
      <title>{edge.label}</title>
      <rect
        x={-pillW / 2}
        y={-9}
        width={pillW}
        height={18}
        rx={9}
        fill="var(--color-canvas-default, #0d1117)"
        stroke={STATUS_STYLES[st].border}
        strokeWidth={1}
      />
      <text x={0} y={4} textAnchor="middle" fontSize={10} fontFamily="monospace" fill="var(--color-fg-default, #c9d1d9)">
        {text}
      </text>
    </g>
  );
}

function FlowNodeCard({ node, index, uid, onClick }: { node: PositionedFlowNode; index: number; uid: string; onClick?: (id: string) => void }) {
  const st: FlowStatus = node.status || 'neutral';
  const palette = STATUS_STYLES[st];
  const clipId = `orf-node-clip-${uid}-${index}`;
  const tooltip = node.sublabel ? `${node.label}\n${node.sublabel}` : node.label;

  return (
    <g
      className="orf-flow-node"
      data-node-id={node.id}
      transform={`translate(${node.x}, ${node.y})`}
      onClick={onClick ? () => onClick(node.id) : undefined}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      <title>{tooltip}</title>
      <clipPath id={clipId}>
        <rect x={4} y={2} width={node.width - 8} height={node.height - 4} rx={6} />
      </clipPath>
      <rect
        x={0}
        y={0}
        width={node.width}
        height={node.height}
        rx={8}
        fill={palette.bg}
        stroke={palette.border}
        strokeWidth={1.5}
      />
      <g clipPath={`url(#${clipId})`}>
        <text
          x={node.width / 2}
          y={node.sublabel ? 22 : 31}
          textAnchor="middle"
          fontSize={12}
          fontWeight={600}
          fill="var(--color-fg-default, #c9d1d9)"
        >
          {truncateText(node.label, 22)}
        </text>
        {node.sublabel && (
          <text
            x={node.width / 2}
            y={40}
            textAnchor="middle"
            fontSize={10}
            fontFamily="monospace"
            fill="var(--color-fg-muted, #8b949e)"
          >
            {truncateText(node.sublabel, 26)}
          </text>
        )}
      </g>
    </g>
  );
}

export const FlowGraph: React.FC<FlowGraphProps> = ({ nodes, edges, direction = 'LR', title, onNodeClick }) => {
  const uid = useId().replace(/:/g, '');
  const layout = useFlowLayout(nodes, edges, direction);

  if (layout.nodes.length === 0) {
    return (
      <div style={{ padding: '14px', fontSize: '12px', color: 'var(--color-fg-muted, #8b949e)', border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px' }}>
        No flow nodes to display.
      </div>
    );
  }

  return (
    <div className="orf-flow-card" style={{ border: '1px solid var(--color-border-default, #30363d)', borderRadius: '6px', background: 'var(--color-canvas-default, #0d1117)', overflow: 'hidden' }}>
      {title && (
        <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border-default, #30363d)', background: 'var(--color-canvas-subtle, #161b22)', fontWeight: 600, fontSize: '13px' }}>
          {title}
        </div>
      )}
      <div style={{ overflowX: 'auto', padding: '8px' }}>
        <svg width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} style={{ display: 'block' }}>
          <FlowDefs uid={uid} />
          <g className="orf-flow-edges">
            {layout.edges.map(edge => <FlowEdgePath key={edge.id} edge={edge} uid={uid} />)}
          </g>
          <g className="orf-flow-nodes">
            {layout.nodes.map((node, idx) => <FlowNodeCard key={node.id} node={node} index={idx} uid={uid} onClick={onNodeClick} />)}
          </g>
          <g className="orf-flow-edge-labels">
            {layout.edges.map(edge => <FlowEdgeLabel key={edge.id} edge={edge} />)}
          </g>
        </svg>
      </div>
    </div>
  );
};
