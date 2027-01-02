import { GoogleGenerativeAI } from "@google/generative-ai";
import type { Fatwa } from "@/types/fatwa";
import { normalizeArabic } from "@/lib/normalize";

export const KEY_STORAGE = "kawthar-gemini-key";

export function getSavedKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export function saveKey(key: string): void {
  try {
    localStorage.setItem(KEY_STORAGE, key);
  } catch {
    // تجاهل
  }
}

export type AISearchResult = {
  /** ترتيب معرّفات الفتاوى الأكثر مطابقة حسب تقدير النموذج */
  rankedIds: string[];
  /** هل يوجد سؤال مطابق فعلاً في النصوص الرسمية */
  hasMatch: boolean;
  /** ملخص قصير مستخلص حصراً من النص الرسمي، دون أي إضافة */
  note: string;
};

/**
 * بحث ذكي بمساعدة Gemini عن سؤال المستخدم داخل النصوص الرسمية فقط.
 * النموذج لا يُنشئ حكماً ولا يختار نصاً خارج القائمة الممرّرة؛
 * دوره الوحيد هو ترتيب الفتاوى الموثّقة وبيان مدى المطابقة.
 */
export async function aiRankFatwas(
  apiKey: string,
  query: string,
  candidates: Fatwa[]
): Promise<AISearchResult> {
  if (!apiKey) throw new Error("لا يوجد مفتاح API");
  if (candidates.length === 0) {
    return { rankedIds: [], hasMatch: false, note: "" };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  // نمرّر مقتطفات مختصرة فقط لتقليل الزمن والتكلفة مع الحفاظ على المعنى
  const list = candidates
    .slice(0, 40)
    .map(
      (f, i) =>
        `[${i}] id=${f.id}\nالسؤال: ${f.question}\nالجواب: ${f.answer.slice(0, 600)}`
    )
    .join("\n---\n");

  const prompt = `أنت محرّك بحث دقيق لـ «مركز الكوثر الثقافي».
مهمتك فقط: ترتيب الفتاوى الأكثر صلة بعبارة المستخدم من بين النصوص الرسمية المرفقة أدناه.
قواعد لا تُخالف:
- ممنوع تأليف أي حكم شرعي أو إضافة أي معلومة من ذاكرتك.
- العبارة قد تكون كلمة مفتاحية عامة (مثل «الصوم» أو «الصلاة») أو سؤالاً كاملاً؛ في الحالتين اختر أفضل الفتاوى صلةً ورتّبها من الأقرب للأبعد، ولا تُرجع قائمة فارغة ما دامت هناك فتاوى ذات صلة بالموضوع.
- أرجع hasMatch: false فقط إذا كانت العبارة سؤالاً محدداً ولا يوجد أي نص في القائمة يتناول موضوعه أصلاً.
- لا تذكر إلا المعرّفات (id) الموجودة في القائمة أدناه، وبحد أقصى 15 معرّفاً.

عبارة المستخدم: ${query}

النصوص الرسمية الموثّقة:
${list}

أجب بصيغة JSON فقط:
{"hasMatch": true أو false, "rankedIds": ["id1","id2"], "note": "جملة واحدة هادئة توضح سبب اختيار هذه النصوص من النص الرسمي فقط"}`;

  const result = await model.generateContent(prompt);
  const text = result.response.text();
  const clean = text.replace(/```json/g, "").replace(/```/g, "").trim();
  const parsed = JSON.parse(clean) as Partial<AISearchResult>;
  const valid = new Set(candidates.map((f) => f.id));
  return {
    rankedIds: Array.isArray(parsed.rankedIds)
      ? parsed.rankedIds.filter((id): id is string => typeof id === "string" && valid.has(id))
      : [],
    hasMatch: Boolean(parsed.hasMatch),
    note: typeof parsed.note === "string" ? parsed.note : "",
  };
}

/** البحث النصي المطبّع السريع (يعمل دائماً حتى بلا مفتاح) */
export function keywordSearch(all: Fatwa[], q: string): Fatwa[] {
  const nq = normalizeArabic(q.trim());
  if (!nq) return all;
  return all.filter((f) =>
    normalizeArabic(
      `${f.normalized_text ?? ""} ${f.question} ${f.answer} ${f.topic} ${f.subtopic ?? ""}`
    ).includes(nq)
  );
}
