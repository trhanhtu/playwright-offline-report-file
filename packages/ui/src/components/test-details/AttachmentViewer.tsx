import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as fflate from 'fflate';
import { copyToClipboard } from '../../utils/clipboard';
import { NativeTraceViewer } from '../../NativeTraceViewer';
import { ReportViewBlock } from '../ReportViewBlock';

export interface Attachment {
  id: number;
  test_id: number;
  name: string;
  content_type: string;
  body?: Uint8Array | null;
}

type Query = (sql: string, params?: any[]) => Promise<any[]>;

// ── Pure Helpers ──────────────────────────────────────────────────────────

const reconstructTrace = async (
  query: Query,
  attachmentId: number,
  includeNetworkBodies: boolean,
): Promise<Record<string, Uint8Array> | null> => {
  const bRows = await query('SELECT body FROM attachments WHERE id = ?', [attachmentId]);
  const bodyBytes = bRows[0]?.body;
  if (!bodyBytes) return null;

  const zip = fflate.unzipSync(bodyBytes);
  if (!includeNetworkBodies) return zip;

  const allSha1s = new Set<string>();
  for (const [_, data] of Object.entries(zip)) {
    const text = new TextDecoder().decode(data);
    (text.match(/\b[a-f0-9]{40}\b/g) || []).forEach((m) => allSha1s.add(m));
  }

  const hashArray = Array.from(allSha1s);
  const batchSize = 100;
  for (let i = 0; i < hashArray.length; i += batchSize) {
    const batch = hashArray.slice(i, i + batchSize);
    const placeholders = batch.map(() => '?').join(',');
    const rows = await query(`SELECT sha1, body FROM trace_resources WHERE sha1 IN (${placeholders})`, batch);
    for (const row of rows) {
      const normSha1 = (row.sha1 as string).replace(/\\/g, '/');
      if (normSha1.startsWith('resources/')) {
        zip[normSha1] = new Uint8Array(row.body);
      } else if (normSha1.startsWith('src/')) {
        zip[normSha1] = new Uint8Array(row.body);
      } else {
        zip[`resources/${normSha1}`] = new Uint8Array(row.body);
      }
    }
  }

  const srcRows = await query("SELECT sha1, body FROM trace_resources WHERE sha1 LIKE 'src/%' OR sha1 LIKE 'src@%' OR sha1 LIKE 'src\\%' OR sha1 LIKE '%.webm' OR sha1 LIKE '%.mp4'");
  for (const row of srcRows) {
    const norm = (row.sha1 as string).replace(/\\/g, '/');
    if (norm.startsWith('src@')) {
      zip[`resources/${norm}`] = new Uint8Array(row.body);
    } else {
      zip[norm] = new Uint8Array(row.body);
    }
  }

  return zip;
};

