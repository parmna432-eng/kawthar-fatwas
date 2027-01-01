const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const root = process.env.KAWTHAR_APP_ROOT ?? process.cwd();
const dbPath = path.join(root, "data", "kawthar-fatwas.db");
const outDir = path.join(root, "public", "data");
const outFile = path.join(outDir, "fatwas.json");

const db = new Database(dbPath, { readonly: true, fileMustExist: true });
const rows = db.prepare(`
  SELECT id, marja_id, marja_name, marja_status, entry_type, normalized_text,
         topic, subtopic, question, answer, source_type, source_title,
         issue_number, source_url, content_hash, fetched_at, verified, demo
  FROM fatwas
  WHERE verified = 1 AND demo = 0
  ORDER BY CASE entry_type WHEN 'fatwa' THEN 0 WHEN 'research' THEN 1 ELSE 2 END,
           created_at DESC
`).all();

// تحويل الأرقام المنطقية إلى قيم JSON صريحة
const records = rows.map((r) => ({
  ...r,
  verified: Boolean(r.verified),
  demo: Boolean(r.demo),
  subtopic: r.subtopic ?? "",
  issue_number: r.issue_number,
}));

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(records, null, 2), "utf8");
db.close();

console.log(`EXPORTED ${records.length} verified records -> ${outFile}`);
