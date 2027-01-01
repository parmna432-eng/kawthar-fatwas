import type { Fatwa } from "@/types/fatwa";

/**
 * بيانات تجريبية للمرحلة 1 فقط لعرض شكل البطاقات والخارطة الذهنية.
 * لا تُعد هذه النصوص فتاوى شرعية ولا تُعتمد كمصدر؛
 * تُستبدل في الإنتاج ببيانات مجلوبة من المصادر الرسمية عبر scripts/ingest.
 */
const DEMO_BASE = {
  content_hash: "demo-only-not-a-fatwa",
  fetched_at: "2026-12-31T00:00:00.000Z",
  verified: false,
  demo: true,
};

export const DEMO_FATWAS: Fatwa[] = [
  {
    ...DEMO_BASE,
    id: "demo-sistani-01",
    marja_id: "sistani",
    marja_name: "السيد علي الحسيني السيستاني",
    marja_status: "living",
    entry_type: "fatwa",
    topic: "الصلاة",
    subtopic: "الوضوء",
    question: "[نموذج عرض] ما حكم الوضوء قبل الصلاة؟",
    answer:
      "[نص تجريبي للواجهة فقط — لا يمثل فتوى رسمية] يُعرض هنا موضع النص الحرفي للفتوى المجلوبة من قسم الاستفتاءات الرسمي، دون أي تعديل أو تلخيص من جانب الأداة، مع ربط كل بطاقة بالرابط المباشر للمصدر وتاريخ آخر تحقق.",
    source_type: "استفتاء",
    source_title: "قسم الاستفتاءات الرسمية — مكتب السيد السيستاني",
    issue_number: "نموذج-١",
    source_url: "https://www.sistani.org/arabic/qa/",
  },
  {
    ...DEMO_BASE,
    id: "demo-alfayadh-01",
    marja_id: "alfayadh",
    marja_name: "الشيخ محمد إسحاق الفياض",
    marja_status: "deceased",
    entry_type: "fatwa",
    topic: "الصوم",
    subtopic: "نيّة الصوم",
    question: "[نموذج عرض] ما حكم نيّة الصوم الواجب؟",
    answer:
      "[نص تجريبي للواجهة فقط — لا يمثل فتوى رسمية] يُعرض هنا موضع النص الحرفي للفتوى الرسمية، ليبقى الحكم منسوباً إلى مكتب المرجع ومُوثّقاً برابط الاستفتاء الأصلي ورقم المسألة. للراحل (قدس سره) يُنبّه على مراجعة المرجع الأعلم الحي في مسألة البقاء على تقليد الميت.",
    source_type: "استفتاء",
    source_title: "الموقع الرسمي لمكتب الشيخ الفياض (قدس سره)",
    issue_number: "نموذج-٢",
    source_url: "https://ar.alfayadh.org/",
  },
  {
    ...DEMO_BASE,
    id: "demo-alnajafy-01",
    marja_id: "alnajafy",
    marja_name: "الشيخ بشير حسين النجفي",
    marja_status: "living",
    entry_type: "fatwa",
    topic: "الطهارة",
    subtopic: "الوضوء",
    question: "[نموذج عرض] ما حكم مسح الرأس في الوضوء؟",
    answer:
      "[نص تجريبي للواجهة فقط — لا يمثل فتوى رسمية] يُعرض هنا موضع النص الحرفي للفتوى المجلوبة من الموقع الرسمي لمكتب الشيخ النجفي مع الرابط المباشر وتاريخ التحقق.",
    source_type: "استفتاء",
    source_title: "الموقع الرسمي لمكتب الشيخ النجفي",
    issue_number: "نموذج-٣",
    source_url: "https://www.alnajafy.com/",
  },
  {
    ...DEMO_BASE,
    id: "demo-alhakeem-01",
    marja_id: "alhakeem",
    marja_name: "السيد محمد سعيد الطباطبائي الحكيم",
    marja_status: "deceased",
    entry_type: "fatwa",
    topic: "المعاملات",
    subtopic: "البيع",
    question: "[نموذج عرض] ما حكم بيع ما لا يملك؟",
    answer:
      "[نص تجريبي للواجهة فقط — لا يمثل فتوى رسمية] يُعرض هنا موضع النص الرسمي المجلوب من قسم الاستفتاءات، مع تنبيه لطيف للمراجع الراحلين بمراجعة المرجع الأعلم الحي في مسألة البقاء على تقليد الميت.",
    source_type: "استفتاء",
    source_title: "قسم الاستفتاءات — مكتب السيد الحكيم (قدس سره)",
    issue_number: "نموذج-٤",
    source_url: "https://www.alhakeem.com/ar/questions",
  },
  {
    ...DEMO_BASE,
    id: "demo-alkhoei-01",
    marja_id: "alkhoei",
    marja_name: "السيد أبو القاسم الموسوي الخوئي",
    marja_status: "deceased",
    entry_type: "fatwa",
    topic: "الطهارة",
    subtopic: "النجاسة",
    question: "[نموذج عرض] ما حكم إزالة النجاسة؟",
    answer:
      "[نص تجريبي للواجهة فقط — لا يمثل فتوى رسمية] يُعرض هنا موضع النص الحرفي من المصدر الرسمي المعتمد، وسيُستبدل عند تشغيل خط الجلب بفتاوى موثّقة من مؤسسة الإمام الخوئي أو من «منهاج الصالحين» بعد المراجعة.",
    source_type: "رسالة عملية",
    source_title: "مؤسسة الإمام الخوئي (قدس سره)",
    issue_number: "نموذج-٥",
    source_url: "https://www.alkhoei.org/",
  },
  {
    ...DEMO_BASE,
    id: "demo-mbsadr-research-01",
    marja_id: "mbsadr",
    marja_name: "السيد الشهيد محمد باقر الصدر",
    marja_status: "deceased",
    entry_type: "research",
    topic: "اقتصاد إسلامي",
    subtopic: "البنك اللاربوي",
    question: "[نموذج عرض] ما محور بحث البنك اللاربوي في الإسلام؟",
    answer:
      "[نص تجريبي للواجهة فقط — لا يمثل بحثاً منشوراً] يُعرض هنا موضع عنوان وملخص البحث العلمي الموثّق من المصدر الرسمي، ويُفرَّق بوضوح بين الأبحاث الفكرية والأصولية وبين الفتاوى العملية.",
    source_type: "بحث علمي",
    source_title: "أرشيف مؤلفات الشهيد الصدر (قدس سره)",
    issue_number: "نموذج-٦",
    source_url: "https://mbsadr.ir/ar/",
  },
];
