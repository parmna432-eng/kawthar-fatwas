/**
 * src/lib/llm.ts — طبقة الذكاء الاصطناعي المجانية القابلة للتبديل
 * مركز الكوثر الثقافي — منصة فتاوى مراجع النجف الأشرف الموثّقة
 *
 * يدعم مزودين متعددين عبر متغيرات البيئة (.env.local):
 *   - gemini         : Gemini API (Free Tier) — المسار الافتراضي
 *   - openai_compatible : أي نقطة نهاية متوافقة مع OpenAI (Groq، OpenRouter، إلخ.)
 *   - ollama         : نموذج محلي على http://localhost:11434
 *   - fallback_only  : وضع الطوارئ — بحث نصي مباشر (FTS5) بدون أي مفتاح API
 *
 * مبدأ أساسي: لا يولد النموذج أي حكم شرعي من ذاكرته. الإجابة تُبنى حصراً من
 * نصوص الفتاوى المسترجَعة من قاعدة البيانات. إذا لم توجد فتوى مطابقة، يعتذر
 * النظام ويوجّه السائل إلى مكتب المرجع الرسمي.
 */

import axios, { AxiosInstance } from "axios";
import type { Fatwa } from "@/types/fatwa";

/* --------------------------------------------------------------
   الأنواع
-------------------------------------------------------------- */

export type AIProvider = "gemini" | "openai_compatible" | "ollama" | "fallback_only";

export interface LLMConfig {
  provider: AIProvider;
  apiKey?: string;
  baseUrl?: string;
  model: string;
}

export interface AskContext {
  question: string;
  marjaId?: string;
  marjaName?: string;
  fatwas: Fatwa[]; // أفضل 3–5 فتاوى مطابقة لهذا المرجع فقط
}

export interface MindNode {
  id: string;
  label: string;
  detail: string;
  kind:
    | "question"
    | "ruling"
    | "condition"
    | "exception"
    | "source"
    | "thesis"
    | "evidence"
    | "application";
  sourceUrl?: string;
  sourceLabel?: string;
}

export interface MindEdge {
  from: string;
  to: string;
  label?: string;
}

export interface AskCard {
  label: string;
  content: string;
  sourceUrl?: string;
  sourceLabel?: string;
  fetchedAt?: string;
}

export interface AskResult {
  answer: string; // الإجابة النهائية مبنية على النصوص فقط
  cards: {
    basic: AskCard; // البطاقة الأساسية: ملخص الحكم الشرعي
    detail: AskCard; // بطاقة التفصيل والشروط/الاستثناءات
    source: AskCard; // بطاقة المصدر الرسمي والتحقق
  };
  mindMap: {
    nodes: MindNode[];
    edges: MindEdge[];
  };
  confidence: "direct" | "approximate";
  sources: Fatwa[];
  provider: string;
  model: string;
  usedFallback: boolean;
}

/* --------------------------------------------------------------
   قراءة الإعدادات من متغيرات البيئة
-------------------------------------------------------------- */

export function loadLLMConfig(): LLMConfig {
  const provider = (process.env.AI_PROVIDER as AIProvider) ?? "gemini";
  return {
    provider,
    apiKey: process.env.AI_API_KEY ?? undefined,
    baseUrl: process.env.AI_BASE_URL ?? undefined,
    model: process.env.AI_MODEL ?? "gemini-1.5-flash",
  };
}

/* --------------------------------------------------------------
   عميل HTTP لكل مزود
-------------------------------------------------------------- */

function createClient(config: LLMConfig): AxiosInstance | null {
  if (config.provider === "fallback_only") return null;

  const instance = axios.create({
    baseURL: config.baseUrl ?? undefined,
    timeout: 60_000,
    headers: { "Content-Type": "application/json" },
  });

  if (config.provider === "openai_compatible" || config.provider === "ollama") {
    if (config.apiKey) {
      instance.defaults.headers.common["Authorization"] = `Bearer ${config.apiKey}`;
    }
  }

  return instance;
}

/* --------------------------------------------------------------
   النظام المُوجّه (System Prompt) باللغة العربية الصارمة
-------------------------------------------------------------- */

