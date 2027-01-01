/** @format */

/**
 * GET /api/fatwas
 * قائمة الفتاوى / الأبحاث / فصول الكتب مع فلترة ودعم التصفح.
 * مستخدم من واجهة المكتبة والمقارنة.
 *
 * Query params:
 *   entry_type?: "fatwa" | "research" | "book_section"
 *   marja_id?: MarjaId
 *   verified?: "1" | "0"
 *   demo?: "1" | "0"
 *   search?: string (بحث نصي بسيط في السؤال/الجواب/الموضوع)
 *   limit?: number (الافتراضي 20، максимум 100)
 *   offset?: number (الافتراضي 0)
 *
 * POST /api/fatwas
 * إدراج سجل جديد (يُستخدم من سكريبات الجلب / أداة الإدارة).
 * يُطبّق بوابة التحقق (isRecordValid) قبل الحفظ.
 */

export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { getDb, closeDb, upsertFatwa, isRecordValid } from "@/lib/db";
import { contentHash } from "@/lib/content-hash";
import type { Fatwa } from "@/types/fatwa";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

interface DbFatwaRow {
  id: string;
  marja_id: string;
  marja_name: string;
  marja_status: string;
  entry_type: string;
  topic: string;
  subtopic: string | null;
  question: string;
  answer: string;
  source_type: string;
  source_title: string;
  issue_number: string | null;
  source_url: string;
  content_hash: string;
  fetched_at: string;
  verified: number;
  demo: number;
  normalized_text: string | null;
  created_at: string;
  updated_at: string;
}

function rowToFatwa(r: DbFatwaRow): Fatwa {
  return {
    id: r.id,
    marja_id: r.marja_id as Fatwa["marja_id"],
    marja_name: r.marja_name,
    marja_status: r.marja_status as Fatwa["marja_status"],
    entry_type: r.entry_type as Fatwa["entry_type"],
    topic: r.topic,
    subtopic: r.subtopic ?? "",
    question: r.question,
    answer: r.answer,
    source_type: r.source_type as Fatwa["source_type"],
    source_title: r.source_title,
    issue_number: r.issue_number,
    source_url: r.source_url,
    content_hash: r.content_hash,
    fetched_at: r.fetched_at,
    verified: r.verified === 1,
    demo: r.demo === 1,
    normalized_text: r.normalized_text ?? undefined,
  };
}

