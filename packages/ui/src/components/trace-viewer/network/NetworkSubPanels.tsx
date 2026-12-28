import { JsonViewer, type ActiveLink } from '../../common/JsonViewer';
import { SectionLabel, MutedItalic, ExpandableSection } from './NetworkHelpers';
import { getQueryParams, formatRequestBody } from './networkUtils';

export function BodyView({ cache, kind, activeLinks = [] }: { evt?: any; cache: any; kind: 'request' | 'response'; activeLinks?: ActiveLink[] }) {
  if (!cache || cache.content === 'loading') return <MutedItalic>Loading…</MutedItalic>;
  if (cache.content === 'no-body')   return <MutedItalic>No {kind} body recorded.</MutedItalic>;
  if (cache.content === 'not-found') return <MutedItalic>{kind} body not available.</MutedItalic>;
  if (cache.content === 'text' && cache.text) return <JsonViewer text={cache.text} activeLinks={activeLinks} />;
  if (cache.content?.type === 'binary')      return <MutedItalic>Binary response ({cache.content.mime}, {cache.content.bytes} bytes).</MutedItalic>;
  if (cache.content?.type === 'decode-error') return <MutedItalic>Could not decode as UTF-8 ({cache.content.bytes} bytes).</MutedItalic>;
  return null;
}

export function HeadersTable({ headers }: { headers: { name: string; value: string }[] }) {
  return (
    <table className="network-request-details-table" style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '12px' }}>
      <tbody>
        {headers.map((h, i) => (
          <tr key={i} style={{ borderBottom: '1px solid var(--color-border-subtle, rgba(240, 246, 252, 0.1))' }}>
            <td style={{ padding: '4px 8px', color: 'var(--color-accent-fg, #58a6ff)', verticalAlign: 'top', width: '35%' }}>{h.name}</td>
            <td style={{ padding: '4px 8px', color: 'var(--color-fg-default, #c9d1d9)', wordBreak: 'break-all', verticalAlign: 'top' }}>{h.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function HeadersPanel({ evt }: { evt: any }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <ExpandableSection title="General">
        <table className="network-request-details-table" style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '12px' }}>
          <tbody>
            <tr><td style={{ padding: '4px 8px', color: 'var(--color-fg-muted, #8b949e)', width: '35%' }}>URL</td><td style={{ padding: '4px 8px', wordBreak: 'break-all' }}>{evt.url}</td></tr>
            <tr><td style={{ padding: '4px 8px', color: 'var(--color-fg-muted, #8b949e)' }}>Method</td><td style={{ padding: '4px 8px' }}>{evt.method}</td></tr>
            <tr>
              <td style={{ padding: '4px 8px', color: 'var(--color-fg-muted, #8b949e)' }}>Status Code</td>
              <td style={{ padding: '4px 8px' }}>
                <span style={{ color: evt.status >= 400 ? 'var(--color-danger-fg, #f85149)' : 'var(--color-success-fg, #3fb950)', fontWeight: 'bold' }}>
                  {evt.status} {evt.statusText}
                </span>
              </td>
            </tr>
            <tr><td style={{ padding: '4px 8px', color: 'var(--color-fg-muted, #8b949e)' }}>Duration</td><td style={{ padding: '4px 8px' }}>{evt.duration}</td></tr>
            <tr><td style={{ padding: '4px 8px', color: 'var(--color-fg-muted, #8b949e)' }}>Size</td><td style={{ padding: '4px 8px' }}>{evt.size}</td></tr>
          </tbody>
        </table>
      </ExpandableSection>
      <ExpandableSection title="Request Headers" count={evt.requestHeaders?.length ?? 0}>
        <HeadersTable headers={evt.requestHeaders ?? []} />
      </ExpandableSection>
      <ExpandableSection title="Response Headers" count={evt.responseHeaders?.length ?? 0}>
        <HeadersTable headers={evt.responseHeaders ?? []} />
      </ExpandableSection>
    </div>
  );
}

export function QueryParamsPanel({ evt }: { evt: any }) {
  const queryParams = getQueryParams(evt.url);
  if (queryParams.length === 0) {
    return <div style={{ padding: '15px', color: 'var(--color-fg-muted, #8b949e)' }}>No query parameters.</div>;
  }
  return (
    <div style={{ padding: '15px' }}>
      <SectionLabel>Query Parameters ({queryParams.length})</SectionLabel>
      <table className="network-request-details-table" style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'monospace', fontSize: '12px' }}>
        <tbody>
          {queryParams.map((p, i) => (
            <tr key={i} style={{ borderBottom: '1px solid var(--color-border-subtle, rgba(240, 246, 252, 0.1))' }}>
              <td style={{ padding: '4px 8px', color: 'var(--color-accent-fg, #58a6ff)', verticalAlign: 'top', width: '35%' }}>{p.name}</td>
              <td style={{ padding: '4px 8px', color: 'var(--color-fg-default, #c9d1d9)', wordBreak: 'break-all', verticalAlign: 'top' }}>{p.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PayloadPanel({ evt, requestBodyCache, kind = 'request' }: { evt: any; requestBodyCache: any; kind?: 'request' | 'response' }) {
  const queryParams = getQueryParams(evt.url);
  const formattedBody = formatRequestBody(evt.requestBody);
  const hasNothing = queryParams.length === 0 && !formattedBody && !evt.requestBodySha1;

  return (
    <div style={{ padding: '15px' }}>
      {hasNothing && <div style={{ color: 'var(--color-fg-muted, #8b949e)' }}>No payload.</div>}
      {formattedBody ? (
        <JsonViewer text={formattedBody} title="Request Body" />
      ) : evt.requestBodySha1 ? (
        <>
          <SectionLabel>Request Body</SectionLabel>
          <BodyView cache={requestBodyCache} kind={kind} />
        </>
      ) : null}
    </div>
  );
}
