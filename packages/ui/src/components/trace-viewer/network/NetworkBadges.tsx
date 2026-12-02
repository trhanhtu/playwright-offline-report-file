import React from 'react';
import { TYPE_COLORS, PHASE_STYLES } from './networkUtils';
import type { Phase } from '../../../hooks/useNetworkPhase';

export function TypeBadge({ label }: { label: string }) {
  const color = TYPE_COLORS[label] ?? 'var(--color-fg-muted, #8b949e)';
  return (
    <span style={{
      fontSize: '10px', fontWeight: 'bold', color,
      background: 'var(--color-canvas-subtle, #161b22)', borderRadius: '4px',
      padding: '1px 5px', border: `1px solid ${color}`, opacity: 0.85,
    }}>
      {label}
    </span>
  );
}

export function PhaseBadge({ phase }: { phase: Phase }) {
  const { color, bg } = PHASE_STYLES[phase] || PHASE_STYLES.test;
  return (
    <span style={{
      fontSize: '10px', fontWeight: 'bold', color,
      background: bg, borderRadius: '4px',
      padding: '1px 5px', border: `1px solid ${color}`, opacity: 0.9,
      whiteSpace: 'nowrap',
    }}>
      {phase}
    </span>
  );
}

export function JumpArrow({ onClick }: { onClick: (e: React.MouseEvent) => void }) {
  return (
    <span
      onClick={onClick}
      title="Jump to correlated action"
      style={{ fontSize: '10px', color: 'var(--color-accent-fg, #58a6ff)', cursor: 'pointer', flexShrink: 0, opacity: 0.7, userSelect: 'none' }}
    >
      →
    </span>
  );
}
