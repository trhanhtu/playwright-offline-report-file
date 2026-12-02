import React, { useState } from 'react';
import { StatusIcon } from '../common/StatusIcon';

export interface Step {
  id: number;
  parent_step_id: number | null;
  title: string;
  duration: number;
  error_id: number | null;
  subtitle?: string | null;
  params?: string | null;
  children?: Step[];
}

export const TestStepNode: React.FC<{ step: Step }> = ({ step }) => {
  const [expanded, setExpanded] = useState(false);
  const [showParams, setShowParams] = useState(false);
  const hasChildren = step.children && step.children.length > 0;
  const isFailed = !!step.error_id;

  return (
    <div id={`step-${step.id}`} className={`test-step ${expanded ? 'expanded' : ''}`} style={{ marginLeft: '16px', marginTop: '6px' }}>
      <div
        className="test-step-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          cursor: hasChildren ? 'pointer' : 'default',
          gap: '6px',
          padding: '4px 6px',
          borderRadius: '4px',
          backgroundColor: isFailed ? 'var(--color-danger-subtle)' : 'transparent',
        }}
        onClick={() => hasChildren && setExpanded(!expanded)}
      >
        <span style={{ display: 'inline-block', width: '16px', color: 'var(--color-fg-muted)', fontSize: '10px' }}>
          {hasChildren ? (expanded ? '▼' : '▶') : ' '}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', marginRight: '2px' }}>
          <StatusIcon status={isFailed ? 'failed' : 'passed'} />
        </span>
        <span
          className="test-step-title"
          style={{
            fontWeight: 500,
            color: isFailed ? 'var(--color-danger-fg)' : 'var(--color-fg-default)',
          }}
        >
          {step.title}
        </span>
        {step.subtitle && (
          <span style={{ color: 'var(--color-fg-muted)', fontSize: '0.85em', fontStyle: 'italic' }}>
            — {step.subtitle}
          </span>
        )}
        {step.params && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowParams(!showParams);
            }}
            style={{
              padding: '1px 6px',
              fontSize: '0.75em',
              borderRadius: '10px',
              border: '1px solid var(--color-border-default)',
              background: showParams ? 'var(--color-accent-subtle)' : 'transparent',
              color: 'var(--color-fg-muted)',
              cursor: 'pointer',
            }}
          >
            params
          </button>
        )}
        <span style={{ flex: '1 1 auto' }} />
        <span className="test-step-duration" style={{ color: 'var(--color-fg-muted)', fontSize: '0.85em' }}>
          {step.duration}ms
        </span>
      </div>
      {showParams && step.params && (
        <pre
          style={{
            margin: '4px 0 4px 24px',
            padding: '6px',
            background: 'var(--color-canvas-subtle)',
            borderRadius: '4px',
            fontSize: '0.8em',
            whiteSpace: 'pre-wrap',
            color: 'var(--color-fg-muted)',
            border: '1px solid var(--color-border-muted)',
          }}
        >
          {step.params}
        </pre>
      )}
      {expanded && hasChildren && (
        <div className="test-step-body" style={{ borderLeft: '1px solid var(--color-border-muted)', marginLeft: '6px' }}>
          {step.children!.map((child) => (
            <TestStepNode key={child.id} step={child} />
          ))}
        </div>
      )}
    </div>
  );
};
