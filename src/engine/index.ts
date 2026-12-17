import { normalizeInputUrl, failedCategory, fetchUrl, setSiteHeaders } from './util';
import { loadPage, clean } from './page';
import { discoverSite, crawl, type SiteInfo } from './site';
import { auditSeo } from './seo';
import { auditHreflang } from './hreflang';
import { auditLinks } from './links';
import { auditWebsite } from './website';
import { auditCloudflare } from './cloudflare';
import { auditSecurity } from './security';
import { auditSecrets } from './secrets/website';
import { resolveBrand } from './brand';
import { generateTestCases } from './testcases';
import { generateSitemap } from './sitemap-gen';
export { analyseSite } from './sitemap-site';
export type { SitemapSiteResult } from './sitemap-site';
export { analyseOpenGraph } from './og-preview';
export type { OgPreviewResult } from './og-preview';
import { ogImageReachCheck } from './social';
import { auditRules } from './rules';
import { loadConfig } from './config-load';

export const VERSION = '1.2.0';

export const ALL_MODULES: SL.CategoryKey[] = ['seo', 'hreflang', 'links', 'website', 'performance', 'lighthouse', 'coverage', 'cloudflare', 'security', 'secrets', 'mobile', 'memory', 'rules'];
export const BROWSER_MODULES: SL.CategoryKey[] = ['performance', 'lighthouse', 'coverage', 'mobile', 'memory'];

const CATEGORY_WEIGHT: Record<SL.CategoryKey, number> = {
  seo: 3, hreflang: 1, links: 2, website: 2.5, performance: 2.5, cloudflare: 1.5, mobile: 2, memory: 1.5, lighthouse: 3, coverage: 1, security: 2, secrets: 3, rules: 4,
};

const MODULE_TIMEOUT: Record<SL.CategoryKey, number> = {
  seo: 60000, hreflang: 120000, links: 240000, website: 90000, cloudflare: 120000,
  performance: 120000, mobile: 120000, memory: 300000, lighthouse: 180000, coverage: 120000, security: 120000, secrets: 180000,
  rules: 300000,
};

const DEFAULT_MAX_PAGES = 15;
const DEFAULT_MAX_LINKS = 150;

export const DEFAULT_OPTIONS: Omit<SL.AuditOptions, 'url'> = {
  maxPages: DEFAULT_MAX_PAGES, maxLinks: DEFAULT_MAX_LINKS, modules: ALL_MODULES, memoryIterations: 8, device: 'iphone',
};

