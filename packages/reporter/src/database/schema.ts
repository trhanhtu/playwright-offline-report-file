import Database from 'better-sqlite3';

export function initializeDatabase(dbPath: string): Database.Database {
  const db = new Database(dbPath);
  
  // Use memory journal to keep everything fast, but still compatible with standard SQLite format
  // MemoryVFS doesn't support the shm/wal locking required for WAL format
  db.pragma('journal_mode = MEMORY');

  db.exec(`
    CREATE TABLE IF NOT EXISTS dict_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dict_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filepath TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dict_errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      duration INTEGER NOT NULL,
      attempt INTEGER NOT NULL,
      project_id INTEGER,
      file_id INTEGER,
      error_id INTEGER,
      stack_trace TEXT,
      tags TEXT,
      test_uid TEXT,
      lock TEXT,
      FOREIGN KEY(project_id) REFERENCES dict_projects(id),
      FOREIGN KEY(file_id) REFERENCES dict_files(id),
      FOREIGN KEY(error_id) REFERENCES dict_errors(id)
    );

    CREATE TABLE IF NOT EXISTS steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_id INTEGER NOT NULL,
      parent_step_id INTEGER,
      title TEXT NOT NULL,
      duration INTEGER NOT NULL,
      error_id INTEGER,
      subtitle TEXT,
      params TEXT,
      FOREIGN KEY(test_id) REFERENCES tests(id),
      FOREIGN KEY(parent_step_id) REFERENCES steps(id),
      FOREIGN KEY(error_id) REFERENCES dict_errors(id)
    );

    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_id INTEGER NOT NULL,
      stream TEXT NOT NULL, -- 'stdout' or 'stderr'
      text TEXT NOT NULL,
      FOREIGN KEY(test_id) REFERENCES tests(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      content_type TEXT NOT NULL,
      body BLOB,
      FOREIGN KEY(test_id) REFERENCES tests(id)
    );

    CREATE TABLE IF NOT EXISTS trace_resources (
      sha1 TEXT PRIMARY KEY,
      body BLOB NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_steps_test_id ON steps(test_id);
    CREATE INDEX IF NOT EXISTS idx_steps_parent_step_id ON steps(parent_step_id);
    CREATE INDEX IF NOT EXISTS idx_logs_test_id ON logs(test_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_test_id ON attachments(test_id);
  `);

  // Backward-compatible migrations for existing databases
  try { db.exec(`ALTER TABLE tests ADD COLUMN test_uid TEXT;`); } catch {}
  try { db.exec(`ALTER TABLE tests ADD COLUMN lock TEXT;`); } catch {}
  try { db.exec(`ALTER TABLE steps ADD COLUMN subtitle TEXT;`); } catch {}
  try { db.exec(`ALTER TABLE steps ADD COLUMN params TEXT;`); } catch {}

  return db;
}