/** GET — إرجاع سجلات الفتاوى مع فلترة وتصنيف */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const entry_type = searchParams.get("entry_type");
  const marja_id = searchParams.get("marja_id");
  const verified = searchParams.get("verified");
  const demo = searchParams.get("demo");
  const search = searchParams.get("search");
  const limit = Math.min(
    parseInt(searchParams.get("limit") ?? String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT,
    MAX_LIMIT
  );
  const offset = parseInt(searchParams.get("offset") ?? "0", 10) || 0;

  const db = getDb();
  try {
    let sql = `
      SELECT id, marja_id, marja_name, marja_status, entry_type, topic, subtopic,
             question, answer, source_type, source_title, issue_number, source_url,
             content_hash, fetched_at, verified, demo, normalized_text, created_at, updated_at
      FROM fatwas
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (entry_type) {
      sql += ` AND entry_type = ?`;
      params.push(entry_type);
    }
    if (marja_id) {
      sql += ` AND marja_id = ?`;
      params.push(marja_id);
    }
    if (verified !== null && verified !== undefined) {
      sql += ` AND verified = ?`;
      params.push(verified === "1" ? 1 : 0);
    }
    if (demo !== null && demo !== undefined) {
      sql += ` AND demo = ?`;
      params.push(demo === "1" ? 1 : 0);
    }
    if (search) {
      sql += ` AND (question LIKE ? OR answer LIKE ? OR topic LIKE ?)`;
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    sql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const rows = db.prepare(sql).all(params) as DbFatwaRow[];

    const fatwas = rows.map(rowToFatwa);

    const countSqlParts: string[] = [];
    const countParams: unknown[] = [];
    if (entry_type) {
      countSqlParts.push(` AND entry_type = ?`);
      countParams.push(entry_type);
    }
    if (marja_id) {
      countSqlParts.push(` AND marja_id = ?`);
      countParams.push(marja_id);
    }
    if (verified !== null && verified !== undefined) {
      countSqlParts.push(` AND verified = ?`);
      countParams.push(verified === "1" ? 1 : 0);
    }
    if (demo !== null && demo !== undefined) {
      countSqlParts.push(` AND demo = ?`);
      countParams.push(demo === "1" ? 1 : 0);
    }
    if (search) {
      countSqlParts.push(` AND (question LIKE ? OR answer LIKE ? OR topic LIKE ?)`);
      const like = `%${search}%`;
      countParams.push(like, like, like);
    }

    const totalRow = db
      .prepare(
        `SELECT COUNT(*) AS c FROM fatwas WHERE 1=1${countSqlParts.join("")}`
      )
      .get(countParams) as { c: number };

    return NextResponse.json({
      ok: true,
      count: fatwas.length,
      total: totalRow.c,
      limit,
      offset,
      results: fatwas,
    });
  } finally {
    closeDb();
  }
}

/** POST — إدراج أو تحديث سجل (يُستخدم من الجلب / إدارة البيانات) */
export async function POST(req: Request) {
  const db = getDb();
  try {
    const body = (await req.json()) as Partial<Fatwa> & {
      verified?: boolean;
      demo?: boolean;
    };

    // بوابة التحقق الصارمة قبل الحفظ
    const gate = isRecordValid(body);
    if (!gate.valid) {
      return NextResponse.json(
        { ok: false, error: "verification_gate_rejected", reason: gate.reason },
        { status: 400 }
      );
    }

    // رفض الروابط التي ليست على دومين رسمي معروف (طبقة إضافية من الأمان)
    const officialDomains = [
      "sistani.org",
      "alnajafy.com",
      "alkhoei.org",
      "mbsadr.ir",
      "ablibrary.net",
      "alfeker.net",
      "ar.alfayadh.org",
      "alhakeem.com",
    ];
    let url: URL;
    try {
      url = new URL(body.source_url!);
    } catch {
      return NextResponse.json(
        { ok: false, error: "invalid_source_url", reason: "الرابط المباشر غير صالح" },
        { status: 400 }
      );
    }
    if (!officialDomains.some((d) => url.hostname.endsWith(d))) {
      return NextResponse.json(
        {
          ok: false,
          error: "source_url_not_official_domain",
          reason: "الرابط ليس من دومين رسمي معتمد",
        },
        { status: 400 }
      );
    }

    const hash = contentHash({
      marja_id: body.marja_id!,
      entry_type: body.entry_type!,
      question: body.question!,
      answer: body.answer!,
      source_url: body.source_url!,
      issue_number: body.issue_number ?? null,
    });

    // رفض التكرار عبر content_hash قبل الحفظ
    const existingHash = db
      .prepare("SELECT id FROM fatwas WHERE content_hash = ? AND demo = 0")
      .get(hash) as { id: string } | undefined;
    if (existingHash) {
      return NextResponse.json(
        {
          ok: false,
          error: "duplicate_content_hash",
          reason: "السجل مكرر (بصمة نصية مكررة)",
        },
        { status: 409 }
      );
    }

    const record = {
      id: body.id || `api-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      marja_id: body.marja_id!,
      marja_name: body.marja_name!,
      marja_status: body.marja_status!,
      entry_type: body.entry_type!,
      normalized_text: body.normalized_text || `${body.question} ${body.answer} ${body.topic}`,
      topic: body.topic!,
      subtopic: body.subtopic ?? null,
      question: body.question!,
      answer: body.answer!,
      source_type: body.source_type!,
      source_title: body.source_title!,
      issue_number: body.issue_number ?? null,
      source_url: body.source_url!,
      content_hash: hash,
      fetched_at: body.fetched_at || new Date().toISOString(),
      verified: body.verified ?? false,
      demo: body.demo ?? false,
    } as Parameters<typeof upsertFatwa>[1];

    const upsert = upsertFatwa(db, record);

    return NextResponse.json({
      ok: true,
      action: upsert.action,
      hashChanged: upsert.hashChanged,
      id: record.id,
      content_hash: hash,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { ok: false, error: "internal_error", reason: message },
      { status: 500 }
    );
  } finally {
    closeDb();
  }
}

/** DELETE — مسح سجل تجريبي/غير موثّق (إدارة فقط) */
export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const demo = searchParams.get("demo");

  if (!id) {
    return NextResponse.json(
      { ok: false, error: "missing_id", reason: "معرف السجل مطلوب" },
      { status: 400 }
    );
  }

  const db = getDb();
  try {
    if (demo !== "1") {
      return NextResponse.json(
        { ok: false, error: "only_demo_deletable", reason: "يمكن مسح السجلات التجريبية فقط" },
        { status: 403 }
      );
    }

    db.prepare("DELETE FROM fatwas WHERE id = ? AND demo = 1").run(id);
    db.prepare("DELETE FROM fatwas_fts WHERE id = ?").run(id);

    return NextResponse.json({ ok: true, deleted: id });
  } finally {
    closeDb();
  }
}
