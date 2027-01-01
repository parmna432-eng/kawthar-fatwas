"use strict";

const { http, sleep, fetchWithRetry, cleanText, extractLinks } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");

const BASE = "https://mbsadr.ir";
const CATEGORY_URL = `${BASE}/ar/category/research/article/`;

/** استخراج روابط المقالات من صفحة تصنيف المقالات */
function extractArticleLinks($, baseUrl) {
  const links = extractLinks($, baseUrl);
  return links.filter((l) => l.url.includes("/ar/") && l.url.match(/\/20\d{2}\/\d{2}\/\d{2}\//));
}

async function run({ limitArticles = 30, resumeFrom = null } = {}) {
  const results = [];
  const errors = [];
  let pagesInspected = 0;
  let saved = 0;
  let rejected = 0;
  let duplicates = 0;

  const fetch = await fetchWithRetry(CATEGORY_URL);
  pagesInspected++;
  if (!fetch.ok || !fetch.html) {
    errors.push({ url: CATEGORY_URL, error: fetch.error || "فشل في جلب صفحة الأبحاث" });
    return { results, errors, pagesInspected, saved, rejected, duplicates };
  }

  await sleep(1500);

  const cheerio = require("cheerio");
  const $ = cheerio.load(fetch.html);
  const articleLinks = extractArticleLinks($, CATEGORY_URL);

  //dedup
  const seenUrls = new Set();
  const uniqueLinks = articleLinks.filter((l) => {
    if (seenUrls.has(l.url)) return false;
    seenUrls.add(l.url);
    return true;
  });

  let processed = 0;
  for (const link of uniqueLinks) {
    if (processed >= limitArticles) break;
    processed++;

    const articleFetch = await fetchWithRetry(link.url);
    pagesInspected++;
    if (!articleFetch.ok || !articleFetch.html) {
      errors.push({ url: link.url, error: articleFetch.error || "فشل في جلب المقال" });
      rejected++;
      continue;
    }

    await sleep(1500);

    const $$ = cheerio.load(articleFetch.html);
    const title = cleanText($$, "h1") || link.text || "بحث علمي";
    const content = cleanText($$, "article") || cleanText($$, "main") || cleanText($$, "body");

    if (!content || content.length < 50) {
      rejected++;
      continue;
    }

    // أخذ الفقرة الأولى كمقدمة/سؤال تقريبًا، والباقي كإجابة/ملخص
    const paragraphs = content.split(/\n+/).filter((p) => p.trim().length > 0);
    const question = paragraphs[0] || title;
    const answer = paragraphs.slice(1).join("\n") || content;

    const normalized = normalizeArabic(`${title} ${answer}`);
    const hash = contentHash({
      marja_id: "mbsadr",
      entry_type: "research",
      question: title,
      answer: answer,
      source_url: link.url,
      issue_number: null,
    });

    results.push({
      id: `mbsadr-${hash.slice(0, 16)}`,
      marja_id: "mbsadr",
      marja_name: "السيد الشهيد محمد باقر الصدر",
      marja_status: "deceased",
      entry_type: "research",
      normalized_text: normalized,
      topic: "أبحاث علمية",
      subtopic: title.slice(0, 40),
      question: question,
      answer: answer,
      source_type: "بحث علمي",
      source_title: `أرشيف أبحاث ومقالات الشهيد الصدر (قدس سره) — ${title}`,
      issue_number: null,
      source_url: link.url,
      content_hash: hash,
      fetched_at: new Date().toISOString(),
      verified: true,
      demo: false,
    });
    saved++;
  }

  return { results, errors, pagesInspected, saved, rejected, duplicates };
}

module.exports = { run, BASE, CATEGORY_URL };
