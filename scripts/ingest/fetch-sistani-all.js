"use strict";

const path = require("path");
const Database = require("better-sqlite3");
const adapter = require("./adapters/sistani-all");

const DB_PATH = path.join(__dirname, "..", "..", "data", "kawthar-fatwas.db");

async function main() {
  const db = new Database(DB_PATH);
  const upsert = db.prepare(`
    INSERT INTO fatwas (
      id, marja_id, marja_name, marja_status, entry_type, normalized_text,
      topic, subtopic, question, answer, source_type, source_title,
      issue_number, source_url, content_hash, fetched_at, verified, demo
    ) VALUES (
      @id, @marja_id, @marja_name, @marja_status, @entry_type, @normalized_text,
      @topic, @subtopic, @question, @answer, @source_type, @source_title,
      @issue_number, @source_url, @content_hash, @fetched_at, @verified, @demo
    )
    ON CONFLICT(id) DO UPDATE SET
      normalized_text=excluded.normalized_text,
      topic=excluded.topic,
      subtopic=excluded.subtopic,
      question=excluded.question,
      answer=excluded.answer,
      source_title=excluded.source_title,
      source_url=excluded.source_url,
      content_hash=excluded.content_hash,
      fetched_at=excluded.fetched_at,
      verified=excluded.verified,
      demo=excluded.demo
  `);

  const maxTopics = Number(process.env.MAX_TOPICS || Infinity);
  const report = await adapter.run({
    maxTopics,
    resumeFrom: process.env.RESUME_FROM || null,
    onProgress: (done, total, saved, topic) => {
      if (done % 25 === 0 || done === total) {
        console.log(`[${done}/${total}] ${topic} — إجمالي الفتاوى: ${saved}`);
      }
    },
  });

  const tx = db.transaction((rows) => {
    for (const r of rows) {
      upsert.run({
        ...r,
        subtopic: r.subtopic ?? null,
        issue_number: r.issue_number ?? null,
        verified: r.verified ? 1 : 0,
        demo: r.demo ? 1 : 0,
      });
    }
  });
  tx(report.results);

  const total = db.prepare("SELECT COUNT(*) AS n FROM fatwas WHERE verified=1 AND demo=0").get().n;
  const sistani = db.prepare("SELECT COUNT(*) AS n FROM fatwas WHERE marja_id='sistani' AND verified=1 AND demo=0").get().n;
  console.log("DONE:", {
    topicsFound: report.topicsFound,
    pagesInspected: report.pagesInspected,
    fetched: report.saved,
    errors: report.errors.length,
    sistaniInDb: sistani,
    totalInDb: total,
  });
  db.close();
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
