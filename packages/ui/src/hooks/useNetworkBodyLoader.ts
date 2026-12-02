import { useState, useEffect } from 'react';
import type React from 'react';
import type { DetailTab } from '../components/trace-viewer/network/networkUtils';

type BodyCache = { sha1: string | null; content: React.ReactNode; text?: string } | null;

interface UseNetworkBodyLoaderProps {
  selectedNetworkEvent: any;
  networkDetailTab: DetailTab;
  zip: Record<string, Uint8Array>;
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>;
}

// ── Resource fetcher ───────────────────────────────────────────────────────

const fetchResource = async (
  sha1: string,
  zip: Record<string, Uint8Array>,
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>,
): Promise<[Uint8Array | null, string | null]> => {
  if (queryResource) return queryResource(sha1);
  const bytes = zip[`resources/${sha1}`] ?? null;
  return [bytes, bytes ? null : 'Not in memory zip'];
};

const isBinaryMime = (mime: string) =>
  mime.includes('image') || mime.includes('audio') || mime.includes('video') ||
  mime.includes('octet-stream') || mime.includes('pdf');

const decodeTextBody = (rawBytes: Uint8Array, mime: string): [string, string] | null => {
  try {
    let text = new TextDecoder('utf-8', { fatal: true }).decode(rawBytes);
    if (mime.includes('json')) {
      try { text = JSON.stringify(JSON.parse(text), null, 2); } catch { /* leave as-is */ }
    }
    return [text, text];
  } catch {
    return null;
  }
};

const resolveBodyContent = async (
  sha1: string,
  mime: string,
  zip: Record<string, Uint8Array>,
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>,
): Promise<{ content: React.ReactNode; text?: string; notFound?: boolean }> => {
  const [rawBytes] = await fetchResource(sha1, zip, queryResource);

  if (!rawBytes) {
    return { content: null, notFound: true };
  }
  if (isBinaryMime(mime)) {
    return { content: { type: 'binary', mime, bytes: rawBytes.byteLength } as any };
  }
  const decoded = decodeTextBody(rawBytes, mime);
  if (!decoded) {
    return { content: { type: 'decode-error', bytes: rawBytes.byteLength } as any };
  }
  return { content: decoded[0], text: decoded[1] };
};

// ── Hook ───────────────────────────────────────────────────────────────────

export const useNetworkBodyLoader = ({
  selectedNetworkEvent,
  networkDetailTab,
  zip,
  queryResource,
}: UseNetworkBodyLoaderProps) => {
  const [responseBodyCache, setResponseBodyCache] = useState<BodyCache>(null);
  const [requestBodyCache, setRequestBodyCache] = useState<BodyCache>(null);

  // Clear cache when event selection changes
  useEffect(() => {
    setResponseBodyCache(null);
    setRequestBodyCache(null);
  }, [selectedNetworkEvent]);

  // Load response body lazily
  useEffect(() => {
    if (networkDetailTab !== 'response' || !selectedNetworkEvent) return;
    const sha1: string | null = selectedNetworkEvent.responseBodySha1 ?? null;
    if (responseBodyCache?.sha1 === sha1) return;

    if (!sha1) {
      setResponseBodyCache({ sha1, content: 'no-body' });
      return;
    }

    setResponseBodyCache({ sha1, content: 'loading' });
    const mime = (selectedNetworkEvent.responseMimeType || selectedNetworkEvent.type || '').toLowerCase();

    resolveBodyContent(sha1, mime, zip, queryResource).then(({ content, text, notFound }) => {
      if (notFound) setResponseBodyCache({ sha1, content: 'not-found' });
      else if (text !== undefined) setResponseBodyCache({ sha1, content: 'text', text });
      else setResponseBodyCache({ sha1, content });
    });
  }, [networkDetailTab, selectedNetworkEvent, zip, queryResource]);

  // Load request body lazily
  useEffect(() => {
    if (networkDetailTab !== 'payload' || !selectedNetworkEvent) return;
    const sha1: string | null = selectedNetworkEvent.requestBodySha1 ?? null;
    if (requestBodyCache?.sha1 === sha1) return;

    if (!sha1) {
      setRequestBodyCache({ sha1, content: null });
      return;
    }

    setRequestBodyCache({ sha1, content: 'loading' });

    resolveBodyContent(sha1, 'application/json', zip, queryResource).then(({ content, text, notFound }) => {
      if (notFound) setRequestBodyCache({ sha1, content: 'not-found' });
      else if (text !== undefined) setRequestBodyCache({ sha1, content: 'text', text });
      else setRequestBodyCache({ sha1, content });
    });
  }, [networkDetailTab, selectedNetworkEvent, zip, queryResource]);

  const getRawBodyText = async (sha1: string | null): Promise<string | null> => {
    if (!sha1) return null;
    const [rawBytes] = await fetchResource(sha1, zip, queryResource);
    if (!rawBytes) return null;
    try { return new TextDecoder('utf-8').decode(rawBytes); } catch { return null; }
  };

  return { responseBodyCache, requestBodyCache, getRawBodyText };
};
