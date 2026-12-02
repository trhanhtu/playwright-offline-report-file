export const TYPE_COLORS: Record<string, string> = {
  json:  'var(--color-done-fg, #a371f7)',
  html:  'var(--color-accent-fg, #58a6ff)',
  js:    'var(--color-attention-fg, #d29922)',
  css:   'var(--color-success-fg, #3fb950)',
  img:   'var(--color-sponsors-fg, #db61a2)',
  font:  'var(--color-fg-muted, #8b949e)',
  other: 'var(--color-fg-muted, #8b949e)',
};

export const PHASE_STYLES: Record<string, { color: string; bg: string }> = {
  before: { color: 'var(--color-accent-fg, #58a6ff)',    bg: 'var(--color-accent-subtle, rgba(56, 139, 253, 0.15))' },
  test:   { color: 'var(--color-success-fg, #3fb950)',   bg: 'var(--color-success-subtle, rgba(63, 185, 80, 0.15))' },
  after:  { color: 'var(--color-attention-fg, #d29922)', bg: 'var(--color-attention-subtle, rgba(210, 153, 34, 0.15))' },
};

export const FILTER_TYPES = ['All', 'Fetch', 'HTML', 'JS', 'CSS', 'Font', 'Image'] as const;

export const COLUMNS: [string, string][] = [
  ['36px', '#'], ['60px', 'Source'], ['flex-1', 'Name'],
  ['60px', 'Method'], ['60px', 'Status'], ['55px', 'Type'],
  ['100px', 'Duration'], ['70px', 'Size'],
];

export const DETAIL_TABS = ['headers', 'payload', 'response', 'params'] as const;
export type DetailTab = typeof DETAIL_TABS[number] | 'variables';

function safeParseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function parseUrlParts(url: string): { urlPath: string; urlQuery: string } {
  const parsed = safeParseUrl(url);
  if (parsed) {
    return {
      urlPath: parsed.pathname === '/' ? parsed.hostname + '/' : parsed.pathname.substring(1),
      urlQuery: parsed.search,
    };
  }
  
  const qIdx = url.indexOf('?');
  if (qIdx === -1) return { urlPath: url, urlQuery: '' };
  
  return { urlPath: url.substring(0, qIdx), urlQuery: url.substring(qIdx) };
}

export function getTypeLabel(evt: any): string {
  const mime = (evt.contentType || evt.type || '').toLowerCase();
  if (mime.includes('json'))       return 'json';
  if (mime.includes('html'))       return 'html';
  if (mime.includes('javascript')) return 'js';
  if (mime.includes('css'))        return 'css';
  if (mime.includes('image'))      return 'img';
  if (mime.includes('font'))       return 'font';
  return 'other';
}

function safeParseJsonBody(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function formatRequestBody(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return safeParseJsonBody(raw);
}

function safeGetQueryParams(url: string, params: { name: string; value: string }[]): void {
  try {
    new URL(url).searchParams.forEach((value, name) => params.push({ name, value }));
  } catch {
    // Fallback if URL is relative
    try {
      const dummy = new URL(url, 'http://dummy.local');
      dummy.searchParams.forEach((value, name) => params.push({ name, value }));
    } catch {
      // Ignore
    }
  }
}

export function getQueryParams(url: string): { name: string; value: string }[] {
  const params: { name: string; value: string }[] = [];
  safeGetQueryParams(url, params);
  return params;
}

export function getCustomStyles(evt: any): { customBg?: string; customColor?: string } {
  let customBg: string | undefined = undefined;
  let customColor: string | undefined = undefined;
  
  const extractFromHeaders = (headers?: {name: string, value: string}[]) => {
    if (!headers) return;
    const bgHeader = headers.find(h => h.name.toLowerCase() === 'x-report-background');
    if (bgHeader) customBg = bgHeader.value;
    
    const colorHeader = headers.find(h => h.name.toLowerCase() === 'x-report-color');
    if (colorHeader) customColor = colorHeader.value;
  };
  
  extractFromHeaders(evt.requestHeaders);
  extractFromHeaders(evt.responseHeaders);
  
  return { customBg, customColor };
}

export type LinkType = 'positive' | 'negative';

export interface XLinkDef {
  lhs: string;
  rhs: string;
  type: LinkType;
}

export function parseXLinks(headers?: {name: string, value: string}[]): XLinkDef[] {
  if (!headers) return [];
  const links: XLinkDef[] = [];
  
  for (const h of headers) {
    if (h.name.toLowerCase().startsWith('x-link')) {
      const segments = h.value.split(',');
      for (const segment of segments) {
        const val = segment.trim();
        let type: LinkType = 'positive';
        let parts = val.split('<=>');
        
        if (parts.length !== 2) {
          parts = val.split('<!=>');
          if (parts.length === 2) {
            type = 'negative';
          }
        }
        
        if (parts.length === 2) {
          links.push({
            lhs: parts[0].trim(),
            rhs: parts[1].trim(),
            type
          });
        }
      }
    }
  }
  
  return links;
}
