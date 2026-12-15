/**
 * Strings for the graphical app (`sightline ui` / `sightline serve`).
 *
 * Two languages: English and Persian. The CLI never uses this file — terminal output stays
 * English only, by design, so logs and CI output are stable and copy-pasteable.
 */

export type Lang = 'en' | 'fa';

type Strings = Record<string, string>;

export const EN: Strings = {
  'app.title': 'Sightline — website audit',
  'app.name': 'Sightline',
  'app.tagline': 'SEO audit, project rules and reports',
  'lang.label': 'Language',
  'lang.en': 'English',
  'lang.fa': 'فارسی',

  'nav.audit': 'Audit',
  'nav.rules': 'Project rules',
  'nav.about': 'What it checks',

  'hero.title': 'Every detail. Audited.',
  'hero.lead': 'SEO, indexability rules, robots.txt, sitemap and structured data — in one place, with a report that explains what is wrong, why it matters and how to fix it.',
  'url.label': 'Website address',
  'url.placeholder': 'e.g. http://localhost:3000 or example.com',
  'btn.audit': 'Run audit',
  'btn.rulesAudit': 'Audit with project rules',
  'btn.cancel': 'Cancel',
  'btn.newAudit': 'New audit',
  'btn.retry': 'Try again',

  'modules.title': 'What to check',
  'modules.seo': 'SEO',
  'modules.rules': 'Project rules',
  'modules.links': 'Links',
  'modules.website': 'Website health',
  'modules.security': 'Security',
  'modules.cloudflare': 'Cloudflare & DNS',
  'modules.hreflang': 'Hreflang',
  'modules.secrets': 'Exposed secrets',

  'options.title': 'Options',
  'options.pages': 'Pages to crawl',
  'options.links': 'Links to check',
  'options.config': 'Project config',
  'options.configHelp': 'Leave empty for the built-in Pishkan preset, or give a path such as ./sightline.config.mjs.',

  'rules.title': 'Pishkan rules',
  'rules.lead': 'The preset that ships with this tool for the Pishkan project. The public pages must stay indexable, the private areas must stay out of Google, and /login and /register must never be blocked.',
  'rules.public': 'Public pages — must be indexable',
  'rules.private': 'Private pages — must be noindex',
  'rules.robotsDisallow': 'robots.txt must disallow',
  'rules.robotsAllow': 'robots.txt must never disallow',
  'rules.sitemapInclude': 'Sitemap must include',
  'rules.sitemapExclude': 'Sitemap must exclude',
  'rules.schema': 'Required structured data',
  'rules.loading': 'Reading the preset…',
  'rules.error': 'Could not read the preset.',

  'progress.title': 'Auditing',
  'progress.starting': 'Starting…',

  'report.score': 'Overall score',
  'report.good': 'Good',
  'report.needsWork': 'Needs work',
  'report.poor': 'Poor',
  'report.rulesPass': 'All project rules pass',
  'report.rulesFail': '{n} project rule(s) failed',
  'report.rulesWarn': '{n} warning(s)',
  'report.categories': 'At a glance',
  'report.details': 'Findings',
  'report.filterAll': 'All',
  'report.filterIssues': 'Issues',
  'report.filterPassed': 'Passed',
  'report.current': 'Current',
  'report.why': 'Why it matters',
  'report.fix': 'How to fix',
  'report.pages': 'Pages with problems',
  'report.empty': 'No issue in this section.',
  'report.meta': '{pass} passed · {warn} warnings · {fail} failed',
  'report.audited': '{n} area(s) audited',
  'report.exportHtml': 'HTML report',
  'report.exportJson': 'JSON',
  'report.exportMd': 'Markdown',
  'report.downloaded': 'Saved.',

  // --- charts ---
  'charts.title': 'Charts',
  'charts.byArea': 'Score by area',
  'charts.byStatus': 'Findings by status',
  'charts.mix': 'Pass / warning / failure mix',
  'charts.legendPass': 'Passed',
  'charts.legendWarn': 'Warnings',
  'charts.legendFail': 'Failed',

  // --- AI ---
  'ai.title': 'AI analysis',
  'ai.lead': 'A plain-language read of this report: what to fix first, what is quick, what the risk is.',
  'ai.run': 'Analyse with AI',
  'ai.running': 'Analysing…',
  'ai.ask': 'Ask about this report',
  'ai.askPlaceholder': 'e.g. which private pages are exposed? or what do I fix first?',
  'ai.send': 'Ask',
  'ai.sending': 'Thinking…',
  'ai.local': 'Built-in analyser (free, offline)',
  'ai.ollama': 'Ollama on this computer (free)',
  'ai.openai': 'OpenAI (needs a key)',
  'ai.custom': 'Custom OpenAI-compatible endpoint',
  'ai.status': 'Provider: {p} · model: {m}',
  'ai.offline': 'Runs on this computer, nothing is uploaded.',
  'ai.needsKey': 'No key found in {key}. The built-in analyser will answer instead.',
  'ai.fallback': 'The model was unavailable, so this answer came from the built-in analyser.',
  'ai.suggest1': 'What should I fix first?',
  'ai.suggest2': 'Which private pages are exposed?',
  'ai.suggest3': 'Is robots.txt and the sitemap correct?',
  'ai.suggest4': 'Which structured data is missing?',


  'status.pass': 'Passed',
  'status.warn': 'Warning',
  'status.fail': 'Failed',
  'status.info': 'Info',

  'error.title': 'The audit could not finish',
  'error.url': 'Enter a website address first.',
  'error.connection': 'The report could not be saved.',

  'footer.note': 'The command line stays in English on purpose. This page is self-contained and works offline.',
  'footer.theme': 'Report style',

  'cat.rules': 'Project rules',
  'cat.seo': 'SEO',
  'cat.links': 'Links',
  'cat.website': 'Website health',
  'cat.performance': 'Performance',
  'cat.hreflang': 'Hreflang',
  'cat.cloudflare': 'Cloudflare & DNS',
  'cat.security': 'Security',
  'cat.secrets': 'Exposed secrets',
  'cat.coverage': 'Code coverage',
  'cat.mobile': 'iPhone & iPad',
  'cat.memory': 'Memory leaks',
  'cat.lighthouse': 'Lighthouse',
};

