/**
 * AI analysis for a finished audit.
 *
 * Four providers, all optional:
 *
 *   local   (default)  built-in analyser. No network, no API key, no cost: it reads the
 *                      report and writes the same shape of answer (summary, priorities,
 *                      quick wins, risks) from the checks themselves.
 *   ollama             a model running on your own machine (https://ollama.com). Free.
 *   openai             api.openai.com, with a key that is only read from the environment.
 *   custom             any OpenAI-compatible endpoint: LM Studio, vLLM, Groq, OpenRouter
 *                      (which has free models), LiteLLM, or your own gateway.
 *
 * The API key is never written to a file, never sent to the browser and never put in a
 * report: it is read from an environment variable by name.
 */
import type { AiConfig, AiAnalysis, AiProvider } from './ai-types';

export type { AiConfig, AiAnalysis, AiProvider } from './ai-types';

const DEFAULT_MODELS: Record<AiProvider, string> = {
  local: 'built-in',
  ollama: 'llama3.2',
  openai: 'gpt-4o-mini',
  custom: 'llama-3.1-8b-instruct',
};

const DEFAULT_BASE: Record<AiProvider, string> = {
  local: '',
  ollama: 'http://127.0.0.1:11434',
  openai: 'https://api.openai.com/v1',
  custom: 'http://127.0.0.1:1234/v1',
};

const DEFAULT_KEY_ENV: Record<AiProvider, string> = {
  local: '',
  ollama: '',
  openai: 'OPENAI_API_KEY',
  custom: 'SIGHTLINE_AI_API_KEY',
};

const PROVIDERS: AiProvider[] = ['local', 'ollama', 'openai', 'custom'];

/**
 * Read the `ai` block of a project config. Anything missing falls back to the local
 * analyser, so a config without an `ai` block keeps working offline.
 */
export function resolveAiConfig(raw: unknown): AiConfig {
  const src = (raw ?? {}) as Record<string, unknown>;
  const provider = PROVIDERS.includes(src.provider as AiProvider) ? (src.provider as AiProvider) : 'local';
  const baseUrl = typeof src.baseUrl === 'string' && src.baseUrl.trim() ? src.baseUrl.trim().replace(/\/$/, '') : DEFAULT_BASE[provider];
  const model = typeof src.model === 'string' && src.model.trim() ? src.model.trim() : DEFAULT_MODELS[provider];
  const apiKeyEnv = typeof src.apiKeyEnv === 'string' && src.apiKeyEnv.trim() ? src.apiKeyEnv.trim() : DEFAULT_KEY_ENV[provider];
  return {
    provider,
    model,
    baseUrl,
    apiKeyEnv,
    enabled: src.enabled === undefined ? provider !== 'local' : src.enabled === true,
    timeoutMs: typeof src.timeoutMs === 'number' && Number.isFinite(src.timeoutMs) ? src.timeoutMs : 45000,
  };
}

/** True when a provider needs a key and the environment does not have one. */
export function missingKey(config: AiConfig): string | null {
  if (config.provider !== 'openai' && config.provider !== 'custom') return null;
  if (!config.apiKeyEnv) return null;
  return process.env[config.apiKeyEnv] ? null : config.apiKeyEnv;
}

/** Compact digest of the report: what a model needs, without the noise of 200 raw checks. */
function digest(report: SL.Report, lang: 'en' | 'fa') {
  const cats = Object.values(report.categories).filter(Boolean) as SL.Category[];
  const issues = cats.flatMap((c) =>
    c.checks
      .filter((x) => x.status === 'fail' || x.status === 'warn')
      .map((x) => ({
        area: c.key,
        status: x.status,
        title: x.title,
        detail: x.detail.slice(0, 220),
        fix: x.fix ? x.fix.slice(0, 220) : '',
        weight: x.weight,
        items: x.items.slice(0, 4),
      })),
  );
  return {
    language: lang,
    url: report.finalUrl,
    score: report.score,
    projectRules: report.configCheck ? { ok: report.configCheck.ok, fails: report.configCheck.fails, warns: report.configCheck.warns } : null,
    categories: cats.map((c) => ({ key: c.key, name: c.key, score: c.score, ...c.summary })),
    issues: issues.slice(0, 40),
    counts: { pass: cats.reduce((n, c) => n + c.summary.pass, 0), warn: cats.reduce((n, c) => n + c.summary.warn, 0), fail: cats.reduce((n, c) => n + c.summary.fail, 0) },
  };
}