async function runAuditInner(
  input: Partial<SL.AuditOptions> & { url: string },
  browser: SL.BrowserRunner | null,
  onProgress: (p: SL.Progress) => void = () => undefined,
  signal?: { cancelled: boolean },
): Promise<SL.Report> {
  // A project config makes the audit rule-driven: base URL, crawl limits and modules come from it,
  // and a `rules` category enforces the project's own indexable/noindex/sitemap/robots/schema rules.
  const loaded = input.config !== undefined
    ? await loadConfig(input.config)
    : input.rulesPages?.length
      ? await loadConfig('pishkan')
      : null;
  const cfg = loaded?.config;
  // A preset carries a default baseUrl (http://localhost:3000). When the caller also passes a URL,
  // that URL wins, so `sightline audit https://staging.example --config pishkan` checks staging.
  // A config *file* keeps its own baseUrl: it was written for that site on purpose.
  if (cfg && loaded?.preset && input.url && input.url.trim()) {
    try { cfg.baseUrl = new URL(normalizeInputUrl(input.url)).origin; } catch { /* keep the preset's */ }
  }
  const opts: SL.AuditOptions = {
    ...DEFAULT_OPTIONS,
    ...(cfg?.crawl?.maxPages ? { maxPages: cfg.crawl.maxPages } : {}),
    ...(cfg?.crawl?.maxLinks ? { maxLinks: cfg.crawl.maxLinks } : {}),
    ...input,
    url: normalizeInputUrl(input.url || cfg?.baseUrl || ''),
  };
  if (cfg?.modules?.length) opts.modules = cfg.modules.filter((m): m is SL.CategoryKey => ALL_MODULES.includes(m));
  if (cfg) opts.modules = [...new Set<SL.CategoryKey>([...opts.modules, 'rules'])];
  if (opts.failOn === undefined && cfg?.failOn) opts.failOn = cfg.failOn;
  // Site connection: apply the access headers to this origin only (see setSiteHeaders).
  try {
    if (opts.headers && Object.keys(opts.headers).length) setSiteHeaders(new URL(opts.url).origin, opts.headers);
  } catch { /* invalid URL — the fetch below reports it */ }
  const started = Date.now();
  const modules = opts.modules.filter((m) => browser || !BROWSER_MODULES.includes(m));
  const steps = modules.length + 2;
  let step = 0;
  const report = (s: string, cat?: SL.CategoryKey) => onProgress({ step: s, pct: Math.min(99, Math.round((step / steps) * 100)), category: cat });
  const guard = () => { if (signal?.cancelled) throw new Error('Audit cancelled'); };

  report('Fetching page');
  const page = await loadPage(opts.url);
  step++;
  guard();

  report('Discovering site');
  const base = await discoverSite(page.finalUrl, (s) => report(s));
  const needsCrawl = modules.includes('seo');
  const pages = needsCrawl ? await crawl(page, opts.maxPages, (s) => report(s, 'seo')) : [];
  const site: SiteInfo = { ...base, pages };
  step++;
  guard();

  const categories: SL.Report['categories'] = {};
  const run = async <D>(key: SL.CategoryKey, fn: (log: (s: string) => void) => Promise<SL.Category<D>> | SL.Category<D>) => {
    if (!modules.includes(key)) return;
    guard();
    report(`Running ${key} audit`, key);
    const limitMs = MODULE_TIMEOUT[key];
    let timer: NodeJS.Timeout | undefined;
    try {
      categories[key] = await Promise.race([
        Promise.resolve(fn((s) => report(s, key))),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`Timed out after ${limitMs / 1000}s`)), limitMs); }),
      ]);
    } catch (err) {
      categories[key] = failedCategory(key, err);
    } finally {
      clearTimeout(timer);
    }
    step++;
  };

  // The preview image is fetched here because the SEO audit itself makes no network calls.
  const ogReach = modules.includes('seo')
    ? await ogImageReachCheck(page.$, page.finalUrl, async (u) => {
        const r = await fetchUrl(u, { method: 'HEAD', timeout: 8000, readBody: false });
        return { status: r.status, headers: r.headers, bytes: r.bytes };
      }).catch(() => null)
    : null;
  await run('seo', () => auditSeo(page, site, ogReach ? [ogReach] : []));
  await run('hreflang', (log) => auditHreflang(page, site, log));
  await run('links', (log) => auditLinks(page, opts.maxLinks, log));
  await run('website', (log) => auditWebsite(page, log));
  await run('cloudflare', (log) => auditCloudflare(page, opts.cloudflareToken, log));
  await run('security', (log) => auditSecurity(page, opts.cloudflareToken, log));
  await run('secrets', (log) => auditSecrets(page, { verify: opts.verifySecrets === true }, log));
  let rulesSummary: { target: string; fails: number; warns: number }[] | undefined;
  if (cfg && modules.includes('rules')) {
    await run('rules', async (log) => {
      const result = await auditRules(cfg, opts.rulesPages ?? [], log);
      rulesSummary = result.summary;
      return result.category;
    });
  }
  if (browser) {
    await run('performance', () => browser.performance(page.finalUrl));
    await run('lighthouse', (log) => browser.lighthouse(page.finalUrl, opts.lighthouseFormFactor ?? 'mobile', log));
    await run('coverage', () => browser.coverage(page.finalUrl));
    await run('mobile', () => browser.mobile(page.finalUrl, opts.device ?? 'iphone'));
    await run('memory', (log) => browser.memory(page.finalUrl, opts.memoryIterations, log, opts.memoryScenario));
  }

  let total = 0;
  let weighted = 0;
  for (const [k, c] of Object.entries(categories)) {
    if (c?.score == null) continue;
    const w = CATEGORY_WEIGHT[k as SL.CategoryKey];
    total += w;
    weighted += c.score * w;
  }
  report('Reading the site’s brand for the report');
  const hints = (categories.performance?.data as SL.PerformanceData | undefined)?.brandHints;
  const brand = await resolveBrand(page, hints).catch(() => undefined);
  onProgress({ step: 'Done', pct: 100 });
  const result: SL.Report = {
    version: VERSION,
    url: opts.url,
    finalUrl: page.finalUrl,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    score: total ? Math.round(weighted / total) : null,
    categories,
    meta: { status: page.res.status, title: clean(page.$('title').first().text()), server: page.headers.server || '', redirects: page.res.chain, brand },
  };
  if (cfg) {
    // Path/preset for the report header: the loader reports an inline config when the CLI already read it.
    const origin = input.config !== undefined && typeof input.config !== 'object' ? String(input.config) : '';
    const isPreset = origin && !/[/\\]|\.m?[jc]?s(on)?$/i.test(origin);
    result.config = {
      path: loaded?.path ?? (origin && !isPreset ? origin : null),
      preset: loaded?.preset ?? (isPreset ? origin : null),
      baseUrl: cfg.baseUrl, failOn: opts.failOn ?? cfg.failOn ?? 'fail',
    };
    const categoryTotals = Object.values(result.categories).reduce((a, c) => {
      if (!c) return a;
      a.fail += c.summary.fail; a.warn += c.summary.warn; a.pass += c.summary.pass; return a;
    }, { fail: 0, warn: 0, pass: 0 });
    result.ruleSummary = rulesSummary ?? [];
    // Only the rules category decides pass/fail when a config is present; the generic SEO score is advisory.
    const rulesCategory = result.categories.rules;
    result.configCheck = {
      ok: rulesCategory ? rulesCategory.summary.fail === 0 && (result.config.failOn !== 'warn' || rulesCategory.summary.warn === 0) : true,
      fails: rulesCategory?.summary.fail ?? 0,
      warns: rulesCategory?.summary.warn ?? 0,
      failOn: result.config.failOn,
      categories: categoryTotals,
    };
  }
  result.testCases = generateTestCases(result);
  if (pages.length) {
    const sm = generateSitemap(new URL(page.finalUrl).origin, pages);
    if (sm.urls.length) result.generatedSitemap = { xml: sm.xml, urls: sm.urls.length, existing: base.sitemap.ok, skipped: sm.skipped };
  }
  return result;
}

/** Public entry point — clears the site-connection headers even when the audit fails. */
export async function runAudit(
  input: Partial<SL.AuditOptions> & { url: string },
  browser: SL.BrowserRunner | null,
  onProgress: (p: SL.Progress) => void = () => undefined,
  signal?: { cancelled: boolean },
): Promise<SL.Report> {
  try {
    return await runAuditInner(input, browser, onProgress, signal);
  } finally {
    setSiteHeaders(null, null);
  }
}

export { findUnusedCode, formatUnusedLog, stripComments, type UnusedReport, type UnusedFinding, type UnusedOptions } from './unused-code';
