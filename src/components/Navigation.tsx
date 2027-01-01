"use client";

import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { SECTIONS, type SectionId } from "@/data/sections";
import { ThemeToggle } from "@/components/ThemeToggle";

interface SidebarProps {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mode: "rail" | "full";
}

export function DesktopSidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  mode,
}: SidebarProps) {
  const isRail = mode === "rail" || collapsed;

  return (
    <aside
      className={`glass fixed inset-y-3 right-3 z-30 hidden flex-col rounded-4xl p-3 md:flex ${
        isRail ? "w-[72px] items-center" : "w-[232px]"
      }`}
      aria-label="التنقل الرئيسي"
    >
      <div
        className={`mb-6 flex items-center gap-2 px-1 pt-2 ${
          isRail ? "justify-center" : "justify-between"
        }`}
      >
        {!isRail && (
          <div className="min-w-0">
            <p className="truncate text-sm font-bold" style={{ color: "var(--text)" }}>
              مركز الكوثر الثقافي
            </p>
            <p className="truncate text-[10px]" style={{ color: "var(--text-muted)" }}>
              منصة فتاوى مراجع النجف الأشرف الموثّقة
            </p>
          </div>
        )}
        {mode === "full" && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? "توسيع الشريط" : "طيّ الشريط إلى أيقونات"}
            aria-label={collapsed ? "توسيع الشريط" : "طيّ الشريط"}
            className="glass-chip grid h-8 w-8 shrink-0 place-items-center rounded-full transition hover:scale-105"
            style={{ color: "var(--text)" }}
          >
            {collapsed ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
          </button>
        )}
      </div>

      <nav className="flex w-full flex-col gap-1.5">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          const isActive = active === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s.id)}
              title={isRail ? s.title : undefined}
              aria-label={s.title}
              aria-current={isActive ? "page" : undefined}
              data-active={isActive}
              className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-semibold transition hover:scale-[1.02] active:scale-[0.99] ${
                isRail ? "justify-center" : ""
              }`}
              style={{
                background: isActive ? "var(--accent-soft)" : "transparent",
                color: "var(--text)",
                border: isActive
                  ? "1px solid var(--accent-border)"
                  : "1px solid transparent",
                boxShadow: isActive ? "inset 3px 0 0 var(--accent)" : undefined,
              }}
            >
              <Icon
                size={19}
                className="shrink-0"
                color={isActive ? "var(--accent)" : "var(--text)"}
              />
              {!isRail && <span>{s.title}</span>}
            </button>
          );
        })}
      </nav>

      {mode === "full" && !collapsed && (
        <div
          className="mt-auto rounded-2xl p-3 text-[11px] leading-relaxed"
          style={{ background: "var(--accent-soft)", color: "var(--text-muted)" }}
        >
          النص الرسمي فقط، بلا اختلاق ولا تأليف للأحكام.
        </div>
      )}

      {mode === "rail" && (
        <div className="mt-auto pt-3">
          <ThemeToggle />
        </div>
      )}
    </aside>
  );
}

interface BottomBarProps {
  active: SectionId;
  onSelect: (id: SectionId) => void;
}

export function MobileTabBar({ active, onSelect }: BottomBarProps) {
  return (
    <nav
      className="glass glass-strong safe-bottom fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-full px-1 pt-1.5 md:hidden"
      aria-label="التنقل السفلي"
    >
      {SECTIONS.map((s) => {
        const Icon = s.icon;
        const isActive = active === s.id;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelect(s.id)}
            aria-current={isActive ? "page" : undefined}
            className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 transition active:scale-95"
            style={{ color: "var(--text)" }}
          >
            <span
              className="grid h-7 w-11 place-items-center rounded-full transition"
              style={{
                background: isActive ? "var(--accent)" : "transparent",
              }}
            >
              <Icon
                size={18}
                strokeWidth={isActive ? 2.4 : 1.9}
                color={isActive ? "#FFFFFF" : "var(--text)"}
              />
            </span>
            <span
              className="text-[10px] font-semibold leading-none"
              style={{ color: isActive ? "var(--accent)" : "var(--text-muted)" }}
            >
              {s.short}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