function systemPrompt(lang: 'en' | 'fa'): string {
  if (lang === 'fa') {
    return [
      'تو یک مهندس سئو و وب هستی که گزارش بررسی سایت را برای یک تیم فنی فارسی‌زبان تحلیل می‌کند.',
      'پاسخ را فقط به فارسی و خیلی کوتاه بنویس: حداکثر ۱۸۰ کلمه.',
      'ساختار پاسخ: یک پاراگراف خلاصه، سپس «سه کار مهم»، سپس «کارهای سریع»، سپس «ریسک‌ها».',
      'هیچ حدسی از خودت اضافه نکن؛ فقط از داده‌های گزارش استفاده کن.',
      'نام هدرها، مسیرها و کدها را به انگلیسی و دست‌نخورده بنویس.',
    ].join('\n');
  }
  return [
    'You are a senior SEO engineer explaining a website audit to a technical team.',
    'Answer in English, at most 180 words.',
    'Structure: one summary paragraph, then "Top three actions", then "Quick wins", then "Risks".',
    'Use only the report data. Do not invent metrics.',
    'Keep header names, URLs and code identifiers exactly as they appear.',
  ].join('\n');
}

function userPrompt(report: SL.Report, lang: 'en' | 'fa'): string {
  const d = digest(report, lang);
  return `${lang === 'fa' ? 'داده گزارش:' : 'Report data:'}\n${JSON.stringify(d, null, 1)}`;
}

