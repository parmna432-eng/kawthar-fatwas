"use strict";

const { http, sleep, fetchWithRetry, cleanText, extractLinks } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");

const BASE = "https://ablibrary.net";
// كتاب "الفتاوى الواضحة وفقًا لمذهب أهل البيت (ع) — تراث الشهيد الصدر ج 16"
// معرف الكتاب في ablibrary: 15557 (الجزء 16). الفصول تُجلب عبر /book_content/b/15557/<page>/
const BOOK_ID = "15557";
const BOOK_URL = `${BASE}/book_content/b/${BOOK_ID}/`;
const MAX_PAGES = 120; // cap 안전 — سيتوقف عندما لا يوجد مزيد من الصفحات

function parsePage($, pageNum) {
  const title = cleanText($, "h1") || `الفتاوى الواضحة — تراث الشهيد الصدر (جزء 16) — صفحة ${pageNum}`;
  const content = cleanText($, "article") || cleanText($, "main") || cleanText($, "body");

  if (!content || content.length < 50) return null;

  // إزالة قوائم التكرار والتذييلات من المحتوى
  const paragraphs = content.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 0);

  // الفقرة الأولى consider title/intro، والباقي كنص الفصل
  const question = paragraphs[0] || title;
  const answer = paragraphs.slice(1).join("\n") || content;

  return {
    question,
    answer,
    topic: "الفتاوى الواضحة — تراث الشهيد الصدر (جزء 16)",
    subtopic: `صفحة ${pageNum}`,
    source_type: "فصل كتاب",
    source_title: `موسوعة مؤلفات الشهيد الصدر (قدس سره) — ablibrary.net — الجزء 16 — صفحة ${pageNum}`,
  };
}

async function run({ limitPages = MAX_PAGES, resumeFromPage = 1 } = {}) {
  const results = [];
  const errors = [];
  let pagesInspected = 0;
  let saved = 0;
  let rejected = 0;
  let duplicates = 0;

  for (let page = resumeFromPage; page <= limitPages; page++) {
    const pageUrl = `${BASE}/book_content/b/${BOOK_ID}/${page}/`;
    const fetch = await fetchWithRetry(pageUrl);
    pagesInspected++;

    if (!fetch.ok || !fetch.html) {
      errors.push({ url: pageUrl, error: fetch.error || "فشل في جلب صفحة الكتاب" });
      rejected++;
      // إذا متت صفحات متتالية فاشلة، نتوقف (وصلنا لنهاية الكتاب)
      if (errors.length > 3 && errors.every((e) => e.url.includes(`/book_content/b/${BOOK_ID}/`))) {
        console.log(`   توقف تلقائي في الصفحة ${page} (وصلنا لنهاية الكتاب أو تعطل متكرر)`);
        break;
      }
      continue;
    }

    await sleep(1500);

    const cheerio = require("cheerio");
    const $ = cheerio.load(fetch.html);
    const parsed = parsePage($, page);

    if (!parsed) {
      rejected++;
      continue;
    }

    const normalized = normalizeArabic(`${parsed.question} ${parsed.answer} ${parsed.topic}`);
    const hash = contentHash({
      marja_id: "mbsadr",
      entry_type: "book_section",
      question: parsed.question,
      answer: parsed.answer,
      source_url: pageUrl,
      issue_number: String(page),
    });

    const record = {
      id: `ablibrary-${BOOK_ID}-p${page}`,
      marja_id: "mbsadr",
      marja_name: "السيد الشهيد محمد باقر الصدر",
      marja_status: "deceased",
      entry_type: "book_section",
      normalized_text: normalized,
      topic: parsed.topic,
      subtopic: parsed.subtopic,
      question: parsed.question,
      answer: parsed.answer,
      source_type: parsed.source_type,
      source_title: parsed.source_title,
      issue_number: String(page),
      source_url: pageUrl,
      content_hash: hash,
      fetched_at: new Date().toISOString(),
      verified: true,
      demo: false,
    };

    results.push(record);
    saved++;
  }

  return { results, errors, pagesInspected, saved, rejected, duplicates };
}

module.exports = { run, BASE, BOOK_URL, BOOK_ID };
