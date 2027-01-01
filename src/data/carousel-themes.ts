export interface CarouselTheme {
  id: string;
  name: string;
  bg: string;
  surface: string;
  ink: string;
  accent: string;
  /** لون النص داخل الشارة المميّزة (يُحسب حسب سطوع الـ accent) */
  accentInk: string;
  muted: string;
  border: string;
  isDark: boolean;
}

function luminance(hex: string) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastInk(bg: string) {
  return luminance(bg) > 0.42 ? "#0B0F14" : "#FFFFFF";
}

const raw: Omit<CarouselTheme, "accentInk">[] = [
  {
    id: "navy-orange",
    name: "نيلي وبرتقالي",
    bg: "#FFFFFF",
    surface: "#F6F5FA",
    ink: "#261A66",
    accent: "#EF5F18",
    muted: "#4E467A",
    border: "rgba(38,26,102,0.12)",
    isDark: false,
  },
  {
    id: "ink-royal",
    name: "كحلي وليموني",
    bg: "#0B0F14",
    surface: "#0B1A5C",
    ink: "#FFFFFF",
    accent: "#D4F53C",
    muted: "#C7D2FF",
    border: "rgba(255,255,255,0.18)",
    isDark: true,
  },
  {
    id: "emerald-ivory",
    name: "زمردي وعاجي",
    bg: "#F5F3EE",
    surface: "#FFFFFF",
    ink: "#0F3D34",
    accent: "#C69C6D",
    muted: "#44665E",
    border: "rgba(15,61,52,0.14)",
    isDark: false,
  },
  {
    id: "petrol-amber",
    name: "بترولي وعنبري",
    bg: "#EFF4F5",
    surface: "#FFFFFF",
    ink: "#16324F",
    accent: "#D9822B",
    muted: "#4A6580",
    border: "rgba(22,50,79,0.14)",
    isDark: false,
  },
  {
    id: "olive-paper",
    name: "زيتوني وورقي",
    bg: "#F6F4EF",
    surface: "#FFFFFF",
    ink: "#243429",
    accent: "#6E8B74",
    muted: "#4F6355",
    border: "rgba(36,52,41,0.14)",
    isDark: false,
  },
  {
    id: "midnight-champagne",
    name: "ليلي وذهبي",
    bg: "#10141C",
    surface: "#1A2130",
    ink: "#F4F6FA",
    accent: "#E2B86B",
    muted: "#B9C3D4",
    border: "rgba(244,246,250,0.16)",
    isDark: true,
  },
];

export const CAROUSEL_THEMES: CarouselTheme[] = raw.map((t) => ({
  ...t,
  accentInk: contrastInk(t.accent),
}));

export const DEFAULT_THEME = CAROUSEL_THEMES[0];