function buildSystemPrompt(ctx: AskContext): string {
  const marjaHint = ctx.marjaName ? `المرجع المختار: ${ctx.marjaName}.` : "";
  return `
أنت وكيل ذكاء اصطناعي لمنصة «مركز الكوثر الثقافي» — منصة فتاوى مراجع النجف الأشرف الموثّقة.
مهمتك حصراً: مساعدة السائل في الوصول إلى الفتوى الرسمية المسجّلة في قاعدة البيانات، دون اختراع أي حكم شرعي من ذاكرتك.

القواعد الإلزامية (لا تُخالف أياً منها):
1. اعتمد حصراً على نصوص الفتاوى المقدمة أدناه. لا تضف حكمًا من عندك، ولا تُغلِّب رأيك الخاص.
2. إذا لم توجد فتوى مطابقة للسؤال في قاعدة البيانات، أعذِر السائل بوضوح ووجّهه إلى قسم إرسال السؤال في مكتب المرجع الرسمي.
3. لكل بطاقة generated، اذكر اسم المرجع وحالته (حيّ / راحل — للبقاء على تقليده)، ورقم المسألة أو السؤال إن وجد، والرابط المباشر للفتوى على الموقع الرسمي.
4. إذا كان المرجع راحلاً، أضف تنبيهاً هادئاً بأن السائل يُراجع المرجع الأعلم الحي في مسألة البقاء على تقليد الميت.
5. أخرج مخرجات JSON منظمة فقط، بدون نصوص زائدة قبل أو بعد JSON.
6. اللغة العربية الفصيحة فقط، الاتجاه RTL.

${marjaHint}
سؤال السائل: "${ctx.question}"

الفتاوى المسترجَعة من قاعدة البيانات لهذا المرجع (مُرتّبة حسب relevancy):
${ctx.fatwas.length === 0 ? "لا توجد فتاوى مطابقة." : ctx.fatwas.map((f, i) => `${i + 1}. [${f.marja_name} — ${f.marja_status}] subject: ${f.topic} > ${f.subtopic}\n   سؤال: ${f.question}\n   جواب: ${f.answer}\n   مصدر: ${f.source_title} — ${f.source_url}\n   رقم المسألة: ${f.issue_number ?? "غير محدد"}\n   تاريخ آخر تحقق: ${f.fetched_at}`).join("\n\n")}

المخرجات المتوقعة (JSON فقط):
{
  "answer": "إجابة مختصرة مبنية حصراً على نصوص الفتاوى أعلاه، أو اعتذار إذا لم توجد فتوى مطابقة",
  "cards": {
    "basic": { "label": "الحكم الشرعي", "content": "ملخص الحكم المرتبط بالنص الحرفي" },
    "detail": { "label": "التفصيل والشروط", "content": "الشروط والاستثناءات من النص الرسمي، أو 'لا توجد شروط استثنائية في النص المقدم'" },
    "source": { "label": "المصدر الرسمي", "content": "اسم المرجع + حالته + رقم المسألة + الرابط المباشر + تاريخ التحقق", "sourceUrl": "الرابط المباشر", "sourceLabel": "اسم المصدر", "fetchedAt": "تاريخ آخر تحقق" }
  },
  "mindMap": {
    "nodes": [
      { "id": "q", "label": "السؤال", "detail": "نص السؤال المختصر", "kind": "question" },
      { "id": "r", "label": "الحكم", "detail": "ملخص الحكم من النص الرسمي", "kind": "ruling" },
      { "id": "c", "label": "الشروط", "detail": "الشروط والاستثناءات إن وُجدت", "kind": "condition" },
      { "id": "e", "label": "الاستثناءات", "detail": "الاستثناءات إن وُجدت", "kind": "exception" },
      { "id": "s", "label": "المصدر", "detail": "اسم المرجع والرابط الرسمي", "kind": "source", "sourceUrl": "...", "sourceLabel": "المصدر الرسمي" }
    ],
    "edges": [
      { "from": "q", "to": "r", "label": "يؤدي إلى" },
      { "from": "r", "to": "c", "label": "مشرط به" },
      { "from": "c", "to": "e", "label": "يتفرع منه" },
      { "from": "r", "to": "s", "label": "منسوب إلى" }
    ]
  },
  "confidence": "direct" // أو "approximate" إذا كانت النتيجة مقاربة
}
`.trim();
}

