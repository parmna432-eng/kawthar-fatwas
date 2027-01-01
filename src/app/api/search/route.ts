/** @format */

/**
 * GET /api/search
 * بحث نصي كامل (FTS5) في نصوص الفتاوى والأبحاث المفهرسة.
 *
 * Query params:
 *   q: مصطلح البحث (مطلوب)
 *   entry_type?: "fatwa" | "research" | "book_section"
 *   marja_id?: MarjaId
 *   verified?: "1" | "0"
 *   demo?: "1" | "0"
 *   limit?: number (الافتراضي 20، максимум 100)
 *   offset?: number (الافتراضي 0)
 *
 * يُعيد النتائج مرتبة حسب relevancy (rank) من FTS5 معHighlight بسيط.
 */

export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { getDb, closeDb } from "@/lib/db";
import { normalizeArabic } from "@/lib/normalize";
import type { Fatwa } from "@/types/fatwa";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

interface SearchRow {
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
  rank: number;
}

function rowToFatwa(r: SearchRow): Fatwa {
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

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");
  const entry_type = searchParams.get("entry_type");
  const marja_id = searchParams.get("marja_id");
  const verified = searchParams.get("verified");
  const demo = searchParams.get("demo");
  const limit = Math.min(
    parseInt(searchParams.get("limit") ?? String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT,
    MAX_LIMIT
  );
  const offset = parseInt(searchParams.get("offset") ?? "0", 10) || 0;

  if (!q || q.trim().length < 2) {
    return NextResponse.json(
      { ok: false, error: "query_too_short", reason: "مصطلح البحث يجب أن يكون حرفين على الأقل" },
      { status: 400 }
    );
  }

  // تطبيع استعلام البحث بنفس قواعد تطبيع النص المفهرس في FTS5
  const normalizedQ = normalizeArabic(q);

  const db = getDb();
  try {
    // استعلام FTS5 مع ترتيب حسب relevancy (bm25)
    let sql = `
      SELECT f.id, f.marja_id, f.marja_name, f.marja_status, f.entry_type, f.topic, f.subtopic,
             f.question, f.answer, f.source_type, f.source_title, f.issue_number, f.source_url,
             f.content_hash, f.fetched_at, f.verified, f.demo, f.normalized_text,
             bm25(fatwas_search) AS rank
      FROM fatwas_search s
      JOIN fatwas_fts ft ON ft.rowid = s.rowid
      JOIN fatwas f ON f.id = ft.id
      WHERE fatwas_search MATCH ?
    `;
    const params: unknown[] = [normalizedQ];

    if (entry_type) {
      sql += ` AND f.entry_type = ?`;
      params.push(entry_type);
    }
    if (marja_id) {
      sql += ` AND f.marja_id = ?`;
      params.push(marja_id);
    }
    if (verified !== null && verified !== undefined) {
      sql += ` AND f.verified = ?`;
      params.push(verified === "1" ? 1 : 0);
    }
    if (demo !== null && demo !== undefined) {
      sql += ` AND f.demo = ?`;
      params.push(demo === "1" ? 1 : 0);
    }

    // ترتيب حسب relevancy (rank 낮은 = أهم) ثم الأحدث
    sql += ` ORDER BY rank ASC, f.created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const rows = db.prepare(sql).all(params) as SearchRow[];

    const totalRow = db
      .prepare(`SELECT COUNT(*) AS c FROM fatwas_search WHERE fatwas_search MATCH ?`)
      .get([normalizedQ]) as { c: number };

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");

    const results = rows.map((r) => {
      const fatwa = rowToFatwa(r);
      return {
        ...fatwa,
        rank: r.rank,
        // مواقع المطابقة للمصطلح في السؤال والجواب (مؤشرات أبعاد) لتمكين التمييز في الواجهة الأمامية بدون HTML خام
        matchPositions: {
          question: [...fatwa.question.matchAll(regex)].map((m) => ({
            start: m.index ?? 0,
            end: (m.index ?? 0) + m[0].length,
          })),
          answer: [...fatwa.answer.matchAll(regex)].map((m) => ({
            start: m.index ?? 0,
            end: (m.index ?? 0) + m[0].length,
          })),
        },
      };
    });

    return NextResponse.json({
      ok: true,
      query: q,
      count: results.length,
      total: totalRow.c,
      limit,
      offset,
      results,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { ok: false, error: "search_failed", reason: message },
      { status: 500 }
    );
  } finally {
    closeDb();
  }
}
