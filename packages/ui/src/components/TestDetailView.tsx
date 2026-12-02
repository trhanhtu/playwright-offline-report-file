import React, { useState, useCallback } from 'react';
import { AnsiText } from './AnsiText';
import { CollapsibleChip } from './common/CollapsibleChip';
import { StatusIcon } from './common/StatusIcon';
import { TestStepNode } from './test-details/TestStepNode';
import { AttachmentViewer } from './test-details/AttachmentViewer';
import { ReportViewBlock } from './ReportViewBlock';
import { useTestDetails, LogItem } from '../hooks/useTestDetails';
import { copyToClipboard } from '../utils/clipboard';

// ── Pure helpers ───────────────────────────────────────────────────────────

function stripAnsiForCopy(text: string): string {
  return text.replace(/\x1b\[[0-9;]*m/g, '');
}

function useCopyFlash(getText: () => string) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async () => {
    const success = await copyToClipboard(getText());
    if (!success) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }, [getText]);
  return { copied, copy };
}

function CopyBtn({ onCopy, copied }: { onCopy: () => void; copied: boolean }) {
  return (
    <button
      onClick={onCopy}
      style={{
        background: 'var(--color-btn-bg)',
        border: '1px solid var(--color-btn-border)',
        borderRadius: '4px',
        padding: '2px 8px',
        fontSize: '11px',
        cursor: 'pointer',
        color: copied ? 'var(--color-icon-success)' : 'var(--color-btn-text)',
        fontWeight: copied ? 'bold' : 'normal',
        flexShrink: 0,
      }}
    >
      {copied ? 'Copied!' : 'Copy'}
    </button>
  );
}

// ── ErrorBlock ─────────────────────────────────────────────────────────────

function ErrorBlock({ stackTrace }: { stackTrace: string }) {
  const getText = useCallback(() => stripAnsiForCopy(stackTrace), [stackTrace]);
  const { copied, copy } = useCopyFlash(getText);

  return (
    <CollapsibleChip id="test-errors-block" title="Errors" defaultExpanded={true}>
      <div
        className="test-error-container test-error-text"
        style={{
          background: 'var(--color-danger-subtle)',
          border: '1px solid var(--color-danger-emphasis)',
          borderRadius: '6px',
          padding: '12px',
        }}
      >
        <div className="test-error-view">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '6px' }}>
            <CopyBtn onCopy={copy} copied={copied} />
          </div>
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: 'var(--color-danger-fg)' }}>
            <AnsiText text={stackTrace} />
          </pre>
        </div>
      </div>
    </CollapsibleChip>
  );
}

// ── ConsoleLogsBlock ───────────────────────────────────────────────────────

