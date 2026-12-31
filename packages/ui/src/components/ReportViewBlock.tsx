import React, { useState, useMemo } from 'react';
import { FlowGraph } from './common/FlowGraph';
import type { FlowNode, FlowEdge, FlowDirection, FlowStatus } from '../utils/flowLayout';
import { copyToClipboard } from '../utils/clipboard';

export interface ReportViewBlockProps {
  content: string;
  data?: Record<string, any>;
  title?: string;
}

// ── Data Resolution Helpers ────────────────────────────────────────────────

function resolveValue(expression: string, context?: Record<string, any>): any {
  const trimmed = expression.trim();
  if (!trimmed) return null;

  // 1. Try JSON directly
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // not direct JSON, continue
    }
  }

  // 2. Try context lookup (supports dot notation a.b.c)
  if (context) {
    if (trimmed in context) {
      return context[trimmed];
    }
    const parts = trimmed.split('.');
    let curr: any = context;
    let found = true;
    for (const part of parts) {
      if (curr && typeof curr === 'object' && part in curr) {
        curr = curr[part];
      } else {
        found = false;
        break;
      }
    }
    if (found) return curr;
  }

  // 3. Fallback try JSON with lenient quote fix
  try {
    const fixed = trimmed
      .replace(/'/g, '"')
      .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":');
    return JSON.parse(fixed);
  } catch {
    return trimmed;
  }
}

// ── 2D Chart Renderer ──────────────────────────────────────────────────────

interface ChartData {
  title?: string;
  type?: 'bar' | 'line';
  labels?: string[];
  data?: number[];
  series?: Array<{ name: string; data: number[]; color?: string }>;
}

function normalizeChartData(raw: any): ChartData {
  if (!raw) return { labels: [], data: [] };

  if (Array.isArray(raw)) {
    // Array of numbers: [10, 20, 30]
    if (raw.every(item => typeof item === 'number')) {
      return {
        labels: raw.map((_, i) => `#${i + 1}`),
        data: raw,
        type: 'bar',
      };
    }
    // Array of objects: [{ name: 'A', value: 10 }]
    if (raw.length > 0 && typeof raw[0] === 'object') {
      const labels = raw.map(item => item.label || item.name || item.key || '');
      const data = raw.map(item => Number(item.value ?? item.data ?? item.count ?? 0));
      return { labels, data, type: 'bar' };
    }
  }

  if (typeof raw === 'object') {
    const type = raw.type === 'line' ? 'line' : 'bar';
    const title = raw.title;

    if (Array.isArray(raw.series)) {
      return {
        title,
        type,
        labels: raw.labels || raw.series[0]?.data?.map((_: any, i: number) => `#${i + 1}`) || [],
        series: raw.series,
      };
    }

    if (Array.isArray(raw.data)) {
      const labels = raw.labels || raw.data.map((_: any, i: number) => `#${i + 1}`);
      return {
        title,
        type,
        labels,
        data: raw.data.map(Number),
      };
    }

    // Key-value object: { 'login': 120, 'search': 85 }
    const keys = Object.keys(raw).filter(k => k !== 'title' && k !== 'type');
    if (keys.length > 0 && keys.every(k => typeof raw[k] === 'number')) {
      return {
        title,
        type,
        labels: keys,
        data: keys.map(k => raw[k]),
      };
    }
  }

  return { labels: [], data: [] };
}

const PALETTE = ['#58a6ff', '#3fb950', '#d29922', '#f85149', '#bc8cff', '#79c0ff'];

