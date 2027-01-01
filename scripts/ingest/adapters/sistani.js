"use strict";

const { http, sleep, fetchWithRetry, cleanText, extractLinks } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");

const BASE = "https://www.sistani.org";
const TOPICS = [
  { code: "0252", name: "الأذان والإقامة" },
  { code: "02003", name: "آداب الولادة والمولود" },
  { code: "0257", name: "الاستنساخ البشري" },
  { code: "0258", name: "إهداء الأعضاء" },
  { code: "0262", name: "الاستمناء (العادة السرّية)" },
  { code: "0263", name: "الاستبراء" },
  { code: "0264", name: "الاستنجاء" },
  { code: "0265", name: "الاستحاضة" },
  { code: "0267", name: "أهل البيت (عليهم السلام)" },
];

/**
 * فصل السؤال عن الجواب وفق النمط الفعلي لصفحات الاستفتاءات:
 * "١ السؤال: ... الجواب: ... sistani.org/2178"
 * يدعم الأرقام العربية/اللاتينية، وجود أو غياب المسافة قبل النقطتين،
 * ويزيل تذييل الموقع (sistani.org/...) من آخر الجواب.
 */
function splitQuestionAnswer(text) {
  if (!text) return { question: "", answer: "" };
  const clean = text.replace(/\s+/g, " ").trim();
  const qMatch = /[\u0660-\u0669\d]*\s*السؤال\s*:\s*/.exec(clean);
  const aMatch = /الجواب\s*:\s*/.exec(clean);

  let question = "";
  let answer = "";
  if (qMatch && aMatch && aMatch.index > qMatch.index) {
    question = clean.slice(qMatch.index + qMatch[0].length, aMatch.index).trim();
    answer = clean.slice(aMatch.index + aMatch[0].length).trim();
  } else if (qMatch) {
    question = clean.slice(qMatch.index + qMatch[0].length).trim();
  } else if (aMatch) {
    answer = clean.slice(aMatch.index + aMatch[0].length).trim();
  }

  // إزالة تذييل الموقع وأي بقايا روابط في آخر الجواب دون المساس بالنص الشرعي
  answer = answer
    .replace(/(?:\s*(?:www\.)?sistani\.org\/\S*)+$/i, "")
    .replace(/(?:\s*https?:\/\/\S*)+$/i, "")
    .trim();

  return { question, answer };
}

/** استخراج سؤال وجواب من كتلة .one-qa */
function parseOneQa($, block, topicName) {
  const text = cleanText($, block);
  if (!text) return null;

  const { question, answer } = splitQuestionAnswer(text);
  if (!question && !answer) return null;

  const issueNumber = block.attr("id") || block.find("[id]").first().attr("id") || null;

  return {
    question,
    answer,
    topic: topicName,
    subtopic: null,
    issue_number: issueNumber,
    source_type: "استفتاء",
    source_title: `قسم الاستفتاءات الرسمية — مكتب السيد السيستاني — ${topicName}`,
  };
}

async function run({ limitTopics = 3, limitPerTopic = 20, resumeFrom = null } = {}) {
  const results = [];
  const errors = [];
  let pagesInspected = 0;
  let saved = 0;
  let rejected = 0;
  let duplicates = 0;

  const topics = resumeFrom ? TOPICS.slice(TOPICS.findIndex((t) => t.code === resumeFrom) ?? 0) : TOPICS;
  const limitedTopics = topics.slice(0, limitTopics);

  for (const topic of limitedTopics) {
    const topicUrl = `${BASE}/arabic/qa/${topic.code}/`;
    const fetch = await fetchWithRetry(topicUrl);
    pagesInspected++;
    if (!fetch.ok || !fetch.html) {
      errors.push({ url: topicUrl, error: fetch.error || "فشل في جلب صفحة الموضوع" });
      rejected++;
      continue;
    }

    await sleep(1500); // المعدل الآمن

    const $ = cheerioLoad(fetch.html);
    const blocks = $(".one-qa");
    let topicSaved = 0;

    for (let i = 0; i < blocks.length && topicSaved < limitPerTopic; i++) {
      const parsed = parseOneQa($, $(blocks[i]), topic.name);
      if (!parsed || (!parsed.question && !parsed.answer)) {
        rejected++;
        continue;
      }

      const normalized = normalizeArabic(`${parsed.question} ${parsed.answer} ${parsed.topic}`);
      const hash = contentHash({
        marja_id: "sistani",
        entry_type: "fatwa",
        question: parsed.question,
        answer: parsed.answer,
        source_url: topicUrl,
        issue_number: parsed.issue_number,
      });

      const record = {
        id: `sistani-${parsed.issue_number || hash.slice(0, 12)}`,
        marja_id: "sistani",
        marja_name: "السيد علي الحسيني السيستاني",
        marja_status: "living",
        entry_type: "fatwa",
        normalized_text: normalized,
        topic: parsed.topic,
        subtopic: parsed.subtopic,
        question: parsed.question || "سؤال غير محدد",
        answer: parsed.answer,
        source_type: parsed.source_type,
        source_title: parsed.source_title,
        issue_number: parsed.issue_number,
        source_url: topicUrl,
        content_hash: hash,
        fetched_at: new Date().toISOString(),
        verified: true,
        demo: false,
      };

      results.push(record);
      saved++;
      topicSaved++;
    }
  }

  return { results, errors, pagesInspected, saved, rejected, duplicates };
}

function cheerioLoad(html) {
  const cheerio = require("cheerio");
  return cheerio.load(html);
}

module.exports = { run, BASE, TOPICS, splitQuestionAnswer };
