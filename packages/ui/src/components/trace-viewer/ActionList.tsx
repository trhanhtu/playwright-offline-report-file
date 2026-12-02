import { useRef, useEffect, useState, useCallback } from 'react';

// ── Types ──────────────────────────────────────────────────────────────────

interface ActionTreeNodeProps {
  action: any;
  selectedAction: any;
  setSelectedAction: (action: any) => void;
  depth?: number;
}

// ── Sub-components ─────────────────────────────────────────────────────────

function ExpanderIcon({ hasChildren, expanded, onToggle }: { hasChildren: boolean; expanded: boolean; onToggle: (e: React.MouseEvent) => void }) {
  if (!hasChildren) return <div style={{ width: '16px', flex: 'none' }} />;
  const handleClick = (e: React.MouseEvent) => { e.stopPropagation(); onToggle(e); };
  return (
    <div
      onClick={handleClick}
      style={{ width: '16px', flex: 'none', cursor: 'pointer', color: 'var(--color-fg-muted)', display: 'flex', alignItems: 'center', height: '18px' }}
    >
      {expanded ? '▼' : '▶'}
    </div>
  );
}

function ActionLabel({ action, hasError }: { action: any; hasError: boolean }) {
  const duration = action.endTime && action.startTime ? Math.round(action.endTime - action.startTime) : 0;
  return (
    <div className="hbox" style={{ flex: 1, justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', display: 'flex' }}>
      <span style={{ fontFamily: 'monospace', fontSize: '13px', wordBreak: 'break-all', color: hasError ? 'var(--color-danger-fg)' : 'var(--color-fg-default)' }}>
        {action.apiName}
      </span>
      <span style={{ fontSize: '11px', color: 'var(--color-fg-muted)', whiteSpace: 'nowrap' }}>{duration}ms</span>
    </div>
  );
}

// ── Custom hook ────────────────────────────────────────────────────────────

function useScrollIntoViewWhenSelected(isSelected: boolean) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (isSelected) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [isSelected]);
  return ref;
}

// ── ActionTreeNode ─────────────────────────────────────────────────────────

const ActionTreeNode = ({ action, selectedAction, setSelectedAction, depth = 0 }: ActionTreeNodeProps) => {
  const isSelected = selectedAction === action;
  const hasError   = !!action.error;
  const hasChildren = Array.isArray(action.children) && action.children.length > 0;
  const [expanded, setExpanded] = useState(false);
  const ref = useScrollIntoViewWhenSelected(isSelected);

  const handleToggle = useCallback(() => setExpanded(v => !v), []);
  const handleSelect = useCallback(() => setSelectedAction(action), [action, setSelectedAction]);

  const bg = isSelected ? 'var(--color-checks-line-selected-bg)' : hasError ? 'var(--color-checks-logline-error-bg)' : 'transparent';
  const borderLeft = isSelected ? '4px solid var(--color-accent-emphasis)' : '4px solid transparent';

  return (
    <>
      <li
        ref={ref}
        onClick={handleSelect}
        style={{ padding: `8px 15px 8px ${15 + depth * 15}px`, borderBottom: '1px solid var(--color-border-default)', cursor: 'pointer', background: bg, borderLeft, display: 'flex', flexDirection: 'column' }}
      >
        <div className="hbox" style={{ alignItems: 'flex-start', gap: '5px', display: 'flex' }}>
          <ExpanderIcon hasChildren={hasChildren} expanded={expanded} onToggle={handleToggle} />
          <ActionLabel action={action} hasError={hasError} />
        </div>
      </li>
      {expanded && hasChildren && action.children.map((child: any, i: number) => (
        <ActionTreeNode key={i} action={child} selectedAction={selectedAction} setSelectedAction={setSelectedAction} depth={depth + 1} />
      ))}
    </>
  );
};

// ── ActionList ─────────────────────────────────────────────────────────────

interface ActionListProps {
  actions: any[];
  flatActions?: any[];
  selectedAction: any;
  setSelectedAction: (action: any) => void;
  width?: number;
}

export const ActionList = ({ actions, flatActions, selectedAction, setSelectedAction, width }: ActionListProps) => {
  const totalCount = flatActions ? flatActions.length : actions.length;

  return (
    <div className="vbox" style={{ width: `${width ?? 350}px`, flex: 'none', borderRight: '1px solid var(--color-border-default)', overflowY: 'auto', background: 'var(--color-canvas-subtle)', display: 'flex', flexDirection: 'column' }}>
      <div className="tabbed-pane-tab-strip" style={{ paddingLeft: '15px', padding: '10px 15px', fontWeight: 600, borderBottom: '1px solid var(--color-border-default)' }}>Actions ({totalCount})</div>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {actions.map((action, i) => (
          <ActionTreeNode key={i} action={action} selectedAction={selectedAction} setSelectedAction={setSelectedAction} />
        ))}
      </ul>
    </div>
  );
};
