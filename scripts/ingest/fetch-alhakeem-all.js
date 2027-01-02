"use strict";
const path = require("path");
const Database = require("better-sqlite3");
const adapter = require("./adapters/alhakeem-all");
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
    ON CONFLICT DO NOTHING
  `);
  const delDup = db.prepare("DELETE FROM fatwas WHERE content_hash = ? AND id != ?");
  const max = process.env.MAX_TOPICS ? Number(process.env.MAX_TOPICS) : Infinity;
  const report = await adapter.run({
    maxTopics: max,
    resumeFrom: process.env.RESUME_FROM || null,
    onProgress: (done, total, saved, name) => {
      if (done % 25 === 0 || done === total) console.log(`[${done}/${total}] ${name} — ${saved} فتوى`);
    },
  });
  const tx = db.transaction((rows) => {
    for (const r of rows) {
      const rec = { ...r, subtopic: r.subtopic ?? null, issue_number: r.issue_number ?? null, verified: r.verified ? 1 : 0, demo: r.demo ? 1 : 0 };
      delDup.run(rec.content_hash, rec.id);
      upsert.run(rec);
    }
  });
  tx(report.results);
  console.log("DONE:", { topicsFound: report.topicsFound, fetched: report.saved, errors: report.errors.length });
  if (report.errors.length) console.log("FIRST_ERR:", report.errors[0]);
  db.close();
}
main().catch((e) => { console.error("FATAL:", e); process.exit(1); });
