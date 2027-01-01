"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { toPng } from "html-to-image";
import {
  X,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Scale,
  FileText,
  Settings2,
  CheckCircle2,
  Lock,
  Layers,
  Captions,
} from "lucide-react";
import type { Fatwa } from "@/types/fatwa";
import { CAROUSEL_THEMES, DEFAULT_THEME, type CarouselTheme } from "@/data/carousel-themes";
import {
  BRAND_NAME,
  buildCaption,
  buildCompareSlides,
  buildScript,
  buildSlides,
  confidenceOf,
  formatCheckDate,
  statusText,
  verificationGate,
  type BrandKit,
} from "@/lib/content";

interface Props {
  fatwa: Fatwa | null;
  compareFatwa?: Fatwa | null;
  onClose: () => void;
}

const SIZES = [
  { id: "story", label: "ستوري / ريلز", w: 1080, h: 1920 },
  { id: "carousel", label: "كاروسيل", w: 1080, h: 1350 },
  { id: "square", label: "مربّع", w: 1080, h: 1080 },
] as const;

type ToolTab = "slides" | "script" | "caption" | "brand";

export function ContentStudio({ fatwa, compareFatwa, onClose }: Props) {
  const [theme, setTheme] = useState<CarouselTheme>(DEFAULT_THEME);
  const [size, setSize] = useState<(typeof SIZES)[number]>(SIZES[1]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [tab, setTab] = useState<ToolTab>("slides");
  const [compareMode, setCompareMode] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const [brand, setBrand] = useState<BrandKit>({
    pageName: BRAND_NAME,
    username: "",
    logoDataUrl: null,
  });
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSlideIndex(0);
    setCompareMode(false);
  }, [fatwa?.id]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kawthar-brand");
      if (raw) setBrand({ ...brand, ...JSON.parse(raw) });
    } catch {
      // تجاهل
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateBrand(next: BrandKit) {
    setBrand(next);
    try {
      localStorage.setItem("kawthar-brand", JSON.stringify(next));
    } catch {
      // تجاهل
    }
  }

  useEffect(() => {
    if (!fatwa) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fatwa, onClose]);

  const gate = useMemo(() => verificationGate(fatwa), [fatwa]);
  const slides = useMemo(() => {
    if (!fatwa) return [];
    if (compareMode && compareFatwa) return buildCompareSlides(fatwa, compareFatwa);
    return buildSlides(fatwa);
  }, [fatwa, compareFatwa, compareMode]);
  const script = useMemo(() => (fatwa ? buildScript(fatwa) : ""), [fatwa]);
  const readSeconds = useMemo(() => {
    if (!fatwa) return 0;
    return Math.max(8, Math.round(script.split(/\s+/).filter(Boolean).length / 2.5));
  }, [fatwa, script]);
  const caption = useMemo(() => (fatwa ? buildCaption(fatwa, brand) : ""), [fatwa, brand]);
  const confidence = fatwa ? confidenceOf(fatwa) : null;

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      // تجاهل
    }
  }

  async function exportPng() {
    if (!cardRef.current || !gate.allowed) return;
    setBusy(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: size.w / cardRef.current.offsetWidth,
        cacheBust: true,
        backgroundColor: theme.bg,
        style: {
          transform: "none",
          height: `${size.h / (size.w / cardRef.current.offsetWidth)}px`,
          overflow: "hidden",
        },
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `kawthar-${theme.id}-${size.w}x${size.h}-slide${slideIndex + 1}.png`;
      a.click();
    } catch {
      // تجاهل فشل التصدير
    } finally {
      setBusy(false);
    }
  }

  async function exportAll() {
    if (!cardRef.current || !gate.allowed) return;
    setBusy(true);
    try {
      for (let i = 0; i < slides.length; i++) {
        setSlideIndex(i);
        await new Promise((r) => setTimeout(r, 120));
        const dataUrl = await toPng(cardRef.current, {
          pixelRatio: Math.max(size.w / cardRef.current.offsetWidth, size.h / cardRef.current.offsetHeight),
          cacheBust: true,
          backgroundColor: theme.bg,
          style: { transform: "none" },
        });
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `kawthar-${theme.id}-${size.w}x${size.h}-slide${i + 1}.png`;
        a.click();
      }
    } catch {
      // تجاهل
    } finally {
      setBusy(false);
    }
  }

  if (!fatwa) return null;

  const slide = slides[Math.min(slideIndex, slides.length - 1)];
  const isDark = theme.isDark;
  const surfaceBg = theme.surface;
  const accentOnDark = isDark ? "#0B0F14" : theme.accentInk;

  return (
    <AnimatePresence>
      <>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
        />

        {/* الهاتف: Bottom Sheet من الأسفل */}
        <motion.aside
          key="mobile-sheet"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", stiffness: 320, damping: 34 }}
          className="glass glass-strong safe-bottom fixed inset-x-0 bottom-0 z-50 max-h-[92vh] overflow-y-auto rounded-t-4xl p-4 md:hidden"
          aria-label="استوديو المحتوى"
        >
          <div className="mx-auto mb-3 h-1 w-12 rounded-full opacity-40" style={{ background: "var(--text)" }} />
          <StudioContent
            {...{ theme, setTheme, size, setSize, slide, slides, slideIndex, setSlideIndex, tab, setTab, compareMode, setCompareMode, compareFatwa, showOriginal, setShowOriginal, gate, script, readSeconds, caption, brand, updateBrand, fatwa, copied, busy, copy, exportPng, exportAll, confidence, cardRef, isDark, surfaceBg, accentOnDark, onClose }}
          />
        </motion.aside>

        {/* التابلت والكمبيوتر: Side Drawer واسع */}
        <motion.aside
          key="desktop-drawer"
          initial={{ x: "-100%" }}
          animate={{ x: 0 }}
          exit={{ x: "-100%" }}
          transition={{ type: "spring", stiffness: 320, damping: 34 }}
          className="glass glass-strong fixed inset-y-3 right-[96px] left-3 z-50 hidden flex-col overflow-y-auto rounded-4xl p-5 md:flex lg:right-[260px]"
          aria-label="استوديو المحتوى"
        >
          <StudioContent
            {...{ theme, setTheme, size, setSize, slide, slides, slideIndex, setSlideIndex, tab, setTab, compareMode, setCompareMode, compareFatwa, showOriginal, setShowOriginal, gate, script, readSeconds, caption, brand, updateBrand, fatwa, copied, busy, copy, exportPng, exportAll, confidence, cardRef, isDark, surfaceBg, accentOnDark, onClose }}
          />
        </motion.aside>
      </>
    </AnimatePresence>
  );
}

