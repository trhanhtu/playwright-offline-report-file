import React, { useState } from 'react';
import { useHash } from '../../hooks/useHash';

export interface CollapsibleChipProps {
  id?: string;
  title: string;
  children: React.ReactNode;
  defaultExpanded?: boolean;
}

export const CollapsibleChip: React.FC<CollapsibleChipProps> = ({ id, title, children, defaultExpanded = true }) => {
  const { params, updateHash } = useHash();
  const [localExpanded, setLocalExpanded] = useState(defaultExpanded);
  
  const hashKey = id ? `expand_${id}` : null;
  const hashVal = hashKey ? params.get(hashKey) : null;
  const expanded = hashKey ? (hashVal !== null ? hashVal === 'true' : defaultExpanded) : localExpanded;

  const toggleExpanded = () => {
    if (hashKey) {
      updateHash({ [hashKey]: expanded ? 'false' : 'true' });
    } else {
      setLocalExpanded(!localExpanded);
    }
  };

  return (
    <div id={id} className="chip" style={{ marginBottom: '12px', border: '1px solid var(--color-border-default)', borderRadius: '6px' }}>
      <div 
        className={`chip-header expanded-${expanded}`} 
        title={title} 
        onClick={toggleExpanded}
        style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', alignItems: 'center', padding: '8px 12px', background: 'var(--color-canvas-subtle)', fontWeight: 600 }}
      >
        <svg aria-hidden="true" height="16" viewBox="0 0 16 16" version="1.1" width="16" className="octicon color-fg-muted" style={{ transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.1s', marginRight: '8px' }}>
          <path fillRule="evenodd" d="M12.78 6.22a.75.75 0 010 1.06l-4.25 4.25a.75.75 0 01-1.06 0L3.22 7.28a.75.75 0 011.06-1.06L8 9.94l3.72-3.72a.75.75 0 011.06 0z" />
        </svg>
        <span>{title}</span>
      </div>
      {expanded && (
        <div className="chip-body" style={{ padding: '12px' }}>
          {children}
        </div>
      )}
    </div>
  );
};
