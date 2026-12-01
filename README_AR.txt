IB ADVANCED TOOLKIT V10.0 — قائمة IB المطوّرة

التشغيل على Android / Termux أو الكمبيوتر:
1) فك ضغط المجلد ثم افتح الطرفية داخل مجلد IB_ADVANCED_TOOLKIT_V10.
2) نفّذ:
   python3 server.py 8080
3) افتح المتصفح على:
   http://127.0.0.1:8080

أبرز تحديثات V10.0:
- محرك Luau متقدم: يدعم pcall/xpcall/error/assert، coroutine، metatables، varargs (...)، select، unpack، string/table/math/os/bit32، require، loadstring، Type Checking، String Interpolation، CFrame، Vector3، Ray.
- خدمات محاكاة: CoreGui، TweenService، UserInputService، RunService، HttpService (مقيد)، MarketplaceService (بيانات تجريبية).
- تفاعلات حقيقية بالماوس واللمس على الجوال: Connect، MouseButton1Click، InputBegan/Ended، Changed، ChildAdded، AncestryChanged، TextBox تفاعلي.
- فاحص ومستخرج السكربتات (TXT/LUA/LUAU فقط): لصق مباشر أو ملف، يتحقق من صحة بناء Luau، يستخرج الريموتات والروابط والمسارات، ويحذر من الأنماط الخطيرة، دون قبول .rbxl أو .rbxmx.
- أداة فك وتشفير السكربتات: فك ترميز، تنسيق، وتشفير/فك تشفير حقيقي بمفتاح مع فتح النتيجة في المحرر.
- إعدادات مخصصة: العربية والإنجليزية، ألوان التمييز والتوهج والخلفية، الشفافية، حجم الخط، شكل الزوايا، واستعادة الافتراضي.

تحديثات V10.1:
- المشغّل: Executor mode، تشغيل من رابط (Pastebin / GitHub raw) أو ملف أو loadstring(game:HttpGet(url))، وإشعارات بجانب المعاينة.
- تفاعل اللمس والألوان (Tween / UIStroke / InputBegan) وصور rbxassetid عبر الخادم.
- فاحص السكربتات: يستخرج الإشعارات (العنوان/النص/الصورة) ومكتبات الواجهة ومفتاح السكربت.
- المصمم: صورة مرجعية بـ Roblox ID أو رابط، سحب وتكبير بالجوال، وقائمة جاهزة.
- التشغيل: python3 server.py 8091 (مطلوب للروابط والصور).

تحديثات V11.0:
- فك التشفير: وحدة deob.js جديدة (lexer حقيقي): طي العمليات الحسابية الثابتة، فك \ddd و \xHH داخل النصوص فقط، string.char، دمج النصوص، استخراج loadstring("...")()، وفك Base64/Hex/Binary/URL.
- كاشف أنواع التشفير: WeAreDevs, MoonSec, Luraph, IronBrew 2, Prometheus, Hercules, Ironveil, PSU, XHider, 77fuscator, Cypher, Galactic, Goofyscator, Clyde, MoonVeil, LuaObfuscator.
- فك شامل: ثابت + ديناميكي (تشغيل داخل المحاكي والتقاط loadstring والروابط/الـ Webhooks) + تنسيق.
- التنسيق صار آمناً (لا يلمس النصوص/التعليقات ويتحقق أن الكود لم يتغيّر) ويعمل على «النتيجة» بدل المُدخل الأصلي.
- المشغّل: دعم getfenv/_ENV/newproxy وبيئة executor واسعة (hookfunction, getrawmetatable, syn, crypt, appendfile ...) ليعمل VM الخاص بـ WeAreDevs.
- باحث السكربتات: صفحات متعددة (حتى 6)، ترتيب (أحدث/أقدم/مشاهدات/إعجابات)، فلتر العمر (أقدم من شهرين)، مصادر Trending إضافية، وجلب متوازٍ.

تحديثات V12.0:
- صفحة Paste جديدة: الصق النص واحفظه، يعطيك رابط /raw/ID وسطر loadstring(game:HttpGet("...()) جاهز للصق في Delta. (التخزين على السيرفر؛ في Render المجاني قد يُمسح عند إعادة النشر.)
- المحاكي: إصلاح تراكم التابات (Visible مع UIListLayout)، وإصلاح اهتزاز/اختفاء القائمة عند السحب (إحداثيات Input صارت للشاشة)، ودعم Draggable.
- المصمم: مقبض ✥ لتحريك القائمة، ودائرة لتكبيرها، وسكربت الزر يُصدَّر داخل MouseButton1Click، والقائمة المصدّرة قابلة للسحب.
- التشفير v2: يعمل على الـ Executor (بدون اعتماد إجباري على bit32، مفتاح متدرّج، pcall/رسالة خطأ) والفك يتعرف عليه (وعلى v1) تلقائياً.

تحديثات V13.0:
- نسخة احتياطية كاملة (زر في الرئيسية + صفحة Paste + الإعدادات): سكربتاتك + الحافظ + التصاميم + الإعدادات + كل Paste بنفس الـ ID. ارفع الملف بعد إعادة النشر وترجع الروابط.
- مرآة تلقائية داخل المتصفح: لو السيرفر انمسح يسألك المتصفح يرجّع الـ Paste.
- Paste صار بالشاشة الرئيسية. المشغّل فيه زر «🗑 حذف كل شيء».
- جلب من رابط (rscripts / scriptblox raw أو صفحة السكربت / pastebin / github) في المحرر والفاحص والتشفير.
- فحص عميق: يفحص الأصل ونتيجة فك التشفير ويستخرج الروابط والريموتات والمفاتيح والمكتبات.
- استخراج من صورة: تحليل محلي بالبكسل + قراءة النصوص OCR (Tesseract.js) بدون أي مفتاح. 3 أوضاع فقط: برومبت / Blueprint / Luau.
- لحفظ دائم على السيرفر: IB_DB=/data/ib.sqlite3 مع Persistent Disk (مدفوع)، أو استخدم ملف النسخة الاحتياطية.
