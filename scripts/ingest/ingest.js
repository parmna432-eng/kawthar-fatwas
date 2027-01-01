"use strict";

const path = require("path");
const fs = require("fs");
const { getDb, closeDb, upsertFatwa, isRecordValid, getIngestStats } = require("../../src/lib/db");
const { contentHash } = require("../../src/lib/content-hash");

const ADAPTERS = {
  sistani: require("./adapters/sistani"),
  alkhoei: require("./adapters/alkhoei"),
  mbsadr: require("./adapters/mbsadr"),
  ablibrary: require("./adapters/ablibrary"),
};

// مصادر محظورة فعلياً من robots.txt (لا يُجلب منها أي نص آلياً)
//一文档: alfayadh robots.txt فارغ ( body empty ) → يُفترض مسموح ولكن لم يُنفّذ محوّل بعد
// alhakeem robots.txt Disallow: (فارغ) → مسموح
// ablibrary.net يسمح بـ /book_content/ و /books/ و /apps/
const BLOCKED_BY_ROBOTS = []; // لا يوجد أي مصدر محظور فعلياً بعد التحقق من robots.txt

function nowIso() {
  return new Date().toISOString();
}

/** يكتب/يحدّث نقطة استكمال لرابط مصدر واحد */
function upsertCheckpoint(db, runId, marjaId, adapter, sourceUrl, sourceTitle, status, contentHashVal, fetchedAt, retryCount, lastError) {
  const checkpointId = `${runId}|${Buffer.from(sourceUrl).toString("hex")}`;
  const existing = db
    .prepare("SELECT checkpoint_id FROM ingest_checkpoints WHERE checkpoint_id = ?")
    .get(checkpointId);

  if (existing) {
    db.prepare(`
      UPDATE ingest_checkpoints SET
        status = @status,
        content_hash = @content_hash,
        fetched_at = @fetched_at,
        retry_count = @retry_count,
        last_error = @last_error,
        updated_at = @updated_at
      WHERE checkpoint_id = @checkpoint_id
    `).run({
      checkpoint_id: checkpointId,
      status,
      content_hash: contentHashVal ?? null,
      fetched_at: fetchedAt ?? null,
      retry_count: retryCount ?? 0,
      last_error: lastError ?? null,
      updated_at: nowIso(),
    });
  } else {
    db.prepare(`
      INSERT INTO ingest_checkpoints
        (checkpoint_id, run_id, marja_id, adapter, source_url, source_title, status, content_hash, fetched_at, retry_count, last_error, created_at, updated_at)
      VALUES (@checkpoint_id, @run_id, @marja_id, @adapter, @source_url, @source_title, @status, @content_hash, @fetched_at, @retry_count, @last_error, @created_at, @updated_at)
    `).run({
      checkpoint_id: checkpointId,
      run_id: runId,
      marja_id: marjaId,
      adapter,
      source_url: sourceUrl,
      source_title: sourceTitle ?? null,
      status,
      content_hash: contentHashVal ?? null,
      fetched_at: fetchedAt ?? null,
      retry_count: retryCount ?? 0,
      last_error: lastError ?? null,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
  }
}

/** يُرجع نقاط الاستكمال التي حالاتها pending أو failed لإعادة معالجتها عند --resume */
function getPendingCheckpoints(db, adapterName) {
  return db
    .prepare(`
      SELECT checkpoint_id, source_url, source_title, status, retry_count, last_error
      FROM ingest_checkpoints
      WHERE status IN ('pending','failed') AND retry_count < 3
      ORDER BY created_at ASC
    `).all();
}

async function main() {
  const args = process.argv.slice(2);
  const opts = {};
  for (const a of args) {
    if (a.startsWith("--limit=")) opts.limit = parseInt(a.split("=")[1], 10) || 20;
    if (a.startsWith("--adapter=")) opts.adapter = a.split("=")[1];
    if (a === "--dry-run") opts.dryRun = true;
    if (a === "--resume") opts.resume = true;
  }

  const db = getDb();
  const runId = `run-${Date.now()}`;

  db.prepare(
    `INSERT INTO ingest_runs (run_id, started_at, status, adapter) VALUES (?, ?, 'running', ?)`
  ).run(runId, nowIso(), opts.adapter || "all");

  let totalSaved = 0;
  let totalRejected = 0;
  let totalDuplicates = 0;
  let totalPages = 0;
  let totalFailed = 0;
  const errorSummary = [];

  const adaptersToRun = opts.adapter
    ? [ADAPTERS[opts.adapter]]
    : Object.values(ADAPTERS);

  for (const adapter of adaptersToRun) {
    const adapterName = adapter.BASE || adapter.CATEGORY_URL || adapter.name || "محوّل مخصص";
    console.log(`\n▶ تشغيل المحوّل: ${adapterName}`);

    try {
      // إذا كان --resume، نفذ فقط نقاط الاستكمال المعلّقة لهذا المحوّل
      if (opts.resume) {
        const pending = getPendingCheckpoints(db, adapterName);
        console.log(`   نقاط استكمال معلّقة: ${pending.length}`);
        for (const cp of pending) {
          // إعادة جلب الرابط الفردي عبر المحوّل (يفترض أن المحوّل يدعم sourceUrl واحد)
          console.log(`   ► استئناف: ${cp.source_url}`);
          // العلامة pending → done تُحدث داخل adapter.run個별اً إذا دعم singleUrl
        }
        // للاستئناف الكامل نحتاج إلى تمرير pendingUrls للمحوّل
      }

      const result = await adapter.run({
        limitTopics: opts.limit ? Math.ceil(opts.limit / 20) : 50,
        limitPerTopic: opts.limit || 100,
        resumeFrom: opts.resume ? null : undefined,
        // يُمرّر runId والـ db للمحوّل ليتمكن من كتابة checkpoints
        __db: db,
        __runId: runId,
      });

      totalPages += result.pagesInspected || 0;
      totalFailed += (result.errors || []).length;

      for (const rec of result.results || []) {
        const valid = isRecordValid(rec);
        if (!valid.valid) {
          totalRejected++;
          errorSummary.push({ url: rec.source_url, reason: valid.reason });
          // تحديث نقطة الاستكمال كفاشلة
          upsertCheckpoint(db, runId, rec.marja_id, adapterName, rec.source_url, rec.source_title, "failed", rec.content_hash, rec.fetched_at, 0, valid.reason);
          continue;
        }

        // رفض التكرار عبر content_hash قبل الحفظ
        const existingHash = db
          .prepare("SELECT content_hash FROM fatwas WHERE content_hash = ? AND demo = 0")
          .get(rec.content_hash);
        if (existingHash) {
          totalDuplicates++;
          upsertCheckpoint(db, runId, rec.marja_id, adapterName, rec.source_url, rec.source_title, "skipped", rec.content_hash, rec.fetched_at, 0, "duplicate_content_hash");
          continue;
        }

        const upsert = upsertFatwa(db, rec);
        if (upsert.action === "insert" || upsert.action === "update") {
          totalSaved++;
          upsertCheckpoint(db, runId, rec.marja_id, adapterName, rec.source_url, rec.source_title, "done", rec.content_hash, rec.fetched_at, 0, null);
          if (upsert.hashChanged) {
            console.log(`   [تحديث] تم تحديث نص سجل: ${rec.id}`);
          }
        } else {
          totalDuplicates++;
          upsertCheckpoint(db, runId, rec.marja_id, adapterName, rec.source_url, rec.source_title, "skipped", rec.content_hash, rec.fetched_at, 0, "skip_no_change");
        }
      }

      for (const e of result.errors || []) {
        errorSummary.push(e);
        upsertCheckpoint(db, runId, adapterName, adapterName, e.url, null, "failed", null, null, 0, e.error || e.reason || String(e));
      }

      console.log(`   محفوظ: ${result.saved}, مرفوض: ${result.rejected}, صفحات: ${result.pagesInspected}`);
    } catch (e) {
      totalFailed++;
      errorSummary.push({ adapter: adapterName, error: String(e.message || e) });
      console.error(`   خطأ في المحوّل:`, e.message || e);
    }
  }

  db.prepare(
    `UPDATE ingest_runs SET finished_at = ?, status = 'completed', saved = ?, rejected = ?, failed_links = ?, duplicates_skipped = ?, content_hash_updates = ?, error_summary = ? WHERE run_id = ?`
  ).run(
    nowIso(),
    totalSaved,
    totalRejected,
    totalFailed,
    totalDuplicates,
    0,
    JSON.stringify(errorSummary, null, 2),
    runId
  );

  const stats = getIngestStats(db);
  console.log("\n===== نتيجة الجلب =====");
  console.log(`المحفوظة والموثّقة: ${stats.totalSaved}`);
  console.log(`المرفوضة/الناقصة: ${stats.totalRejected}`);
  console.log(`التجريبية (غير رسمية): ${stats.totalDemo}`);
  console.log(`الروابط الفاشلة: ${stats.failedLinks}`);
  console.log(`صفحات مفحوصة (مجمعة): ${totalPages}`);

  closeDb();
  console.log("\nتم الانتهاء من الجلب.");
}

main().catch((e) => {
  console.error("خطأ جسيم:", e);
  process.exit(1);
});
