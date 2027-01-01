/** تطبيع النص العربي للبحث في FTS5: إزالة التشكيل، توحيد الألف/الياء/التاء المربوطة */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670]/g, "") // إزالة التشكيل وحركات التجويد
    .replace(/[أإآ]/g, "ا") // توحيد الألف
    .replace(/ى/g, "ي") // توحيد الياء المنقوطة
    .replace(/ة/g, "ه") // توحيد التاء المربوطة
    .replace(/[\u061B\u061C\u061D\u061E\u061F\u200C\u200D\u200E\u200F]/g, "") // علامات ترقيم عربية خفية
    .replace(/\s+/g, " ") //壓縮 المسافات
    .trim()
    .toLowerCase();
}
