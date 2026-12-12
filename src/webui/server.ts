/**
 * The graphical app (`sightline ui`, or `sightline serve`).
 *
 * A tiny local HTTP server with no framework and no build step:
 *   GET  /            the single-page app (English + Persian)
 *   GET  /app.js      the browser script
 *   GET  /healthz     liveness for scripts and CI
 *   POST /api/audit   { url, modules, maxPages, maxLinks, config } → NDJSON progress + report
 *   POST /api/report.html | /api/report.md   { report } → a downloadable report
 *
 * It binds to 127.0.0.1 by default: it is a local tool for an audit you asked for, not a public
 * web service. Pass --host 0.0.0.0 only when you mean to expose it (for example inside a container).
 */
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';
import { runAudit, VERSION, ALL_MODULES, BROWSER_MODULES } from '../engine';
import { renderHtmlReport } from '../engine/report-html';
import { loadPreset } from '../engine/config-load';
import { normalizeConfig, type ProjectConfig } from '../engine/config';
import { STRINGS, FA_HINTS } from './locales';
import { analyzeReport, askAboutReport, resolveAiConfig, aiStatus } from '../engine/ai';
import type { AddressInfo } from 'node:net';

export interface ServeOptions {
  port?: number;
  host?: string;
  /** preset whose rules are shown on the home page and applied by "Audit with project rules" */
  preset?: string;
  /** print each request; the CLI passes its own logger so the format stays consistent */
  log?: (line: string) => void;
  /** called once the server is listening */
  onListening?: (url: string) => void;
}

const WEB_MODULES: SL.CategoryKey[] = ['seo', 'rules', 'links', 'website', 'security', 'cloudflare', 'hreflang', 'secrets'];

function webuiDir(): string {
  // __dirname is out/webui after a build, src/webui when run from source.
  for (const candidate of [__dirname, path.resolve(__dirname, '../../src/webui')]) {
    try {
      if (fs.statSync(path.join(candidate, 'page.html')).isFile()) return candidate;
    } catch { /* try the next */ }
  }
  throw new Error('The graphical app files (page.html, app.js, styles.css) were not found next to the server.');
}

function readAsset(name: string): string {
  return fs.readFileSync(path.join(webuiDir(), name), 'utf8');
}

/** JSON that is safe to inline in a <script> tag. */
function inlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** The rules shown on the home page: the real preset, normalised, so the page never invents them. */
export async function presetForDisplay(name: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await loadPreset(name);
    const { config } = normalizeConfig(raw);
    return {
      baseUrl: config.baseUrl,
      pages: (config.pages ?? []).map((p) => ({ url: p.url, indexable: p.indexable, requiredSchemaTypes: p.requiredSchemaTypes ?? [] })),
      robots: config.robots ?? {},
      sitemap: { mustInclude: config.sitemap?.mustInclude ?? [], mustNotInclude: config.sitemap?.mustNotInclude ?? [] },
    };
  } catch {
    return null;
  }
}

export function renderUiHtml(preset: Record<string, unknown> | null): string {
  const css = readAsset('styles.css');
  const app = readAsset('app.js');
  const hints = HINTS_FOR_BROWSER;
  // Function replacers everywhere: a plain string replacement treats `$$`, `$&`, `$'`
  // and `` $` `` inside the injected CSS/JS as replacement patterns and silently
  // corrupts the payload (app.js uses `$$` as a helper name).
  const put = (hay: string, needle: string, value: string) => hay.replace(needle, () => value);
  let page = readAsset('page.html');
  page = put(page, '__TITLE__', `Sightline ${VERSION}`);
  page = put(page, '__CSS__', css);
  page = put(page, '__APP__', app);
  page = put(page, '__STRINGS__', inlineJson(STRINGS));
  page = put(page, '__HINTS__', inlineJson(hints));
  page = put(page, '__PRESET__', inlineJson(preset));
  page = put(page, '__VERSION__', VERSION);
  return page;
}

/**
 * The Persian hint table, shipped to the browser verbatim so the GUI and the server-side
 * Persian report always explain a finding with the same sentence.
 */
const HINTS_FOR_BROWSER = FA_HINTS.map((h) => ({ match: h.match, text: h.text }));

/** Response helper: small JSON bodies with no caching, so a re-audit always shows fresh numbers. */
function json(res: http.ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

async function readBody(req: http.IncomingMessage, limit: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new Error('Request too large');
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text.trim()) return {};
  return JSON.parse(text);
}

/**
 * Turn the browser's `config` field into something the engine accepts.
 * "preset" or "" → the bundled preset; anything else → a path the user typed.
 */
async function resolveConfig(raw: unknown, preset: string): Promise<string | ProjectConfig | undefined> {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || value === 'preset') return preset;
  return value;
}