interface BodyProps {
  theme: CarouselTheme;
  setTheme: (t: CarouselTheme) => void;
  size: (typeof SIZES)[number];
  setSize: (s: (typeof SIZES)[number]) => void;
  slide: ReturnType<typeof buildSlides>[number] | undefined;
  slides: ReturnType<typeof buildSlides>;
  slideIndex: number;
  setSlideIndex: (i: number) => void;
  tab: ToolTab;
  setTab: (t: ToolTab) => void;
  compareMode: boolean;
  setCompareMode: (v: boolean) => void;
  compareFatwa?: Fatwa | null;
  showOriginal: boolean;
  setShowOriginal: (v: boolean) => void;
  gate: ReturnType<typeof verificationGate>;
  script: string;
  readSeconds: number;
  caption: string;
  brand: BrandKit;
  updateBrand: (b: BrandKit) => void;
  fatwa: Fatwa;
  copied: string;
  busy: boolean;
  copy: (text: string, key: string) => void;
  exportPng: () => void;
  exportAll: () => void;
  confidence: ReturnType<typeof confidenceOf> | null;
  cardRef: React.RefObject<HTMLDivElement | null>;
  isDark: boolean;
  surfaceBg: string;
  accentOnDark: string;
  onClose: () => void;
}

function StudioContent(p: BodyProps) {
  const { theme, fatwa, gate, slide, slides, size, cardRef } = p;
  const surfaceBg = p.surfaceBg;

  return (
    <div className="space-y-4">
      {/* رأس الاستوديو */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold" style={{ color: "var(--text)" }}>
          <Clapperboard size={18} color="var(--accent)" />
          استوديو المحتوى
          <span className="text-[10px] font-normal" style={{ color: "var(--text-muted)" }}>
            {BRAND_NAME}
          </span>
        </h2>
        <button
          type="button"
          onClick={p.onClose}
          aria-label="إغلاق الاستوديو"
          className="glass-chip grid h-9 w-9 place-items-center rounded-full"
          style={{ color: "var(--text)" }}
        >
          <X size={16} />
        </button>
      </div>

      {/* شارة دقة المطابقة + قفل التحقق */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {p.confidence && (
          <span
            className="flex items-center gap-1 rounded-full px-3 py-1 font-semibold"
            style={{
              background: p.confidence.exact ? "rgba(33,122,84,0.14)" : "var(--accent-soft)",
              color: p.confidence.exact ? "#217A54" : "var(--accent)",
            }}
          >
            <CheckCircle2 size={12} /> {p.confidence.label}
          </span>
        )}
        {!gate.allowed ? (
          <span
            className="flex items-center gap-1 rounded-full px-3 py-1 font-semibold"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            <Lock size={12} /> {gate.reason}
          </span>
        ) : (
          <span className="rounded-full px-3 py-1 font-semibold" style={{ background: "var(--chip-bg)", color: "var(--text-muted)" }}>
            {gate.reason}
          </span>
        )}
      </div>

      {/* شريط اختيار الثيمات الـ 6 */}
      <div className="glass-chip rounded-3xl p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--text)" }}>
          <Layers size={14} color="var(--accent)" /> قوالب ألوان الكاروسيل الـ 6
        </p>
        <div className="flex flex-wrap gap-2">
          {CAROUSEL_THEMES.map((t) => {
            const active = theme.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => p.setTheme(t)}
                className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold transition"
                style={{
                  background: active ? "var(--accent)" : "var(--chip-bg)",
                  color: active ? "#FFFFFF" : "var(--text)",
                  border: `1px solid ${active ? "var(--accent)" : "var(--glass-border)"}`,
                }}
              >
                <span
                  className="inline-flex h-4 w-7 items-center justify-center rounded-full border border-black/10"
                  style={{ background: t.bg }}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.accent }} />
                </span>
                {t.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* المقاسات + أدوات إضافية */}
      <div className="flex flex-wrap items-center gap-2">
        {SIZES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => p.setSize(s)}
            className="glass-chip rounded-full px-3 py-1.5 text-[11px] font-semibold"
            style={{
              background: size.id === s.id ? "var(--accent)" : "var(--chip-bg)",
              color: size.id === s.id ? "#FFFFFF" : "var(--text)",
              borderColor: size.id === s.id ? "var(--accent)" : "var(--glass-border)",
            }}
          >
            {s.label} ({s.w}×{s.h})
          </button>
        ))}
        {p.compareFatwa && (
          <button
            type="button"
            onClick={() => p.setCompareMode(!p.compareMode)}
            className="glass-chip flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
            style={{
              background: p.compareMode ? "var(--accent)" : "var(--chip-bg)",
              color: p.compareMode ? "#FFFFFF" : "var(--text)",
              borderColor: p.compareMode ? "var(--accent)" : "var(--glass-border)",
            }}
          >
            <Scale size={12} /> قالب الفرق بين المراجع
          </button>
        )}
      </div>

      {/* تبويبات الأدوات */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ["slides", "الكاروسيل", Layers],
            ["script", "السكربت", FileText],
            ["caption", "الوصف والهاشتاقات", Captions],
            ["brand", "هوية الحساب", Settings2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => p.setTab(id)}
            className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold"
            style={{
              background: p.tab === id ? "var(--accent)" : "var(--chip-bg)",
              color: p.tab === id ? "#FFFFFF" : "var(--text)",
              border: `1px solid ${p.tab === id ? "var(--accent)" : "var(--glass-border)"}`,
            }}
          >
            <Icon size={12} /> {label}
          </button>
        ))}
      </div>

      {/* شبكة المعاينة والأدوات */}
      <div className="grid gap-4 lg:grid-cols-[minmax(240px,320px)_1fr] lg:items-start">
        {/* معاينة البطاقة القابلة للتصدير */}
        <div className="space-y-2">
          <div
            ref={cardRef}
            dir="rtl"
            className="relative mx-auto flex w-full flex-col justify-between overflow-hidden rounded-3xl p-5 sm:p-6"
            style={{
              width: "min(100%, 300px)",
              aspectRatio: `${size.w} / ${size.h}`,
              background: `linear-gradient(160deg, ${theme.bg}, ${theme.surface})`,
              color: theme.ink,
              border: `1px solid ${theme.border}`,
            }}
          >
            {/* ترويسة البطاقة */}
            <div className="flex items-center justify-between gap-2">
              <span
                className="rounded-full px-3 py-1 text-[11px] font-bold"
                style={{ background: theme.accent, color: p.accentOnDark }}
              >
                {slide?.badge ?? BRAND_NAME}
              </span>
              <span className="text-[10px] font-semibold" style={{ color: p.isDark ? "#FFFFFF" : theme.ink }}>
                {BRAND_NAME}
              </span>
            </div>

            {/* محتوى الشريحة */}
            <div className="my-2 flex flex-1 flex-col justify-center gap-2">
              {slide?.kind === "compare" ? (
                <div className="grid grid-cols-2 gap-2 text-right">
                  <div className="rounded-2xl p-3" style={{ background: surfaceBg, border: `1px solid ${theme.border}` }}>
                    <p className="text-[11px] font-bold" style={{ color: theme.accent }}>{fatwa.marja_name}</p>
                    <p className="mt-1 text-[11px] leading-relaxed">{fatwa.answer}</p>
                  </div>
                  <div className="rounded-2xl p-3" style={{ background: surfaceBg, border: `1px solid ${theme.border}` }}>
                    <p className="text-[11px] font-bold" style={{ color: theme.accent }}>{p.compareFatwa?.marja_name}</p>
                    <p className="mt-1 text-[11px] leading-relaxed">{p.compareFatwa?.answer}</p>
                  </div>
                </div>
              ) : null}
              <h3
                className="text-sm font-bold leading-relaxed sm:text-base"
                style={{ color: theme.ink }}
              >
                {slide?.title}
              </h3>
              {(slide?.kind !== "cover" || p.compareMode) && (
                <p className="whitespace-pre-line text-[11px] leading-relaxed sm:text-xs" style={{ color: theme.ink }}>
                  {slide?.body}
                </p>
              )}
              {slide?.kind === "source" && (
                <div className="flex items-center gap-3 rounded-2xl p-3" style={{ background: surfaceBg, border: `1px solid ${theme.border}` }}>
                  <div className="shrink-0 rounded-lg bg-white p-1.5">
                    <QRCodeSVG value={fatwa.source_url} size={60} fgColor="#261A66" bgColor="#FFFFFF" level="M" />
                  </div>
                  <p className="text-[10px] font-semibold leading-relaxed" style={{ color: theme.ink }}>
                    امسح الرمز لفتح الفتوى على الموقع الرسمي
                  </p>
                </div>
              )}
            </div>

            {/* تذييل البطاقة: المرجع + المصدر + تاريخ التحقق + هوية الحساب */}
            <div className="space-y-0.5 border-t pt-1.5 text-[9px] leading-snug" style={{ borderColor: theme.border, color: theme.muted }}>
              <p className="font-semibold" style={{ color: theme.ink }}>
                {fatwa.marja_name} ({statusText(fatwa)}) — {fatwa.source_title}
                {fatwa.issue_number ? ` / ${fatwa.issue_number}` : ""}
              </p>
              <p>
                آخر تحقق من المصدر الرسمي: {formatCheckDate(fatwa.fetched_at)}
                {p.brand.username ? ` • ${p.brand.username}` : ""}
                {fatwa.demo ? " • تجريبي للمعاينة فقط" : ""}
              </p>
              {p.brand.logoDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.brand.logoDataUrl} alt="شعار الصفحة" className="h-4 w-4 rounded-full object-cover" />
              )}
            </div>
          </div>

          {/* تنقّل الشرائح */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => p.setSlideIndex(Math.max(0, p.slideIndex - 1))}
              disabled={p.slideIndex === 0}
              className="glass-chip rounded-full px-3 py-1 text-xs font-bold disabled:opacity-40"
              style={{ color: "var(--text)" }}
            >
              السابق
            </button>
            <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
              شريحة {p.slideIndex + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={() => p.setSlideIndex(Math.min(slides.length - 1, p.slideIndex + 1))}
              disabled={p.slideIndex === slides.length - 1}
              className="glass-chip rounded-full px-3 py-1 text-xs font-bold disabled:opacity-40"
              style={{ color: "var(--text)" }}
            >
              التالي
            </button>
          </div>

          {/* أزرار التحميل مع Verification Gate */}
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={p.exportPng}
              disabled={!gate.allowed || p.busy}
              className="btn-accent flex items-center gap-1.5 rounded-full px-4 py-2 text-xs disabled:opacity-45"
            >
              <Download size={13} /> {p.busy ? "جارٍ التصدير…" : "تحميل البطاقة PNG"}
            </button>
            <button
              type="button"
              onClick={p.exportAll}
              disabled={!gate.allowed || p.busy}
              className="glass-chip flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-45"
              style={{ color: "var(--text)" }}
            >
              <Layers size={13} color="var(--accent)" /> تحميل جميع الشرائح
            </button>
          </div>
        </div>

        {/* لوحة الأدوات */}
        <div className="space-y-3">
          {p.tab === "slides" && (
            <div className="space-y-2">
              <p className="text-xs font-bold" style={{ color: "var(--text)" }}>
                شرائح الكاروسيل المترابطة ({slides.length} شرائح)
              </p>
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => p.setSlideIndex(i)}
                  className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-right text-xs"
                  style={{
                    background: i === p.slideIndex ? "var(--accent-soft)" : "var(--chip-bg)",
                    color: "var(--text)",
                    border: `1px solid ${i === p.slideIndex ? "var(--accent-border)" : "var(--glass-border)"}`,
                  }}
                >
                  <span className="font-semibold">{i + 1}. {s.badge}</span>
                  <span className="truncate px-2 opacity-70">{s.title.slice(0, 36)}…</span>
                </button>
              ))}
            </div>
          )}

          {p.tab === "script" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold" style={{ color: "var(--text)" }}>
                  السكربت الموثّق (من حقول الفتوى الرسمية فقط)
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-full px-3 py-1 text-[11px] font-bold"
                    style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    {p.readSeconds} ثانية قراءة هادئة
                  </span>
                  <button
                    type="button"
                    onClick={() => p.copy(p.script, "script")}
                    className="btn-accent flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px]"
                  >
                    <Copy size={12} /> {p.copied === "script" ? "تم النسخ" : "نسخ السكربت"}
                  </button>
                </div>
              </div>
              <div className="glass-chip max-h-72 overflow-y-auto whitespace-pre-line rounded-2xl p-3 text-xs leading-loose" style={{ color: "var(--text)" }}>
                {p.script}
              </div>
              <button
                type="button"
                onClick={() => p.setShowOriginal(!p.showOriginal)}
                className="glass-chip flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                style={{ color: "var(--accent)" }}
              >
                <FileText size={13} />
                {p.showOriginal ? "إخفاء النص الأصلي الكامل" : "عرض النص الأصلي الكامل بجانب السكربت"}
              </button>
              {p.showOriginal && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="glass-chip rounded-2xl p-3">
                    <p className="mb-1 text-[11px] font-bold" style={{ color: "var(--accent)" }}>النص الأصلي الكامل</p>
                    <p className="whitespace-pre-line text-xs leading-loose">{fatwa.answer}</p>
                  </div>
                  <div className="glass-chip rounded-2xl p-3">
                    <p className="mb-1 text-[11px] font-bold" style={{ color: "var(--accent)" }}>موضع الحكم في السكربت</p>
                    <p className="whitespace-pre-line text-xs leading-loose">
                      {p.script.split("\n\n").find((x) => x.startsWith("الحكم الشرعي")) ?? ""}
                    </p>
                  </div>
                </div>
              )}
              <a
                href={fatwa.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-4"
                style={{ color: "var(--accent)" }}
              >
                <ExternalLink size={12} /> الرابط المباشر للفتوى على الموقع الرسمي
              </a>
            </div>
          )}

          {p.tab === "caption" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold" style={{ color: "var(--text)" }}>
                  الوصف والهاشتاقات (باسم المرجع والمصدر تلقائياً)
                </p>
                <button
                  type="button"
                  onClick={() => p.copy(p.caption, "caption")}
                  className="btn-accent flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px]"
                >
                  <Copy size={12} /> {p.copied === "caption" ? "تم النسخ" : "نسخ الوصف"}
                </button>
              </div>
              <div className="glass-chip max-h-72 overflow-y-auto whitespace-pre-line rounded-2xl p-3 text-xs leading-loose" style={{ color: "var(--text)" }}>
                {p.caption}
              </div>
            </div>
          )}

          {p.tab === "brand" && (
            <div className="space-y-3 text-xs">
              <p className="font-bold" style={{ color: "var(--text)" }}>
                هوية الحساب (اختيارية — تظهر أسفل كل بطاقة مصدّرة)
              </p>
              <label className="block space-y-1">
                <span style={{ color: "var(--text-muted)" }}>اسم الصفحة</span>
                <input
                  value={p.brand.pageName}
                  onChange={(e) => p.updateBrand({ ...p.brand, pageName: e.target.value })}
                  className="glass-chip w-full rounded-xl px-3 py-2 outline-none"
                  style={{ color: "var(--text)" }}
                />
              </label>
              <label className="block space-y-1">
                <span style={{ color: "var(--text-muted)" }}>اسم المستخدم (@username)</span>
                <input
                  value={p.brand.username}
                  onChange={(e) => p.updateBrand({ ...p.brand, username: e.target.value })}
                  placeholder="@_gfya"
                  className="glass-chip w-full rounded-xl px-3 py-2 outline-none"
                  style={{ color: "var(--text)" }}
                />
              </label>
              <label className="block space-y-1">
                <span style={{ color: "var(--text-muted)" }}>شعار صغير (PNG/SVG)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () =>
                      p.updateBrand({ ...p.brand, logoDataUrl: String(reader.result) });
                    reader.readAsDataURL(file);
                  }}
                  className="glass-chip w-full rounded-xl px-3 py-2 text-[11px]"
                  style={{ color: "var(--text)" }}
                />
              </label>
              {p.brand.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => p.updateBrand({ ...p.brand, logoDataUrl: null })}
                  className="text-[11px] font-semibold underline"
                  style={{ color: "var(--accent)" }}
                >
                  إزالة الشعار
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
