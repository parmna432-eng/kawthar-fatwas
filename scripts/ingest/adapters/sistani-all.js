"use strict";

const { sleep, fetchWithRetry, cleanText } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");
const { splitQuestionAnswer } = require("./sistani");

const BASE = "https://www.sistani.org";
const INDEX_URL = `${BASE}/arabic/qa/`;

function cheerioLoad(html) {
  return require("cheerio").load(html);
}

/** اكتشاف كل أبواب الاستفتاءات من صفحة الفهرس الرسمية */
async function discoverTopics() {
  const fetch = await fetchWithRetry(INDEX_URL);
  if (!fetch.ok || !fetch.html) {
    throw new Error("تعذّر جلب فهرس استفتاءات مكتب السيد السيستاني");
  }
  const $ = cheerioLoad(fetch.html);
  const seen = new Map();
  $("a[href*='/arabic/qa/']").each((_, el) => {
    const href = $(el).attr("href") || "";
    const m = /\/arabic\/qa\/(\d+)\/?$/.exec(href.split("?")[0]);
    if (!m) return;
    const name = cleanText($, $(el)).trim();
    if (name && name.length >= 2 && !seen.has(m[1])) {
      seen.set(m[1], { code: m[1], name });
    }
  });
  return [...seen.values()];
}

function parseBlock($, block, topic) {
  const text = cleanText($, block);
  if (!text) return null;
  const { question, answer } = splitQuestionAnswer(text);
  if (!question || !answer || answer.length < 2) return null;
  const issueNumber = block.attr("id") || block.find("[id]").first().attr("id") || null;
  const linkMatch = /(?:www\.)?sistani\.org\/(\d+)/i.exec(text);
  const directUrl = linkMatch ? `${BASE}/${linkMatch[1]}` : topic.url;
  return { question, answer, issue_number: issueNumber, source_url: directUrl };
}

/**
 * جلب كل أبواب الاستفتاءات الرسمية وفتاواها الكاملة.
 * @param {object} opts
 * @param {number} opts.maxTopics - الحد الأقصى لعدد الأبواب (افتراضي: الكل)
 * @param {string} opts.resumeFrom - استئناف من كود باب محدد
 * @param {(done:number,total:number,saved:number,topic:string)=>void} opts.onProgress
 */
async function run({ maxTopics = Infinity, resumeFrom = null, onProgress = null } = {}) {
  const topics = await discoverTopics();
  let start = 0;
  if (resumeFrom) {
    const idx = topics.findIndex((t) => t.code === resumeFrom);
    if (idx >= 0) start = idx;
  }
  const selected = topics.slice(start, Number.isFinite(maxTopics) ? start + maxTopics : undefined);

  const results = [];
  const errors = [];
  let pagesInspected = 0;
  let rejected = 0;

  for (let i = 0; i < selected.length; i++) {
    const t = selected[i];
    const url = `${BASE}/arabic/qa/${t.code}/`;
    const fetch = await fetchWithRetry(url);
    pagesInspected++;
    if (!fetch.ok || !fetch.html) {
      errors.push({ url, error: fetch.error || "فشل الجلب" });
      continue;
    }
    await sleep(1500); // احترام الخادم: 1.5 ثانية بين الطلبات

    const $ = cheerioLoad(fetch.html);
    const blocks = $(".one-qa");
    let topicSaved = 0;
    for (let j = 0; j < blocks.length; j++) {
      const p = parseBlock($, $(blocks[j]), { ...t, url });
      if (!p) {
        rejected++;
        continue;
      }
      const normalized = normalizeArabic(`${p.question} ${p.answer} ${t.name}`);
      const hash = contentHash({
        marja_id: "sistani",
        entry_type: "fatwa",
        question: p.question,
        answer: p.answer,
        source_url: p.source_url,
        issue_number: p.issue_number,
      });
      results.push({
        id: `sistani-${p.issue_number || hash.slice(0, 12)}`,
        marja_id: "sistani",
        marja_name: "السيد علي الحسيني السيستاني",
        marja_status: "living",
        entry_type: "fatwa",
        normalized_text: normalized,
        topic: t.name,
        subtopic: null,
        question: p.question,
        answer: p.answer,
        source_type: "استفتاء",
        source_title: `قسم الاستفتاءات الرسمية — مكتب السيد السيستاني — ${t.name}`,
        issue_number: p.issue_number,
        source_url: p.source_url,
        content_hash: hash,
        fetched_at: new Date().toISOString(),
        verified: true,
        demo: false,
      });
      topicSaved++;
    }
    if (onProgress) onProgress(i + 1, selected.length, results.length, t.name);
  }

  return { results, errors, pagesInspected, saved: results.length, rejected, topicsFound: topics.length };
}

module.exports = { run, discoverTopics, BASE, INDEX_URL };
