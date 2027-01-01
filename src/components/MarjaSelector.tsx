"use client";

import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { MARAJI, MARJA_BY_ID } from "@/data/maraji";
import type { Marja, MarjaId, MarjaStatus } from "@/types/fatwa";

interface Props {
  selected: MarjaId | null;
  onSelect: (id: MarjaId) => void;
  tab: MarjaStatus;
  onTabChange: (tab: MarjaStatus) => void;
  compact?: boolean;
}

export function MarjaSelector({ selected, onSelect, tab, onTabChange, compact = false }: Props) {
  const visible: Marja[] = MARAJI.filter((m) => m.status === tab);
  const current = selected ? MARJA_BY_ID[selected] : null;

  return (
    <section className="flex w-full flex-col items-center gap-2.5">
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
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => onTabChange(value)}
              className="relative rounded-full px-5 py-1.5 text-xs font-semibold transition sm:text-sm"
              style={{ color: active ? "#FFFFFF" : "var(--text)" }}
            >
              {active && (
                <motion.span
                  layoutId="marja-tab-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  className="btn-accent absolute inset-0 rounded-full"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {compact ? (
        <button
          type="button"
          onClick={() => {
            const idx = visible.findIndex((m) => m.id === selected);
            const next = visible[(idx + 1) % visible.length];
            if (next) onSelect(next.id);
          }}
          title="اضغط لتبديل المرجع"
          className="glass-chip flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-semibold"
          style={{ color: "var(--text)" }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: current?.accent ?? "var(--accent)" }}
          />
          <span className="max-w-[210px] truncate">{current?.name ?? "اختر المرجع"}</span>
          <span style={{ color: "var(--text-muted)" }}>تبديل</span>
        </button>
      ) : (
        <div className="glass flex w-full flex-wrap items-center justify-center gap-2 rounded-full p-2">
          {visible.map((marja) => {
            const active = selected === marja.id;
            return (
              <button
                key={marja.id}
                type="button"
                onClick={() => onSelect(marja.id)}
                data-active={active}
                aria-pressed={active}
                className="glass-chip flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition hover:scale-[1.02] active:scale-[0.99] sm:text-sm"
                style={{
                  color: active ? "#FFFFFF" : "var(--text)",
                  background: active ? "var(--accent)" : "var(--chip-bg)",
                  borderColor: active ? "var(--accent)" : "var(--glass-border)",
                }}
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ background: active ? "#FFFFFF" : marja.accent }}
                />
                <span>{marja.name}</span>
                {marja.status === "deceased" && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      background: active ? "rgba(255,255,255,0.25)" : "var(--accent-soft)",
                      color: active ? "#FFFFFF" : "var(--accent)",
                    }}
                    title="للبقاء على تقليده"
                  >
                    راحل (قدس سره)
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <p
        className="hidden items-center gap-1.5 text-xs lg:flex"
        style={{ color: "var(--text-muted)" }}
      >
        <Sparkles size={13} color="var(--accent)" />
        <span>
          تُعرض الفتاوى من المصادر الرسمية فقط عبر «باحث الكوثر»، ولا يُنشأ أي حكم شرعي من غير النص الموثّق
        </span>
      </p>
    </section>
  );
}
