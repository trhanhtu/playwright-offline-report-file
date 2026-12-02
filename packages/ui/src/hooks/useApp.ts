import { useEffect, useState, useMemo } from 'react';
import { useDatabase } from './useDatabase';
import { useHash } from './useHash';
import * as fflate from 'fflate';

// Extend the Window interface for our injected state
declare global {
  interface Window {
    __OFFLINE_REPORT_STATE__?: {
      version?: string;
      createdAt?: string;
      totalChunks?: number;
      compressedSize?: number;
      uncompressedSize?: number;
      chunkPrefix?: string;
      [key: string]: unknown;
    };
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────

export const base64ToUint8Array = (base64: string): Uint8Array => {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

export const extractDomChunks = (): Uint8Array | null => {
  const state = typeof window !== 'undefined' ? window.__OFFLINE_REPORT_STATE__ : undefined;
  const prefix = state?.chunkPrefix || 'orf-chunk-';
  const totalChunks = state?.totalChunks;

  const base64Parts: string[] = [];

  if (typeof totalChunks === 'number') {
    for (let i = 0; i < totalChunks; i++) {
      const el = document.getElementById(`${prefix}${i}`);
      if (el) {
        base64Parts.push(el.innerHTML.trim());
      }
    }
  } else {
    let i = 0;
    while (true) {
      const el = document.getElementById(`${prefix}${i}`);
      if (!el) break;
      base64Parts.push(el.innerHTML.trim());
      i++;
    }
  }

  // Fallback: search all template tags starting with prefix
  if (base64Parts.length === 0 && typeof document !== 'undefined') {
    const templates = Array.from(document.querySelectorAll<HTMLTemplateElement>(`template[id^="${prefix}"]`));
    templates.sort((a, b) => {
      const numA = parseInt(a.id.replace(prefix, ''), 10) || 0;
      const numB = parseInt(b.id.replace(prefix, ''), 10) || 0;
      return numA - numB;
    });
    for (const t of templates) {
      base64Parts.push(t.innerHTML.trim());
    }
  }

  if (base64Parts.length === 0) return null;

  const fullBase64 = base64Parts.join('');
  return base64ToUint8Array(fullBase64);
};

export interface TestRow {
  test_id: number;
  title: string;
  status: string;
  duration: number;
  tags?: string | null;
  attempt: number;
  project_name?: string;
  file_name?: string;
  retries?: number;
  [key: string]: any;
}

const ALL_TESTS_SQL = `
  SELECT
    tests.id         AS test_id,
    tests.name       AS title,
    tests.status,
    tests.duration,
    tests.tags,
    tests.attempt,
    dict_projects.name     AS project_name,
    dict_files.filepath    AS file_name
  FROM tests
  LEFT JOIN dict_projects ON tests.project_id = dict_projects.id
  LEFT JOIN dict_files    ON tests.file_id    = dict_files.id
`;

// ── Hook ───────────────────────────────────────────────────────────────────

export const useApp = () => {
  const [dbBuffer, setDbBuffer] = useState<Uint8Array | undefined>();
  const [decompressionError, setDecompressionError] = useState<string | null>(null);
  const [tests, setTests] = useState<TestRow[]>([]);
  const [reportState, setReportState] = useState<Window['__OFFLINE_REPORT_STATE__']>();

  // URL Hash state syncing
  const { updateHash, params } = useHash();

  const expandedTestId = params.has('testId') ? parseInt(params.get('testId')!, 10) : null;
  const searchQuery = params.get('q') || '';
  const filter = params.get('filter') || null;

  const setExpandedTestId = (id: number | null) => updateHash({ testId: id ? id.toString() : null });

  // Extract DOM chunks and decompress on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && window.__OFFLINE_REPORT_STATE__) {
      setReportState(window.__OFFLINE_REPORT_STATE__);
    }

    const compressed = extractDomChunks();
    if (!compressed) {
      console.warn('No injected database orf-chunks found in DOM.');
      return;
    }
    try {
      const decompressed = fflate.gunzipSync(compressed);
      setDbBuffer(decompressed);
    } catch (err: any) {
      console.error('Failed to gunzip database buffer:', err);
      setDecompressionError(`Failed to decompress database: ${err.message || err}`);
    }
  }, []);

  // Initialize SQLite Web Worker
  const { isReady, error: dbError, query } = useDatabase(dbBuffer);
  const error = decompressionError || dbError;

  // Apply dark mode once on mount
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('dark-mode');
    }
  }, []);

  // Fetch tests once DB is ready
  useEffect(() => {
    if (!isReady) return;
    query<TestRow>(ALL_TESTS_SQL)
      .then((rows) => {
        const groups = new Map<string, TestRow[]>();
        for (const row of rows) {
          const key = `${row.title}\x00${row.project_name || ''}\x00${row.file_name || ''}`;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key)!.push(row);
        }

        const groupedTests: TestRow[] = [];
        for (const attempts of groups.values()) {
          attempts.sort((a, b) => a.attempt - b.attempt);
          const lastAttempt = attempts[attempts.length - 1];
          const hasFailed = attempts.some((a) => a.status === 'failed' || a.status === 'unexpected' || a.status === 'timedOut');
          const hasPassed = attempts.some((a) => a.status === 'passed' || a.status === 'expected');

          let finalStatus = lastAttempt.status;
          if (attempts.length > 1 && hasFailed && hasPassed) {
            finalStatus = 'flaky';
          } else if (attempts.length > 1 && hasFailed && !hasPassed) {
            finalStatus = 'failed';
          }

          groupedTests.push({
            ...lastAttempt,
            status: finalStatus,
            retries: attempts.length - 1,
          });
        }
        setTests(groupedTests);
      })
      .catch((err) => console.error('[useApp] Error querying tests:', err));
  }, [isReady, query]);

  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      if (filter && t.status !== filter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matches =
          t.title?.toLowerCase().includes(q) ||
          t.file_name?.toLowerCase().includes(q) ||
          t.project_name?.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [tests, filter, searchQuery]);

  const stats = useMemo(() => ({
    all: tests.length,
    passed: tests.filter((t) => t.status === 'passed').length,
    failed: tests.filter((t) => t.status === 'failed' || t.status === 'unexpected').length,
    flaky: tests.filter((t) => t.status === 'flaky').length,
    skipped: tests.filter((t) => t.status === 'skipped').length,
  }), [tests]);

  return {
    isReady,
    error,
    query,
    reportState,
    tests,
    filteredTests,
    stats,
    expandedTestId,
    setExpandedTestId,
    searchQuery,
    setSearchQuery: (q: string) => updateHash({ q: q || null, testId: null }),
    filter,
    setFilter: (f: string | null) => updateHash({ filter: f, testId: null }),
  };
};
