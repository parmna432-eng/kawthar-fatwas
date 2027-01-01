"use strict";

const axios = require("axios");
const cheerio = require("cheerio");

const UA = "KawtharResearchBot/1.0 (+https://localhost; research only)";

const http = axios.create({
  headers: { "User-Agent": UA },
  timeout: 25000,
});

/** انتظار بسيط (معدل آمن بين الطلبات 1-2 ثانية) */
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** جلب صفحة مع إعادة محاولة (exponential backoff) */
async function fetchWithRetry(url, { maxRetries = 3, baseDelay = 1500 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const r = await http.get(url);
      return { ok: true, status: r.status, html: r.data, finalUrl: r.request.res.responseUrl || url };
    } catch (e) {
      lastErr = e;
      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt);
        await sleep(delay);
      }
    }
  }
  return { ok: false, status: null, html: null, finalUrl: url, error: lastErr && lastErr.message ? lastErr.message : String(lastErr) };
}

/** استخراج نص نظيف من عنصر cheerio */
function cleanText($, selector) {
  const el = $(selector);
  if (!el || el.length === 0) return "";
  // إزالة الأسطر وال스크ايب والأنماط
  el.find("script, style, noscript, iframe, svg").remove();
  return el
    .text()
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** استخراج جميع الروابط الداخلية من الصفحة */
function extractLinks($, baseUrl) {
  const links = [];
  $("a[href]").each((_, el) => {
    const h = $(el).attr("href");
    const t = $(el).text().trim().slice(0, 120);
    if (!h) return;
    try {
      const full = new URL(h, baseUrl).href;
      if (full.startsWith("http://") || full.startsWith("https://")) {
        links.push({ text: t, url: full });
      }
    } catch { /* ignore */ }
  });
  return links;
}

module.exports = { http, sleep, fetchWithRetry, cleanText, extractLinks, UA };
