/** @format */

/**
 * POST /api/ask
 * وكيل الذكاء الاصطناعي (RAG Agent) لمنصة «مركز الكوثر الثقافي».
 *
 * يستقبل سؤال المستخدم + marja_id المختار، ويسترجع أفضل 3–5 فتاوى مطابقة
 * لهذا المرجع فقط من قاعدة البيانات (FTS5)، ثم يمررها إلى طبقة LLM
 * (Gemini / OpenAI-compatible / Ollama / fallback_only) لتوليد بطاقات
 * إلكترونية موثّقة وبيانات الخارطة الذهنية، بدون اختراع أي حكم شرعي.
 *
 * Body JSON:
 *   {
 *     "question": string (مطلوب),
 *     "marja_id?: MarjaId,
 *     "limit?: number (افتراضي 5، الأقصى 10)
 *   }
 *
 * يستجيب JSON منظم volgens AGENTS.md:
 *   { ok, answer, cards{basic, detail, source}, mindMap{nodes, edges},
 *     confidence, sources[], provider, model, usedFallback }
 */

export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { getDb, closeDb } from "@/lib/db";
import { normalizeArabic } from "@/lib/normalize";
import { askFatwa, type AskContext } from "@/lib/llm";
import type { Fatwa } from "@/types/fatwa";

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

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

/** POST — وكيل RAG للفتاوى */
export async function POST(req: Request) {
  const db = getDb();
  try {
    const body = (await req.json()) as {
      question?: string;
      marja_id?: string;
      limit?: number;
    };

    const question = body.question?.trim();
    if (!question || question.length < 2) {
      return NextResponse.json(
        {
          ok: false,
          error: "query_too_short",
          reason: "السؤال يجب أن يكون حرفين على الأقل",
        },
        { status: 400 }
      );
    }

    const marjaId = body.marja_id;
    const limit = Math.min(
      parseInt(String(body.limit ?? DEFAULT_LIMIT), 10) || DEFAULT_LIMIT,
      MAX_LIMIT
    );

    //normalized query for FTS5
    const normalizedQ = normalizeArabic(question);

    // استرجاع أفضل الفتاوى المطابقة للمرجع المختار فقط (إن وُجد)
    let sql = `
      SELECT f.id, f.marja_id, f.marja_name, f.marja_status, f.entry_type,
             f.topic, f.subtopic, f.question, f.answer, f.source_type,
             f.source_title, f.issue_number, f.source_url, f.content_hash,
             f.fetched_at, f.verified, f.demo, f.normalized_text,
             bm25(fatwas_search) AS rank
      FROM fatwas_search s
      JOIN fatwas_fts ft ON ft.rowid = s.rowid
      JOIN fatwas f ON f.id = ft.id
      WHERE fatwas_search MATCH ?
        AND f.verified = 1
        AND f.demo = 0
    `;
    const params: unknown[] = [normalizedQ];

    if (marjaId) {
      sql += ` AND f.marja_id = ?`;
      params.push(marjaId);
    }

    sql += ` ORDER BY rank ASC, f.created_at DESC LIMIT ?`;
    params.push(limit);

    const rows = db.prepare(sql).all(params) as DbFatwaRow[];
    const fatwas = rows.map(rowToFatwa);

    // بناء سياق السؤال للمرحلة AI
    const ctx: AskContext = {
      question,
      marjaId,
      fatwas,
    };

    // استدعاء طبقة LLM (Gemini / OpenAI-compatible / Ollama / fallback)
    const result = await askFatwa(ctx);

    // إرفاق marjaName في بطاقة المصدر إن توفّر
    if (marjaId && fatwas.length > 0) {
      const marjaName = fatwas[0].marja_name;
      result.cards.source.sourceLabel =
        result.cards.source.sourceLabel || marjaName;
    }

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { ok: false, error: "ask_failed", reason: message },
      { status: 500 }
    );
  } finally {
    closeDb();
  }
}
