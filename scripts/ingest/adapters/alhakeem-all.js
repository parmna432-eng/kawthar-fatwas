"use strict";

const { sleep, fetchWithRetry, cleanText } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");

const BASE = "https://www.alhakeem.com";
const INDEX_URL = `${BASE}/ar/questions`;

function cheerioLoad(html) {
  return require("cheerio").load(html);
}

async function discoverTopics() {
  const fetch = await fetchWithRetry(INDEX_URL);
  if (!fetch.ok || !fetch.html) throw new Error("تعذّر جلب فهرس استفتاءات مكتب السيد الحكيم");
  const $ = cheerioLoad(fetch.html);
  const seen = new Map();
  $("a[href*='/ar/questions/']").each((_, el) => {
    const href = $(el).attr("href") || "";
    const m = /\/ar\/questions\/(\d+)$/.exec(href.split("?")[0]);
    if (!m) return;
    const name = cleanText($, $(el)).trim();
    if (name && !seen.has(m[1])) seen.set(m[1], { code: m[1], name, url: `${BASE}/ar/questions/${m[1]}` });
  });
  return [...seen.values()];
}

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

  for (let i = 0; i < selected.length; i++) {
    const t = selected[i];
    try {
      const fetch = await fetchWithRetry(t.url);
      if (!fetch.ok || !fetch.html) {
        errors.push({ url: t.url, error: "فشل الجلب" });
        continue;
      }
      const $ = cheerioLoad(fetch.html);
      const boxes = $(".box-rounded").filter((_, el) => $(el).find(".question_content").length > 0);
      boxes.each((_, el) => {
        const box = $(el);
        const header = cleanText($, box.find(".box_header")).trim() || t.name;
        const question = cleanText($, box.find(".question_content"))
          .replace(/^السؤال\s*:\s*/, "")
          .trim();
        const answer = cleanText($, box.find(".question_answer"))
          .replace(/^الجواب\s*:\s*/, "")
          .trim();
        if (question.length < 3 || answer.length < 2) return;
        const topic = t.name;
        const subtopic = header !== t.name ? header : null;
        const normalized = normalizeArabic(`${question} ${answer} ${topic} ${subtopic ?? ""}`);
        const hash = contentHash({
          marja_id: "alhakeem",
          entry_type: "fatwa",
          question,
          answer,
          source_url: t.url,
        });
        results.push({
          id: `alhakeem-${hash.slice(0, 14)}`,
          marja_id: "alhakeem",
          marja_name: "السيد محمد سعيد الطباطبائي الحكيم (قدس سره)",
          marja_status: "deceased",
          entry_type: "fatwa",
          normalized_text: normalized,
          topic,
          subtopic,
          question,
          answer,
          source_type: "استفتاء",
          source_title: `قسم الاستفتاءات الرسمية — مكتب السيد الحكيم (قدس سره) — ${topic}`,
          issue_number: null,
          source_url: t.url,
          content_hash: hash,
          fetched_at: new Date().toISOString(),
          verified: true,
          demo: false,
        });
      });
    } catch (e) {
      errors.push({ url: t.url, error: e instanceof Error ? `${e.message}\n${e.stack}` : String(e) });
    }
    await sleep(1500);
    if (onProgress) onProgress(i + 1, selected.length, results.length, t.name);
  }

  return { results, errors, topicsFound: topics.length, saved: results.length };
}

module.exports = { run, discoverTopics, BASE, INDEX_URL };
