"use strict";

const { sleep, fetchWithRetry, cleanText } = require("./base");
const { contentHash } = require("../../../src/lib/content-hash");
const { normalizeArabic } = require("../../../src/lib/normalize");

const BASE = "https://www.alnajafy.com/list/";
const ROOT_URL = `${BASE}mainnews-1-677-0.html`;

function cheerioLoad(html) {
  return require("cheerio").load(html);
}

/** تقسيم النص إلى أزواج (سؤال، جواب) من نمط: السؤال: ... الجواب: ... */
function splitQa(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  const re = /السؤال\s*:\s*([\s\S]*?)\s*الجواب\s*:\s*([\s\S]*?)(?=\s*السؤال\s*:|$)/g;
  const out = [];
  let m;
  while ((m = re.exec(clean)) !== null) {
    const question = m[1].trim();
    const answer = m[2]
      .replace(/السؤال\s*:[\s\S]*$/, "")
      .trim();
    if (question.length > 3 && answer.length > 2) out.push({ question, answer });
  }
  return out;
}

/** استخراج روابط الأقسام من صفحة باب أو قسم فرعي */
function extractChildren(html) {
  const $ = cheerioLoad(html);
  const seen = new Map();
  $("a[href*='mainnews-1-677-']").each((_, el) => {
    const href = $(el).attr("href") || "";
    const m = /mainnews-1-677-(\d+)\.html/.exec(href);
    if (!m) return;
    const name = cleanText($, $(el)).trim();
    if (name && name.length >= 2 && !seen.has(m[1])) {
      seen.set(m[1], { code: m[1], name, url: BASE + href });
    }
  });
  return [...seen.values()];
}

/** جلب فتاوى قسم فرعي واحد من صفحته مباشرة (النص مضمّن في li.istefsub مع رقم الفتوى في title) */
async function fetchSection(section) {
  const fetch = await fetchWithRetry(section.url);
  if (!fetch.ok || !fetch.html) return [];
  const $ = cheerioLoad(fetch.html);
  const out = [];
  $("li#gallery_image_li").each((_, el) => {
    const text = cleanText($, $(el)).trim();
    if (!text.startsWith("السؤال")) return;
    const qa = splitQa(text);
    const issue = $(el).attr("title") || null;
    for (const p of qa) out.push({ ...p, issue_number: issue });
  });
  return out;
}

async function run({ maxSections = Infinity, onProgress = null } = {}) {
  // 1) الأبواب الستة الرئيسية
  const root = await fetchWithRetry(ROOT_URL);
  if (!root.ok || !root.html) throw new Error("تعذّر جلب فهرس استفتاءات مكتب الشيخ النجفي");
  const mainSections = extractChildren(root.html).filter((x) => x.code !== "0");
  await sleep(1500);

  // 2) الأقسام الفرعية تحت كل باب
  const leaves = [];
  for (const main of mainSections) {
    const r = await fetchWithRetry(main.url);
    await sleep(1500);
    if (!r.ok || !r.html) continue;
    const children = extractChildren(r.html).filter((x) => x.code !== main.code);
    if (children.length === 0) {
      leaves.push({ ...main, parent: "الاستفتاءات" });
    } else {
      for (const c of children) leaves.push({ ...c, parent: main.name });
    }
    if (onProgress) onProgress(0, leaves.length, 0, main.name);
  }

  // 3) جلب الفتاوى من كل قسم فرعي
  const results = [];
  const errors = [];
  const selected = Number.isFinite(maxSections) ? leaves.slice(0, maxSections) : leaves;
  for (let i = 0; i < selected.length; i++) {
    const sec = selected[i];
    try {
      const pairs = await fetchSection(sec);
      for (const p of pairs) {
        const topic = sec.parent || "الاستفتاءات";
        const subtopic = sec.name;
        const normalized = normalizeArabic(`${p.question} ${p.answer} ${topic} ${subtopic}`);
        const hash = contentHash({
          marja_id: "alnajafy",
          entry_type: "fatwa",
          question: p.question,
          answer: p.answer,
          source_url: sec.url,
        });
        const directUrl = p.issue_number
          ? `https://www.alnajafy.com/list/ismail.php?id=${p.issue_number}&orx=1`
          : sec.url;
        results.push({
          id: `alnajafy-${p.issue_number || `${sec.code}-${hash.slice(0, 10)}`}`,
          marja_id: "alnajafy",
          marja_name: "الشيخ بشير حسين النجفي",
          marja_status: "living",
          entry_type: "fatwa",
          normalized_text: normalized,
          topic,
          subtopic,
          question: p.question,
          answer: p.answer,
          source_type: "استفتاء",
          source_title: `قسم الاستفتاءات الرسمية — مكتب الشيخ بشير حسين النجفي — ${topic} / ${subtopic}`,
          issue_number: p.issue_number,
          source_url: directUrl,
          content_hash: hash,
          fetched_at: new Date().toISOString(),
          verified: true,
          demo: false,
        });
      }
    } catch (e) {
      errors.push({ section: sec.code, error: String(e) });
    }
    await sleep(1500);
    if (onProgress) onProgress(i + 1, selected.length, results.length, sec.name);
  }

  return { results, errors, sectionsFound: selected.length, saved: results.length };
}

module.exports = { run, BASE, ROOT_URL, splitQa };
