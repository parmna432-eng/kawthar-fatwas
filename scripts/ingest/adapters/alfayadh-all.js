"use strict";

const { sleep, fetchWithRetry, cleanText } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");

const BASE = "https://ar.alfayadh.org";
const INDEX_URL = `${BASE}/ar/qa/`;

function cheerioLoad(html) {
  return require("cheerio").load(html);
}

async function discoverCategories() {
  const fetch = await fetchWithRetry(INDEX_URL);
  if (!fetch.ok || !fetch.html) throw new Error("تعذّر جلب فهرس استفتاءات مكتب الشيخ الفياض");
  const $ = cheerioLoad(fetch.html);
  const seen = new Map();
  $("a[href*='/questions_category/']").each((_, el) => {
    const url = $(el).attr("href") || "";
    if (!url.startsWith(BASE + "/questions_category/")) return;
    const name = cleanText($, $(el)).trim();
    if (name && name.length >= 2 && !seen.has(url)) seen.set(url, { name, url });
  });
  return [...seen.values()];
}

function splitTitle(text) {
  const t = text.replace(/\s+/g, " ").trim();
  // نمط العنوان: "سؤال: ... الجواب : ..." أو "... السؤال ... الجواب : ..."
  const m = /^(.*?)\s*الجواب\s*:\s*([\s\S]+)$/.exec(t);
  if (!m) return null;
  let question = m[1].replace(/^(?:السؤال\s*:\s*|سؤال\s*:\s*)+/, "").trim();
  const answer = m[2].replace(/<o:p>[\s\S]*$/, "").trim();
  if (question.length < 3 || answer.length < 3) return null;
  return { question, answer };
}

async function run({ maxCategories = Infinity, onProgress = null } = {}) {
  const cats = await discoverCategories();
  const selected = Number.isFinite(maxCategories) ? cats.slice(0, maxCategories) : cats;
  const results = [];
  const errors = [];

  for (let i = 0; i < selected.length; i++) {
    const c = selected[i];
    try {
      const fetch = await fetchWithRetry(c.url);
      if (!fetch.ok || !fetch.html) {
        errors.push({ url: c.url, error: "فشل الجلب" });
        continue;
      }
      const $ = cheerioLoad(fetch.html);
      const blocks = $(".vradqqcat");
      blocks.each((_, el) => {
        const block = $(el);
        const raw = cleanText($, block).trim();
        const parsed = splitTitle(raw);
        if (!parsed) return;
        const link = block.find("a[href*='/question/']").first().attr("href") || c.url;
        const normalized = normalizeArabic(`${parsed.question} ${parsed.answer} ${c.name}`);
        const hash = contentHash({
          marja_id: "alfayadh",
          entry_type: "fatwa",
          question: parsed.question,
          answer: parsed.answer,
          source_url: link,
        });
        results.push({
          id: `alfayadh-${hash.slice(0, 14)}`,
          marja_id: "alfayadh",
          marja_name: "الشيخ محمد إسحاق الفياض (قدس سره)",
          marja_status: "deceased",
          entry_type: "fatwa",
          normalized_text: normalized,
          topic: c.name,
          subtopic: null,
          question: parsed.question,
          answer: parsed.answer,
          source_type: "استفتاء",
          source_title: `قسم الاستفتاءات الرسمية — مكتب الشيخ الفياض (قدس سره) — ${c.name}`,
          issue_number: null,
          source_url: link,
          content_hash: hash,
          fetched_at: new Date().toISOString(),
          verified: true,
          demo: false,
        });
      });
    } catch (e) {
      errors.push({ url: c.url, error: e instanceof Error ? e.message : String(e) });
    }
    await sleep(1500);
    if (onProgress) onProgress(i + 1, selected.length, results.length, c.name);
  }

  return { results, errors, categoriesFound: cats.length, saved: results.length };
}

module.exports = { run, discoverCategories, BASE, INDEX_URL };
