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
import type { Fatwa, MarjaId, MarjaStatus, MindNodeData } from "@/types/fatwa";

/** تطبيع بسيط للبحث المحلي في الواجهة (يُكمل البحث عبر API) */
function normalize(text: string) {
  return text
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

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

async function fetchApiFatwas(params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`/api/fatwas?${qs}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`fatwas API ${res.status}`);
  return res.json() as Promise<{ ok: boolean; count: number; total: number; results: Fatwa[] }>;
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
  const saved = useSaved();

  /** تحميل الفتاوى من API حسب الفلاتر الحالية */
  const loadFatwas = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {
        verified: "1",
        demo: "0",
        limit: "100",
        offset: "0",
      };
      if (selected) params.marja_id = selected;
      if (query.trim()) params.search = query.trim();
      if (chapter === "أبحاث علمية") params.entry_type = "research";
      if (chapter === "الفتاوى الواضحة — تراث الشهيد الصدر (جزء 16)")
        params.entry_type = "book_section";

      // جلب كل الصفحات حتى لا تُحجب أنواع السجلات الأحدث (مثل book_section) عن باقي الأنواع
      const collected: Fatwa[] = [];
      let offset = 0;
      let total = Infinity;
      while (collected.length < total && offset < 300) {
        const page = await fetchApiFatwas({ ...params, offset: String(offset) });
        if (!page.ok) break;
        total = page.total;
        collected.push(...page.results);
        if (page.results.length === 0) break;
        offset += page.results.length;
      }
      if (collected.length === 0) {
        setResults([]);
        return;
      }

      let filtered = collected;

      // فلترة إضافية على مستوى الواجهة حسب القسم والباب
      const q = normalize(query.trim());
      filtered = filtered.filter((f) => {
        if (section === "saved" && !saved.ids.includes(f.id)) return false;
        if (section === "library" && chapter !== "الكل" && f.topic !== chapter)
          return false;
        if (section === "compare" && !compareIds.includes(f.marja_id)) return false;
        if (section === "ask" || section === "content") {
          if (f.marja_id !== selected) return false;
        }
        const matchesQuery =
          !q ||
          normalize(`${f.question} ${f.answer} ${f.topic} ${f.subtopic}`).includes(q);
        return matchesQuery;
      });

      if (section === "ask" || section === "content") {
        const weight = (e: Fatwa["entry_type"]) =>
          e === "fatwa" ? 0 : e === "research" ? 1 : 2;
        filtered = [...filtered].sort(
          (a, b) => weight(a.entry_type) - weight(b.entry_type)
        );
      }
      setResults(filtered);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [query, selected, chapter, section, saved.ids, compareIds]);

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
          </div>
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
        </div>

        {/* أقسام specific: المكتبة / مقارنة */}
        {section === "library" && (
          <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
            {["الكل", ...CHAPTERS].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChapter(c)}
                data-active={chapter === c}
                className="glass-chip shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition"
                style={{
                  background: chapter === c ? "var(--accent)" : "var(--chip-bg)",
                  color: chapter === c ? "#FFFFFF" : "var(--text)",
                  borderColor: chapter === c ? "var(--accent)" : "var(--glass-border)",
                }}
              >
                {c}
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
                  {results.map((f) => (
                    <FatwaCard
                      key={f.id}
                      fatwa={f}
                      highlighted={activeFatwa?.id === f.id && section === "ask"}
                      saved={saved.ids.includes(f.id)}
                      onToggleSave={saved.toggle}
                      onOpenContent={setStudioFatwa}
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
                  {results.map((f) => (
                    <FatwaCard
                      key={f.id}
                      fatwa={f}
                      highlighted={activeFatwa?.id === f.id}
                      saved={saved.ids.includes(f.id)}
                      onToggleSave={saved.toggle}
                      onOpenContent={setStudioFatwa}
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
                {results.map((f) => (
                  <FatwaCard
                    key={f.id}
                    fatwa={f}
                    highlighted={activeFatwa?.id === f.id}
                    saved={saved.ids.includes(f.id)}
                    onToggleSave={saved.toggle}
                    onOpenContent={setStudioFatwa}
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
