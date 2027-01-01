import {
  Sparkles,
  BookOpen,
  Scale,
  Clapperboard,
  Bookmark,
  type LucideIcon,
} from "lucide-react";

export type SectionId = "ask" | "library" | "compare" | "content" | "saved";

export interface SectionDef {
  id: SectionId;
  title: string;
  short: string;
  icon: LucideIcon;
}

export const SECTIONS: SectionDef[] = [
  { id: "ask", title: "اسأل", short: "اسأل", icon: Sparkles },
  { id: "library", title: "المكتبة", short: "المكتبة", icon: BookOpen },
  { id: "compare", title: "مقارنة", short: "مقارنة", icon: Scale },
  { id: "content", title: "المحتوى", short: "المحتوى", icon: Clapperboard },
  { id: "saved", title: "المحفوظات", short: "المحفوظات", icon: Bookmark },
];

export const CHAPTERS = [
  "الطهارة",
  "الصلاة",
  "الصوم",
  "الخمس",
  "المعاملات",
  "الأحكام الشخصية",
  "الوصايا والمواريث",
  "الجهاد والأمر بالمعروف",
  "أبحاث علمية",
  "الفتاوى الواضحة — تراث الشهيد الصدر (جزء 16)",
];
