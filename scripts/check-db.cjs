const Database = require("better-sqlite3");
const path = require("path");
const db = new Database(path.join(process.cwd(), "data", "kawthar-fatwas.db"));

console.log("=== سجلات الفتاوى (dem0=0) مجمعة حسب المرجع والنوع ===");
const all = db.prepare("SELECT marja_id, entry_type, verified, COUNT(*) c FROM fatwas WHERE demo=0 GROUP BY marja_id, entry_type ORDER BY marja_id, entry_type").all();
console.table(all);

const total = db.prepare("SELECT COUNT(*) c FROM fatwas WHERE demo=0 AND verified=1").get();
console.log("إجمالي الموثّقة (verified=1, demo=0):", total.c);

const totalRej = db.prepare("SELECT COUNT(*) c FROM fatwas WHERE demo=0 AND verified=0").get();
console.log("إجمالي المرفوضة/غير الموثّقة (verified=0, demo=0):", totalRej.c);

const demoCount = db.prepare("SELECT COUNT(*) c FROM fatwas WHERE demo=1").get();
console.log("إجمالي التجريبية (demo=1):", demoCount.c);

console.log("\n=== عمليات الجلب (ingest_runs) ===");
const runs = db.prepare("SELECT run_id, adapter, pages_inspected, saved, rejected, failed_links, duplicates_skipped, status FROM ingest_runs ORDER BY started_at DESC").all();
console.table(runs);

console.log("\n=== نقاط الاستكمال (ingest_checkpoints) ===");
const cps = db.prepare("SELECT checkpoint_id, marja_id, adapter, status, retry_count FROM ingest_checkpoints ORDER BY created_at DESC LIMIT 10").all();
console.table(cps);

console.log("\n=== عينة من السجلات المحفوظة ===");
const samples = db.prepare("SELECT id, marja_id, entry_type, topic, question, substr(answer,1,60) AS answer_preview, source_url, verified, fetched_at FROM fatwas WHERE demo=0 ORDER BY created_at DESC LIMIT 8").all();
console.table(samples);

db.close();
console.log("\nفحص قاعدة البيانات اكتمل بنجاح.");
