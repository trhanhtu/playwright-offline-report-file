import React, { useRef, useState, useMemo } from 'react';

export interface TimelineScrubberProps {
  actions: any[];
  screencastFrames: any[];
  screencastUrls: Record<string, string>;
  traceStartTime: number;
  traceDuration: number;
  selectedAction: any;
  setSelectedAction: (action: any) => void;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  actions,
  screencastFrames,
  screencastUrls,
  traceStartTime,
  traceDuration,
  selectedAction,
  setSelectedAction,
}) => {
  const timelineRef = useRef<HTMLDivElement>(null);
  const [hoverPosition, setHoverPosition] = useState<{ x: number; relativeTime: number } | null>(null);
  const [hoverFrame, setHoverFrame] = useState<any>(null);

  // Pre-calculate action layouts
  const actionLayouts = useMemo(() => {
    if (traceDuration === 0) return [];
    return actions.map((a: any) => {
      const leftPct = ((a.startTime - traceStartTime) / traceDuration) * 100;
      const widthPct = (((a.endTime || a.startTime) - a.startTime) / traceDuration) * 100;
      return {
        ...a,
        leftPct: Math.max(0, Math.min(100, leftPct)),
        widthPct,
      };
    });
  }, [actions, traceStartTime, traceDuration]);

  // Millisecond ruler divisions
  const rulerTicks = useMemo(() => {
    if (traceDuration === 0) return [];
    const ticks: { label: string; pct: number }[] = [];
    const stepCount = 5;
    for (let i = 0; i <= stepCount; i++) {
      const pct = (i / stepCount) * 100;
      const timeMs = Math.round((i / stepCount) * traceDuration);
      ticks.push({ label: `${timeMs}ms`, pct });
    }
    return ticks;
  }, [traceDuration]);

  // Handle mouse movements for the tooltip using binary search
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!timelineRef.current || traceDuration === 0) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const percent = x / rect.width;
    const hoverTime = traceStartTime + percent * traceDuration;

    setHoverPosition({ x, relativeTime: percent * traceDuration });

    if (screencastFrames.length === 0) {
      setHoverFrame(null);
      return;
    }

    // Binary search for closest frame
    let left = 0;
    let right = screencastFrames.length - 1;
    let closestFrame = screencastFrames[0];

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const frame = screencastFrames[mid];

      if (Math.abs(frame.timestamp - hoverTime) < Math.abs(closestFrame.timestamp - hoverTime)) {
        closestFrame = frame;
      }

      if (frame.timestamp < hoverTime) {
        left = mid + 1;
      } else if (frame.timestamp > hoverTime) {
        right = mid - 1;
      } else {
        break; // Exact match
      }
    }

    setHoverFrame(closestFrame);
  };

  const handleMouseLeave = () => {
    setHoverPosition(null);
    setHoverFrame(null);
  };

  // Tooltip positioning constraint to stay within screen
  const getTooltipStyle = () => {
    if (!hoverPosition) return { display: 'none' };
    const tooltipWidth = 200;
    let left = hoverPosition.x - tooltipWidth / 2;
    if (timelineRef.current) {
      const maxWidth = timelineRef.current.getBoundingClientRect().width;
      if (left < 0) left = 0;
      if (left + tooltipWidth > maxWidth) left = maxWidth - tooltipWidth;
    }
    return {
      left: `${left}px`,
      display: 'block',
    };
  };

  if (traceDuration === 0) return null;

  return (
    <div
      style={{
        position: 'relative',
        height: '48px',
        background: 'var(--color-canvas-subtle)',
        borderBottom: '1px solid var(--color-border-default)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '0 20px',
      }}
    >
      {/* Millisecond ruler */}
      <div
        style={{
          position: 'relative',
          height: '14px',
          marginBottom: '2px',
          fontSize: '10px',
          color: 'var(--color-fg-muted)',
          userSelect: 'none',
        }}
      >
        {rulerTicks.map((tick, idx) => (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${tick.pct}%`,
              transform: idx === 0 ? 'none' : idx === rulerTicks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
              whiteSpace: 'nowrap',
            }}
          >
            {tick.label}
          </div>
        ))}
      </div>

      {/* The interactive scrubber bar */}
      <div
        ref={timelineRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          position: 'relative',
          height: '24px',
          background: 'var(--color-border-default)',
          borderRadius: '4px',
          cursor: 'crosshair',
          overflow: 'hidden',
        }}
      >
        {/* Action Blocks */}
        {actionLayouts.map((a: any, idx: number) => {
          const isSelected = selectedAction && selectedAction.callId === a.callId;
          const isError = !!a.error;
          let bgColor = 'rgba(88, 166, 255, 0.45)';
          if (isError) bgColor = 'rgba(248, 81, 73, 0.85)';
          else if (isSelected) bgColor = 'rgba(46, 160, 67, 0.9)';

          return (
            <div
              key={idx}
              title={`${a.apiName} (${Math.round((a.endTime || a.startTime) - a.startTime)}ms)`}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedAction(a);
              }}
              style={{
                position: 'absolute',
                left: `${a.leftPct}%`,
                width: `max(3px, ${a.widthPct}%)`,
                top: 0,
                bottom: 0,
                background: bgColor,
                borderLeft: '1px solid rgba(255, 255, 255, 0.25)',
                borderRight: '1px solid rgba(255, 255, 255, 0.25)',
                cursor: 'pointer',
                zIndex: isSelected || isError ? 10 : 1,
              }}
            />
          );
        })}

        {/* Hover Line Marker */}
        {hoverPosition && (
          <div
            style={{
              position: 'absolute',
              left: `${hoverPosition.x}px`,
              top: 0,
              bottom: 0,
              width: '2px',
              background: 'var(--color-accent-emphasis)',
              pointerEvents: 'none',
              zIndex: 20,
            }}
          />
        )}
      </div>

      {/* Floating Hover Tooltip for Screencast Preview */}
      {hoverFrame && hoverPosition && (() => {
        const candidates = [hoverFrame.sha1, hoverFrame.file, hoverFrame._file].filter(Boolean);
        let previewUrl: string | undefined;
        for (const cand of candidates) {
          if (screencastUrls[cand]) {
            previewUrl = screencastUrls[cand];
            break;
          }
          const bare = cand.replace(/\\/g, '/').replace(/^resources\//, '').replace(/^screencast\//, '');
          if (screencastUrls[bare]) {
            previewUrl = screencastUrls[bare];
            break;
          }
        }
        if (!previewUrl) return null;

        return (
          <div
            style={{
              position: 'absolute',
              top: '52px',
              ...getTooltipStyle(),
              width: '200px',
              background: 'var(--color-canvas-overlay, #22272e)',
              border: '1px solid var(--color-border-default)',
              borderRadius: '6px',
              padding: '8px',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
              zIndex: 10000,
              pointerEvents: 'none',
            }}
          >
            <img
              src={previewUrl}
              alt="Screencast preview"
              style={{ width: '100%', height: 'auto', borderRadius: '4px', marginBottom: '4px', display: 'block' }}
            />
            <div style={{ fontSize: '11px', color: 'var(--color-fg-muted)', textAlign: 'center' }}>
              +{Math.round(hoverPosition.relativeTime)}ms
            </div>
          </div>
        );
      })()}
    </div>
  );
};
