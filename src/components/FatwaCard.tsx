"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Bookmark,
  Clapperboard,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { Fatwa } from "@/types/fatwa";

interface Props {
  fatwa: Fatwa;
  onInspect?: (fatwa: Fatwa) => void;
  highlighted?: boolean;
  saved?: boolean;
  onToggleSave?: (fatwa: Fatwa) => void;
  onOpenContent?: (fatwa: Fatwa) => void;
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("ar", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function FatwaCard({
  fatwa,
  onInspect,
  highlighted = false,
  saved = false,
  onToggleSave,
  onOpenContent,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const statusLabel =
    fatwa.marja_status === "living" ? "حيّ" : "راحل — للبقاء على تقليده";

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="glass rounded-4xl p-4 sm:p-6"
      style={{
        boxShadow: highlighted
          ? "inset 0 0 0 1.5px var(--accent), var(--shadow-glass)"
          : undefined,
      }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            {fatwa.topic}
          </span>
          {fatwa.subtopic && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px]"
              style={{ color: "var(--text-muted)", border: "1px solid var(--line)" }}
            >
              {fatwa.subtopic}
            </span>
          )}
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{
              color: fatwa.marja_status === "living" ? "#217A54" : "#9A4A1C",
              background:
                fatwa.marja_status === "living"
                  ? "rgba(33,122,84,0.12)"
                  : "rgba(239,95,24,0.12)",
            }}
          >
            {statusLabel}
          </span>
          {fatwa.entry_type === "research" && fatwa.marja_id === "mbsadr" && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{ background: "rgba(38,26,102,0.12)", color: "#261A66", border: "1px solid #261A66" }}
            >
              بحث علمي — الشهيد الصدر (قدس سره)
            </span>
          )}
          {fatwa.demo && (
            <span
              className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{
                background: "rgba(239, 95, 24, 0.12)",
                color: "var(--accent)",
              }}
            >
              <AlertCircle size={11} />
              تجريبي للعرض فقط
            </span>
          )}
        </div>
        {fatwa.issue_number && (
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            رقم المسألة: {fatwa.issue_number}
          </span>
        )}
      </div>

      <h3 className="mb-1.5 text-base font-bold leading-relaxed sm:text-lg">
        {fatwa.question}
      </h3>

      <p
        className="whitespace-pre-line text-sm leading-loose sm:text-[15px]"
        style={{ color: "var(--text)" }}
      >
        {fatwa.answer}
      </p>

      {/* صف أزرار أفقي مصغّر على الهاتف */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:mt-4 sm:gap-2">
        {onToggleSave && (
          <button
            type="button"
            onClick={() => onToggleSave(fatwa)}
            aria-pressed={saved}
            className="glass-chip flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition sm:px-3.5 sm:text-xs"
            style={{
              color: saved ? "#FFFFFF" : "var(--text)",
              background: saved ? "var(--accent)" : "var(--chip-bg)",
              borderColor: saved ? "var(--accent)" : "var(--glass-border)",
            }}
          >
            <Bookmark size={12} color={saved ? "#FFFFFF" : "var(--text)"} fill={saved ? "#FFFFFF" : "none"} />
            {saved ? "محفوظة" : "حفظ"}
          </button>
        )}
        {onOpenContent && (
          <button
            type="button"
            onClick={() => onOpenContent(fatwa)}
            className="glass-chip flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition sm:px-3.5 sm:text-xs"
            style={{ color: "var(--text)" }}
          >
            <Clapperboard size={12} color="var(--accent)" />
            تحويل إلى محتوى
          </button>
        )}
        <a
          href={fatwa.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="glass-chip flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition sm:px-3.5 sm:text-xs"
          style={{ color: "var(--text)" }}
        >
          <ExternalLink size={12} color="var(--accent)" />
          المصدر الرسمي
        </a>
        {onInspect && (
          <button
            type="button"
            onClick={() => onInspect(fatwa)}
            className="hidden items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:flex"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            عرض التفاصيل والخارطة الذهنية
          </button>
        )}
      </div>

      {/* على الهاتف: التفاصيل والتنويه في قسم قابل للطي */}
      <div className="mt-3 sm:hidden">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs font-semibold"
          style={{ background: "var(--accent-soft)", color: "var(--text)" }}
        >
          <span>عرض التفصيل والتنويه</span>
          {expanded ? <ChevronUp size={14} color="var(--accent)" /> : <ChevronDown size={14} color="var(--accent)" />}
        </button>
        {expanded && (
          <div
            className="mt-2 space-y-2 rounded-2xl p-3 text-xs leading-relaxed"
            style={{ background: "var(--chip-bg)", color: "var(--text-muted)" }}
          >
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1 font-semibold" style={{ color: "var(--text)" }}>
                <ShieldCheck size={13} color="var(--accent)" />
                {fatwa.marja_name}
              </span>
              <span className="flex items-center gap-1">
                <BookOpen size={13} />
                {fatwa.source_type} — {fatwa.source_title}
              </span>
              <span>آخر تحقق: {formatDate(fatwa.fetched_at)}</span>
            </p>
            {onInspect && (
              <button
                type="button"
                onClick={() => onInspect(fatwa)}
                className="font-semibold underline underline-offset-4"
                style={{ color: "var(--accent)" }}
              >
                عرض الخارطة الذهنية
              </button>
            )}
            <p>
              تنويه هادئ: الأداة تسهّل الوصول إلى النص الرسمي ولا تُصدر حكماً شرعياً؛ في الحالات
              الخاصة يُراجع مكتب المرجع، وللراحلين يُنبّه على مراجعة المرجع الأعلم الحي في مسألة
              البقاء على تقليد الميت.
            </p>
          </div>
        )}
      </div>

      {/* على التابلت والكمبيوتر: المصدر والتنويه ظاهران */}
      <div
        className="mt-5 hidden space-y-2 border-t pt-4 text-xs sm:block"
        style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--text)" }}>
            <ShieldCheck size={14} color="var(--accent)" />
            {fatwa.marja_name}
          </span>
          <span className="flex items-center gap-1.5">
            <BookOpen size={14} />
            {fatwa.source_type} — {fatwa.source_title}
          </span>
          <span>آخر تحقق: {formatDate(fatwa.fetched_at)}</span>
        </div>

        <a
          href={fatwa.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"
          style={{ color: "var(--accent)" }}
        >
          الرابط المباشر للفتوى على الموقع الرسمي
          <ExternalLink size={13} />
        </a>

        <p className="pt-1 leading-relaxed">
          تنويه هادئ: الأداة تسهّل الوصول إلى النص الرسمي ولا تُصدر حكماً شرعياً؛ في الحالات الخاصة
          يُراجع مكتب المرجع، وللراحلين يُنبّه على مراجعة المرجع الأعلم الحي في مسألة البقاء على
          تقليد الميت.
        </p>
      </div>
    </motion.article>
  );
}
