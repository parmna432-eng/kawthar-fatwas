"use strict";

const { http, sleep, fetchWithRetry, cleanText, extractLinks } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");

const BASE = "https://www.alkhoei.org";
const TOPICS = [
  { slug: "الصلاة", name: "الصلاة" },
  { slug: "الصوم", name: "الصوم" },
  { slug: "التقليد", name: "التقليد" },
  { slug: "أسئلة-عامة", name: "أسئلة عامة" },
];

/** إزالة تذييل مؤسسة الخوئي (أرقام الهاتف، البريد، العنوان البريطاني) من نص الجواب */
function stripContactFooter(text) {
  if (!text) return "";
  return text
    .replace(/\s*:\s*\+44[\d\s]+/g, "")
    .replace(/\s*\+44[\d\s]+/g, "")
    .replace(/\s*(?:www\.alkhoei\.org|info@alkhoei\.org)\b/gi, "")
    .replace(/\s*Chevening\s+Road\s*,?\s*London\s*,?\s*NW6\s*6TN\b/gi, "")
    .replace(/\s*\|?\s*الجمهورية\s*الإسلامية\s*في\s*إيران\s*\|?\s*قم\s*المقدسة\s*\|?\s*$/i, "")
    .replace(/\s*الحقوق\s*الشرعية\s*والمساهمات\s*المالية.*$/i, "")
    .replace(/\s*المركز\s*الإسلامي\s*المؤسسة.*$/i, "")
    .replace(/\s*كافة\s*الحقوق\s*محفوظة.*$/i, "")
    .replace(/\s*(?:اتصل\s*بنا|اشترك|الاشتراك\s*في\s*القائمة\s*البريدية|لاعلامك\s*بالمستجدات)\b.*$/i, "")
    .replace(/\s*\|+\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function parseQaPage($, topicName) {
  // كل كتلة Question/Answer في موقع الخوئي تتكرر dentro من containerات
  const results = [];
  const pageText = cleanText($, "body");
  if (!pageText || pageText.length < 50) return results;

  // محاولة العثور على أنماط السؤال والجواب في النصوص
  const text = pageText;
  // تقسيم approximative حسب كلمة "السؤال" و"الجواب"
  const segments = text.split(/(?=السؤال\s*[:：])/gi);
  for (const seg of segments) {
    const qIdx = seg.indexOf("السؤال :");
    const aIdx = seg.indexOf("الجواب :");
    let question = "";
    let answer = "";
    if (qIdx >= 0 && aIdx > qIdx) {
      question = seg.slice(qIdx + "السؤال :".length, aIdx).trim();
      answer = seg.slice(aIdx + "الجواب :".length).trim();
    } else if (qIdx >= 0) {
      question = seg.slice(qIdx + "السؤال :".length).trim();
    } else if (aIdx >= 0) {
      answer = seg.slice(aIdx + "الجواب :".length).trim();
    }
    answer = stripContactFooter(answer);
    question = stripContactFooter(question);
    if ((question || answer) && (question.length > 3 || answer.length > 10)) {
      results.push({ question, answer, topic: topicName });
    }
  }

  //dedup
  const seen = new Set();
  return results.filter((r) => {
    const key = (r.question + "||" + r.answer).slice(0, 200);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function run({ limitTopics = 4, limitPerTopic = 30, resumeFrom = null } = {}) {
  const results = [];
  const errors = [];
  let pagesInspected = 0;
  let saved = 0;
  let rejected = 0;
  let duplicates = 0;

  const topics = resumeFrom ? TOPICS.slice(TOPICS.findIndex((t) => t.slug === resumeFrom) ?? 0) : TOPICS;
  const limitedTopics = topics.slice(0, limitTopics);

  for (const topic of limitedTopics) {
    const topicUrl = `${BASE}/ar/questions/${encodeURIComponent(topic.slug)}`;
    const fetch = await fetchWithRetry(topicUrl);
    pagesInspected++;
    if (!fetch.ok || !fetch.html) {
      errors.push({ url: topicUrl, error: fetch.error || "فشل في جلب صفحة الباب" });
      rejected++;
      continue;
    }

    await sleep(1500);

    const cheerio = require("cheerio");
    const $ = cheerio.load(fetch.html);
    const parsed = parseQaPage($, topic.name);
    let topicSaved = 0;

    for (const p of parsed) {
      if (topicSaved >= limitPerTopic) break;
      const normalized = normalizeArabic(`${p.question} ${p.answer} ${p.topic}`);
      const hash = contentHash({
        marja_id: "alkhoei",
        entry_type: "fatwa",
        question: p.question,
        answer: p.answer,
        source_url: topicUrl,
        issue_number: null,
      });

      results.push({
        id: `alkhoei-${hash.slice(0, 16)}`,
        marja_id: "alkhoei",
        marja_name: "السيد أبو القاسم الموسوي الخوئي",
        marja_status: "deceased",
        entry_type: "fatwa",
        normalized_text: normalized,
        topic: p.topic,
        subtopic: null,
        question: p.question || "سؤال غير محدد",
        answer: p.answer,
        source_type: "استفتاء",
        source_title: `قسم الاستفتاءات — مؤسسة الإمام الخوئي (قدس سره) — ${p.topic}`,
        issue_number: null,
        source_url: topicUrl,
        content_hash: hash,
        fetched_at: new Date().toISOString(),
        verified: true,
        demo: false,
      });
      saved++;
      topicSaved++;
    }
  }

  return { results, errors, pagesInspected, saved, rejected, duplicates };
}

module.exports = { run, BASE, TOPICS, stripContactFooter };