export async function startServer(options: ServeOptions = {}): Promise<{ url: string; close: () => Promise<void> }> {
  const port = options.port ?? 4319;
  const host = options.host ?? '127.0.0.1';
  const preset = options.preset ?? 'pishkan';
  const log = options.log ?? (() => undefined);
  const presetData = await presetForDisplay(preset);
  // AI plugin settings. 'local' is the default: the built-in analyser, no key, no network.
  // Settings may come from the environment so nothing has to be typed into the browser.
  const aiConfig = resolveAiConfig({
    provider: process.env.SIGHTLINE_AI_PROVIDER || 'local',
    model: process.env.SIGHTLINE_AI_MODEL || undefined,
    baseUrl: process.env.SIGHTLINE_AI_BASE_URL || undefined,
    apiKeyEnv: process.env.SIGHTLINE_AI_KEY_ENV || undefined,
    enabled: process.env.SIGHTLINE_AI_PROVIDER ? true : false,
  });
  /** Chat history per conversation, so a follow-up question keeps the context. */
  const chatHistory = new Map<string, { role: string; content: string }[]>();
  // Assets are read per request (not once at boot) so that editing the files never
  // leaves a stale copy in a running server.
  const pageHtml = () => renderUiHtml(presetData);

  const server = http.createServer((req, res) => {
    void handle(req, res).catch((err: Error) => {
      log(`error: ${err.message}`);
      if (!res.headersSent) json(res, 500, { error: err.message });
      else res.end();
    });
  });

  async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url || '/', `http://${req.headers.host || host}`);
    const method = req.method || 'GET';

    if (method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(pageHtml());
      return;
    }
    if (method === 'GET' && url.pathname === '/app.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(readAsset('app.js'));
      return;
    }
    if (method === 'GET' && url.pathname === '/healthz') {
      return json(res, 200, { ok: true, version: VERSION });
    }
    if (method === 'POST' && url.pathname === '/api/audit') {
      return audit(req, res);
    }
    if (method === 'POST' && (url.pathname === '/api/report.html' || url.pathname === '/api/report.md')) {
      return exportReport(req, res, url.pathname.endsWith('.md') ? 'md' : 'html');
    }
    if (method === 'GET' && url.pathname === '/api/ai/status') {
      return json(res, 200, aiStatus(aiConfig));
    }
    if (method === 'POST' && url.pathname === '/api/analyze') {
      return analyze(req, res);
    }
    if (method === 'POST' && url.pathname === '/api/ask') {
      return ask(req, res);
    }
    return json(res, 404, { error: 'Not found' });
  }

  async function audit(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    let body: Record<string, unknown>;
    try {
      body = (await readBody(req, 100_000)) as Record<string, unknown>;
    } catch (err) {
      return json(res, 400, { error: (err as Error).message });
    }
    const target = typeof body.url === 'string' ? body.url.trim() : '';
    if (!target) return json(res, 400, { error: 'A website address is required.' });

    let modules = (Array.isArray(body.modules) ? body.modules : WEB_MODULES)
      .filter((m): m is SL.CategoryKey => ALL_MODULES.includes(m as SL.CategoryKey) && WEB_MODULES.includes(m as SL.CategoryKey));
    if (!modules.length) modules = ['seo'];

    let config: string | ProjectConfig | undefined;
    try {
      config = await resolveConfig(body.config, preset);
    } catch (err) {
      return json(res, 400, { error: (err as Error).message });
    }

    res.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    });
    const cancelled = { cancelled: false };
    req.on('close', () => { cancelled.cancelled = true; });
    const write = (o: unknown) => { try { res.write(JSON.stringify(o) + '\n'); } catch { /* client gone */ } };
    try {
      const report = await runAudit({
        url: target,
        modules,
        config,
        maxPages: typeof body.maxPages === 'number' ? body.maxPages : undefined,
        maxLinks: typeof body.maxLinks === 'number' ? body.maxLinks : undefined,
        cloudflareToken: process.env.CLOUDFLARE_API_TOKEN,
      }, null, (p) => write({ type: 'progress', step: p.step, pct: p.pct }), cancelled);
      write({ type: 'report', report });
    } catch (err) {
      write({ type: 'error', error: (err as Error).message });
    } finally {
      res.end();
    }
  }

  /** AI analysis of a finished report. Works offline with provider 'local'. */
  async function analyze(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    let body: { report?: SL.Report; lang?: string };
    try {
      body = (await readBody(req, 20_000_000)) as { report?: SL.Report; lang?: string };
    } catch (err) {
      return json(res, 400, { error: (err as Error).message });
    }
    const report = body.report;
    if (!report?.finalUrl || !report.categories) return json(res, 400, { error: 'Invalid report' });
    const lang = body.lang === 'fa' ? 'fa' : 'en';
    const analysis = await analyzeReport(report, aiConfig, lang);
    return json(res, 200, analysis);
  }

  /** Follow-up question about the same report. */
  async function ask(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    let body: { report?: SL.Report; question?: string; lang?: string; conversation?: string };
    try {
      body = (await readBody(req, 20_000_000)) as { report?: SL.Report; question?: string; lang?: string; conversation?: string };
    } catch (err) {
      return json(res, 400, { error: (err as Error).message });
    }
    const report = body.report;
    if (!report?.finalUrl || !report.categories) return json(res, 400, { error: 'Invalid report' });
    const lang = body.lang === 'fa' ? 'fa' : 'en';
    const id = typeof body.conversation === 'string' && body.conversation ? body.conversation.slice(0, 64) : 'default';
    const history = chatHistory.get(id) ?? [];
    const question = typeof body.question === 'string' ? body.question : '';
    const answer = await askAboutReport(report, question, aiConfig, lang, history);
    history.push({ role: 'user', content: question }, { role: 'assistant', content: answer.text });
    // Keep the last six turns: enough for context, small enough to stay quick.
    chatHistory.set(id, history.slice(-12));
    return json(res, 200, answer);
  }

  async function exportReport(req: http.IncomingMessage, res: http.ServerResponse, kind: 'html' | 'md'): Promise<void> {
    let body: { report?: SL.Report; lang?: string };
    try {
      body = (await readBody(req, 20_000_000)) as { report?: SL.Report; lang?: string };
    } catch (err) {
      return json(res, 400, { error: (err as Error).message });
    }
    const report = body.report;
    if (!report?.finalUrl || !report.categories) return json(res, 400, { error: 'Invalid report' });
    // The downloadable report is bilingual-aware: Persian adds a translated summary at the top.
    const text = kind === 'html' ? renderHtmlReport(report, { language: body.lang === 'fa' ? 'fa' : 'en' }) : markdownSummary(report, body.lang === 'fa' ? 'fa' : 'en');
    res.writeHead(200, {
      'content-type': kind === 'html' ? 'text/html; charset=utf-8' : 'text/markdown; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(text);
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve());
  });
  const address = server.address() as AddressInfo;
  const shown = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
  const url = `http://${shown}:${address.port}`;
  log(`listening on ${url}${host === '0.0.0.0' ? ' (all interfaces)' : ''}`);
  options.onListening?.(url);

  return {
    url,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** A short Markdown summary for the "Markdown" button. */
export function markdownSummary(report: SL.Report, lang: 'en' | 'fa'): string {
  const fa = lang === 'fa';
  const t = (en: string, persian: string) => (fa ? persian : en);
  const lines: string[] = [];
  lines.push(`# ${t('Sightline audit', 'گزارش بررسی سایت')} — ${report.finalUrl}`, '');
  lines.push(t(
    `Overall score: **${report.score ?? 'n/a'}/100** · ${(report.durationMs / 1000).toFixed(1)} s · HTTP ${report.meta.status}`,
    `امتیاز کلی: **${report.score ?? '—'}/100** · ${(report.durationMs / 1000).toFixed(1)} ثانیه · HTTP ${report.meta.status}`,
  ), '');
  if (report.configCheck) {
    lines.push(t(
      report.configCheck.ok ? '**Project rules: pass**' : `**Project rules: ${report.configCheck.fails} failure(s), ${report.configCheck.warns} warning(s)**`,
      report.configCheck.ok ? '**قوانین پروژه: همه رعایت شده**' : `**قوانین پروژه: ${report.configCheck.fails} خطا و ${report.configCheck.warns} هشدار**`,
    ), '');
  }
  for (const cat of Object.values(report.categories)) {
    if (!cat) continue;
    const key = cat.key as string;
    const name = t(key, catNameFa(key));
    lines.push(`## ${name} — ${cat.score ?? '—'}/100`, '');
    const issues = cat.checks.filter((c) => c.status === 'fail' || c.status === 'warn');
    if (!issues.length) { lines.push(t('No issues found.', 'مشکلی پیدا نشد.'), ''); continue; }
    for (const ch of issues) {
      lines.push(`- ${ch.status === 'fail' ? '✗' : '!'} **${ch.title}** — ${ch.detail}`);
      if (ch.current) lines.push(`  - ${t('Current', 'وضعیت فعلی')}: ${ch.current}`);
      if (ch.why) lines.push(`  - ${t('Why it matters', 'چرا مهم است')}: ${ch.why}`);
      if (ch.fix) lines.push(`  - ${t('How to fix', 'روش اصلاح')}: ${ch.fix}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function catNameFa(key: string): string {
  return STRINGS.fa[`cat.${key}`] ?? key;
}