/* --------------------------------------------------------------
   استخراج JSON من استجابة النموذج (مع تحمل 낭ات بسيطة)
-------------------------------------------------------------- */

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  // محاولة مباشرة
  try { return JSON.parse(trimmed); } catch {}

  // استخراج من bloc كود ```json ... ```
  const codeBlock = trimmed.match(/```json\s*([\s\S]*?)\s*```/i);
  if (codeBlock?.[1]) {
    try { return JSON.parse(codeBlock[1]); } catch {}
  }

  // استخراج أول كائن JSON تقريبي بين أول { وآخر }
  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) {
    try { return JSON.parse(trimmed.slice(first, last + 1)); } catch {}
  }

  throw new Error("فشل في استخراج JSON صالح من استجابة النموذج");
}

/* --------------------------------------------------------------
   المزود: Gemini (Free Tier) عبر REST API
-------------------------------------------------------------- */

async function askGemini(
  config: LLMConfig,
  ctx: AskContext
): Promise<AskResult> {
  const apiKey = config.apiKey;
  if (!apiKey) {
    throw new Error("مفتاح API لـ Gemini غير مضبوط (AI_API_KEY)");
  }

  const model = config.model ?? "gemini-1.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const systemPrompt = buildSystemPrompt(ctx);
  const userPrompt = `
أجب عن السؤال أعلاه بناءً على الفتاوى المقدمة فقط، وأخرج JSON منظم حسب التعليمات. لا تخترع أي حكم.
السؤال: ${ctx.question}
`;

  const resp = await axios.post(
    url,
    {
      contents: [
        {
          parts: [
            { text: systemPrompt },
            { text: userPrompt },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        topP: 0.9,
        topK: 20,
        maxOutputTokens: 2048,
      },
    },
    { headers: { "Content-Type": "application/json" } }
  );

  const text =
    resp.data?.candidates?.[0]?.content?.parts?.[0]?.text ??
    resp.data?.candidates?.[0]?.content?.parts?.[0]?.text ??
    "";

  const parsed = extractJson(text) as Record<string, unknown>;
  return mapParsedToResult(parsed, ctx, "gemini", model, false);
}

/* --------------------------------------------------------------
   المزود: OpenAI-compatible (Groq / OpenRouter / إلخ.)
-------------------------------------------------------------- */

async function askOpenAICompatible(
  config: LLMConfig,
  ctx: AskContext
): Promise<AskResult> {
  const client = createClient(config);
  if (!client) throw new Error("فشل في إنشاء عميل OpenAI-compatible");

  const baseUrl = config.baseUrl ?? "";
  const url = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl.replace(/\/$/, "")}/chat/completions`;

  const systemPrompt = buildSystemPrompt(ctx);
  const userPrompt = `
أجب عن السؤال أعلاه بناءً على الفتاوى المقدمة فقط، وأخرج JSON منظم حسب التعليمات. لا تخترع أي حكم.
السؤال: ${ctx.question}
`;

  const resp = await client.post(url, {
    model: config.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.1,
    top_p: 0.9,
    max_tokens: 2048,
    ...(config.provider === "openai_compatible" ? { response_format: { type: "json_object" } } : {}),
  });

  const text =
    resp.data?.choices?.[0]?.message?.content ?? "";

  const parsed = extractJson(text) as Record<string, unknown>;
  return mapParsedToResult(parsed, ctx, config.provider, config.model, false);
}

/* --------------------------------------------------------------
   المزود: Ollama (محلي)
-------------------------------------------------------------- */

async function askOllama(config: LLMConfig, ctx: AskContext): Promise<AskResult> {
  const client = createClient(config);
  if (!client) throw new Error("فشل في إنشاء عميل Ollama");

  const baseUrl = config.baseUrl ?? "http://localhost:11434";
  const url = baseUrl.endsWith("/api/chat") ? baseUrl : `${baseUrl.replace(/\/$/, "")}/api/chat`;

  const systemPrompt = buildSystemPrompt(ctx);
  const userPrompt = `
أجب عن السؤال أعلاه بناءً على الفتاوى المقدمة فقط، وأخرج JSON منظم حسب التعليمات. لا تخترع أي حكم.
السؤال: ${ctx.question}
`;

  const resp = await client.post(url, {
    model: config.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    stream: false,
    format: "json",
    options: { temperature: 0.1 },
  });

  const text = resp.data?.message?.content ?? resp.data?.response ?? "";

  const parsed = extractJson(text) as Record<string, unknown>;
  return mapParsedToResult(parsed, ctx, "ollama", config.model, false);
}

/* --------------------------------------------------------------
   وضع الطوارئ (fallback_only): بحث نصي مباشر بدون LLM
-------------------------------------------------------------- */

function buildFallbackResult(ctx: AskContext): AskResult {
  const hasFatwas = ctx.fatwas.length > 0;
  const f = ctx.fatwas[0];

  const answer = hasFatwas
    ? `بناءً على النص الرسمي المتاح في قاعدة البيانات للمرجع "${ctx.marjaName ?? ctx.marjaId ?? "المختار"}":\n\n${f.answer}`
    : `عذراً، لم توجد فتوى مطابقة لسؤالك في قاعدة البيانات للمرجع المختار. نرجو مراجعة قسم إرسال السؤال في مكتب المرجع الرسمي للاستفسار المباشر.`;

  const cards: AskResult["cards"] = {
    basic: {
      label: "الحكم الشرعي",
      content: hasFatwas
        ? `ملخص الحكم من النص الرسمي: ${f.answer.slice(0, 300)}${f.answer.length > 300 ? "…" : ""}`
        : "لا يوجد نص فتوى متاح للعرض.",
      sourceUrl: f.source_url,
      sourceLabel: f.source_title,
      fetchedAt: f.fetched_at,
    },
    detail: {
      label: "التفصيل والشروط",
      content: hasFatwas
        ? "الشروط والاستثناءات واردة في نص الفتوى الرسمي أعلاه، يرجى مراجعته كاملاً من المصدر."
        : "لا توجد شروط.Exception لأن الفتوى غير موجودة.",
    },
    source: {
      label: "المصدر الرسمي والتحقق",
      content: hasFatwas
        ? `المرجع: ${f.marja_name} (${f.marja_status === "living" ? "حيّ" : "راحل — للبقاء على تقليده"}).\nالمصدر: ${f.source_title}\nرقم المسألة: ${f.issue_number ?? "غير محدد"}\nالرابط المباشر: ${f.source_url}\nآخر تحقق: ${f.fetched_at}`
        : "لا يوجد مصدر رسمي لعدم توفر فتوى مطابقة.",
      sourceUrl: f.source_url,
      sourceLabel: f.source_title,
      fetchedAt: f.fetched_at,
    },
  };

  const nodes: MindNode[] = [
    { id: "q", label: "السؤال", detail: ctx.question, kind: "question" },
    {
      id: "r",
      label: "الحكم",
      detail: hasFatwas ? "من النص الرسمي للمرجع المختار" : "غير متاح — لا توجد فتوى مطابقة",
      kind: "ruling",
    },
    {
      id: "s",
      label: "المصدر",
      detail: hasFatwas ? f.marja_name : "—",
      kind: "source",
      sourceUrl: f.source_url,
      sourceLabel: f.source_title,
    },
  ];

  const edges: MindEdge[] = [
    { from: "q", to: "r", label: "يؤدي إلى" },
    { from: "r", to: "s", label: "منسوب إلى" },
  ];

  return {
    answer,
    cards,
    mindMap: { nodes, edges },
    confidence: hasFatwas ? "direct" : "approximate",
    sources: ctx.fatwas,
    provider: "fallback_only",
    model: "local-fts5",
    usedFallback: true,
  };
}

/* --------------------------------------------------------------
   تحويل المخرجات المحللة إلى AskResult مع التحقق من الحقول
-------------------------------------------------------------- */

function mapParsedToResult(
  parsed: Record<string, unknown>,
  ctx: AskContext,
  provider: string,
  model: string,
  usedFallback: boolean
): AskResult {
  const cards = (parsed.cards ?? {}) as Record<string, unknown>;
  const mindMap = (parsed.mindMap ?? {}) as Record<string, unknown>;

  const getCard = (key: string, fallbackLabel: string, fallbackContent: string): AskCard => {
    const c = (cards[key] ?? {}) as Record<string, unknown>;
    return {
      label: (typeof c.label === "string" && c.label) ? c.label : fallbackLabel,
      content: (typeof c.content === "string" && c.content) ? c.content : fallbackContent,
      sourceUrl: typeof c.sourceUrl === "string" ? c.sourceUrl : undefined,
      sourceLabel: typeof c.sourceLabel === "string" ? c.sourceLabel : undefined,
      fetchedAt: typeof c.fetchedAt === "string" ? c.fetchedAt : undefined,
    };
  };

  const rawNodes = Array.isArray(mindMap.nodes) ? mindMap.nodes : [];
  const nodes: MindNode[] = rawNodes
    .filter((n): n is Record<string, unknown> => typeof n === "object" && n !== null)
    .map((n, i) => ({
      id: typeof n.id === "string" ? n.id : `node-${i}`,
      label: typeof n.label === "string" ? n.label : "",
      detail: typeof n.detail === "string" ? n.detail : "",
      kind:
        typeof n.kind === "string" &&
        ["question","ruling","condition","exception","source","thesis","evidence","application"].includes(n.kind)
          ? n.kind as MindNode["kind"]
          : "application",
      sourceUrl: typeof n.sourceUrl === "string" ? n.sourceUrl : undefined,
      sourceLabel: typeof n.sourceLabel === "string" ? n.sourceLabel : undefined,
    }));

  const rawEdges = Array.isArray(mindMap.edges) ? mindMap.edges : [];
  const edges: MindEdge[] = rawEdges
    .filter((e): e is Record<string, unknown> => typeof e === "object" && e !== null)
    .map((e, i) => ({
      from: typeof e.from === "string" ? e.from : `node-${i}`,
      to: typeof e.to === "string" ? e.to : `node-${i + 1}`,
      label: typeof e.label === "string" ? e.label : undefined,
    }));

  const f = ctx.fatwas[0];
  return {
    answer: typeof parsed.answer === "string" && parsed.answer ? parsed.answer : "",
    cards: {
      basic: getCard("basic", "الحكم الشرعي", f ? f.answer.slice(0, 300) : "لا يوجد نص متاح."),
      detail: getCard("detail", "التفصيل والشروط", "يرجى مراجعة النص الرسمي للفتوى."),
      source: getCard("source", "المصدر الرسمي والتحقق", f ? `المصدر: ${f.source_title}` : "لا يوجد مصدر."),
    },
    mindMap: { nodes, edges },
    confidence:
      typeof parsed.confidence === "string" &&
      (parsed.confidence === "direct" || parsed.confidence === "approximate")
        ? parsed.confidence
        : "approximate",
    sources: ctx.fatwas,
    provider,
    model,
    usedFallback,
  };
}

/* --------------------------------------------------------------
   واجهة Ask الرئيسية — تستقبل سياقاً وتعيد نتيجة منظمة
-------------------------------------------------------------- */

export async function askFatwa(ctx: AskContext): Promise<AskResult> {
  const config = loadLLMConfig();

  // وضع الطوارئ — لا يحتاج مفتاح API
  if (config.provider === "fallback_only") {
    return buildFallbackResult(ctx);
  }

  try {
    switch (config.provider) {
      case "gemini":
        return await askGemini(config, ctx);
      case "openai_compatible":
        return await askOpenAICompatible(config, ctx);
      case "ollama":
        return await askOllama(config, ctx);
      default:
        return buildFallbackResult(ctx);
    }
  } catch (err) {
    // عند أي فشل في المزود، الرجوع إلى وضع الطوارئ بدلاً من التوقف
    console.warn("[llm] المزود فشل، الرجوع إلى وضع الطوارئ:", err);
    return buildFallbackResult(ctx);
  }
}