function LogRow({ log }: { log: LogItem }) {
  const isStderr = log.stream === 'stderr';
  const getText = useCallback(() => stripAnsiForCopy(log.text), [log.text]);
  const { copied, copy } = useCopyFlash(getText);

  return (
    <div
      className="test-log-row"
      style={{
        marginBottom: '8px',
        padding: '8px',
        borderRadius: '4px',
        background: isStderr ? 'var(--color-danger-subtle)' : 'var(--color-canvas-subtle)',
        border: `1px solid ${isStderr ? 'var(--color-danger-emphasis)' : 'var(--color-border-default)'}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
        <span
          style={{
            fontSize: '10px',
            fontWeight: 'bold',
            padding: '1px 6px',
            borderRadius: '4px',
            background: isStderr ? 'var(--color-danger-emphasis)' : 'var(--color-canvas-default)',
            color: isStderr ? '#fff' : 'var(--color-fg-muted)',
            border: `1px solid ${isStderr ? 'var(--color-danger-emphasis)' : 'var(--color-border-default)'}`,
            flexShrink: 0,
          }}
        >
          {isStderr ? 'stderr' : 'stdout'}
        </span>
        <div style={{ flex: 1 }} />
        <CopyBtn onCopy={copy} copied={copied} />
      </div>
      <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: isStderr ? 'var(--color-danger-fg)' : 'inherit', fontSize: '12px' }}>
        <AnsiText text={log.text} />
      </pre>
    </div>
  );
}

function ConsoleLogsBlock({ logs }: { logs: LogItem[] }) {
  const getAllText = useCallback(
    () => logs.map((l) => `[${l.stream}] ${stripAnsiForCopy(l.text)}`).join('\n---\n'),
    [logs]
  );
  const { copied, copy } = useCopyFlash(getAllText);

  return (
    <CollapsibleChip id="test-console-logs-block" title={`Console Logs (${logs.length})`} defaultExpanded={false}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
        <CopyBtn onCopy={copy} copied={copied} />
      </div>
      {logs.map((log, idx) => (
        <LogRow key={idx} log={log} />
      ))}
    </CollapsibleChip>
  );
}

// ── TestDetailView ─────────────────────────────────────────────────────────

export interface TestDetailViewProps {
  test: any;
  query: (sql: string, params?: any[]) => Promise<any[]>;
  onClose: () => void;
}

export const TestDetailView: React.FC<TestDetailViewProps> = ({ test, query, onClose }) => {
  if (!test) return null;

  const currentTestId = test.test_id ?? test.id;
  const {
    attempts,
    activeAttemptId,
    setActiveAttemptId,
    attachments,
    steps,
    logs,
    loading,
  } = useTestDetails(currentTestId, query);

  const activeAttempt = attempts.find((a) => a.id === activeAttemptId);
  const parsedTags = activeAttempt?.tags ? (JSON.parse(activeAttempt.tags) as string[]) : [];

  const isViewAttachment = (name: string) =>
    name === 'orf-view' ||
    name.startsWith('orf-view-') ||
    name === 'report-view' ||
    name.startsWith('report-view-');

  const isDataAttachment = (name: string) =>
    name === 'orf-data' ||
    name.startsWith('orf-data-') ||
    name === 'report-data' ||
    name.startsWith('report-data-');

  const viewAttachments = React.useMemo(
    () => attachments.filter((a) => isViewAttachment(a.name)),
    [attachments]
  );

  const dataAttachments = React.useMemo(
    () => attachments.filter((a) => isDataAttachment(a.name)),
    [attachments]
  );

  const combinedData = React.useMemo(() => {
    const result: Record<string, any> = {};
    for (const att of dataAttachments) {
      if (!att.body) continue;
      try {
        const text = typeof att.body === 'string' ? att.body : new TextDecoder().decode(att.body);
        const parsed = JSON.parse(text);
        if (typeof parsed === 'object' && parsed !== null) {
          Object.assign(result, parsed);
          const cleanName = att.name.replace(/^(orf-data-|report-data-|orf-data|report-data)/, '');
          if (cleanName) {
            result[cleanName] = parsed;
          }
        }
      } catch {}
    }
    return result;
  }, [dataAttachments]);

  return (
    <div
      className="test-case-column"
      style={{
        flex: '1 1 auto',
        overflow: 'auto',
        backgroundColor: 'var(--color-canvas-default)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header View */}
      <div
        className="header-view"
        style={{
          flex: 'none',
          padding: '12px 16px',
          borderBottom: '1px solid var(--color-border-default)',
          background: 'var(--color-canvas-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px', fontSize: '13px' }}>
          <div className="test-case-path" style={{ color: 'var(--color-fg-muted)' }}>
            {test.project_name && <strong style={{ color: 'var(--color-fg-default)' }}>{test.project_name}</strong>}
            {test.project_name && test.file_name && ' › '}
            {test.file_name}
          </div>
          <div style={{ flex: '1 1 auto' }} />
          <button
            onClick={onClose}
            className="button"
            style={{
              cursor: 'pointer',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px solid var(--color-border-default)',
              background: 'var(--color-btn-bg)',
              color: 'var(--color-btn-text)',
            }}
          >
            ↩ Back to list
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <StatusIcon status={activeAttempt?.status || test.status} />
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--color-fg-default)' }}>
            {test.title}
          </h2>
          <div style={{ flex: '1 1 auto' }} />
          <span style={{ fontSize: '13px', color: 'var(--color-fg-muted)' }}>
            {activeAttempt ? `${activeAttempt.duration}ms` : `${test.duration}ms`}
          </span>
        </div>

        {/* Tags */}
        {parsedTags.length > 0 && (
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
            {parsedTags.map((tag: string, idx: number) => (
              <span key={idx} className="label label-color-0" style={{ fontSize: '11px' }}>
                {tag.replace(/^@/, '')}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Attempts / Run Tabs */}
      {attempts.length > 1 && (
        <div
          className="tabbed-pane-tabs-view"
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--color-border-default)',
            background: 'var(--color-canvas-subtle)',
            padding: '0 16px',
          }}
        >
          {attempts.map((attempt) => (
            <div
              key={attempt.id}
              onClick={() => setActiveAttemptId(attempt.id)}
              style={{
                padding: '8px 16px',
                borderBottom: activeAttemptId === attempt.id ? '2px solid var(--color-accent-fg)' : 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: activeAttemptId === attempt.id ? 600 : 400,
                color: activeAttemptId === attempt.id ? 'var(--color-fg-default)' : 'var(--color-fg-muted)',
              }}
            >
              <StatusIcon status={attempt.status} />
              <span>{attempt.attempt === 0 ? 'Run' : `Retry #${attempt.attempt}`}</span>
              <span style={{ fontSize: '11px', color: 'var(--color-fg-muted)' }}>{attempt.duration}ms</span>
            </div>
          ))}
        </div>
      )}

      {/* Main Content Pane */}
      <div style={{ flex: 1, padding: '16px', overflow: 'auto' }}>
        {loading ? (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--color-fg-muted)' }}>
            Loading test details...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Error Banner with ANSI formatting */}
            {activeAttempt?.stack_trace && <ErrorBlock stackTrace={activeAttempt.stack_trace} />}

            {/* Test Steps Tree */}
            {steps.length > 0 && (
              <CollapsibleChip id="test-steps-block" title={`Test Steps (${steps.length})`} defaultExpanded={true}>
                <div style={{ borderLeft: '2px solid var(--color-border-default)', paddingLeft: '8px' }}>
                  {steps.map((step) => (
                    <TestStepNode key={step.id} step={step} />
                  ))}
                </div>
              </CollapsibleChip>
            )}

            {/* Console Logs */}
            {logs.length > 0 && <ConsoleLogsBlock logs={logs} />}

            {/* Custom Report Views */}
            {viewAttachments.length > 0 && (
              <CollapsibleChip
                id="test-custom-views-block"
                title={`Custom Report Views (${viewAttachments.length})`}
                defaultExpanded={true}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {viewAttachments.map((att) => {
                    const text = att.body
                      ? typeof att.body === 'string'
                        ? att.body
                        : new TextDecoder().decode(att.body)
                      : '';
                    const title = att.name.replace(/^(orf-view-|report-view-)/, '');
                    return (
                      <ReportViewBlock
                        key={att.id}
                        title={title !== 'orf-view' && title !== 'report-view' ? title : undefined}
                        content={text}
                        data={combinedData}
                      />
                    );
                  })}
                </div>
              </CollapsibleChip>
            )}

            {/* Interactive Attachments */}
            {attachments.length > 0 && (
              <CollapsibleChip id="test-attachments-block" title={`Attachments (${attachments.length})`} defaultExpanded={true}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {attachments.map((att) => (
                    <AttachmentViewer
                      key={att.id}
                      attachment={att}
                      query={query}
                      testTitle={test.title}
                    />
                  ))}
                </div>
              </CollapsibleChip>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
