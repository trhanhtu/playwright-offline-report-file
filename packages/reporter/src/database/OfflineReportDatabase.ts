import Database from 'better-sqlite3';
import { initializeDatabase } from './schema';

export class OfflineReportDatabase {
  private db: Database.Database;
  
  // Statement caches
  private insertProjectStmt: Database.Statement;
  private insertFileStmt: Database.Statement;
  private insertErrorStmt: Database.Statement;
  private insertTestStmt: Database.Statement;
  private insertStepStmt: Database.Statement;
  private insertLogStmt: Database.Statement;
  private insertAttachmentStmt: Database.Statement;
  private insertTraceResourceStmt: Database.Statement;
  private selectTraceResourceStmt: Database.Statement;

  // In-memory caches for dictionary tables (O(1) lookups)
  private projectCache = new Map<string, number>();
  private fileCache = new Map<string, number>();
  private errorCache = new Map<string, number>();
  private traceResourceCache = new Set<string>();

  constructor(dbPath: string) {
    this.db = initializeDatabase(dbPath);

    this.insertProjectStmt = this.db.prepare('INSERT OR IGNORE INTO dict_projects (name) VALUES (?)');
    this.insertFileStmt = this.db.prepare('INSERT OR IGNORE INTO dict_files (filepath) VALUES (?)');
    this.insertErrorStmt = this.db.prepare('INSERT OR IGNORE INTO dict_errors (message) VALUES (?)');
    
    this.insertTestStmt = this.db.prepare(`
      INSERT INTO tests (name, status, duration, attempt, project_id, file_id, error_id, stack_trace, tags, test_uid, lock)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.insertStepStmt = this.db.prepare(`
      INSERT INTO steps (test_id, parent_step_id, title, duration, error_id, subtitle, params)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    this.insertLogStmt = this.db.prepare(`
      INSERT INTO logs (test_id, stream, text)
      VALUES (?, ?, ?)
    `);

    this.insertAttachmentStmt = this.db.prepare(`
      INSERT INTO attachments (test_id, name, content_type, body)
      VALUES (?, ?, ?, ?)
    `);

    this.insertTraceResourceStmt = this.db.prepare(`
      INSERT OR IGNORE INTO trace_resources (sha1, body)
      VALUES (?, ?)
    `);

    this.selectTraceResourceStmt = this.db.prepare(`
      SELECT body FROM trace_resources WHERE sha1 = ?
    `);
  }

  public close() {
    this.db.close();
  }

  // --- Dictionary Inserts ---

  private getDictionaryId(
    value: string, 
    cache: Map<string, number>, 
    insertStmt: Database.Statement, 
    tableName: string, 
    columnName: string
  ): number {
    if (cache.has(value)) {
      return cache.get(value)!;
    }
    insertStmt.run(value);
    // If it was ignored, we need to select it
    const row = this.db.prepare(`SELECT id FROM ${tableName} WHERE ${columnName} = ?`).get(value) as { id: number };
    cache.set(value, row.id);
    return row.id;
  }

  public getProjectId(name: string): number {
    return this.getDictionaryId(name, this.projectCache, this.insertProjectStmt, 'dict_projects', 'name');
  }

  public getFileId(filepath: string): number {
    return this.getDictionaryId(filepath, this.fileCache, this.insertFileStmt, 'dict_files', 'filepath');
  }

  public getErrorId(message: string): number {
    return this.getDictionaryId(message, this.errorCache, this.insertErrorStmt, 'dict_errors', 'message');
  }

  // --- Data Inserts ---

  public insertTest(
    name: string,
    status: string,
    duration: number,
    attempt: number,
    projectId: number,
    fileId: number,
    errorId: number | null,
    stackTrace: string | null,
    tags: string | null,
    testUid: string | null = null,
    lock: string | null = null
  ): number {
    const result = this.insertTestStmt.run(
      name,
      status,
      duration,
      attempt,
      projectId,
      fileId,
      errorId,
      stackTrace,
      tags,
      testUid,
      lock
    );
    return result.lastInsertRowid as number;
  }

  public insertStep(
    testId: number,
    parentStepId: number | null,
    title: string,
    duration: number,
    errorId: number | null,
    subtitle: string | null = null,
    params: string | null = null
  ): number {
    const result = this.insertStepStmt.run(
      testId,
      parentStepId,
      title,
      duration,
      errorId,
      subtitle,
      params
    );
    return result.lastInsertRowid as number;
  }

  public insertLog(testId: number, stream: 'stdout' | 'stderr', text: string): number {
    const result = this.insertLogStmt.run(testId, stream, text);
    return result.lastInsertRowid as number;
  }

  public insertAttachment(testId: number, name: string, contentType: string, body: Buffer | null): number {
    const result = this.insertAttachmentStmt.run(testId, name, contentType, body);
    return result.lastInsertRowid as number;
  }

  public insertTraceResource(sha1: string, body: Buffer): void {
    if (this.traceResourceCache.has(sha1)) return;
    this.insertTraceResourceStmt.run(sha1, body);
    this.traceResourceCache.add(sha1);
  }

  public hasTraceResource(sha1: string): boolean {
    if (this.traceResourceCache.has(sha1)) return true;
    const row = this.selectTraceResourceStmt.get(sha1);
    if (row) {
      this.traceResourceCache.add(sha1);
      return true;
    }
    return false;
  }

  public getTraceResource(sha1: string): Buffer | null {
    const row = this.selectTraceResourceStmt.get(sha1) as { body: Buffer } | undefined;
    return row ? row.body : null;
  }
}