export const FA: Strings = {
  'app.title': 'دیده‌بان — بررسی سایت',
  'app.name': 'دیده‌بان',
  'app.tagline': 'بررسی سئو، قوانین پروژه و گزارش',
  'lang.label': 'زبان',
  'lang.en': 'English',
  'lang.fa': 'فارسی',

  'nav.audit': 'بررسی',
  'nav.rules': 'قوانین پروژه',
  'nav.about': 'چه چیزهایی بررسی می‌شود',

  'hero.title': 'هر جزئیات. بررسی‌شده.',
  'hero.lead': 'سئو، قواعد ایندکس‌شدن، robots.txt، نقشه سایت و داده‌های ساختاریافته — همه در یک جا، با گزارشی که می‌گوید چه مشکلی هست، چرا مهم است و چطور برطرف می‌شود.',
  'url.label': 'آدرس سایت',
  'url.placeholder': 'مثلاً http://localhost:3000 یا example.com',
  'btn.audit': 'شروع بررسی',
  'btn.rulesAudit': 'بررسی با قوانین پروژه',
  'btn.cancel': 'لغو',
  'btn.newAudit': 'بررسی تازه',
  'btn.retry': 'تلاش دوباره',

  'modules.title': 'چه چیزهایی بررسی شود',
  'modules.seo': 'سئو',
  'modules.rules': 'قوانین پروژه',
  'modules.links': 'لینک‌ها',
  'modules.website': 'سلامت سایت',
  'modules.security': 'امنیت',
  'modules.cloudflare': 'کلادفلر و DNS',
  'modules.hreflang': 'hreflang',
  'modules.secrets': 'کلیدهای افشاشده',

  'options.title': 'تنظیمات',
  'options.pages': 'تعداد صفحه برای خزش',
  'options.links': 'تعداد لینک برای بررسی',
  'options.config': 'فایل قوانین پروژه',
  'options.configHelp': 'خالی بگذارید تا قوانین آماده پیشکان استفاده شود، یا مسیری مثل ./sightline.config.mjs بنویسید.',

  'rules.title': 'قوانین پیشکان',
  'rules.lead': 'قواعد آماده‌ای که برای پروژه پیشکان در این ابزار تعبیه شده است. صفحه‌های عمومی باید قابل ایندکس بمانند، بخش‌های خصوصی باید از گوگل بیرون بمانند و /login و /register هرگز نباید مسدود شوند.',
  'rules.public': 'صفحه‌های عمومی — باید ایندکس شوند',
  'rules.private': 'صفحه‌های خصوصی — باید noindex باشند',
  'rules.robotsDisallow': 'robots.txt باید مسدود کند',
  'rules.robotsAllow': 'robots.txt هرگز نباید مسدود کند',
  'rules.sitemapInclude': 'نقشه سایت باید داشته باشد',
  'rules.sitemapExclude': 'نقشه سایت نباید داشته باشد',
  'rules.schema': 'داده ساختاریافته لازم',
  'rules.loading': 'در حال خواندن قوانین…',
  'rules.error': 'خواندن قوانین ممکن نشد.',

  'progress.title': 'در حال بررسی',
  'progress.starting': 'شروع…',

  'report.score': 'امتیاز کلی',
  'report.good': 'خوب',
  'report.needsWork': 'نیازمند بهبود',
  'report.poor': 'ضعیف',
  'report.rulesPass': 'همه قوانین پروژه رعایت شده است',
  'report.rulesFail': '{n} قانون پروژه رعایت نشده است',
  'report.rulesWarn': '{n} هشدار',
  'report.categories': 'یک نگاه کلی',
  'report.details': 'یافته‌ها',
  'report.filterAll': 'همه',
  'report.filterIssues': 'مشکلات',
  'report.filterPassed': 'سالم',
  'report.current': 'وضعیت فعلی',
  'report.why': 'چرا مهم است',
  'report.fix': 'روش اصلاح',
  'report.pages': 'صفحه‌های دارای مشکل',
  'report.empty': 'در این بخش مشکلی پیدا نشد.',
  'report.meta': '{pass} سالم · {warn} هشدار · {fail} خطا',
  'report.audited': '{n} بخش بررسی شد',
  'report.exportHtml': 'گزارش HTML',
  'report.exportJson': 'JSON',
  'report.exportMd': 'Markdown',
  'report.downloaded': 'ذخیره شد.',

  // --- charts ---
  'charts.title': 'نمودارها',
  'charts.byArea': 'امتیاز هر بخش',
  'charts.byStatus': 'ترکیب یافته‌ها',
  'charts.mix': 'نسبت سالم، هشدار و خطا',
  'charts.legendPass': 'سالم',
  'charts.legendWarn': 'هشدار',
  'charts.legendFail': 'خطا',

  // --- AI ---
  'ai.title': 'تحلیل هوش مصنوعی',
  'ai.lead': 'خوانش سادهٔ همین گزارش: اول چه چیزی را درست کنیم، چه چیزی سریع درست می‌شود و ریسک اصلی چیست.',
  'ai.run': 'تحلیل با هوش مصنوعی',
  'ai.running': 'در حال تحلیل…',
  'ai.ask': 'از این گزارش بپرس',
  'ai.askPlaceholder': 'مثلاً کدام صفحه‌های خصوصی افشا شده‌اند؟ یا اول چه کاری انجام دهم؟',
  'ai.send': 'بپرس',
  'ai.sending': 'در حال فکر کردن…',
  'ai.local': 'تحلیل‌گر داخلی (رایگان، بدون اینترنت)',
  'ai.ollama': 'اولاما روی همین رایانه (رایگان)',
  'ai.openai': 'OpenAI (نیازمند کلید)',
  'ai.custom': 'سرویس سازگار با OpenAI (دلخواه)',
  'ai.status': 'سرویس: {p} · مدل: {m}',
  'ai.offline': 'روی همین رایانه اجرا می‌شود؛ چیزی به بیرون فرستاده نمی‌شود.',
  'ai.needsKey': 'کلیدی در {key} پیدا نشد؛ تحلیل‌گر داخلی پاسخ می‌دهد.',
  'ai.fallback': 'مدل در دسترس نبود، بنابراین این پاسخ از تحلیل‌گر داخلی آمده است.',
  'ai.suggest1': 'اول چه چیزی را درست کنم؟',
  'ai.suggest2': 'کدام صفحه‌های خصوصی افشا شده‌اند؟',
  'ai.suggest3': 'robots.txt و نقشهٔ سایت درست هستند؟',
  'ai.suggest4': 'چه دادهٔ ساختاریافته‌ای کم است؟',


  'status.pass': 'سالم',
  'status.warn': 'هشدار',
  'status.fail': 'خطا',
  'status.info': 'اطلاع',

  'error.title': 'بررسی کامل نشد',
  'error.url': 'اول آدرس سایت را وارد کنید.',
  'error.connection': 'ذخیره گزارش ممکن نشد.',

  'footer.note': 'خروجی خط فرمان عمداً فقط انگلیسی است. این صفحه مستقل است و بدون اینترنت هم کار می‌کند.',
  'footer.theme': 'سبک گزارش',

  'cat.rules': 'قوانین پروژه',
  'cat.seo': 'سئو',
  'cat.links': 'لینک‌ها',
  'cat.website': 'سلامت سایت',
  'cat.performance': 'سرعت بارگذاری',
  'cat.hreflang': 'hreflang',
  'cat.cloudflare': 'کلادفلر و DNS',
  'cat.security': 'امنیت',
  'cat.secrets': 'کلیدهای افشاشده',
  'cat.coverage': 'پوشش کد',
  'cat.mobile': 'آیفون و آی‌پد',
  'cat.memory': 'نشتی حافظه',
  'cat.lighthouse': 'لایت‌هاوس',
};

