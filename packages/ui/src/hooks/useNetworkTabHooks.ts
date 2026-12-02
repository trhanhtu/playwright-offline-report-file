import { useState, useMemo, useCallback } from 'react';
import { useJsFilter } from './useJsFilter';
import { useHash } from './useHash';
import { copyToClipboard } from '../utils/clipboard';
import { formatFetchRequest, formatPlaywrightRequest } from './useNetworkScriptGenerator';

// ── Private helpers ────────────────────────────────────────────────────────

function matchesTypeFilter(mime: string, filterType: string): boolean {
  if (filterType === 'All')   return true;
  if (filterType === 'Fetch') return mime.includes('json') || mime.includes('plain');
  if (filterType === 'HTML')  return mime.includes('html');
  if (filterType === 'JS')    return mime.includes('javascript');
  if (filterType === 'CSS')   return mime.includes('css');
  if (filterType === 'Font')  return mime.includes('font');
  if (filterType === 'Image') return mime.includes('image');
  return true;
}

async function getRequestBodyText(
  evt: any,
  requestBodyCache: any,
  getRawBodyText: (sha1: string | null) => Promise<string | null>,
): Promise<string | null> {
  return evt.requestBody ?? await (
    requestBodyCache?.text
      ? Promise.resolve(requestBodyCache.text)
      : getRawBodyText(evt.requestBodySha1)
  );
}

async function buildCurlCommand(
  evt: any,
  requestBodyCache: any,
  getRawBodyText: (sha1: string | null) => Promise<string | null>,
): Promise<string> {
  const bodyStr = await getRequestBodyText(evt, requestBodyCache, getRawBodyText);
  let curl = `curl '${evt.url}' \\\n`;
  if (evt.method && evt.method !== 'GET') curl += `  -X '${evt.method}' \\\n`;
  (evt.requestHeaders || []).forEach((h: { name: string; value: string }) => {
    curl += `  -H '${h.name}: ${h.value.replace(/'/g, "'\\''")}' \\\n`;
  });
  if (bodyStr && evt.method !== 'GET' && evt.method !== 'HEAD') {
    curl += `  --data-raw '${bodyStr.replace(/'/g, "'\\''")}' `;
  }
  return curl.endsWith(' \\\n') ? curl.slice(0, -3) : curl;
}

async function getResponseBodyText(
  evt: any,
  responseBodyCache: any,
  getRawBodyText: (sha1: string | null) => Promise<string | null>,
): Promise<string> {
  if (responseBodyCache?.text) return responseBodyCache.text;
  if (evt.responseBodySha1) return (await getRawBodyText(evt.responseBodySha1)) ?? '{}';
  return '{}';
}

// ── Exported hooks ─────────────────────────────────────────────────────────

export function useRowTiming(evt: any): number {
  return useMemo(() => {
    const t = evt._monotonicTime
      ?? (typeof evt.timestamp === 'string' ? new Date(evt.timestamp).getTime() : evt.timestamp)
      ?? 0;
    return t as number;
  }, [evt]);
}

export function useCorrelatedAction(evtTime: number, actions?: any[]) {
  return useMemo(() => {
    if (!actions || evtTime === 0) return null;
    return actions.find(a => evtTime >= a.startTime && evtTime <= a.endTime) ?? null;
  }, [evtTime, actions]);
}

export function useNetworkFilter(networkEvents: any[]) {
  const { params, updateHash } = useHash();
  const filterType = params.get('networkFilterType') || 'All';
  const setFilterType = (type: string) => updateHash({ networkFilterType: type === 'All' ? null : type });

  const byType = useMemo(() =>
    networkEvents.filter(evt => matchesTypeFilter((evt.type || '').toLowerCase(), filterType)),
    [networkEvents, filterType],
  );

  const { expr, error, filtered, handleChange, clear } = useJsFilter(byType, 'evt', 'networkLogFilter');

  return { expr, error, filterType, setFilterType, filtered, handleChange, clear };
}

export function useDetailPanelActions(
  evt: any,
  requestBodyCache: any,
  responseBodyCache: any,
  getRawBodyText: (sha1: string | null) => Promise<string | null>,
) {
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [copiedFetch, setCopiedFetch] = useState(false);
  const [copiedPlaywright, setCopiedPlaywright] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  const handleCopyCurl = useCallback(async () => {
    const curl = await buildCurlCommand(evt, requestBodyCache, getRawBodyText);
    const success = await copyToClipboard(curl);
    if (!success) return;
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1200);
  }, [evt, requestBodyCache, getRawBodyText]);

  const handleCopyFetch = useCallback(async () => {
    const bodyStr = await getRequestBodyText(evt, requestBodyCache, getRawBodyText);
    const fetchCode = formatFetchRequest(evt, bodyStr).trim();
    const success = await copyToClipboard(fetchCode);
    if (!success) return;
    setCopiedFetch(true);
    setTimeout(() => setCopiedFetch(false), 1200);
  }, [evt, requestBodyCache, getRawBodyText]);

  const handleCopyPlaywright = useCallback(async () => {
    const bodyStr = await getRequestBodyText(evt, requestBodyCache, getRawBodyText);
    const pwCode = formatPlaywrightRequest(evt, bodyStr).trim();
    const success = await copyToClipboard(pwCode);
    if (!success) return;
    setCopiedPlaywright(true);
    setTimeout(() => setCopiedPlaywright(false), 1200);
  }, [evt, requestBodyCache, getRawBodyText]);

  const handleCopyMarkdown = useCallback(async () => {
    const curl = await buildCurlCommand(evt, requestBodyCache, getRawBodyText);
    const resBodyStr = await getResponseBodyText(evt, responseBodyCache, getRawBodyText);
    const md = `# request:\n\`\`\`bash\n${curl}\n\`\`\`\n\n# response\n\`\`\`json\n${resBodyStr}\n\`\`\``;
    const success = await copyToClipboard(md);
    if (!success) return;
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1200);
  }, [evt, requestBodyCache, responseBodyCache, getRawBodyText]);

  return {
    handleCopyCurl,
    handleCopyFetch,
    handleCopyPlaywright,
    handleCopyMarkdown,
    copiedCurl,
    copiedFetch,
    copiedPlaywright,
    copiedMd,
  };
}
