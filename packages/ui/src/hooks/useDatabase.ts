import { useState, useEffect, useRef, useCallback } from 'react';
import type { DbRequestMessage, DbResponseMessage, DBRow } from '../worker/types';
// @ts-ignore
import DbWorker from '../worker/dbWorker?worker&inline';

export function useDatabase(dbBuffer?: Uint8Array) {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const queryIdCounter = useRef(1);
  const pendingQueries = useRef<Map<number, { resolve: (val: any) => void; reject: (err: any) => void }>>(new Map());

  useEffect(() => {
    if (!dbBuffer || dbBuffer.byteLength === 0) return;

    let worker: Worker;
    try {
      worker = new DbWorker();
      workerRef.current = worker;
    } catch (e: any) {
      setError(`Failed to spawn Web Worker: ${e?.message || e}`);
      return;
    }

    worker.onmessage = (event: MessageEvent<DbResponseMessage>) => {
      const msg = event.data;
      if (msg.type === 'INIT_DONE') {
        if (msg.error) {
          setError(msg.error);
        } else {
          setIsReady(true);
        }
      } else if (msg.type === 'QUERY_RESULT') {
        const handler = pendingQueries.current.get(msg.queryId);
        if (handler) {
          pendingQueries.current.delete(msg.queryId);
          if (msg.error) {
            handler.reject(new Error(msg.error));
          } else {
            handler.resolve(msg.rows || []);
          }
        }
      }
    };

    worker.onerror = (err) => {
      console.error('[useDatabase] Worker error:', err);
      setError(`Database worker encountered an error: ${err.message || 'unknown error'}`);
    };

    // Transfer/post database buffer to Web Worker
    const payload = new Uint8Array(dbBuffer);
    worker.postMessage({ type: 'INIT', payload } as DbRequestMessage);

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [dbBuffer]);

  const query = useCallback(async <T = DBRow>(sql: string, params: any[] = []): Promise<T[]> => {
    return new Promise<T[]>((resolve, reject) => {
      const worker = workerRef.current;
      if (!worker) {
        return reject(new Error('Database worker not initialized'));
      }
      const qId = queryIdCounter.current++;
      pendingQueries.current.set(qId, { resolve, reject });
      worker.postMessage({
        type: 'QUERY',
        queryId: qId,
        sql,
        params,
      } as DbRequestMessage);
    });
  }, []);

  return { isReady, error, query };
}