export const ChartRenderer: React.FC<{ raw: any }> = ({ raw }) => {
  const chart = useMemo(() => normalizeChartData(raw), [raw]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    if (chart.series && chart.series.length > 0) {
      return chart.series;
    }
    if (chart.data && chart.data.length > 0) {
      return [{ name: chart.title || 'Values', data: chart.data, color: PALETTE[0] }];
    }
    return [];
  }, [chart]);

  const labels = chart.labels || [];

  if (series.length === 0 || labels.length === 0) {
    return (
      <div style={{ padding: '12px', color: 'var(--color-fg-muted)', fontStyle: 'italic', fontSize: '12px' }}>
        No valid chart data available.
      </div>
    );
  }

  const allValues = series.flatMap(s => s.data);
  const minVal = Math.min(0, ...allValues);
  const maxVal = Math.max(1, ...allValues);
  const yRange = maxVal - minVal || 1;

  const width = 640;
  const height = 240;
  const padLeft = 50;
  const padRight = 20;
  const padTop = 30;
  const padBottom = 40;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const getY = (val: number) => padTop + chartH - ((val - minVal) / yRange) * chartH;
  const zeroY = getY(0);

  // Y-axis ticks
  const tickCount = 4;
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const val = minVal + (yRange / tickCount) * i;
    return { val: Math.round(val), y: getY(val) };
  });

  const isLine = chart.type === 'line';

  return (
    <div
      style={{
        background: 'var(--color-canvas-subtle)',
        border: '1px solid var(--color-border-default)',
        borderRadius: '6px',
        padding: '12px',
        margin: '8px 0',
      }}
    >
      {chart.title && (
        <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '8px', color: 'var(--color-fg-default)' }}>
          {chart.title}
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', maxHeight: '280px', display: 'block', overflow: 'visible' }}
      >
        {/* Y Gridlines and Labels */}
        {ticks.map((t, idx) => (
          <g key={idx}>
            <line
              x1={padLeft}
              y1={t.y}
              x2={width - padRight}
              y2={t.y}
              stroke="var(--color-border-subtle, #21262d)"
              strokeDasharray="3 3"
            />
            <text
              x={padLeft - 8}
              y={t.y + 4}
              fontSize="10"
              fill="var(--color-fg-muted)"
              textAnchor="end"
            >
              {t.val}
            </text>
          </g>
        ))}

        {/* X Axis baseline */}
        <line
          x1={padLeft}
          y1={zeroY}
          x2={width - padRight}
          y2={zeroY}
          stroke="var(--color-border-default)"
          strokeWidth="1.5"
        />

        {/* Chart Series */}
        {isLine ? (
          // Line Chart
          series.map((s, sIdx) => {
            const stepX = chartW / Math.max(labels.length - 1, 1);
            const points = s.data.map((val, i) => `${padLeft + i * stepX},${getY(val)}`).join(' ');
            const color = s.color || PALETTE[sIdx % PALETTE.length];

            return (
              <g key={sIdx}>
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={points}
                />
                {s.data.map((val, i) => {
                  const cx = padLeft + i * stepX;
                  const cy = getY(val);
                  const isHov = hoveredIdx === i;
                  return (
                    <g key={i}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHov ? 5 : 3.5}
                        fill={color}
                        stroke="var(--color-canvas-default)"
                        strokeWidth="1.5"
                        style={{ cursor: 'pointer', transition: 'r 0.15s ease' }}
                        onMouseEnter={() => setHoveredIdx(i)}
                        onMouseLeave={() => setHoveredIdx(null)}
                      />
                      {isHov && (
                        <g>
                          <rect
                            x={cx - 24}
                            y={cy - 24}
                            width="48"
                            height="18"
                            rx="4"
                            fill="var(--color-canvas-default)"
                            stroke="var(--color-border-default)"
                          />
                          <text
                            x={cx}
                            y={cy - 12}
                            fontSize="10"
                            fontWeight="bold"
                            fill="var(--color-fg-default)"
                            textAnchor="middle"
                          >
                            {val}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })
        ) : (
          // Bar Chart
          (() => {
            const groupW = chartW / labels.length;
            const barW = Math.max(8, (groupW * 0.7) / series.length);

            return labels.map((_label, lIdx) => {
              const groupX = padLeft + lIdx * groupW;

              return (
                <g key={lIdx}>
                  {series.map((s, sIdx) => {
                    const val = s.data[lIdx] ?? 0;
                    const barH = Math.abs(zeroY - getY(val));
                    const barY = val >= 0 ? getY(val) : zeroY;
                    const barX = groupX + (groupW - barW * series.length) / 2 + sIdx * barW;
                    const color = s.color || PALETTE[sIdx % PALETTE.length];
                    const isHov = hoveredIdx === lIdx;

                    return (
                      <g key={sIdx}>
                        <rect
                          x={barX}
                          y={barY}
                          width={barW}
                          height={Math.max(2, barH)}
                          rx="3"
                          fill={color}
                          opacity={isHov ? 1 : 0.85}
                          style={{ cursor: 'pointer', transition: 'opacity 0.15s ease' }}
                          onMouseEnter={() => setHoveredIdx(lIdx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                        />
                        {isHov && (
                          <text
                            x={barX + barW / 2}
                            y={barY - 4}
                            fontSize="10"
                            fontWeight="bold"
                            fill="var(--color-fg-default)"
                            textAnchor="middle"
                          >
                            {val}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            });
          })()
        )}

        {/* X Axis Labels */}
        {labels.map((lbl, i) => {
          const stepX = isLine ? chartW / Math.max(labels.length - 1, 1) : chartW / labels.length;
          const x = isLine ? padLeft + i * stepX : padLeft + i * stepX + stepX / 2;
          return (
            <text
              key={i}
              x={x}
              y={height - padBottom + 16}
              fontSize="10"
              fill="var(--color-fg-muted)"
              textAnchor="middle"
            >
              {lbl}
            </text>
          );
        })}
      </svg>

      {/* Series Legend */}
      {series.length > 1 && (
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '6px' }}>
          {series.map((s, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
              <span
                style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '2px',
                  backgroundColor: s.color || PALETTE[idx % PALETTE.length],
                }}
              />
              <span style={{ color: 'var(--color-fg-muted)' }}>{s.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ── Data Table Renderer ────────────────────────────────────────────────────

interface TableData {
  headers: string[];
  rows: Array<Array<string | number>>;
}

function normalizeTableData(raw: any): TableData {
  if (!raw) return { headers: [], rows: [] };

  // Explicit headers & rows object
  if (typeof raw === 'object' && Array.isArray(raw.headers) && Array.isArray(raw.rows)) {
    return {
      headers: raw.headers.map(String),
      rows: raw.rows.map((row: any) => (Array.isArray(row) ? row : [row])),
    };
  }

  // Array of records [{ col1: val1, col2: val2 }]
  if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === 'object') {
    const headerSet = new Set<string>();
    raw.forEach(r => Object.keys(r).forEach(k => headerSet.add(k)));
    const headers = Array.from(headerSet);
    const rows = raw.map(r => headers.map(h => r[h] ?? ''));
    return { headers, rows };
  }

  // Markdown pipe table string
  if (typeof raw === 'string' && raw.includes('|')) {
    const lines = raw.trim().split('\n').filter(l => l.trim().length > 0);
    if (lines.length >= 2) {
      const parseLine = (l: string) =>
        l
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map(c => c.trim());

      const headers = parseLine(lines[0]);
      // Skip separator line (|---|---|)
      const dataLines = lines.slice(1).filter(l => !l.replace(/[\s|:-]/g, '').length === false);
      const rows = dataLines.map(parseLine);
      return { headers, rows };
    }
  }

  return { headers: ['Value'], rows: [[String(raw)]] };
}

function renderCellBadge(val: string | number): React.ReactNode {
  const str = String(val).trim();
  const lower = str.toLowerCase();

  let bg = '';
  let color = '';

  if (['pass', 'passed', 'success', 'ok', '200', '201'].includes(lower)) {
    bg = 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))';
    color = 'var(--color-success-fg, #3fb950)';
  } else if (['fail', 'failed', 'error', '500', '502', '503'].includes(lower)) {
    bg = 'var(--color-danger-subtle, rgba(248, 81, 73, 0.15))';
    color = 'var(--color-danger-fg, #f85149)';
  } else if (['warn', 'warning', '404', '400', '401', '403'].includes(lower)) {
    bg = 'var(--color-attention-subtle, rgba(210, 153, 34, 0.15))';
    color = 'var(--color-attention-fg, #d29922)';
  } else if (['skip', 'skipped'].includes(lower)) {
    bg = 'var(--color-canvas-subtle, #21262d)';
    color = 'var(--color-fg-muted, #8b949e)';
  }

  if (bg && color) {
    return (
      <span
        style={{
          display: 'inline-block',
          padding: '1px 6px',
          borderRadius: '10px',
          fontSize: '11px',
          fontWeight: 600,
          background: bg,
          color,
          border: `1px solid ${color}`,
        }}
      >
        {str}
      </span>
    );
  }

  return str;
}

export const TableRenderer: React.FC<{ raw: any }> = ({ raw }) => {
  const table = useMemo(() => normalizeTableData(raw), [raw]);
  const [filterText, setFilterText] = useState('');

  const filteredRows = useMemo(() => {
    if (!filterText.trim()) return table.rows;
    const lower = filterText.toLowerCase();
    return table.rows.filter(row => row.some(cell => String(cell).toLowerCase().includes(lower)));
  }, [table.rows, filterText]);

  if (table.headers.length === 0) {
    return (
      <div style={{ padding: '12px', color: 'var(--color-fg-muted)', fontStyle: 'italic', fontSize: '12px' }}>
        No table data available.
      </div>
    );
  }

  return (
    <div
      style={{
        background: 'var(--color-canvas-subtle)',
        border: '1px solid var(--color-border-default)',
        borderRadius: '6px',
        overflow: 'hidden',
        margin: '8px 0',
      }}
    >
      {table.rows.length > 5 && (
        <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border-subtle)' }}>
          <input
            type="text"
            placeholder="Filter table rows..."
            value={filterText}
            onChange={e => setFilterText(e.target.value)}
            style={{
              padding: '4px 8px',
              borderRadius: '4px',
              border: '1px solid var(--color-border-default)',
              background: 'var(--color-canvas-default)',
              color: 'var(--color-fg-default)',
              fontSize: '11px',
              width: '200px',
            }}
          />
        </div>
      )}

      <div style={{ overflowX: 'auto', maxHeight: '350px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--color-canvas-default)', borderBottom: '1px solid var(--color-border-default)' }}>
              {table.headers.map((h, i) => (
                <th key={i} style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--color-fg-muted)' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row, rIdx) => (
              <tr
                key={rIdx}
                style={{
                  borderBottom: '1px solid var(--color-border-subtle, #21262d)',
                  backgroundColor: rIdx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.02)',
                }}
              >
                {row.map((cell, cIdx) => (
                  <td key={cIdx} style={{ padding: '6px 12px', color: 'var(--color-fg-default)' }}>
                    {renderCellBadge(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── Flow Diagram Renderer ──────────────────────────────────────────────────

function normalizeFlowData(raw: any): { nodes: FlowNode[]; edges: FlowEdge[]; direction?: FlowDirection; title?: string } {
  if (!raw) return { nodes: [], edges: [] };

  if (typeof raw === 'object' && Array.isArray(raw.nodes) && Array.isArray(raw.edges)) {
    return {
      nodes: raw.nodes,
      edges: raw.edges,
      direction: raw.direction === 'TD' ? 'TD' : 'LR',
      title: raw.title,
    };
  }

  // Text shorthand parser: A[Label] -> B[Label] or A -> B -> C
  if (typeof raw === 'string') {
    const nodesMap = new Map<string, FlowNode>();
    const edges: FlowEdge[] = [];
    const lines = raw.trim().split('\n');

    for (const line of lines) {
      const parts = line.split(/-->|->/).map(p => p.trim());
      for (let i = 0; i < parts.length - 1; i++) {
        const fromRaw = parts[i];
        const toRaw = parts[i + 1];

        const parseNode = (s: string): FlowNode => {
          const match = s.match(/^([a-zA-Z0-9_-]+)(?:\[(.*?)\])?/);
          if (match) {
            const id = match[1];
            const label = match[2] || id;
            let status: FlowStatus = 'neutral';
            if (/pass|ok|200/i.test(label)) status = 'pass';
            if (/fail|error|500/i.test(label)) status = 'fail';
            if (/warn|404/i.test(label)) status = 'warn';
            return { id, label, status };
          }
          return { id: s, label: s, status: 'neutral' };
        };

        const n1 = parseNode(fromRaw);
        const n2 = parseNode(toRaw);

        if (!nodesMap.has(n1.id)) nodesMap.set(n1.id, n1);
        if (!nodesMap.has(n2.id)) nodesMap.set(n2.id, n2);

        edges.push({ from: n1.id, to: n2.id });
      }
    }

    return {
      nodes: Array.from(nodesMap.values()),
      edges,
      direction: 'LR',
    };
  }

  return { nodes: [], edges: [] };
}

export const FlowRenderer: React.FC<{ raw: any }> = ({ raw }) => {
  const flow = useMemo(() => normalizeFlowData(raw), [raw]);

  if (flow.nodes.length === 0) {
    return (
      <div style={{ padding: '12px', color: 'var(--color-fg-muted)', fontStyle: 'italic', fontSize: '12px' }}>
        No flow diagram nodes specified.
      </div>
    );
  }

  return (
    <div
      style={{
        background: 'var(--color-canvas-subtle)',
        border: '1px solid var(--color-border-default)',
        borderRadius: '6px',
        padding: '12px',
        margin: '8px 0',
      }}
    >
      <FlowGraph
        nodes={flow.nodes}
        edges={flow.edges}
        direction={flow.direction || 'LR'}
        title={flow.title}
      />
    </div>
  );
};

// ── Markdown Parser with Custom Blocks ─────────────────────────────────────

interface BlockSegment {
  type: 'markdown' | 'chart' | 'table' | 'flow';
  content: string;
}

function parseMarkdownSegments(text: string): BlockSegment[] {
  const segments: BlockSegment[] = [];
  const regex = /\{\{(chart|table|flow):([\s\S]*?)\}\}/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const textBefore = text.slice(lastIndex, match.index);
    if (textBefore.trim()) {
      segments.push({ type: 'markdown', content: textBefore });
    }

    const tagType = match[1] as 'chart' | 'table' | 'flow';
    const tagContent = match[2];
    segments.push({ type: tagType, content: tagContent });

    lastIndex = regex.lastIndex;
  }

  const remainder = text.slice(lastIndex);
  if (remainder.trim()) {
    segments.push({ type: 'markdown', content: remainder });
  }

  return segments;
}

function renderSimpleMarkdown(md: string): React.ReactNode {
  const lines = md.split('\n');
  const elements: React.ReactNode[] = [];

  let inCodeBlock = false;
  let codeBuffer: string[] = [];

  const flushCode = (key: number) => {
    if (codeBuffer.length > 0) {
      elements.push(
        <pre
          key={`code-${key}`}
          style={{
            background: 'var(--color-canvas-subtle)',
            border: '1px solid var(--color-border-default)',
            borderRadius: '4px',
            padding: '8px 12px',
            fontSize: '12px',
            overflowX: 'auto',
            margin: '6px 0',
          }}
        >
          <code>{codeBuffer.join('\n')}</code>
        </pre>
      );
      codeBuffer = [];
    }
  };

  lines.forEach((line, idx) => {
    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        flushCode(idx);
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      return;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      elements.push(<div key={`space-${idx}`} style={{ height: '6px' }} />);
      return;
    }

    if (trimmed.startsWith('# ')) {
      elements.push(
        <h1 key={idx} style={{ fontSize: '18px', fontWeight: 600, margin: '10px 0 6px', color: 'var(--color-fg-default)' }}>
          {trimmed.slice(2)}
        </h1>
      );
    } else if (trimmed.startsWith('## ')) {
      elements.push(
        <h2 key={idx} style={{ fontSize: '16px', fontWeight: 600, margin: '8px 0 4px', color: 'var(--color-fg-default)' }}>
          {trimmed.slice(3)}
        </h2>
      );
    } else if (trimmed.startsWith('### ')) {
      elements.push(
        <h3 key={idx} style={{ fontSize: '14px', fontWeight: 600, margin: '6px 0 4px', color: 'var(--color-fg-default)' }}>
          {trimmed.slice(4)}
        </h3>
      );
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      elements.push(
        <li key={idx} style={{ fontSize: '13px', marginLeft: '20px', color: 'var(--color-fg-default)', margin: '2px 0' }}>
          {formatInline(trimmed.slice(2))}
        </li>
      );
    } else if (trimmed.startsWith('> ')) {
      elements.push(
        <blockquote
          key={idx}
          style={{
            borderLeft: '3px solid var(--color-accent-fg)',
            margin: '6px 0',
            padding: '4px 12px',
            color: 'var(--color-fg-muted)',
            fontSize: '13px',
          }}
        >
          {formatInline(trimmed.slice(2))}
        </blockquote>
      );
    } else {
      elements.push(
        <p key={idx} style={{ fontSize: '13px', margin: '4px 0', color: 'var(--color-fg-default)', lineHeight: 1.5 }}>
          {formatInline(line)}
        </p>
      );
    }
  });

  if (inCodeBlock) {
    flushCode(lines.length);
  }

  return elements;
}

function formatInline(text: string): React.ReactNode {
  // Simple inline parser for **bold**, *italic*, and `code`
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(text)) !== null) {
    if (m.index > lastIdx) {
      parts.push(text.slice(lastIdx, m.index));
    }
    const token = m[1];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={m.index}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={m.index}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={m.index}
          style={{
            background: 'var(--color-canvas-subtle)',
            padding: '1px 4px',
            borderRadius: '3px',
            fontSize: '12px',
            color: 'var(--color-accent-fg)',
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }

  return parts;
}

// ── Main ReportViewBlock Component ─────────────────────────────────────────

export const ReportViewBlock: React.FC<ReportViewBlockProps> = ({ content, data, title }) => {
  const [copied, setCopied] = useState(false);

  const segments = useMemo(() => parseMarkdownSegments(content), [content]);

  const handleCopy = async () => {
    const success = await copyToClipboard(content);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    }
  };

  return (
    <div
      className="orf-custom-report-view"
      style={{
        background: 'var(--color-canvas-default)',
        border: '1px solid var(--color-border-default)',
        borderRadius: '6px',
        padding: '16px',
        margin: '8px 0',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          borderBottom: '1px solid var(--color-border-subtle)',
          paddingBottom: '8px',
        }}
      >
        <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--color-fg-default)' }}>
          {title ? `Report View: ${title}` : 'Custom Report View'}
        </span>
        <button
          onClick={handleCopy}
          style={{
            background: 'var(--color-btn-bg)',
            border: '1px solid var(--color-btn-border)',
            borderRadius: '4px',
            padding: '2px 8px',
            fontSize: '11px',
            cursor: 'pointer',
            color: copied ? 'var(--color-icon-success)' : 'var(--color-btn-text)',
          }}
        >
          {copied ? 'Copied View' : 'Copy Markdown'}
        </button>
      </div>

      <div className="orf-report-view-body">
        {segments.map((seg, idx) => {
          if (seg.type === 'markdown') {
            return <div key={idx}>{renderSimpleMarkdown(seg.content)}</div>;
          }

          const resolved = resolveValue(seg.content, data);

          if (seg.type === 'chart') {
            return <ChartRenderer key={idx} raw={resolved} />;
          }

          if (seg.type === 'table') {
            return <TableRenderer key={idx} raw={resolved} />;
          }

          if (seg.type === 'flow') {
            return <FlowRenderer key={idx} raw={resolved} />;
          }

          return null;
        })}
      </div>
    </div>
  );
};

export default ReportViewBlock;
