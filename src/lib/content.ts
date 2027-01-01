import type { Fatwa } from "@/types/fatwa";

export const BRAND_NAME = "مركز الكوثر الثقافي";
export const BRAND_SUBTITLE = "منصة فتاوى مراجع النجف الأشرف الموثّقة";

export interface Slide {
  id: string;
  kind: "cover" | "question" | "ruling" | "details" | "source" | "compare";
  title: string;
  body: string;
  badge?: string;
}

export interface BrandKit {
  pageName: string;
  username: string;
  logoDataUrl: string | null;
}

export function formatCheckDate(iso: string) {
  try {
    const d = new Date(iso);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}/${m}/${day}`;
  } catch {
    return iso;
  }
}

export function statusText(f: Fatwa) {
  return f.marja_status === "living" ? "حيّ" : "راحل — للبقاء على تقليده";
}

export function verificationGate(f: Fatwa | null): { allowed: boolean; reason: string } {
  if (!f) return { allowed: false, reason: "لا توجد فتوى محددة للتصدير." };
  if (f.demo) {
    return {
      allowed: true,
      reason: "تجريبي للمعاينة فقط — لا يُعتمد كفتوى شرعية.",
    };
  }
  if (!f.source_url || !/^https?:\/\//.test(f.source_url)) {
    return {
      allowed: false,
      reason: "قفل النشر: لا يوجد رابط موثّق للمصدر الرسمي، يُمنع تصدير بطاقة غير موثّقة.",
    };
  }
  if (!f.verified || !f.source_title || !f.marja_name) {
    return {
      allowed: false,
      reason: "قفل النشر: الفتوى غير موثّقة أو ناقصة الحقول، يُمنع التصدير.",
    };
  }
  return { allowed: true, reason: "" };
}

export function confidenceOf(f: Fatwa): {
  label: string;
  exact: boolean;
} {
  if (f.demo) return { label: "تجريبي للمعاينة فقط — لا يُعتمد", exact: false };
  if (f.verified && f.source_url && f.answer.trim().length > 20) {
    return { label: "مطابقة مباشرة للنص الرسمي", exact: true };
  }
  return { label: "نتيجة مقاربة — يُنصح بالمراجعة اليدوية", exact: false };
}

/** توليد 5 شرائح مترابطة من حقول الفتوى الرسمية فقط دون تأليف حكم */
export function buildSlides(f: Fatwa): Slide[] {
  const slides: Slide[] = [
    {
      id: "cover",
      kind: "cover",
      badge: f.topic,
      title: f.question,
      body: `${f.marja_name} (${statusText(f)})`,
    },
    {
      id: "question",
      kind: "question",
      badge: "السؤال الشرعي",
      title: f.question,
      body: "السؤال كما ورد في المصدر الرسمي دون تعديل.",
    },
    {
      id: "ruling",
      kind: "ruling",
      badge: "الحكم الشرعي",
      title: "النص الرسمي للفتوى",
      body: f.answer,
    },
  ];

  const detailText = f.subtopic
    ? `الموضوع الفرعي: ${f.subtopic} — تُراجع الشروط والاستثناءات في النص الرسمي كاملاً قبل العمل.`
    : "تُراجع الشروط والاستثناءات الواردة في النص الرسمي كاملاً قبل العمل.";
  slides.push({
    id: "details",
    kind: "details",
    badge: "الشروط والتفصيل والاستثناءات",
    title: f.subtopic || "تفاصيل مهمة",
    body:
      f.marja_status === "deceased"
        ? `${detailText} وللراحلين يُنبّه على مراجعة المرجع الأعلم الحي في مسألة البقاء على تقليد الميت.`
        : `${detailText} وفي الحالات الخاصة يُراجع مكتب المرجع.`,
  });

  slides.push({
    id: "source",
    kind: "source",
    badge: "المصدر الرسمي والتحقق",
    title: `${f.source_type} — ${f.source_title}`,
    body: `${f.marja_name} (${statusText(f)})${
      f.issue_number ? ` | رقم المسألة/السؤال: ${f.issue_number}` : ""
    }\nآخر تحقق من المصدر الرسمي: ${formatCheckDate(f.fetched_at)}`,
  });

  return slides;
}

export function buildCompareSlides(a: Fatwa, b: Fatwa): Slide[] {
  return [
    {
      id: "compare-cover",
      kind: "compare",
      badge: "الفرق بين المراجع",
      title: a.question,
      body: `${a.marja_name}  |  ${b.marja_name}`,
    },
    {
      id: "compare-body",
      kind: "compare",
      badge: "مقارنة النص الرسمي",
      title: `${a.marja_name}: ${a.answer}`,
      body: `${b.marja_name}: ${b.answer}\n\nالمصدر: ${a.source_title}${
        a.issue_number ? ` (${a.issue_number})` : ""
      } | ${b.source_title}${b.issue_number ? ` (${b.issue_number})` : ""}\nآخر تحقق: ${formatCheckDate(a.fetched_at)} / ${formatCheckDate(b.fetched_at)}`,
    },
  ];
}

/** سكربت مطابق لحقول الفتوى فقط */
export function buildScript(f: Fatwa) {
  return [
    `السؤال: ${f.question}`,
    `الحكم الشرعي (النص الرسمي): ${f.answer}`,
    f.subtopic ? `التفصيل: الموضوع الفرعي ${f.subtopic}، ويُراجع النص الرسمي كاملاً.` : "",
    `المصدر: ${f.marja_name} (${statusText(f)}) — ${f.source_type}: ${f.source_title}${
      f.issue_number ? `، رقم المسألة/السؤال: ${f.issue_number}` : ""
    }`,
    `آخر تحقق من المصدر الرسمي: ${formatCheckDate(f.fetched_at)}`,
    "تنويه: الأداة تسهّل الوصول إلى النص الرسمي، ولا تُصدر حكماً شرعياً؛ في الحالات الخاصة يُراجع مكتب المرجع.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildCaption(f: Fatwa, brand: BrandKit) {
  const tags = [
    "#فتاوى",
    "#مراجع_النجف",
    `#${f.topic.replace(/\s+/g, "_")}`,
    "#الكوثر_الثقافي",
  ];
  return [
    `${f.question}`,
    "",
    `الجواب من النص الرسمي لـ ${f.marja_name} (${statusText(f)}) — ${f.source_title}${
      f.issue_number ? `، رقم المسألة/السؤال: ${f.issue_number}` : ""
    }.`,
    `آخر تحقق من المصدر الرسمي: ${formatCheckDate(f.fetched_at)}`,
    "",
    "تنويه هادئ: الأداة تسهّل الوصول إلى النص الرسمي، وفي الحالات الخاصة يُراجع مكتب المرجع.",
    brand.username ? brand.username : "",
    tags.join(" "),
  ]
    .filter((line, i) => line !== "" || (i > 0 && i < 9))
    .join("\n");
}
