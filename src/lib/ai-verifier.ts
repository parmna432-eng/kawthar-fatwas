import { GoogleGenerativeAI } from "@google/generative-ai";

export async function verifyFatwaWithAI(
  apiKey: string,
  userQuery: string,
  officialQuestion: string,
  officialAnswer: string,
  marjaName: string
): Promise<{ match: boolean; summary: string; confidence: string }> {
  if (!apiKey) {
    throw new Error("مفتاح الـ API غير متوفر. الرجاء إدخاله في الإعدادات.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const prompt = `أنت مساعد دقيق لـ «مركز الكوثر الثقافي». مهمتك الوحيدة هي التدقيق والمقارنة (Strict Verification).
ممنوع منعاً باتاً تأليف أي حكم شرعي أو الاعتماد على الذاكرة. 
المرجع: ${marjaName}
النص الرسمي المعتمد:
سؤال: ${officialQuestion}
جواب: ${officialAnswer}

سؤال المستخدم: ${userQuery}

أجب بصيغة JSON فقط بالتنسيق التالي بدون أي نص إضافي:
{
  "match": true أو false (هل سؤال المستخدم مطابق أو يدور حول نفس مسألة النص الرسمي؟),
  "summary": "خلاصة سريعة جداً وهادئة تؤكد الحكم من النص الرسمي (لا تزد شيئاً من عندك)",
  "confidence": "عالية جداً | متوسطة | ضعيفة"
}`;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    if (!text) throw new Error("استجابة فارغة من النموذج");
    
    const clean = text.replace(/```json/g, "").replace(/```/g, "").trim();
    return JSON.parse(clean);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error("خطأ في التحقق عبر الذكاء الاصطناعي: " + msg);
  }
}
