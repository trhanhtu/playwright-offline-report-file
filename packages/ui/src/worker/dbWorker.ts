/// <reference lib="webworker" />
import * as SQLite from 'wa-sqlite';
// @ts-ignore
import SQLiteAsyncModule from 'wa-sqlite/dist/wa-sqlite-async.mjs';
// @ts-ignore
import { MemoryVFS } from 'wa-sqlite/src/examples/MemoryVFS.js';
import { DbRequestMessage, DbResponseMessage } from './types';
// @ts-ignore
import wasmUrl from 'wa-sqlite/dist/wa-sqlite-async.wasm?url';

let sqlite3: any = null;
let db: number | null = null;
let vfs: any = null;

async function initDb(buffer: Uint8Array) {
  try {
    const module = await SQLiteAsyncModule({
      locateFile: (file: string) => {
        if (file === 'wa-sqlite-async.wasm') {
          return wasmUrl;
        }
        return file;
      }
    });
    sqlite3 = SQLite.Factory(module);

    // Initialize MemoryVFS and register as default filesystem
    vfs = new MemoryVFS();

    const filename = 'report.db';
    const data = new ArrayBuffer(buffer.byteLength);
    new Uint8Array(data).set(buffer);

    vfs.mapNameToFile.set(filename, {
      name: filename,
      flags: SQLite.SQLITE_OPEN_READWRITE | SQLite.SQLITE_OPEN_CREATE,
      size: buffer.byteLength,
      data: data
    });

    sqlite3.vfs_register(vfs, true);

    // Compat with Emscripten virtual FS if needed
    if (module.FS && typeof module.FS.writeFile === 'function') {
      try {
        module.FS.writeFile(filename, buffer);
      } catch {
        // Ignored if handled exclusively by MemoryVFS
      }
    }

    db = await sqlite3.open_v2(filename, SQLite.SQLITE_OPEN_READONLY, vfs.name);

    self.postMessage({ type: 'INIT_DONE' } as DbResponseMessage);
  } catch (err: any) {
    self.postMessage({ type: 'INIT_DONE', error: err.message || String(err) } as DbResponseMessage);
  }
}

async function handleQuery(queryId: number, sql: string, params: any[] = []) {
  if (!sqlite3 || db === null) {
    self.postMessage({ type: 'QUERY_RESULT', queryId, error: 'DB not initialized' } as DbResponseMessage);
    return;
  }

  try {
    const rows: any[] = [];
    let columns: string[] = [];

    // Run statement query generator
    for await (const stmt of sqlite3.statements(db, sql)) {
      columns = sqlite3.column_names(stmt);

      // Bind parameters
      for (let i = 0; i < params.length; i++) {
        sqlite3.bind(stmt, i + 1, params[i]);
      }

      while ((await sqlite3.step(stmt)) === SQLite.SQLITE_ROW) {
        const row = sqlite3.row(stmt);
        const rowObj: any = {};
        for (let i = 0; i < columns.length; i++) {
          rowObj[columns[i]] = row[i];
        }
        rows.push(rowObj);
      }
    }

    self.postMessage({ type: 'QUERY_RESULT', queryId, rows, columns } as DbResponseMessage);
  } catch (err: any) {
    self.postMessage({ type: 'QUERY_RESULT', queryId, error: err.message || String(err) } as DbResponseMessage);
  }
}

self.addEventListener('message', async (e: MessageEvent<DbRequestMessage>) => {
  const msg = e.data;
  if (msg.type === 'INIT') {
    await initDb(msg.payload);
  } else if (msg.type === 'QUERY') {
    await handleQuery(msg.queryId, msg.sql, msg.params);
  }
});