const makeQueryResource = (query: Query) => async (sha1: string): Promise<[Uint8Array | null, string | null]> => {
  try {
    const norm = sha1.replace(/\\/g, '/');
    let rows = await query('SELECT body FROM trace_resources WHERE sha1 = ?', [norm]);
    if (rows.length === 0) {
      const bareHash = norm.replace(/^resources\//, '').replace(/^src[@/]/, '').replace(/^screencast\//, '').replace(/\.[^.]+$/, '');
      const bareWithExt = norm.replace(/^resources\//, '').replace(/^screencast\//, '');
      rows = await query('SELECT body FROM trace_resources WHERE sha1 = ? OR sha1 = ? OR sha1 LIKE ? OR sha1 LIKE ? OR sha1 LIKE ? OR sha1 LIKE ?', [
        bareWithExt,
        bareHash,
        `${bareHash}.%`,
        `src/${bareHash}%`,
        `src@${bareHash}%`,
        `%${bareHash}%`
      ]);
    }
    if (rows.length > 0 && rows[0].body) return [rows[0].body as Uint8Array, null];
    return [null, `Query returned ${rows.length} rows.`];
  } catch (e: any) {
    return [null, `query error: ${e.message}`];
  }
};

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

const isImageAttachment = (att: Attachment): boolean => {
  if (att.content_type?.startsWith('image/')) return true;
  const name = att.name.toLowerCase();
  return (
    name.endsWith('.webp') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.gif') ||
    name.endsWith('.svg')
  );
};

const isTextAttachment = (att: Attachment): boolean => {
  if (
    att.content_type === 'text/plain' ||
    att.content_type === 'text/markdown' ||
    att.content_type === 'application/json' ||
    att.content_type === 'text/uri-list'
  ) {
    return true;
  }
  const name = att.name.toLowerCase();
  return (
    name.endsWith('.txt') ||
    name.endsWith('.log') ||
    name.endsWith('.json') ||
    name.endsWith('.md') ||
    name.endsWith('.har')
  );
};

const checkTombstone = (att: Attachment): { isTombstone: boolean; message: string; cloudUrl?: string } => {
  if (att.content_type === 'text/uri-list' && att.body) {
    const url = new TextDecoder().decode(att.body).trim();
    return {
      isTombstone: true,
      message: 'Attachment uploaded to remote cloud storage due to report size budget.',
      cloudUrl: url,
    };
  }

  if (att.body && att.body.length > 0) {
    try {
      const text = new TextDecoder().decode(att.body);
      if (text.startsWith('[Attachment omitted:') || text.includes('exceeded limits or matched blacklist')) {
        return {
          isTombstone: true,
          message: text,
        };
      }
    } catch {
      // not text
    }
  }

  if (!att.body || att.body.length === 0) {
    if (att.content_type !== 'application/zip') {
      return {
        isTombstone: true,
        message: `Attachment content omitted to conserve file size budget.`,
      };
    }
  }

  return { isTombstone: false, message: '' };
};

// ── Image Zoom & Pan Modal ──────────────────────────────────────────────────

interface ImageZoomModalProps {
  src: string;
  name: string;
  contentType: string;
  onClose: () => void;
  onDownload: () => void;
}

const ImageZoomModal: React.FC<ImageZoomModalProps> = ({ src, name, contentType, onClose, onDownload }) => {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleZoomIn = () => setScale((s) => Math.min(s + 0.5, 6));
  const handleZoomOut = () => setScale((s) => Math.max(s - 0.5, 0.5));
  const handleReset = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      setScale((s) => Math.min(s + 0.25, 6));
    } else {
      setScale((s) => Math.max(s - 0.25, 0.5));
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  return (
    <div
      className="image-zoom-modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Modal Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 20px',
          background: 'rgba(20, 20, 20, 0.95)',
          color: '#f0f0f0',
          borderBottom: '1px solid #333',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontWeight: 600, fontSize: '14px' }}>{name}</span>
          <span
            style={{
              fontSize: '11px',
              padding: '2px 8px',
              borderRadius: '4px',
              background: '#333',
              color: '#aaa',
            }}
          >
            {contentType}
          </span>
          <span style={{ fontSize: '12px', color: '#888' }}>{Math.round(scale * 100)}%</span>
        </div>

        {/* Toolbar Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            onClick={handleZoomIn}
            className="button"
            title="Zoom In"
            style={{
              background: '#2a2a2a',
              color: '#fff',
              border: '1px solid #444',
              borderRadius: '4px',
              padding: '4px 10px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            +
          </button>
          <button
            onClick={handleZoomOut}
            className="button"
            title="Zoom Out"
            style={{
              background: '#2a2a2a',
              color: '#fff',
              border: '1px solid #444',
              borderRadius: '4px',
              padding: '4px 10px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            -
          </button>
          <button
            onClick={handleReset}
            className="button"
            title="Reset Zoom"
            style={{
              background: '#2a2a2a',
              color: '#fff',
              border: '1px solid #444',
              borderRadius: '4px',
              padding: '4px 10px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            100%
          </button>
          <button
            onClick={onDownload}
            className="button"
            title="Download Image"
            style={{
              background: 'var(--color-btn-primary-bg, #1f6feb)',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              padding: '4px 12px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            ⬇ Download
          </button>
          <button
            onClick={onClose}
            className="button"
            title="Close (Esc)"
            style={{
              background: '#444',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              padding: '4px 10px',
              cursor: 'pointer',
              fontWeight: 'bold',
              marginLeft: '8px',
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Modal Canvas Viewport */}
      <div
        style={{
          flex: 1,
          overflow: 'hidden',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: isDragging ? 'grabbing' : scale > 1 ? 'grab' : 'default',
          userSelect: 'none',
        }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <img
          src={src}
          alt={name}
          draggable={false}
          style={{
            maxWidth: scale <= 1 ? '90vw' : 'none',
            maxHeight: scale <= 1 ? '80vh' : 'none',
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 0.1s ease-out',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
            borderRadius: '4px',
          }}
        />
      </div>
    </div>
  );
};

// ── AttachmentViewer ────────────────────────────────────────────────────────

export interface AttachmentViewerProps {
  attachment: Attachment;
  query: Query;
  testTitle?: string;
}

export const AttachmentViewer: React.FC<AttachmentViewerProps> = ({ attachment, query, testTitle }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isZoomModalOpen, setIsZoomModalOpen] = useState(false);
  const [downloadingTrace, setDownloadingTrace] = useState(false);
  const [loadingNative, setLoadingNative] = useState(false);
  const [nativeZip, setNativeZip] = useState<Record<string, Uint8Array> | null>(null);

  const queryResource = React.useMemo(() => makeQueryResource(query), [query]);

  const handleViewNative = async () => {
    if (nativeZip) {
      setNativeZip(null);
      return;
    }
    setLoadingNative(true);
    try {
      const zip = await reconstructTrace(query, attachment.id, false);
      if (zip) setNativeZip(zip);
    } catch (e) {
      console.error('Failed to open native trace:', e);
    } finally {
      setLoadingNative(false);
    }
  };

  const tombstone = checkTombstone(attachment);
  const isImage = isImageAttachment(attachment);
  const isText = isTextAttachment(attachment);
  const isZip = attachment.content_type === 'application/zip' || attachment.name.endsWith('.zip');
  const isReportView =
    attachment.name === 'orf-view' ||
    attachment.name.startsWith('orf-view-') ||
    attachment.name === 'report-view' ||
    attachment.name.startsWith('report-view-');

  // Create Object URL for images
  useEffect(() => {
    if (!isImage || !attachment.body || attachment.body.length === 0) return;
    const url = URL.createObjectURL(new Blob([attachment.body as any], { type: attachment.content_type }));
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [attachment, isImage]);

  // Download attachment helper
  const handleDownload = useCallback(() => {
    if (!attachment.body) return;
    const blob = new Blob([attachment.body as any], { type: attachment.content_type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = attachment.name;
    a.click();
    URL.revokeObjectURL(url);
  }, [attachment]);

  // Decode text body
  const decodedText = React.useMemo(() => {
    if (!isText || !attachment.body || attachment.body.length === 0) return '';
    try {
      const raw = new TextDecoder().decode(attachment.body);
      if (attachment.content_type.includes('json') || attachment.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(raw);
          return JSON.stringify(parsed, null, 2);
        } catch {
          return raw;
        }
      }
      return raw;
    } catch {
      return '';
    }
  }, [attachment, isText]);

  const { copied, copy } = useCopyFlash(() => decodedText);

  // Download Trace zip with referenced blobs reconstructed
  const handleDownloadTrace = async () => {
    setDownloadingTrace(true);
    try {
      const bRows = await query('SELECT body FROM attachments WHERE id = ?', [attachment.id]);
      const bodyBytes = bRows[0]?.body;
      if (!bodyBytes) return;

      const zip = fflate.unzipSync(bodyBytes);
      const allSha1s = new Set<string>();

      for (const [_, data] of Object.entries(zip)) {
        const text = new TextDecoder().decode(data);
        (text.match(/\b[a-f0-9]{40}\b/g) || []).forEach((m) => allSha1s.add(m));
      }

      const hashArray = Array.from(allSha1s);
      const batchSize = 100;
      for (let i = 0; i < hashArray.length; i += batchSize) {
        const batch = hashArray.slice(i, i + batchSize);
        const placeholders = batch.map(() => '?').join(',');
        const rows = await query(`SELECT sha1, body FROM trace_resources WHERE sha1 IN (${placeholders})`, batch);
        for (const row of rows) {
          const normSha1 = (row.sha1 as string).replace(/\\/g, '/');
          zip[`resources/${normSha1}`] = new Uint8Array(row.body);
        }
      }

      const finalZip = fflate.zipSync(zip as any);
      const blob = new Blob([finalZip as any], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = attachment.name.endsWith('.zip') ? attachment.name : `${attachment.name}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Failed to download trace zip:', e);
    } finally {
      setDownloadingTrace(false);
    }
  };

  return (
    <div
      className="attachment-viewer-card"
      style={{
        border: '1px solid var(--color-border-default)',
        borderRadius: '6px',
        padding: '12px',
        background: 'var(--color-canvas-subtle)',
        marginBottom: '10px',
      }}
    >
      {/* Attachment Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontWeight: 600, color: 'var(--color-fg-default)' }}>{attachment.name}</span>
          <span
            style={{
              fontSize: '11px',
              padding: '1px 6px',
              borderRadius: '4px',
              background: 'var(--color-canvas-default)',
              color: 'var(--color-fg-muted)',
              border: '1px solid var(--color-border-default)',
            }}
          >
            {attachment.content_type}
          </span>
          {attachment.body && (
            <span style={{ fontSize: '11px', color: 'var(--color-fg-muted)' }}>
              {Math.round(attachment.body.length / 1024)} KB
            </span>
          )}
        </div>

        {/* Header Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {isText && decodedText && (
            <button
              onClick={copy}
              className="button"
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: '4px',
                cursor: 'pointer',
                background: 'var(--color-btn-bg)',
                border: '1px solid var(--color-btn-border)',
                color: copied ? 'var(--color-icon-success)' : 'var(--color-btn-text)',
              }}
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          )}
          {attachment.body && !isZip && !tombstone.isTombstone && (
            <button
              onClick={handleDownload}
              className="button"
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: '4px',
                cursor: 'pointer',
                background: 'var(--color-btn-bg)',
                border: '1px solid var(--color-btn-border)',
                color: 'var(--color-btn-text)',
              }}
            >
              ⬇ Download
            </button>
          )}
        </div>
      </div>

      {/* Body: Tombstone Notice */}
      {tombstone.isTombstone ? (
        <div
          className="tombstone-notice"
          style={{
            padding: '10px 14px',
            borderRadius: '6px',
            background: 'var(--color-attention-subtle, #3b2300)',
            border: '1px solid var(--color-attention-emphasis, #9a6700)',
            color: 'var(--color-attention-fg, #f0b72f)',
            fontSize: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
            <span>⚠️</span>
            <span>Attachment Omitted (Budget Limit Exceeded)</span>
          </div>
          <div style={{ marginTop: '4px', opacity: 0.9 }}>{tombstone.message}</div>
          {tombstone.cloudUrl && (
            <div style={{ marginTop: '8px' }}>
              <a
                href={tombstone.cloudUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  color: 'var(--color-accent-fg, #58a6ff)',
                  textDecoration: 'underline',
                  fontWeight: 500,
                }}
              >
                Open in Remote Cloud Storage ↗
              </a>
            </div>
          )}
        </div>
      ) : isImage && objectUrl ? (
        /* Body: Image with Pan & Zoom Modal */
        <div>
          <div
            style={{
              position: 'relative',
              display: 'inline-block',
              cursor: 'pointer',
              borderRadius: '4px',
              overflow: 'hidden',
              border: '1px solid var(--color-border-default)',
            }}
            onClick={() => setIsZoomModalOpen(true)}
            title="Click to Zoom & Pan"
          >
            <img
              src={objectUrl}
              alt={attachment.name}
              style={{
                maxWidth: '100%',
                maxHeight: '350px',
                display: 'block',
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: '6px',
                right: '6px',
                padding: '2px 8px',
                background: 'rgba(0, 0, 0, 0.7)',
                color: '#fff',
                fontSize: '11px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span>🔍</span> Click to zoom & pan
            </div>
          </div>

          {isZoomModalOpen && (
            <ImageZoomModal
              src={objectUrl}
              name={attachment.name}
              contentType={attachment.content_type}
              onClose={() => setIsZoomModalOpen(false)}
              onDownload={handleDownload}
            />
          )}
        </div>
      ) : isZip ? (
        /* Body: Trace Zip Attachment */
        <div>
          <p style={{ margin: '0 0 10px 0', color: 'var(--color-fg-muted)', fontSize: '13px' }}>
            Playwright execution trace archive. You can view the essential trace timeline natively, or download it to open in the official Playwright viewer.
          </p>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              onClick={handleViewNative}
              disabled={loadingNative || downloadingTrace}
              className="button"
              style={{
                background: 'var(--color-btn-primary-bg, #1f6feb)',
                color: '#fff',
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                cursor: loadingNative ? 'wait' : 'pointer',
                fontWeight: 600,
                fontSize: '12px',
              }}
            >
              {loadingNative ? 'Loading Trace...' : '▶ View Native Trace'}
            </button>
            <span style={{ color: 'var(--color-fg-muted)' }}>|</span>
            <button
              onClick={handleDownloadTrace}
              disabled={downloadingTrace || loadingNative}
              className="button"
              style={{
                background: 'var(--color-btn-bg)',
                color: 'var(--color-btn-text)',
                padding: '6px 14px',
                borderRadius: '6px',
                border: '1px solid var(--color-border-default)',
                cursor: downloadingTrace ? 'wait' : 'pointer',
                fontWeight: 500,
                fontSize: '12px',
              }}
            >
              {downloadingTrace ? 'Reconstructing Trace...' : '⬇ Download Trace (.zip)'}
            </button>
            <a
              href="https://trace.playwright.dev/"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--color-accent-fg)', textDecoration: 'none', fontSize: '12px' }}
            >
              Open trace.playwright.dev ↗
            </a>
          </div>
          {nativeZip && (
            <NativeTraceViewer
              zip={nativeZip}
              queryResource={queryResource}
              onClose={() => setNativeZip(null)}
              testTitle={testTitle}
            />
          )}
        </div>
      ) : isReportView && decodedText ? (
        <ReportViewBlock content={decodedText} />
      ) : isText && decodedText ? (
        /* Body: Formatted Text / JSON */
        <pre
          style={{
            margin: 0,
            padding: '10px',
            borderRadius: '4px',
            background: 'var(--color-canvas-default)',
            border: '1px solid var(--color-border-default)',
            color: 'var(--color-fg-default)',
            fontSize: '12px',
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
            maxHeight: '300px',
            overflowY: 'auto',
          }}
        >
          {decodedText}
        </pre>
      ) : (
        /* Body: Other binary attachments */
        <div style={{ color: 'var(--color-fg-muted)', fontSize: '12px' }}>
          Binary attachment ({attachment.content_type})
        </div>
      )}
    </div>
  );
};
