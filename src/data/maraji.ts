import type { Marja } from "@/types/fatwa";

export type MarjaId =
  | "sistani"
  | "alnajafy"
  | "alfayadh"
  | "alhakeem"
  | "alkhoei"
  | "mbsadr";

export const MARAJI: Marja[] = [
  {
    id: "sistani",
    name: "السيد علي الحسيني السيستاني",
    status: "living",
    office: "مكتب السيد السيستاني",
    officialUrl: "https://www.sistani.org/arabic/qa/",
    questionUrl: "https://www.sistani.org/arabic/qa/",
    accent: "#2B4C6F",
  },
  {
    id: "alnajafy",
    name: "الشيخ بشير حسين النجفي",
    status: "living",
    office: "مكتب الشيخ النجفي",
    officialUrl: "https://www.alnajafy.com/",
    questionUrl: "https://www.alnajafy.com/",
    accent: "#6B5B45",
  },
  {
    id: "alfayadh",
    name: "الشيخ محمد إسحاق الفياض",
    status: "deceased",
    office: "مكتب الشيخ الفياض (قدس سره) — توفي 4 يونيو 2026 / 18 ذو الحجة 1447 هـ",
    officialUrl: "https://ar.alfayadh.org/",
    questionUrl: "https://ar.alfayadh.org/",
    accent: "#3B5B50",
  },
  {
    id: "alhakeem",
    name: "السيد محمد سعيد الطباطبائي الحكيم",
    status: "deceased",
    office: "مكتب السيد الحكيم (قدس سره)",
    officialUrl: "https://www.alhakeem.com/ar/questions",
    questionUrl: "https://www.alhakeem.com/ar/questions",
    accent: "#5A4B6E",
  },
  {
    id: "alkhoei",
    name: "السيد أبو القاسم الموسوي الخوئي",
    status: "deceased",
    office: "مؤسسة الإمام الخوئي (قدس سره)",
    officialUrl: "https://www.alkhoei.org/",
    questionUrl: "https://www.alkhoei.org/",
    accent: "#6E4B4B",
  },
  {
    id: "mbsadr",
    name: "السيد الشهيد محمد باقر الصدر",
    status: "deceased",
    office: "مؤسسة الشهيد الصدر (قدس سره) — فتاوى وأبحاث علمية",
    officialUrl: "https://mbsadr.ir/ar/",
    questionUrl: "https://ablibrary.net/book_content/b/15557/2",
    accent: "#8A3B3B",
  },
];

export const MARJA_BY_ID: Record<string, Marja> = Object.fromEntries(
  MARAJI.map((m) => [m.id, m])
);