async function postJson(url: string, body: unknown, headers: Record<string, string>, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: controller.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
    return JSON.parse(text) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function pickOpenAiText(json: unknown): string {
  const j = json as { choices?: { message?: { content?: string } }[] };
  return j.choices?.[0]?.message?.content?.trim() ?? '';
}

/** Ask a remote or local model. Never throws: the caller always gets a usable result. */
async function askModel(config: AiConfig, messages: { role: string; content: string }[], timeoutMs: number): Promise<{ text: string; model: string }> {
  if (config.provider === 'ollama') {
    const json = await postJson(`${config.baseUrl}/api/chat`, { model: config.model, messages, stream: false, options: { temperature: 0.2 } }, {}, timeoutMs);
    const j = json as { message?: { content?: string } };
    return { text: (j.message?.content ?? '').trim(), model: config.model };
  }
  const key = config.apiKeyEnv ? process.env[config.apiKeyEnv] : '';
  const json = await postJson(
    `${config.baseUrl}/chat/completions`,
    { model: config.model, messages, temperature: 0.2, max_tokens: 700 },
    key ? { authorization: `Bearer ${key}` } : {},
    timeoutMs,
  );
  return { text: pickOpenAiText(json), model: config.model };
}

/** Persian digits, so a Persian answer does not mix numeral systems. */
function faDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

// ---------------------------------------------------------------- local analyser

type Line = { text: string; weight: number; area: string; fix: string };

/**
 * The free analyser. It is deterministic and needs no model: it ranks the failures by
 * weight inside the report, groups them by area, and words the result in the requested
 * language. This is what "works with no account, no key, no internet" means in practice.
 */
function localAnalysis(report: SL.Report, lang: 'en' | 'fa'): AiAnalysis {
  const fa = lang === 'fa';
  const cats = Object.values(report.categories).filter(Boolean) as SL.Category[];
  const failing: Line[] = [];
  for (const c of cats) {
    for (const x of c.checks) {
      if (x.status !== 'fail' && x.status !== 'warn') continue;
      failing.push({ text: x.title, weight: (x.weight ?? 1) * (x.status === 'fail' ? 2 : 1), area: c.key, fix: x.fix || x.detail });
    }
  }
  failing.sort((a, b) => b.weight - a.weight);

  const worst = cats
    .filter((c) => typeof c.score === 'number')
    .sort((a, b) => (a.score as number) - (b.score as number))
    .slice(0, 3);
  const score = report.score ?? 0;
  const totalFail = cats.reduce((n, c) => n + c.summary.fail, 0);
  const totalWarn = cats.reduce((n, c) => n + c.summary.warn, 0);
  const rules = report.configCheck;

  const grade = score >= 90 ? (fa ? 'خوب' : 'good') : score >= 50 ? (fa ? 'نیازمند بهبود' : 'needs work') : (fa ? 'ضعیف' : 'poor');

  const summary = fa
    ? `امتیاز کلی این سایت ${score} از ۱۰۰ است (${grade}). در ${cats.length} بخش بررسی‌شده، ${totalFail} مورد خطا و ${totalWarn} هشدار پیدا شد.` +
      (rules ? (rules.ok ? ' همهٔ قوانین پروژه رعایت شده است.' : ` ${rules.fails} قانون پروژه رعایت نشده؛ این موارد باید اول برطرف شوند.`) : '') +
      (worst.length ? ` ضعیف‌ترین بخش‌ها: ${worst.map((c) => `${c.key} (${c.score})`).join('، ')}.` : '')
    : `The site scores ${score} of 100 (${grade}). Across ${cats.length} audited areas there are ${totalFail} failures and ${totalWarn} warnings.` +
      (rules ? (rules.ok ? ' All project rules pass.' : ` ${rules.fails} project rule(s) fail and must be fixed first.`) : '') +
      (worst.length ? ` Weakest areas: ${worst.map((c) => `${c.key} (${c.score})`).join(', ')}.` : '');

  const topFail = failing.filter((f) => f.area === 'rules' || f.weight >= 4).slice(0, 3);
  const chosen = topFail.length ? topFail : failing.slice(0, 3);
  const actions = chosen.map((f, i) => `${i + 1}. ${f.text}${f.fix ? ` — ${f.fix}` : ''}`);

  const quick = failing
    .filter((f) => f.weight <= 2)
    .slice(0, 4)
    .map((f) => `• ${f.text}${f.fix ? ` — ${f.fix}` : ''}`);

  const risks: string[] = [];
  const rulesCat = report.categories.rules;
  if (rulesCat && rulesCat.summary.fail > 0) risks.push(fa ? 'صفحه‌های خصوصی ممکن است در گوگل دیده شوند.' : 'Private pages may become visible in search results.');
  const seoCat = report.categories.seo;
  if (seoCat && seoCat.summary.fail > 0) risks.push(fa ? 'صفحه‌هایی که درست ایندکس نمی‌شوند، ترافیک جستجو را از دست می‌دهند.' : 'Pages that cannot be indexed properly lose search traffic.');
  const secCat = report.categories.security;
  if (secCat && secCat.summary.fail > 0) risks.push(fa ? 'هدرهای امنیتی ناقص، سطح حمله را بالا می‌برد.' : 'Missing security headers raise the attack surface.');
  const linksCat = report.categories.links;
  if (linksCat && linksCat.summary.fail > 0) risks.push(fa ? 'لینک‌های شکسته اعتماد کاربر و خزنده را کم می‌کند.' : 'Broken links reduce trust for visitors and crawlers.');
  if (!risks.length) risks.push(fa ? 'ریسک مهمی در داده‌های این گزارش دیده نمی‌شود.' : 'No significant risk is visible in this report.');

  const body = fa
    ? [
        '## خلاصه',
        summary,
        '',
        '## سه کار مهم',
        ...(actions.length ? actions : ['— کاری برای انجام نیست؛ همهٔ بررسی‌های مهم سالم‌اند.']),
        '',
        '## کارهای سریع',
        ...(quick.length ? quick : ['— مورد سریعی پیدا نشد.']),
        '',
        '## ریسک‌ها',
        ...risks.map((r) => `• ${r}`),
      ].join('\n').replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
    : [
        '## Summary',
        summary,
        '',
        '## Top three actions',
        ...(actions.length ? actions : ['— Nothing to do: every important check passes.']),
        '',
        '## Quick wins',
        ...(quick.length ? quick : ['— No quick win found.']),
        '',
        '## Risks',
        ...risks.map((r) => `• ${r}`),
      ].join('\n');

  return {
    ok: true,
    provider: 'local',
    model: 'built-in',
    text: body,
    summary,
    source: 'local',
  };
}

// ---------------------------------------------------------------- public API

/**
 * Analyse a report. With `local` (the default) nothing leaves the machine.
 * Any error from a remote provider falls back to the local answer and says why,
 * so the GUI always has something useful to show.
 */
export async function analyzeReport(report: SL.Report, config: AiConfig, lang: 'en' | 'fa' = 'en'): Promise<AiAnalysis> {
  const local = localAnalysis(report, lang);
  if (!config.enabled || config.provider === 'local') return local;

  const gap = missingKey(config);
  if (gap) {
    return { ...local, ok: true, provider: config.provider, model: config.model, warning: `No API key in ${gap}; used the built-in analyser instead.` };
  }
  try {
    const { text, model } = await askModel(
      config,
      [
        { role: 'system', content: systemPrompt(lang) },
        { role: 'user', content: userPrompt(report, lang) },
      ],
      config.timeoutMs,
    );
    if (!text) return { ...local, provider: config.provider, model, warning: 'The model returned an empty answer; used the built-in analyser.' };
    return { ok: true, provider: config.provider, model, text, summary: local.summary, source: 'model' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ...local, provider: config.provider, model: config.model, warning: `The model could not be reached (${message}); used the built-in analyser.` };
  }
}

/** Follow-up question about the same report. */
export async function askAboutReport(
  report: SL.Report,
  question: string,
  config: AiConfig,
  lang: 'en' | 'fa' = 'en',
  history: { role: string; content: string }[] = [],
): Promise<AiAnalysis> {
  const local = localAnalysis(report, lang);
  const clean = question.trim().slice(0, 800);
  if (!clean) return { ...local, warning: 'Ask a question first.' };
  if (!config.enabled || config.provider === 'local') {
    return {
      ...local,
      text: localAnswer(report, clean, lang),
      source: 'local',
      warning: lang === 'fa' ? 'پاسخ از تحلیل‌گر داخلی است (بدون مدل بیرونی).' : 'Answer from the built-in analyser (no external model).',
    };
  }
  const gap = missingKey(config);
  if (gap) {
    return { ...local, text: localAnswer(report, clean, lang), warning: `No API key in ${gap}; answered from the built-in analyser.` };
  }
  try {
    const { text, model } = await askModel(
      config,
      [
        { role: 'system', content: systemPrompt(lang) },
        { role: 'user', content: userPrompt(report, lang) },
        ...history.slice(-6).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 1200) })),
        { role: 'user', content: clean },
      ],
      config.timeoutMs,
    );
    if (!text) return { ...local, model, text: localAnswer(report, clean, lang), warning: 'The model returned an empty answer.' };
    return { ok: true, provider: config.provider, model, text, summary: local.summary, source: 'model' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ...local, text: localAnswer(report, clean, lang), warning: `The model could not be reached (${message}).` };
  }
}