export const STRINGS: Record<Lang, Strings> = { en: EN, fa: FA };

/**
 * A one-line Persian meaning for a finding, chosen by check id.
 *
 * The engine's technical lines (title, detail, the exact current value) stay in English on purpose:
 * they contain selectors, URLs and header names that must be copied verbatim. This adds the
 * Persian explanation next to them so the GUI reads as bilingual.
 */
export const FA_HINTS: { match: string | string[]; text: string }[] = [
  { match: 'pfx:rules.robots.disallow.', text: 'یک مسیر خصوصی در robots.txt مسدود نشده؛ ربات‌ها می‌توانند آن را بخزند.' },
  { match: 'pfx:rules.robots.allow.', text: 'یک صفحه عمومی در robots.txt مسدود شده؛ باید برداشته شود تا در گوگل دیده شود.' },
  { match: 'pfx:rules.robots.sitemap', text: 'نقشه سایت در robots.txt معرفی نشده است.' },
  { match: 'pfx:rules.robots.present', text: 'فایل robots.txt در دسترس نیست یا محتوای درست ندارد.' },
  { match: 'pfx:rules.sitemap.include.', text: 'این صفحه عمومی در نقشه سایت نیست.' },
  { match: 'pfx:rules.sitemap.private', text: 'نشانی خصوصی در نقشه سایت آمده؛ باید حذف شود.' },
  { match: 'pfx:rules.sitemap.absolute', text: 'همه نشانی‌های نقشه سایت باید کامل (https://…) باشند.' },
  { match: 'pfx:rules.sitemap.slashes', text: 'یکدست نبودن اسلش پایانی در نقشه سایت.' },
  { match: 'pfx:rules.sitemap.present', text: 'نقشه سایت در دسترس نیست یا XML معتبر نیست.' },
  { match: 'inc:.reachable', text: 'این صفحه باز نمی‌شود؛ بقیه قواعد آن قابل بررسی نیست.' },
  { match: 'inc:.indexable', text: 'این صفحه عمومی نباید noindex باشد و نباید در robots.txt مسدود شود.' },
  { match: 'inc:.noindex', text: 'این صفحه خصوصی است و باید noindex بفرستد تا از نتایج گوگل بیرون بماند.' },
  { match: 'inc:.schema-parse', text: 'کد JSON-LD این صفحه معتبر نیست و کامل نادیده گرفته می‌شود.' },
  { match: 'inc:.schema-fields', text: 'نوع داده ساختاریافته‌ای که در صفحه آمده، فیلدهای اجباری‌اش را ندارد.' },
  { match: 'inc:.schema.rec.', text: 'این نوع صفحه بهتر است داده ساختاریافته تکمیلی هم داشته باشد (برای نتایج غنی‌تر).' },
  { match: 'inc:.schema.', text: 'داده ساختاریافتهٔ لازمِ این نوع صفحه در آن پیدا نشد.' },
  { match: 'inc:.title.', text: 'متن عنوان صفحه با قاعده پروژه هم‌خوان نیست.' },
  { match: 'inc:.desc.', text: 'توضیحات متای صفحه با قاعده پروژه هم‌خوان نیست.' },
  { match: 'pfx:seo.title', text: 'عنوان صفحه مهم‌ترین بخش نتیجه جستجو است؛ باید یکتا و بین ۳۰ تا ۶۰ نویسه باشد.' },
  { match: 'pfx:seo.description', text: 'توضیحات متا همان متنی است که زیر عنوان در گوگل دیده می‌شود.' },
  { match: 'pfx:seo.h1', text: 'هر صفحه باید یک تیتر اصلی یکتا داشته باشد.' },
  { match: 'pfx:seo.headings', text: 'ترتیب تیترها نباید سطح‌ها را جا بیندازد.' },
  { match: 'pfx:seo.canonical', text: 'نسخه اصلی نشانی صفحه باید با تگ canonical مشخص شود.' },
  { match: 'pfx:seo.indexable', text: 'این صفحه noindex است؛ اگر عمومی است باید برداشته شود.' },
  { match: 'pfx:seo.robots', text: 'robots.txt جایی است که بخش‌های خصوصی از خزنده‌ها پنهان می‌شوند.' },
  { match: 'pfx:seo.schema', text: 'داده ساختاریافته (JSON-LD) چیزی است که گوگل برای نتایج غنی می‌خواند.' },
  { match: ['pfx:seo.sitemap', 'pfx:seo.in-sitemap'], text: 'نقشه سایت به گوگل می‌گوید چه صفحه‌هایی عمومی است.' },
  { match: 'pfx:seo.alt', text: 'متن جایگزین تصویر برای دسترس‌پذیری و جستجوی تصویر لازم است.' },
  { match: 'pfx:seo.lang', text: 'زبان صفحه باید در تگ html اعلام شود.' },
  { match: 'pfx:seo.content', text: 'صفحه‌های کم‌محتوا کمتر دیده می‌شوند.' },
  { match: ['pfx:seo.og', 'pfx:seo.twitter'], text: 'این تگ‌ها ظاهر لینک سایت در شبکه‌های اجتماعی را می‌سازند.' },
  { match: 'pfx:seo.dup', text: 'محتوای تکراری در چند صفحه، اعتماد گوگل را کم می‌کند.' },
  { match: 'pfx:seo.crawl', text: 'وضعیت صفحه‌های داخلی در خزش.' },
  { match: 'pfx:seo.url', text: 'نشانی خوانا و یکدست بهتر رتبه می‌گیرد.' },

  // --- engine categories beyond SEO / rules ---
  { match: 'pfx:quality.', text: 'نشانه‌های محتوای کم‌ارزش: متن تکراری یا صفحهٔ نازک، اعتماد گوگل را کم می‌کند.' },
  { match: 'pfx:links.count', text: 'تعداد لینک‌های پیدا‌شده در خزش.' },
  { match: 'pfx:links.broken-internal', text: 'لینک داخلی شکسته؛ کاربر و خزنده به صفحهٔ ناموجود می‌رسند.' },
  { match: 'pfx:links.broken-external', text: 'لینک بیرونی شکسته؛ اعتماد و تجربهٔ کاربر را کم می‌کند.' },
  { match: 'pfx:links.redirects', text: 'لینک داخلی که اول ریدایرکت می‌شود؛ مستقیم به مقصد وصلش کنید.' },
  { match: 'pfx:links.empty', text: 'لینک خالی یا جای‌نگهدار (#) که کاری انجام نمی‌دهد.' },
  { match: 'pfx:links.text', text: 'لینک بدون متن خوانا؛ برای کاربر صفحه‌خوان و سئو مشکل‌ساز است.' },
  { match: 'pfx:links.noopener', text: 'لینکی که در تب تازه باز می‌شود باید rel="noopener" داشته باشد.' },
  { match: 'pfx:links.http', text: 'لینک ناامن http؛ باید https شود.' },
  { match: 'pfx:web.status', text: 'کد وضعیت HTTP صفحهٔ اصلی؛ باید ۲۰۰ باشد.' },
  { match: 'pfx:web.redirects', text: 'زنجیرهٔ ریدایرکت؛ هر پرش، سرعت و رتبه را کم می‌کند.' },
  { match: 'pfx:web.https', text: 'سایت باید روی HTTPS سرو شود.' },
  { match: 'pfx:web.https-redirect', text: 'نسخهٔ http باید به https هدایت شود.' },
  { match: 'pfx:web.h.', text: 'هدر امنیتی HTTP؛ از حملات رایج مرورگر جلوگیری می‌کند.' },
  { match: 'pfx:web.compression', text: 'فشرده‌سازی متن (gzip/br) حجم انتقال را کم می‌کند.' },
  { match: 'pfx:web.cache', text: 'تنظیم کش برای HTML؛ نبودنش سرعت بازدید تکراری را کم می‌کند.' },
  { match: 'pfx:web.http3', text: 'پشتیبانی از HTTP/3 سرعت اتصال را بهتر می‌کند.' },
  { match: 'pfx:web.ttfb', text: 'زمان پاسخ سرور؛ عدد بالا یعنی سرور کند است.' },
  { match: 'pfx:web.doctype', text: 'صفحه باید doctype استاندارد HTML5 داشته باشد.' },
  { match: 'pfx:web.charset', text: 'اعلام کدگذاری نویسه‌ها (UTF-8) لازم است تا متن درست نمایش داده شود.' },
  { match: 'pfx:web.html-size', text: 'حجم HTML صفحه؛ سنگینی زیاد سرعت را کم می‌کند.' },
  { match: 'pfx:web.blocking', text: 'اسکریپت مسدودکنندهٔ رندر، نمایش صفحه را عقب می‌اندازد.' },
  { match: 'pfx:sec.', text: 'بررسی امنیتی؛ این مورد سطح حمله را کم می‌کند.' },

  // --- the manual checklist codes ---
  { match: 'pfx:SEO-01', text: 'صفحهٔ اصلی باید برای موتورهای جستجو قابل ایندکس باشد.' },
  { match: 'pfx:SEO-02', text: 'عنوان و توضیحات متا باید تنظیم شده و طول درست داشته باشند.' },
  { match: 'pfx:SEO-03', text: 'robots.txt و نقشهٔ سایت باید منتشر شده باشند.' },
  { match: 'pfx:SEO-04', text: 'نشانی canonical باید به نسخهٔ اصلی صفحه اشاره کند.' },
  { match: 'pfx:SEO-05', text: 'دادهٔ ساختاریافته باید معتبر باشد.' },
  { match: 'pfx:SEO-06', text: 'پیش‌نمایش اشتراک‌گذاری در شبکه‌های اجتماعی باید درست دیده شود.' },
  { match: 'pfx:LNK-01', text: 'هیچ لینک داخلی شکسته‌ای نباشد.' },
  { match: 'pfx:LNK-02', text: 'لینک‌های بیرونی باید باز شوند.' },
  { match: 'pfx:LNK-03', text: 'لینک‌های داخلی نباید از مسیر ریدایرکت بگذرند.' },
  { match: 'pfx:LNK-04', text: 'صفحهٔ ۴۰۴ اختصاصی و راهنما داشته باشید.' },
  { match: 'pfx:SEC-01', text: 'سایت باید HTTPS باشد و http به https هدایت شود.' },
  { match: 'pfx:SEC-02', text: 'گواهی TLS باید معتبر و نزدیک به انقضا نباشد.' },
  { match: 'pfx:SEC-03', text: 'محتوای ناامن (mixed content) در صفحهٔ https نباشد.' },
  { match: 'pfx:SEC-04', text: 'هدرهای امنیتی باید تنظیم شده باشند.' },
  { match: 'pfx:SEC-05', text: 'نشانی‌های مدیریتی، staging و دیباگ نباید عمومی باشند.' },
  { match: 'pfx:SEC-06', text: 'Content-Security-Policy باید جلوی تزریق اسکریپت را بگیرد.' },
  { match: 'pfx:SEC-07', text: 'هیچ زیردامنه‌ای نباید قابل تصاحب (takeover) باشد.' },
  { match: 'pfx:SEC-08', text: 'ایمیل دامنه نباید قابل جعل باشد (SPF/DMARC).' },
  { match: 'pfx:SEC-09', text: 'راه ارتباطی امنیتی (security.txt) منتشر شود.' },
  { match: 'pfx:SEC-12', text: 'هیچ کلید یا رمزی در سایت و اسکریپت‌ها افشا نشود.' },
  { match: 'pfx:SEC-13', text: 'هیچ فایل خصوصی قابل دانلود نباشد.' },
  { match: 'pfx:PRF-01', text: 'شاخص‌های Core Web Vitals در موبایل باید قبول شوند.' },
  { match: 'pfx:PRF-02', text: 'امتیاز کارایی (Lighthouse) باید ۹۰ یا بیشتر باشد.' },
  { match: 'pfx:PRF-03', text: 'حجم صفحه و جاوااسکریپت باید در بودجهٔ تعیین‌شده بماند.' },
  { match: 'pfx:PRF-04', text: 'جاوااسکریپت و CSS بی‌استفاده باید کم باشد.' },
  { match: 'pfx:PRF-05', text: 'هنگام بارگذاری صفحه هیچ خطای جاوااسکریپت نباشد.' },
  { match: 'pfx:PRF-06', text: 'در استفادهٔ معمول، نشتی حافظه رخ ندهد.' },
  { match: 'pfx:A11Y-01', text: 'قواعد خودکار دسترس‌پذیری باید قبول شوند.' },
  { match: 'pfx:A11Y-02', text: 'فیلدها و دکمه‌ها باید برچسب داشته باشند.' },
  { match: 'pfx:A11Y-03', text: 'کل سایت باید فقط با صفحه‌کلید قابل استفاده باشد.' },
  { match: 'pfx:A11Y-04', text: 'آزمون سریع صفحه‌خوان باید قبول شود.' },
  { match: 'pfx:MOB-01', text: 'صفحه باید در عرض گوشی جا شود و اسکرول افقی نداشته باشد.' },
  { match: 'pfx:MOB-02', text: 'دکمه‌ها باید به‌اندازهٔ کافی بزرگ و آسان برای لمس باشند.' },
  { match: 'pfx:MOB-03', text: 'فرم‌ها در آیفون نباید باعث زوم ناخواسته شوند.' },
  { match: 'pfx:MOB-04', text: 'آیکون افزودن به صفحهٔ اصلی و رنگ تم باید تنظیم باشد.' },
  { match: 'pfx:MOB-05', text: 'آزمون روی دستگاه واقعی آیفون و اندروید لازم است.' },
  { match: 'pfx:INF-03', text: 'DNS باید محافظت شود (DNSSEC و CAA).' },
  { match: 'pfx:INF-04', text: 'احراز هویت ایمیل (SPF و DMARC) باید تنظیم باشد.' },
  { match: 'pfx:INF-05', text: 'برنامهٔ پشتیبان‌گیری و بازگشت باید وجود داشته باشد.' },
  { match: 'pfx:BIZ-01', text: 'فرم تماس و ثبت‌نام باید سرتاسر کار کند.' },
  { match: 'pfx:BIZ-02', text: 'پرداخت باید در حالت آزمایشی درست کار کند.' },
  { match: 'pfx:BIZ-03', text: 'آمار بازدید و رضایت کوکی باید درست رفتار کنند.' },
  { match: 'pfx:BIZ-04', text: 'سایت باید در همهٔ مرورگرهای اصلی درست کار کند.' },
  { match: 'pfx:BIZ-05', text: 'صفحه‌های حقوقی باید از سایت لینک شده باشند.' },
];

/** Matcher for one hint: `pfx:` prefix, `inc:` substring, or `rx:` regular expression. */
function hintMatches(rule: string, id: string): boolean {
  if (rule.startsWith('pfx:')) return id.startsWith(rule.slice(4));
  if (rule.startsWith('inc:')) return id.includes(rule.slice(4));
  if (rule.startsWith('rx:')) return new RegExp(rule.slice(3)).test(id);
  return false;
}

/**
 * Shared by the server (Persian HTML report) and the browser (the inlined
 * `window.__SL_FA_HINTS__` table), so a hint never drifts between the two.
 */
export function hintMatchesAny(rule: string | string[], id: string): boolean {
  return Array.isArray(rule) ? rule.some((r) => hintMatches(r, id)) : hintMatches(rule, id);
}

/** Persian hint for a check id, or an empty string when there is none. */
export function faHint(id: string): string {
  for (const h of FA_HINTS) if (hintMatchesAny(h.match, id)) return h.text;
  return '';
}

/** Fill {placeholders} in a string. */
export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
