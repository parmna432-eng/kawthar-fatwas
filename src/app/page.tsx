"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Scale, Sparkles, ArrowUpLeft, BookOpen } from "lucide-react";
import { MARAJI, MARJA_BY_ID } from "@/data/maraji";
import { CHAPTERS, SECTIONS, type SectionId } from "@/data/sections";
import { MarjaSelector } from "@/components/MarjaSelector";
import { FatwaCard } from "@/components/FatwaCard";
import { MindMap } from "@/components/MindMap";
import { DesktopSidebar, MobileTabBar } from "@/components/Navigation";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ContentStudio } from "@/components/ContentStudio";
import { BRAND_NAME, BRAND_SUBTITLE, confidenceOf, formatCheckDate } from "@/lib/content";
import { normalizeArabic } from "@/lib/normalize";
import { aiRankFatwas, getSavedKey, saveKey } from "@/lib/ai-search";
import type { Fatwa, MarjaId, MarjaStatus, MindNodeData } from "@/types/fatwa";

/** مسار ملف البيانات الثابتة مع مراعاة basePath على GitHub Pages */
const DATA_URL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/fatwas.json`;

function useSaved() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("kawthar-saved");
      if (raw) setIds(JSON.parse(raw));
    } catch {
      // تجاهل
    }
  }, []);
  const toggle = (f: Fatwa) =>
    setIds((prev) => {
      const next = prev.includes(f.id)
        ? prev.filter((x) => x !== f.id)
        : [...prev, f.id];
      try {
        localStorage.setItem("kawthar-saved", JSON.stringify(next));
      } catch {
        // تجاهل
      }
      return next;
    });
  return { ids, toggle };
}

let cachedFatwas: Fatwa[] | null = null;

async function loadStaticFatwas(): Promise<Fatwa[]> {
  if (cachedFatwas) return cachedFatwas;
  const res = await fetch(DATA_URL, { cache: "force-cache" });
  if (!res.ok) throw new Error(`fatwas.json ${res.status}`);
  cachedFatwas = (await res.json()) as Fatwa[];
  return cachedFatwas;
}

export default function HomePage() {
  const [section, setSection] = useState<SectionId>("ask");
  const [tab, setTab] = useState<MarjaStatus>("living");
  const [selected, setSelected] = useState<MarjaId | null>("sistani");
  const [query, setQuery] = useState("");
  const [chapter, setChapter] = useState<string>("الكل");
  const [focused, setFocused] = useState<Fatwa | null>(null);
  const [activeKind, setActiveKind] = useState<MindNodeData["kind"] | undefined>();
  const [mobilePane, setMobilePane] = useState<"cards" | "mindmap">("cards");
  const [collapsed, setCollapsed] = useState(false);
  const [studioFatwa, setStudioFatwa] = useState<Fatwa | null>(null);
  const [compareIds, setCompareIds] = useState<MarjaId[]>(["sistani", "alhakeem"]);
  const [publishState, setPublishState] = useState<Record<string, "ready" | "published">>({});
  const [hashSnapshot, setHashSnapshot] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Fatwa[]>([]);
  const [loading, setLoading] = useState(false);
  const [aiKey, setAiKey] = useState("");
  const [aiActive, setAiActive] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [visibleCount, setVisibleCount] = useState(40);
  const saved = useSaved();

  useEffect(() => {
    const k = getSavedKey();
    setAiKey(k);
    setAiActive(Boolean(k));
  }, []);

  const bindKey = (value: string) => {
    saveKey(value);
    setAiKey(value);
    setAiActive(Boolean(value));
  };

  /** تحميل الفتاوى + بحث عربي مطبّع، ثم ترتيب ذكي عبر Gemini عند تفعيل المفتاح */
  const loadFatwas = useCallback(async () => {
    setLoading(true);
    try {
      const all = await loadStaticFatwas();
      const q = normalizeArabic(query.trim());
      // في «اسأل» و«المحتوى»: الفتاوى والاستفتاءات الرسمية فقط (لا أبحاث ولا فصول كتب طويلة)
      const askOnlyFatwas = section === "ask" || section === "content" || section === "compare";
      let filtered = all.filter((f) => {
        if (!f.verified || f.demo) return false;
        if (askOnlyFatwas && f.entry_type !== "fatwa") return false;
        if (section === "saved" && !saved.ids.includes(f.id)) return false;
        if (section === "library" && chapter === "__research__" && f.entry_type === "research")
          return true;
        if (section === "library" && chapter !== "الكل" && chapter !== "__research__" && f.topic !== chapter)
          return false;
        if (section === "compare" && !compareIds.includes(f.marja_id)) return false;
        if (section === "ask" || section === "content") {
          if (f.marja_id !== selected) return false;
        }
        if (!q) return true;
        const head = normalizeArabic(`${f.question} ${f.topic} ${f.subtopic ?? ""}`);
        const body = normalizeArabic(`${f.normalized_text ?? ""} ${f.answer}`);
        return head.includes(q) || body.includes(q);
      });

      // ترتيب حسب دقة المطابقة: العنوان أولاً ثم النص
      if (q) {
        const score = (f: Fatwa) => {
          const head = normalizeArabic(`${f.question} ${f.topic} ${f.subtopic ?? ""}`);
          if (head.startsWith(q)) return 0;
          if (head.includes(q)) return 1;
          return 2;
        };
        filtered = [...filtered].sort((a, b) => score(a) - score(b));
      }

      // البحث بالذكاء الاصطناعي: يعمل تلقائياً عند ربط المفتاح، ويقتصر على النصوص الرسمية
      setAiNote("");
      if (aiActive && aiKey && q && (section === "ask" || section === "content")) {
        // إن لم يجد البحث المطبّع شيئاً، نعرض كل فتاوى المرجع للنموذج ليقرر المطابقة
        const candidates = filtered.length > 0 ? filtered : all.filter(
          (f) => f.verified && !f.demo && f.marja_id === selected
        );
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        setAiBusy(true);
        try {
          const res = await aiRankFatwas(aiKey, query.trim(), candidates);
          if (!controller.signal.aborted) {
            const byId = new Map(candidates.map((f) => [f.id, f]));
            const ranked = res.rankedIds
              .map((id) => byId.get(id))
              .filter((f): f is Fatwa => Boolean(f));
            if (ranked.length > 0) {
              // النصوص المُرتّبة أولاً، ثم بقية نتائج البحث المطبّع خلفها (لا تُحذف أي نتيجة موثّقة)
              const rest = filtered.filter((f) => !res.rankedIds.includes(f.id));
              filtered = [...ranked, ...rest];
              setAiNote(res.note || "تم ترتيب النتائج الأقرب للنص الرسمي");
            } else if (!res.hasMatch && filtered.length === 0) {
              setAiNote("لا توجد فتوى مطابقة في النصوص الرسمية الموثّقة");
            }
          }
        } catch {
          // عند أي خلل أو انتهاء مهلة، نُبقي نتائج البحث المطبّع دون تعطيل الموقع
        } finally {
          clearTimeout(timer);
          setAiBusy(false);
        }
      }

      if (section === "ask" || section === "content") {
        const weight = (e: Fatwa["entry_type"]) =>
          e === "fatwa" ? 0 : e === "research" ? 1 : 2;
        filtered = [...filtered].sort(
          (a, b) => weight(a.entry_type) - weight(b.entry_type)
        );
      }
      setResults(filtered);
      setVisibleCount(40);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [query, selected, chapter, section, saved.ids, compareIds, aiActive, aiKey]);

  useEffect(() => {
    loadFatwas();
  }, [loadFatwas]);

  // مزامنة saved مع localStorage (للحفظ فقط، لا يؤثر على مصدر البيانات الرسمي)
  useEffect(() => {
    try {
      const p = localStorage.getItem("kawthar-publish");
      if (p) setPublishState(JSON.parse(p));
      const h = localStorage.getItem("kawthar-hashes");
      if (h) {
        setHashSnapshot(JSON.parse(h));
      } else {
        const initial: Record<string, string> = {};
        results.forEach((f) => {
          initial[f.id] = f.content_hash;
        });
        setHashSnapshot(initial);
        localStorage.setItem("kawthar-hashes", JSON.stringify(initial));
      }
    } catch {
      // تجاهل
    }
  }, [results]);

  function setPublish(id: string, value: "ready" | "published") {
    setPublishState((prev) => {
      const next = { ...prev, [id]: value };
      try {
        localStorage.setItem("kawthar-publish", JSON.stringify(next));
      } catch {
        // تجاهل
      }
      return next;
    });
  }

  const hashChanged = (f: Fatwa) =>
    Boolean(hashSnapshot[f.id] && hashSnapshot[f.id] !== f.content_hash);

  const activeFatwa =
    focused && results.some((f) => f.id === focused.id)
      ? focused
      : results[0] ?? null;

  const activeMarja = selected ? MARJA_BY_ID[selected] : null;
  const shown = results.slice(0, visibleCount);

  function selectMarjaTab(next: MarjaStatus) {
    setTab(next);
    const first = MARAJI.find((m) => m.status === next);
    if (first) setSelected(first.id);
    setFocused(null);
    setActiveKind(undefined);
  }

  function toggleCompareMarja(id: MarjaId) {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  }

  return (
    <main className="relative min-h-screen">
      <div
        className="ambient-orb"
        style={{ top: -120, right: -100, width: 420, height: 420, background: "var(--bg-orb-a)" }}
      />
      <div
        className="ambient-orb"
        style={{ bottom: -140, left: -80, width: 380, height: 380, background: "var(--bg-orb-b)" }}
      />

      {/* التابلت: شريط أيقونات مدمج على اليمين */}
      <div className="hidden md:block lg:hidden">
        <DesktopSidebar
          active={section}
          onSelect={(id) => {
            setSection(id);
            if (id === "content" && activeFatwa) setStudioFatwa(activeFatwa);
            else if (id !== "content") setStudioFatwa(null);
          }}
          collapsed
          onToggleCollapse={() => {}}
          mode="rail"
        />
      </div>

      {/* الكمبيوتر: شريط جانبي زجاجي قابل للطيّ */}
      <div className="hidden lg:block">
        <DesktopSidebar
          active={section}
          onSelect={(id) => {
            setSection(id);
            if (id === "content" && activeFatwa) setStudioFatwa(activeFatwa);
            else if (id !== "content") setStudioFatwa(null);
          }}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((v) => !v)}
          mode="full"
        />
      </div>

      <div
        className={`relative z-10 mx-auto max-w-6xl px-4 pb-28 pt-3 sm:px-6 md:pb-10 md:pt-6 md:mr-[84px] lg:mr-[248px] ${
          collapsed ? "lg:mr-[84px]" : "lg:mr-[248px]"
        }`}
        style={{ transition: "padding 220ms ease" }}
      >
        {/* الشريط العلوي المضغوط — الهاتف: الاسم + زر المظهر + زر البحث المدمج في صف واحد */}
        <header className="mb-2 flex items-center gap-2 md:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold" style={{ color: "var(--text)" }}>
              مركز الكوثر الثقافي
            </p>
            <p className="truncate text-[9px]" style={{ color: "var(--text-muted)" }}>
              منصة فتاوى مراجع النجف الأشرف الموثّقة
            </p>
          </div>
          <button
            type="button"
            aria-label="التركيز على البحث"
            onClick={() => document.getElementById("mobile-search")?.focus()}
            className="glass-chip grid h-9 w-9 shrink-0 place-items-center rounded-full"
            style={{ color: "var(--accent)" }}
          >
            <Search size={16} />
          </button>
          <ThemeToggle />
        </header>

        {/* الهاتف: كبسولة اختيار المرجع + المرجع النشط في سطر واحد رشيق */}
        <div className="mb-2 flex items-center justify-center gap-2 md:hidden">
          <div
            className="glass inline-flex items-center gap-1 rounded-full p-1"
            role="tablist"
            aria-label="حالة المراجع"
          >
            {(
              [
                ["living", "الأحياء"],
                ["deceased", "الراحلون"],
              ] as const
            ).map(([value, label]) => {
              const active = tab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectMarjaTab(value)}
                  className="rounded-full px-3.5 py-1 text-[11px] font-semibold"
                  style={{ background: active ? "var(--accent)" : "transparent", color: active ? "#FFFFFF" : "var(--text)" }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              const visible = MARAJI.filter((m) => m.status === tab);
              const idx = visible.findIndex((m) => m.id === selected);
              const next = visible[(idx + 1) % visible.length];
              if (next) {
                setSelected(next.id);
                setFocused(null);
              }
            }}
            title="اضغط لتبديل المرجع"
            className="glass-chip flex max-w-[175px] items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-semibold"
            style={{ color: "var(--text)" }}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: activeMarja?.accent ?? "var(--accent)" }}
            />
            <span className="truncate">{activeMarja?.name ?? "اختر المرجع"}</span>
          </button>
        </div>

        {/* التابلت والكمبيوتر: الشريط العلوي العائم */}
        <header className="mb-6 hidden items-start justify-between gap-4 md:flex">
          <div className="min-w-0">
            <p
              className="text-xs font-semibold"
              style={{ color: "var(--accent)" }}
            >
              مركز الكوثر الثقافي
            </p>
            <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              منصة فتاوى مراجع النجف الأشرف الموثّقة
            </p>
            <h1 className="text-xl font-bold leading-tight lg:text-2xl">
              {SECTIONS.find((s) => s.id === section)?.title}
            </h1>
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <ThemeToggle />
          </div>
        </header>

        {/* شريط اختيار المرجع + السؤال (تابلت/كمبيوتر) */}
        <section className="glass mb-6 hidden rounded-4xl p-4 md:block lg:p-5">
          <MarjaSelector
            selected={selected}
            onSelect={(id) => {
              setSelected(id);
              setFocused(null);
            }}
            tab={tab}
            onTabChange={selectMarjaTab}
          />
          <div className="mt-4 flex items-center gap-3 rounded-full px-4 py-2.5 glass-chip">
            <Search size={18} style={{ color: "var(--accent)" }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="اكتب موضوع السؤال أو جزءاً من نص الفتوى…"
              className="w-full bg-transparent text-sm outline-none placeholder:opacity-60"
              style={{ color: "var(--text)" }}
            />
            <button
              type="button"
              onClick={() => setShowKeyPanel((v) => !v)}
              title="ربط المتصفح بـ Gemini للبحث الذكي"
              className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{
                background: aiActive ? "var(--accent-soft)" : "var(--chip-bg)",
                color: "var(--accent)",
              }}
            >
              <Sparkles size={12} />
              {aiBusy ? "يُحلّل…" : aiActive ? "البحث الذكي مفعّل" : "ربط الذكاء الاصطناعي"}
            </button>
          </div>
          {showKeyPanel && (
            <div className="mt-3 rounded-2xl p-3 text-xs" style={{ background: "var(--chip-bg)" }}>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold" style={{ color: "var(--text)" }}>
                  ربط البحث الرئيسي بـ Gemini (يُحفظ في متصفحك فقط، ولا يُرفع إلى GitHub)
                </span>
                {aiActive && (
                  <button
                    type="button"
                    onClick={() => bindKey("")}
                    className="font-semibold underline underline-offset-4"
                    style={{ color: "var(--accent)" }}
                  >
                    فصل الربط
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="password"
                  value={aiKey}
                  onChange={(e) => bindKey(e.target.value)}
                  placeholder="AIza..."
                  dir="ltr"
                  className="min-w-[220px] flex-1 rounded-full px-3 py-1.5 text-xs outline-none"
                  style={{ background: "var(--bg)", color: "var(--text)", border: "1px solid var(--line)" }}
                />
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full px-3 py-1.5 font-semibold underline underline-offset-4"
                  style={{ color: "var(--accent)" }}
                >
                  مفتاح مجاني
                </a>
              </div>
              <p className="mt-1.5 text-[10px]" style={{ color: "var(--text-muted)" }}>
                النموذج يرتّب النصوص الرسمية الموثّقة فقط ولا يُصدر أي حكم من ذاكرته.
              </p>
            </div>
          )}
          {aiNote && !aiBusy && (
            <div className="mt-2 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px]" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              <Sparkles size={12} />
              {aiNote}
            </div>
          )}
        </section>

        {/* الهاتف: شريط السؤال المدمج */}
        <div className="glass-chip mb-2.5 flex items-center gap-2 rounded-full px-3.5 py-2 md:hidden">
          <Search size={16} color="var(--accent)" />
          <input
            id="mobile-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في الفتاوى الموثّقة…"
            className="w-full bg-transparent text-xs outline-none placeholder:opacity-60"
            style={{ color: "var(--text)" }}
          />
          <button
            type="button"
            onClick={() => setShowKeyPanel((v) => !v)}
            aria-label="ربط الذكاء الاصطناعي"
            title={aiActive ? "البحث الذكي مفعّل" : "ربط الذكاء الاصطناعي"}
            className="shrink-0 rounded-full p-1"
            style={{ color: "var(--accent)", background: aiActive ? "var(--accent-soft)" : "transparent" }}
          >
            <Sparkles size={14} />
          </button>
        </div>
        {showKeyPanel && (
          <div className="glass mb-2.5 rounded-2xl p-3 text-xs md:hidden">
            <p className="mb-1.5 font-semibold" style={{ color: "var(--text)" }}>
              ربط البحث بـ Gemini (محفوظ في متصفحك فقط)
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={aiKey}
                onChange={(e) => bindKey(e.target.value)}
                placeholder="AIza..."
                dir="ltr"
                className="min-w-[160px] flex-1 rounded-full px-3 py-1.5 text-xs outline-none"
                style={{ background: "var(--bg)", color: "var(--text)", border: "1px solid var(--line)" }}
              />
              {aiActive && (
                <button type="button" onClick={() => bindKey("")} className="font-semibold" style={{ color: "var(--accent)" }}>
                  فصل
                </button>
              )}
            </div>
          </div>
        )}
        {aiNote && !aiBusy && (
          <p className="mb-2.5 text-center text-[11px] md:hidden" style={{ color: "var(--accent)" }}>
            {aiNote}
          </p>
        )}

        {/* أقسام specific: المكتبة / مقارنة */}
        {section === "library" && (
          <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
            {[
              { label: "الكل", value: "الكل" },
              { label: "أبحاث الشهيد الصدر (قدس سره)", value: "__research__" },
              ...CHAPTERS.map((c) => ({ label: c, value: c })),
            ].map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setChapter(c.value)}
                data-active={chapter === c.value}
                className="glass-chip shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition"
                style={{
                  background: chapter === c.value ? "var(--accent)" : "var(--chip-bg)",
                  color: chapter === c.value ? "#FFFFFF" : "var(--text)",
                  borderColor: chapter === c.value ? "var(--accent)" : "var(--glass-border)",
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {section === "saved" && saved.ids.length > 0 && (
          <div className="glass mb-5 rounded-3xl p-4">
            <p className="mb-2 text-xs font-bold" style={{ color: "var(--accent)" }}>
              تتبّع حالة النشر (لتفادي تكرار نفس المسألة)
            </p>
            <div className="space-y-2">
              {results.map((f) => {
                const state = publishState[f.id] ?? "ready";
                const changed = hashChanged(f);
                return (
                  <div
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs"
                    style={{ background: "var(--chip-bg)" }}
                  >
                    <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: "var(--text)" }}>
                      {f.question}
                      {changed && (
                        <span
                          className="mr-2 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          تغيّر النص الرسمي منذ آخر جلب
                        </span>
                      )}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPublish(f.id, "ready")}
                        className="rounded-full px-3 py-1 text-[11px] font-semibold"
                        style={{
                          background: state === "ready" ? "var(--accent)" : "var(--chip-bg)",
                          color: state === "ready" ? "#FFFFFF" : "var(--text)",
                        }}
                      >
                        جاهز للنشر
                      </button>
                      <button
                        type="button"
                        onClick={() => setPublish(f.id, "published")}
                        className="rounded-full px-3 py-1 text-[11px] font-semibold"
                        style={{
                          background: state === "published" ? "var(--accent)" : "var(--chip-bg)",
                          color: state === "published" ? "#FFFFFF" : "var(--text)",
                        }}
                      >
                        تم النشر
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {section === "compare" && (
          <div className="glass mb-5 rounded-3xl p-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--accent)" }}>
              <Scale size={14} /> اختر المراجع للمقارنة (مرجعان أو أكثر)
            </p>
            <div className="flex flex-wrap gap-2">
              {MARAJI.map((m) => {
                const on = compareIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleCompareMarja(m.id)}
                    data-active={on}
                    className="glass-chip rounded-full px-3 py-1.5 text-[11px] font-semibold transition"
                    style={{
                      background: on ? "var(--accent)" : "var(--chip-bg)",
                      color: on ? "#FFFFFF" : "var(--text)",
                      borderColor: on ? "var(--accent)" : "var(--glass-border)",
                    }}
                  >
                    {m.name}
                    {m.status === "deceased" ? " (راحل)" : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {results.length === 0 ? (
          <section className="glass rounded-4xl p-8 text-center">
            <p className="text-lg font-bold">
              {section === "saved"
                ? "لا توجد فتاوى محفوظة بعد"
                : loading
                  ? "جاري التحميل من قاعدة البيانات الموثّقة…"
                  : "لم تتوفر فتوى مطابقة في قاعدة البيانات"}
            </p>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-loose" style={{ color: "var(--text-muted)" }}>
              {section === "saved"
                ? "اضغط زر «حفظ» على أي بطاقة لتجدها هنا."
                : "لا يمكننا تأليف حكم شرعي أو الاعتماد على الذاكرة. نعتذر عن ذلك، ونوجّهك إلى قسم إرسال السؤال في المكتب الرسمي"}
              {section !== "saved" && activeMarja ? (
                <>
                  {" "}
                  (<span className="font-semibold">{activeMarja.office}</span>{" "}
                  <a
                    href={activeMarja.questionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold underline underline-offset-4"
                    style={{ color: "var(--accent)" }}
                  >
                    رابط المكتب الرسمي <ArrowUpLeft size={12} />
                  </a>
                  )
                </>
              ) : null}
              .
            </p>
          </section>
        ) : (
          <>
            {/* شارة دقة المطابقة + تاريخ آخر تحقق */}
            {activeFatwa && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px]">
                {(() => {
                  const c = confidenceOf(activeFatwa);
                  return (
                    <span
                      className="flex items-center gap-1 rounded-full px-3 py-1 font-semibold"
                      style={{
                        background: c.exact ? "rgba(33,122,84,0.14)" : "var(--accent-soft)",
                        color: c.exact ? "#217A54" : "var(--accent)",
                      }}
                    >
                      {c.exact ? "✓" : "!"} {c.label}
                    </span>
                  );
                })()}
                <span className="rounded-full px-3 py-1 font-semibold" style={{ background: "var(--chip-bg)", color: "var(--text-muted)" }}>
                  آخر تحقق من المصدر الرسمي: {formatCheckDate(activeFatwa.fetched_at)}
                </span>
                {hashChanged(activeFatwa) && (
                  <span
                    className="rounded-full px-3 py-1 font-bold"
                    style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    تغيّر النص الرسمي منذ آخر جلب
                  </span>
                )}
              </div>
            )}

            {/* الهاتف: كبسولة تبديل [البطاقات] و[الخارطة الذهنية] */}
            <div className="glass mb-4 flex items-center gap-1 rounded-full p-1 md:hidden">
              {(
                [
                  ["cards", "البطاقات"],
                  ["mindmap", "الخارطة الذهنية"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMobilePane(value)}
                  className="flex-1 rounded-full py-2 text-xs font-semibold transition"
                  style={{
                    background: mobilePane === value ? "var(--accent)" : "transparent",
                    color: mobilePane === value ? "#FFFFFF" : "var(--text)",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* الهاتف: عمود واحد */}
            <div className="space-y-5 md:hidden">
              {(mobilePane === "cards" || section === "saved" || section === "library") && (
                <div className="space-y-4">
                  {shown.map((f) => (
                    <FatwaCard
                      key={f.id}
                      fatwa={f}
                      highlighted={activeFatwa?.id === f.id && section === "ask"}
                      saved={saved.ids.includes(f.id)}
                      onToggleSave={saved.toggle}
                      onOpenContent={setStudioFatwa}
                      userQuery={query}
                      onInspect={(c) => {
                        setFocused(c);
                        setMobilePane("mindmap");
                      }}
                    />
                  ))}
                </div>
              )}
              {mobilePane === "mindmap" && activeFatwa && section !== "saved" && (
                <MindMap
                  fatwa={activeFatwa}
                  activeKind={activeKind}
                  onKindSelect={setActiveKind}
                />
              )}
            </div>

            {/* التابلت: بطاقات عمودية عريضة + تبويبان */}
            <div className="hidden md:block lg:hidden">
              <div className="glass mb-4 inline-flex items-center gap-1 rounded-full p-1">
                {(
                  [
                    ["cards", "البطاقات"],
                    ["mindmap", "الخارطة الذهنية"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMobilePane(value)}
                    className="rounded-full px-5 py-1.5 text-xs font-semibold transition"
                    style={{
                      background: mobilePane === value ? "var(--accent)" : "transparent",
                      color: mobilePane === value ? "#FFFFFF" : "var(--text)",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {mobilePane === "cards" || section === "saved" ? (
                <div className="grid gap-4">
                  {shown.map((f) => (
                    <FatwaCard
                      key={f.id}
                      fatwa={f}
                      highlighted={activeFatwa?.id === f.id}
                      saved={saved.ids.includes(f.id)}
                      onToggleSave={saved.toggle}
                      onOpenContent={setStudioFatwa}
                      userQuery={query}
                      onInspect={(c) => {
                        setFocused(c);
                        setMobilePane("mindmap");
                      }}
                    />
                  ))}
                </div>
              ) : (
                activeFatwa && (
                  <MindMap
                    fatwa={activeFatwa}
                    activeKind={activeKind}
                    onKindSelect={setActiveKind}
                  />
                )
              )}
            </div>

            {/* الكمبيوتر: Split View — العمود الأيمن 45% بطاقات، الأيسر 55% خارطة */}
            <div className="hidden lg:grid lg:grid-cols-[45fr_55fr] lg:items-start lg:gap-5">
              <div className="max-h-[calc(100vh-13rem)] space-y-4 overflow-y-auto pl-1">
                {shown.map((f) => (
                  <FatwaCard
                    key={f.id}
                    fatwa={f}
                    highlighted={activeFatwa?.id === f.id}
                    saved={saved.ids.includes(f.id)}
                    onToggleSave={saved.toggle}
                    onOpenContent={setStudioFatwa}
                    userQuery={query}
                    onInspect={(c) => {
                      setFocused(c);
                      setActiveKind(undefined);
                    }}
                  />
                ))}
              </div>
              <div className="sticky top-5">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold">
                    <Sparkles size={15} style={{ color: "var(--accent)" }} />
                    الخارطة الذهنية المتزاملة
                  </h2>
                  <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    انقر على فقاعة أو بطاقة للمزامنة
                  </span>
                </div>
                {activeFatwa ? (
                  <MindMap
                    fatwa={activeFatwa}
                    activeKind={activeKind}
                    onKindSelect={setActiveKind}
                  />
                ) : (
                  <div className="glass rounded-4xl p-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>
                    <BookOpen size={20} className="mx-auto mb-2" />
                    لا توجد بطاقة لعرض خارطتها
                  </div>
                )}
              </div>
            </div>
            {results.length > shown.length && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + 40)}
                  className="glass-chip rounded-full px-6 py-2 text-xs font-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  عرض المزيد ({shown.length} من {results.length} فتوى)
                </button>
              </div>
            )}
          </>
        )}

        <footer className="mt-10 hidden text-center text-xs md:block" style={{ color: "var(--text-muted)" }}>
          {BRAND_NAME} — {BRAND_SUBTITLE}. بيانات من قاعدة البيانات الرسمية الموثّقة (demo=0, verified=1).
        </footer>
      </div>

      {/* الشريط السفلي العائم — الهاتف */}
      <MobileTabBar
        active={section}
        onSelect={(id) => {
          setSection(id);
          if (id === "content" && activeFatwa) setStudioFatwa(activeFatwa);
          else if (id !== "content") setStudioFatwa(null);
        }}
      />

      {/* استوديو المحتوى: Bottom Sheet (هاتف) / Side Drawer (تابلت وكمبيوتر) */}
      <ContentStudio
        fatwa={studioFatwa}
        compareFatwa={
          activeFatwa && activeFatwa.id !== studioFatwa?.id ? activeFatwa : null
        }
        onClose={() => setStudioFatwa(null)}
      />

    </main>
  );
}