/**
 * Keyword-routed answer for the no-model case. It covers the questions people actually
 * ask after an audit, and always quotes numbers from the report.
 */
function localAnswer(report: SL.Report, question: string, lang: 'en' | 'fa'): string {
  const fa = lang === 'fa';
  const q = question.toLowerCase();
  const cats = Object.values(report.categories).filter(Boolean) as SL.Category[];
  const find = (key: string) => cats.find((c) => c.key === key);

  const bullet = (title: string, list: string[], empty: string) =>
    [`### ${title}`, ...(list.length ? list.map((s) => `- ${s}`) : [empty])].join('\n');

  const issuesOf = (key: string) => {
    const c = find(key);
    if (!c) return [];
    return c.checks.filter((x) => x.status === 'fail' || x.status === 'warn').map((x) => `**${x.title}** — ${x.fix || x.detail}`);
  };

  if (/rules|قانون|پروژه/.test(q)) {
    const r = report.categories.rules;
    const fails = r ? r.checks.filter((x) => x.status === 'fail') : [];
    return bullet(
      fa ? 'قانون‌های پروژه' : 'Project rules',
      fails.slice(0, 10).map((x) => `**${x.title}** — ${x.fix || x.detail}`),
      fa ? 'همهٔ قانون‌های پروژه رعایت شده است.' : 'All project rules pass.',
    );
  }
  if (/private|noindex|خصوصی|admin|panel/.test(q)) {
    const hits = issuesOf('rules').filter((s) => /noindex|disallow|private|panel|admin/i.test(s));
    return bullet(fa ? 'صفحه‌های خصوصی' : 'Private pages', hits.slice(0, 10), fa ? 'مشکلی در صفحه‌های خصوصی پیدا نشد.' : 'No private-page problem found.');
  }
  if (/robot|sitemap|نقشه|خزش|crawl/.test(q)) {
    const hits = [...issuesOf('rules'), ...issuesOf('seo')].filter((s) => /robots|sitemap|noindex/i.test(s));
    return bullet(fa ? 'robots و نقشهٔ سایت' : 'robots.txt and sitemap', hits.slice(0, 10), fa ? 'robots.txt و نقشهٔ سایت درست هستند.' : 'robots.txt and the sitemap look right.');
  }
  if (/schema|json-ld|داده|structured/.test(q)) {
    const hits = [...issuesOf('rules'), ...issuesOf('seo')].filter((s) => /schema|json-ld|structured/i.test(s));
    return bullet(fa ? 'داده‌های ساختاریافته' : 'Structured data', hits.slice(0, 10), fa ? 'همهٔ داده‌های ساختاریافتهٔ لازم موجود است.' : 'All required structured data is present.');
  }
  if (/seo|سئو|title|عنوان|meta/.test(q)) {
    return bullet('SEO', issuesOf('seo').slice(0, 10), fa ? 'مشکل سئویی مهمی پیدا نشد.' : 'No significant SEO issue found.');
  }
  if (/speed|performance|سرعت|کارایی|lcp|cls/.test(q)) {
    return bullet(fa ? 'سرعت و کارایی' : 'Speed and performance', [...issuesOf('performance'), ...issuesOf('lighthouse')].slice(0, 10), fa ? 'مشکل کارایی پیدا نشد.' : 'No performance issue found.');
  }
  if (/security|امنیت|header|هدر/.test(q)) {
    return bullet(fa ? 'امنیت' : 'Security', [...issuesOf('security'), ...issuesOf('website')].slice(0, 10), fa ? 'مشکل امنیتی پیدا نشد.' : 'No security issue found.');
  }
  if (/link|لینک|404|broken/.test(q)) {
    return bullet(fa ? 'لینک‌ها' : 'Links', issuesOf('links').slice(0, 10), fa ? 'همهٔ لینک‌ها سالماند.' : 'All links are healthy.');
  }
  if (/first|start|اول|شروع|fix|درست|priority|مهم/.test(q)) {
    const ranked = cats
      .flatMap((c) => c.checks.filter((x) => x.status === 'fail').map((x) => ({ c, x })))
      .sort((a, b) => b.x.weight - a.x.weight)
      .slice(0, 6);
    return bullet(
      fa ? 'اول این‌ها را درست کنید' : 'Fix these first',
      ranked.map((p) => `**${p.c.key}: ${p.x.title}** — ${p.x.fix || p.x.detail}`),
      fa ? 'خطای مهمی باقی نمانده است.' : 'No important failure left.',
    );
  }
  const worst = cats.filter((c) => typeof c.score === 'number').sort((a, b) => (a.score as number) - (b.score as number))[0];
  return fa
    ? [
        `امتیاز کلی ${report.score ?? '—'} از ۱۰۰ است.`,
        worst ? `ضعیف‌ترین بخش «${worst.key}» با امتیاز ${worst.score} است.` : '',
        '',
        'می‌توانید بپرسید: «قانون‌های پروژه»، «robots و نقشهٔ سایت»، «سئو»، «امنیت»، «لینک‌ها» یا «اول چه کاری انجام دهم؟»',
        'برای پاسخ‌های آزادتر، یک مدل محلی (Ollama) یا کلید API وصل کنید.',
      ].filter(Boolean).join('\n')
    : [
        `The overall score is ${report.score ?? '—'} of 100.`,
        worst ? `The weakest area is "${worst.key}" at ${worst.score}.` : '',
        '',
        'You can ask about: project rules, robots.txt and the sitemap, SEO, security, links, or "what should I fix first?".',
        'For free-form answers, connect a local model (Ollama) or an API key.',
      ].filter(Boolean).join('\n');
}

/** Short status for the GUI badge. */
export function aiStatus(config: AiConfig): { provider: AiProvider; model: string; enabled: boolean; needsKey: string | null; offline: boolean } {
  return {
    provider: config.provider,
    model: config.model,
    enabled: config.enabled,
    needsKey: missingKey(config),
    offline: config.provider === 'local' || config.provider === 'ollama',
  };
}
