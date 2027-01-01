import Database from "better-sqlite3";
import { join } from "path";
import { appRoot } from "./app-root";

/** جذر المشروع (يُحسَم من next.config أو process.cwd) */
export const DB_PATH = join(appRoot, "data", "kawthar-fatwas.db");

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  const readonly = process.env.NODE_ENV === "production";
  _db = new Database(DB_PATH, { readonly, fileMustExist: true });
  if (!readonly) {
    _db.pragma("journal_mode = WAL");
    _db.pragma("foreign_keys = ON");
    initSchema(_db);
  }
  return _db;
}

export function closeDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}

function initSchema(db: Database.Database) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS fatwas (
      id TEXT PRIMARY KEY,
      marja_id TEXT NOT NULL,
      marja_name TEXT NOT NULL,
      marja_status TEXT NOT NULL CHECK (marja_status IN ('living','deceased')),
      entry_type TEXT NOT NULL CHECK (entry_type IN ('fatwa','research','book_section')),
      normalized_text TEXT NOT NULL,
      topic TEXT NOT NULL,
      subtopic TEXT,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_title TEXT NOT NULL,
      issue_number TEXT,
      source_url TEXT NOT NULL,
      content_hash TEXT NOT NULL UNIQUE,
      fetched_at TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fatwas_fts (
      id TEXT PRIMARY KEY,
      normalized_text TEXT NOT NULL,
      FOREIGN KEY (id) REFERENCES fatwas(id) ON DELETE CASCADE
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS fatwas_search USING fts5(
      normalized_text,
      content="fatwas_fts",
      content_rowid="rowid",
      tokenize="unicode61"
    );

    CREATE TRIGGER IF NOT EXISTS fatwas_fts_ai AFTER INSERT ON fatwas_fts BEGIN
      INSERT INTO fatwas_search(rowid, normalized_text) VALUES (new.rowid, new.normalized_text);
    END;
    CREATE TRIGGER IF NOT EXISTS fatwas_fts_ad AFTER DELETE ON fatwas_fts BEGIN
      INSERT INTO fatwas_search(fatwas_search, rowid, normalized_text) VALUES ('delete', old.rowid, old.normalized_text);
    END;
    CREATE TRIGGER IF NOT EXISTS fatwas_fts_au AFTER UPDATE ON fatwas_fts BEGIN
      INSERT INTO fatwas_search(fatwas_search, rowid, normalized_text) VALUES ('delete', old.rowid, old.normalized_text);
      INSERT INTO fatwas_search(rowid, normalized_text) VALUES (new.rowid, new.normalized_text);
    END;

    CREATE TABLE IF NOT EXISTS ingest_runs (
      run_id TEXT PRIMARY KEY,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','failed','partial')),
      marja_id TEXT,
      adapter TEXT NOT NULL,
      pages_inspected INTEGER NOT NULL DEFAULT 0,
      saved INTEGER NOT NULL DEFAULT 0,
      rejected INTEGER NOT NULL DEFAULT 0,
      failed_links INTEGER NOT NULL DEFAULT 0,
      duplicates_skipped INTEGER NOT NULL DEFAULT 0,
      content_hash_updates INTEGER NOT NULL DEFAULT 0,
      error_summary TEXT,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS ingest_checkpoints (
      checkpoint_id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      marja_id TEXT NOT NULL,
      adapter TEXT NOT NULL,
      source_url TEXT NOT NULL,
      source_title TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed','skipped')),
      content_hash TEXT,
      fetched_at TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (run_id) REFERENCES ingest_runs(run_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_fatwas_marja ON fatwas(marja_id);
    CREATE INDEX IF NOT EXISTS idx_fatwas_entry_type ON fatwas(entry_type);
    CREATE INDEX IF NOT EXISTS idx_fatwas_verified ON fatwas(verified);
    CREATE INDEX IF NOT EXISTS idx_fatwas_demo ON fatwas(demo);
    CREATE INDEX IF NOT EXISTS idx_checkpoints_run ON ingest_checkpoints(run_id);
    CREATE INDEX IF NOT EXISTS idx_checkpoints_marja ON ingest_checkpoints(marja_id, status);
  `);
}

/** إدراج أو تحديث فتوى مع كشف التحديث عبر content_hash */
export function upsertFatwa(db: Database.Database, record: {
  id: string;
  marja_id: string;
  marja_name: string;
  marja_status: "living" | "deceased";
  entry_type: "fatwa" | "research" | "book_section";
  normalized_text: string;
  topic: string;
  subtopic?: string;
  question: string;
  answer: string;
  source_type: string;
  source_title: string;
  issue_number?: string | null;
  source_url: string;
  content_hash: string;
  fetched_at: string;
  verified: boolean;
  demo?: boolean;
}): { action: "insert" | "update" | "skip"; hashChanged: boolean } {
  const existing = db
    .prepare("SELECT content_hash, verified FROM fatwas WHERE id = ?")
    .get(record.id) as { content_hash?: string; verified?: number } | undefined;

  const now = new Date().toISOString();
  const hashChanged = Boolean(existing && existing.content_hash !== record.content_hash);

  if (!existing) {
    db.prepare(`
      INSERT INTO fatwas (id, marja_id, marja_name, marja_status, entry_type, normalized_text, topic, subtopic, question, answer, source_type, source_title, issue_number, source_url, content_hash, fetched_at, verified, demo)
      VALUES (@id,@marja_id,@marja_name,@marja_status,@entry_type,@normalized_text,@topic,@subtopic,@question,@answer,@source_type,@source_title,@issue_number,@source_url,@content_hash,@fetched_at,@verified,@demo)
    `).run({
      ...record,
      subtopic: record.subtopic ?? null,
      issue_number: record.issue_number ?? null,
      verified: record.verified ? 1 : 0,
      demo: record.demo ? 1 : 0,
    });
    db.prepare(
      "INSERT INTO fatwas_fts (id, normalized_text) VALUES (@id, @normalized_text)"
    ).run({ id: record.id, normalized_text: record.normalized_text });
    return { action: "insert", hashChanged: false };
  }

  if (hashChanged) {
    db.prepare(`
      UPDATE fatwas SET
        marja_id=@marja_id, marja_name=@marja_name, marja_status=@marja_status,
        entry_type=@entry_type, normalized_text=@normalized_text, topic=@topic, subtopic=@subtopic,
        question=@question, answer=@answer, source_type=@source_type, source_title=@source_title,
        issue_number=@issue_number, source_url=@source_url, content_hash=@content_hash,
        fetched_at=@fetched_at, verified=@verified, demo=@demo, updated_at=@updated_at
      WHERE id=@id
    `).run({
      ...record,
      subtopic: record.subtopic ?? null,
      issue_number: record.issue_number ?? null,
      verified: record.verified ? 1 : 0,
      demo: record.demo ? 1 : 0,
      updated_at: now,
    });
    db.prepare(
      "UPDATE fatwas_fts SET normalized_text = @normalized_text WHERE id = @id"
    ).run({ id: record.id, normalized_text: record.normalized_text });
    return { action: "update", hashChanged: true };
  }

  return { action: "skip", hashChanged: false };
}

/** إغلاق سجل بوابة التحقق (يرفض السجلات الناقصة) */
export function isRecordValid(record: {
  source_url?: string;
  answer?: string;
  question?: string;
  verified?: boolean;
}): { valid: boolean; reason?: string } {
  if (!record.source_url || !/^https:\/\//.test(record.source_url)) {
    return { valid: false, reason: "الرابط المباشر للمصدر غير صالح أو غير مؤمن (https://)" };
  }
  if (!record.answer || record.answer.trim().length < 10) {
    return { valid: false, reason: "نص الجواب فارغ أو مبتور" };
  }
  if (!record.question || record.question.trim().length < 3) {
    return { valid: false, reason: "نص السؤال فارغ أو مبتور" };
  }
  if (record.verified !== true) {
    return { valid: false, reason: "السجل غير مصادق عليه (verified: false)" };
  }
  // رفض بقايا HTML واضحة
  if (/<[a-z][\s\S]*>/i.test(record.answer || "")) {
    return { valid: false, reason: "نص الجواب يحتوي على علامات HTML غير نظيفة" };
  }
  return { valid: true };
}

interface MarjiStatRow {
  marja_id: string;
  marja_name: string;
  marja_status: string;
  entry_type: string;
  inspected: number;
  saved: number;
  rejected: number;
  failed_links: number;
}
interface CountRow { c: number; }
interface FailedLinksRow { total: number; }

/** إحصائيات شاملة للمرحلة 2 (الجدول المطلوب في التقرير النهائي) */
export function getIngestStats(db: Database.Database) {
  const marajiRows = db
    .prepare(`
      SELECT marja_id, marja_name, marja_status, entry_type,
             COUNT(*) AS inspected,
             SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END) AS saved,
             SUM(CASE WHEN verified = 0 THEN 1 ELSE 0 END) AS rejected,
             0 AS failed_links
      FROM fatwas
      WHERE demo = 0
      GROUP BY marja_id, entry_type
      ORDER BY marja_id, entry_type
    `).all() as MarjiStatRow[];

  const flRows = db
    .prepare("SELECT COALESCE(SUM(failed_links),0) AS total FROM ingest_runs")
    .all() as FailedLinksRow[];
  const failedLinks = flRows[0]?.total ?? 0;

  const totalSavedRow = db
    .prepare("SELECT COUNT(*) AS c FROM fatwas WHERE demo = 0 AND verified = 1")
    .all() as CountRow[];
  const totalRejectedRow = db
    .prepare("SELECT COUNT(*) AS c FROM fatwas WHERE demo = 0 AND verified = 0")
    .all() as CountRow[];
  const totalDemoRow = db
    .prepare("SELECT COUNT(*) AS c FROM fatwas WHERE demo = 1")
    .all() as CountRow[];

  return {
    maraji: marajiRows,
    failedLinks,
    totalSaved: totalSavedRow[0]?.c ?? 0,
    totalRejected: totalRejectedRow[0]?.c ?? 0,
    totalDemo: totalDemoRow[0]?.c ?? 0,
  };
}
