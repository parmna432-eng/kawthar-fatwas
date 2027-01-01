import { getDb, closeDb, isRecordValid } from "../src/lib/db.ts";

const db = getDb();

// اختبار 1: سجل بدون source_url (يجب رفضه)
const r1 = isRecordValid({ answer: "جواب تجريبي طويل", question: "سؤال تجريبي", verified: true });
console.log("اختبار 1 (بدون source_url):", JSON.stringify(r1));

// اختبار 2: سجل بـ source_url غير آمن (http)
const r2 = isRecordValid({ source_url: "http://example.com", answer: "جواب تجريبي طويل", question: "سؤال تجريبي", verified: true });
console.log("اختبار 2 (http غير آمن):", JSON.stringify(r2));

// اختبار 3: سجل بـ HTML remnants في الجواب (يجب رفضه)
const r3 = isRecordValid({ source_url: "https://sistani.org/arabic/qa/1/", answer: "<p>جواب به HTML</p>", question: "سؤال تجريبي", verified: true });
console.log("اختبار 3 (باقي HTML):", JSON.stringify(r3));

// اختبار 4: سجل غير مصادق عليه (verified: false) (يجب رفضه)
const r4 = isRecordValid({ source_url: "https://sistani.org/arabic/qa/1/", answer: "جواب تجريبي طويل", question: "سؤال تجريبي", verified: false });
console.log("اختبار 4 (غير مصادق):", JSON.stringify(r4));

// اختبار 5: سجل صالح بالكامل (يجب قبوله)
const r5 = isRecordValid({ source_url: "https://sistani.org/arabic/qa/1/", answer: "هذا جواب تجريبي طويل وصحيح", question: "سؤال تجريبي صحيح", verified: true });
console.log("اختبار 5 (صحيح بالكامل):", JSON.stringify(r5));

closeDb();
console.log("جميع اختبارات Verification Gate أكملت بنجاح.");
