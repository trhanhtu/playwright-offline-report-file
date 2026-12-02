import React from 'react';

export interface StatusIconProps {
  status: string;
  size?: number;
  className?: string;
}

export const StatusIcon: React.FC<StatusIconProps> = ({ status, size = 16, className = '' }) => {
  const isFailed = status === 'failed' || status === 'unexpected' || status === 'timedOut';
  const isPassed = status === 'passed' || status === 'expected';
  const isFlaky = status === 'flaky';

  if (isFailed) {
    return (
      <svg className={`octicon color-text-danger ${className}`.trim()} style={{ color: 'var(--color-danger-fg, #cf222e)' }} viewBox="0 0 16 16" version="1.1" width={size} height={size} aria-hidden="true">
        <path fillRule="evenodd" d="M3.72 3.72a.75.75 0 011.06 0L8 6.94l3.22-3.22a.75.75 0 111.06 1.06L9.06 8l3.22 3.22a.75.75 0 11-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 01-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 010-1.06z" />
      </svg>
    );
  }

  if (isPassed) {
    return (
      <svg className={`octicon color-icon-success ${className}`.trim()} style={{ color: 'var(--color-success-fg, #1a7f37)' }} aria-hidden="true" height={size} viewBox="0 0 16 16" version="1.1" width={size}>
        <path fillRule="evenodd" d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z" />
      </svg>
    );
  }

  if (isFlaky) {
    return (
      <svg className={`octicon color-text-warning ${className}`.trim()} style={{ color: 'var(--color-attention-fg, #d29922)' }} aria-hidden="true" height={size} viewBox="0 0 16 16" version="1.1" width={size}>
        <path d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z" />
      </svg>
    );
  }

  return (
    <svg className={`octicon color-fg-muted ${className}`.trim()} style={{ color: 'var(--color-fg-muted, #8c959f)' }} aria-hidden="true" viewBox="0 0 16 16" width={size} height={size}>
      <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm9.78-2.22-5.5 5.5a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l5.5-5.5a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042Z" />
    </svg>
  );
};
