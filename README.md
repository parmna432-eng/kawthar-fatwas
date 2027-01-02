# مركز الكوثر الثقافي
**منصة فتاوى مراجع النجف الأشرف الموثّقة**

تطبيق ويب عربي (`RTL`) يجمع نصوص الفتاوى والأبحاث من مصادرها الرسمية، ويعرضها ببطاقات إلكترونية موثّقة وخارطة ذهنية، مع استوديو لتحويل السؤال والجواب إلى **سكربت نصّي وبطاقات صور PNG فقط** (لا يُولَّد فيديو أو صوت داخل الموقع إطلاقاً).

> **المبدأ الأهم:** لا يُؤلَّف أي حكم شرعي من غير النص الرسمي. كل بطاقة مرتبطة باسم المرجع وحالته (`حيّ` / `راحل`) والمصدر الرسمي ورقم المسألة والرابط المباشر وتاريخ آخر تحقق. وعند غياب فتوى مطابقة يعتذر النظام ويوجّه إلى مكتب المرجع الرسمي.

## التشغيل المحلي
```bash
npm install
npm run dev
```
افتح `http://localhost:3000`.

## تحديث البيانات
```bash
npm run ingest        # جلب وتحديث data/kawthar-fatwas.db من المصادر الرسمية
npm run ingest:all    # جلب جميع استفتاءات المراجع (السيستاني، النجفي، الحكيم، الفياض) كاملة
npm run export:data   # تصدير السجلات الموثّقة إلى public/data/fatwas.json
```
يُحترم `robots.txt` مع فاصل زمني 1–2 ثانية وبصمة `content_hash` (SHA-256) لاكتشاف تغيّر النص الرسمي.

## النشر المجاني على GitHub Pages (بدون خادم خارجي)
الموقع يُنشر كـ **Static Export** على `https://parmna432-eng.github.io/kawthar-fatwas/`:
1. عند كل `push` على `main` يشغّل `.github/workflows/deploy.yml`: `npm ci` ← `npm run export:data` ← `GITHUB_PAGES=true npm run build` ← رفع `out/`.
2. في مستودع GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. تُقرأ `public/data/fatwas.json` داخل المتصفح مع بحث عربي مطبّع فوري، بلا خادم أو تكلفة.
4. للتحديث: `npm run ingest && npm run export:data` ثم `git add . && git commit && git push`.

## بنية مختصرة

| المسار | الوظيفة |
|---|---|
| `data/kawthar-fatwas.db` | قاعدة SQLite + FTS5 الموثّقة (للتحديث المحلي) |
| `public/data/fatwas.json` | البيانات الثابتة المُصدَّرة للنشر على GitHub Pages |
| `data/maraji.config.json` | إعدادات المراجع وسياسة الجلب |
| `scripts/ingest/` | محوّلات الجلب من المواقع الرسمية |
| `scripts/export-static.js` | تصدير السجلات الموثّقة إلى JSON |
| `server-api/` | معالجات `/api/fatwas` و`/api/search` للاستخدام المحلي |
| `src/components/` | الواجهة، الخارطة الذهنية، استوديو المحتوى |
| `AGENTS.md` | مواصفات المشروع وخطة التنفيذ |
