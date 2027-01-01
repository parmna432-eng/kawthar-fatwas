const axios = require("axios");
const cheerio = require("cheerio");

const UA = "KawtharResearchBot/1.0 (+https://localhost; research only)";
const http = axios.create({ headers: { "User-Agent": UA }, timeout: 20000 });

const SOURCES = [
  { id: "sistani_topic", url: "https://www.sistani.org/arabic/qa/0252/" },
  { id: "sistani_qa", url: "https://www.sistani.org/arabic/qa/2178/" },
  { id: "alkhoei_q", url: "https://www.alkhoei.org/ar/questions/الصلاة" },
  { id: "alkhoei_q_index", url: "https://www.alkhoei.org/ar/questions" },
  { id: "mbsadr_research", url: "https://mbsadr.ir/ar/category/research/article/" },
  { id: "alnajafy_list", url: "https://www.alnajafy.com/list/?la=2" },
];

async function fetchText(u) {
  const r = await http.get(u);
  return { status: r.status, html: r.data, final: r.request.res.responseUrl || u };
}

function extractLinks($, base) {
  const links = [];
  $("a[href]").each((_, el) => {
    const h = $(el).attr("href");
    const t = $(el).text().trim().slice(0, 70);
    if (!h) return;
    try {
      const full = new URL(h, base).href;
      if (full.startsWith("http")) links.push({ text: t, url: full });
    } catch { /* ignore */ }
  });
  return links;
}

(async () => {
  for (const s of SOURCES) {
    try {
      const { status, html, final } = await fetchText(s.url);
      const $ = cheerio.load(html);
      const text = $.text().replace(/\s+/g, " ").trim();
      const links = extractLinks($, final);
      console.log(`\n===== ${s.id} =====`);
      console.log(`URL: ${s.url} -> ${final} (${status}) len=${html.length}`);
      console.log(`TEXT_HEAD: ${text.slice(0, 400)}`);
      console.log(`LINKS (${links.length}):`);
      for (const l of links.slice(0, 12)) {
        console.log(`  ${l.text} -> ${l.url}`);
      }
      const oneQa = $(".one-qa").length;
      console.log(`one-qa blocks: ${oneQa}`);
    } catch (e) {
      console.log(`\n===== ${s.id} =====`);
      console.log(`ERROR: ${e.message}`);
    }
  }
})();
