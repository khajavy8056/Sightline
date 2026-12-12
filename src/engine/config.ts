/**
 * Project config for Sightline: the rules a project wants enforced, written in
 * `sightline.config.mjs` (or .js / .cjs / .json). Start from a preset:
 *
 *   npx sightline init --preset pishkan --out ./sightline.config.mjs
 *
 * Everything is optional. With no config, Sightline behaves exactly as before.
 */

/** What a project decides to do when a rule fails: fail the process, warn only, or never fail. */
import { resolveAiConfig } from './ai';

export type FailOn = 'fail' | 'warn' | 'never';

/** One page (or a route pattern) and the rules that must hold true for it. */
export interface PageRule {
  /** Absolute URL, or a path relative to baseUrl. May contain `*` as a wildcard, e.g. "/services/*". */
  url: string;
  /** Must the page be indexable? true → no noindex, not blocked by robots.txt, no X-Robots-Tag. */
  indexable?: boolean;
  /** Schema.org types that must be present in the page's JSON-LD. Missing → fail. */
  requiredSchemaTypes?: string[];
  /** Schema.org types that must NOT be present. Present → fail. */
  forbiddenSchemaTypes?: string[];
  /** Schema.org types that are nice to have. Missing → warn. */
  recommendedSchemaTypes?: string[];
  /** Title must contain every one of these strings (case-insensitive). */
  titleMustContain?: string[];
  /** Meta description must contain every one of these strings (case-insensitive). */
  descriptionMustContain?: string[];
  /** Override the severity of a missing requiredSchemaType for this page. Default: fail. */
  missingSchemaSeverity?: 'fail' | 'warn';
  /** Skip the whole page rule (useful to park a page while it is being fixed). */
  skip?: boolean;
}

/** One group of discovered URLs (e.g. every /services/* page) and the rules applied to it. */
export interface DiscoverGroup {
  /** Path patterns to pick up from the sitemap, e.g. ["/services/*"]. */
  includePatterns: string[];
  /** Path patterns to ignore, e.g. ["/blog/tag/*"]. */
  excludePatterns?: string[];
  /** Stop after this many URLs in this group (default 200). */
  maxUrls?: number;
  /** Rules applied to every URL in this group. */
  rule?: Omit<PageRule, 'url'>;
}

/** Auto-discovery of dynamic routes (service/blog slugs) from the sitemap. */
export interface SitemapDiscover extends DiscoverGroup {
  /**
   * Per-pattern rules. When present, these take precedence over the top-level rule, so
   * /services/* can require Service+BreadcrumbList while /blog/* requires BlogPosting.
   */
  groups?: DiscoverGroup[];
}

export interface SitemapConfig {
  /** Sitemap address: absolute, or relative to baseUrl (default "/sitemap.xml"). */
  url?: string;
  /** Paths/URLs that must appear in the sitemap. */
  mustInclude?: string[];
  /** Paths/patterns that must NOT appear in the sitemap (private areas). */
  mustNotInclude?: string[];
  /** Severity for a mustNotInclude violation (default "fail"). */
  mustNotIncludeSeverity?: 'fail' | 'warn';
  /** Severity for a missing mustInclude URL (default "fail"). */
  mustIncludeSeverity?: 'fail' | 'warn';
  /** The sitemap must be reachable and valid XML (default true). */
  required?: boolean;
  /** Every <loc> must be an absolute URL on baseUrl's origin (default true). */
  requireAbsoluteUrls?: boolean;
  /** Auto-discover dynamic routes from the sitemap. */
  discover?: SitemapDiscover;
}

export interface RobotsConfig {
  /** robots.txt address: absolute, or relative to baseUrl (default "/robots.txt"). */
  url?: string;
  /** Rules that must be present as a Disallow (protected areas). */
  mustIncludeDisallow?: string[];
  /** Rules that must NOT be disallowed (public pages such as /login and /register). */
  mustNotIncludeDisallow?: string[];
  /** robots.txt must name a Sitemap (default true). */
  mustIncludeSitemap?: boolean;
  /** Severity when a protected area is not disallowed (default "fail"). */
  mustIncludeDisallowSeverity?: 'fail' | 'warn';
  /** Severity when a public page is disallowed (default "fail"). */
  mustNotIncludeDisallowSeverity?: 'fail' | 'warn';
  /** robots.txt must be reachable and parseable (default true). */
  required?: boolean;
}

export interface CrawlConfig {
  maxPages?: number;
  maxLinks?: number;
  concurrency?: number;
  timeoutMs?: number;
}

export interface OutputConfig {
  html?: string;
  json?: string;
  markdown?: string;
}

export interface ProjectMeta {
  name?: string;
  /** Short description shown at the top of the report. */
  description?: string;
}

export interface ProjectConfig {
  /** Site root, e.g. "http://localhost:3000". Page URLs may be relative to this. */
  baseUrl: string;
  project?: ProjectMeta;
  crawl?: CrawlConfig;
  /** Modules to run in the plain web/CLI audit (browser modules are ignored). */
  modules?: SL.CategoryKey[];
  pages?: PageRule[];
  sitemap?: SitemapConfig;
  robots?: RobotsConfig;
  /** Global default for schema rules when a page does not override it. */
  schema?: {
    /** Required types applied to every indexable page (e.g. ["WebPage"]). */
    requiredTypes?: string[];
    /** Optional types applied to every page. Missing → warn. */
    recommendedTypes?: string[];
  };
  /** Level at which this project's failures stop the run (default "fail"). */
  failOn?: FailOn;
  output?: OutputConfig;
  /**
   * AI analysis of the finished report. `provider: 'local'` (the default) uses the built-in
   * analyser: no key, no network, no cost. Other providers are optional plugins.
   */
  ai?: {
    /** 'local' | 'ollama' | 'openai' | 'custom' (any OpenAI-compatible endpoint). */
    provider?: 'local' | 'ollama' | 'openai' | 'custom';
    model?: string;
    /** Base URL for ollama/custom. Ignored for local and openai. */
    baseUrl?: string;
    /** Environment variable that holds the key. The key itself is never written down. */
    apiKeyEnv?: string;
    /** false keeps the built-in analyser even when a provider is set. */
    enabled?: boolean;
    timeoutMs?: number;
  };
}

export const DEFAULT_CRAWL: Required<CrawlConfig> = { maxPages: 15, maxLinks: 150, concurrency: 6, timeoutMs: 15000 };

export const MODULE_KEYS: SL.CategoryKey[] = [
  'seo', 'hreflang', 'links', 'website', 'performance', 'lighthouse',
  'coverage', 'cloudflare', 'security', 'secrets', 'mobile', 'memory', 'rules',
];

/** Modules that run without a browser. The web app and CLI use these. */
export const NON_BROWSER_MODULES: SL.CategoryKey[] = ['seo', 'hreflang', 'links', 'website', 'cloudflare', 'security', 'secrets', 'rules'];

const FAIL_ON: FailOn[] = ['fail', 'warn', 'never'];

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function strings(v: unknown, where: string): string[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.some((s) => typeof s !== 'string')) throw new ConfigError(`${where} must be an array of strings.`);
  return (v as string[]).map((s) => s.trim()).filter(Boolean);
}

function bool(v: unknown, where: string): boolean | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'boolean') throw new ConfigError(`${where} must be true or false.`);
  return v;
}

function num(v: unknown, where: string, min: number, max: number): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new ConfigError(`${where} must be a number between ${min} and ${max}.`);
  return v;
}

function severity(v: unknown, where: string): 'fail' | 'warn' | undefined {
  if (v === undefined) return undefined;
  if (v !== 'fail' && v !== 'warn') throw new ConfigError(`${where} must be "fail" or "warn".`);
  return v;
}

/**
 * Validate and normalise a config object. Throws ConfigError with a message that names the
 * exact field, so a typo in sightline.config.mjs is caught before any network request.
 */
export function normalizeConfig(raw: unknown): { config: ProjectConfig; warnings: string[] } {
  const warnings: string[] = [];
  if (!isObj(raw)) throw new ConfigError('The config must export an object (module.exports = { baseUrl: … }).');
  const baseUrl = String(raw.baseUrl ?? '').trim();
  if (!baseUrl) throw new ConfigError('baseUrl is required, e.g. "http://localhost:3000".');
  let parsedBase: URL;
  try {
    parsedBase = new URL(/^https?:\/\//i.test(baseUrl) ? baseUrl : `https://${baseUrl}`);
  } catch {
    throw new ConfigError(`baseUrl "${baseUrl}" is not a valid URL.`);
  }

  const pages: PageRule[] = [];
  if (raw.pages !== undefined) {
    if (!Array.isArray(raw.pages)) throw new ConfigError('pages must be an array.');
    raw.pages.forEach((p, i) => {
      const where = `pages[${i}]`;
      if (!isObj(p)) throw new ConfigError(`${where} must be an object.`);
      if (typeof p.url !== 'string' || !p.url.trim()) throw new ConfigError(`${where}.url is required.`);
      pages.push({
        url: p.url.trim(),
        indexable: bool(p.indexable, `${where}.indexable`),
        requiredSchemaTypes: strings(p.requiredSchemaTypes, `${where}.requiredSchemaTypes`),
        forbiddenSchemaTypes: strings(p.forbiddenSchemaTypes, `${where}.forbiddenSchemaTypes`),
        recommendedSchemaTypes: strings(p.recommendedSchemaTypes, `${where}.recommendedSchemaTypes`),
        titleMustContain: strings(p.titleMustContain, `${where}.titleMustContain`),
        descriptionMustContain: strings(p.descriptionMustContain, `${where}.descriptionMustContain`),
        missingSchemaSeverity: severity(p.missingSchemaSeverity, `${where}.missingSchemaSeverity`),
        skip: bool(p.skip, `${where}.skip`),
      });
    });
    const seen = new Set<string>();
    for (const p of pages) {
      const key = p.url.replace(/\/$/, '') || '/';
      if (seen.has(key)) warnings.push(`pages lists ${p.url} more than once; the last rule wins.`);
      seen.add(key);
    }
  }

  const modules = strings(raw.modules, 'modules') as SL.CategoryKey[] | undefined;
  if (modules) {
    const bad = modules.filter((m) => !MODULE_KEYS.includes(m));
    if (bad.length) warnings.push(`Unknown module(s) ignored: ${bad.join(', ')}.`);
  }

  const r = isObj(raw.robots) ? raw.robots : {};
  const s = isObj(raw.sitemap) ? raw.sitemap : {};
  const disc = isObj(s.discover) ? s.discover : undefined;
  const group = (g: Record<string, unknown>, where: string): DiscoverGroup | null => {
    const include = strings(g.includePatterns, `${where}.includePatterns`);
    if (!include?.length) return null;
    return {
      includePatterns: include,
      excludePatterns: strings(g.excludePatterns, `${where}.excludePatterns`),
      maxUrls: num(g.maxUrls, `${where}.maxUrls`, 1, 5000),
      rule: isObj(g.rule) ? (g.rule as DiscoverGroup['rule']) : undefined,
    };
  };
  let discover: SitemapDiscover | undefined;
  if (disc) {
    const groups = Array.isArray(disc.groups)
      ? disc.groups.map((g, i) => group(isObj(g) ? g : {}, `sitemap.discover.groups[${i}]`)).filter((g): g is DiscoverGroup => Boolean(g))
      : [];
    const base = group(disc, 'sitemap.discover');
    if (groups.length) discover = { includePatterns: groups.flatMap((g) => g.includePatterns), groups, ...(base?.excludePatterns ? { excludePatterns: base.excludePatterns } : {}) };
    else if (base) discover = base;
    if (discover && !discover.rule && !discover.groups?.some((g) => g.rule)) {
      warnings.push('sitemap.discover has no rule; discovered URLs will only be checked for reachability.');
    }
  }

  const failOnRaw = raw.failOn;
  const failOn: FailOn = FAIL_ON.includes(failOnRaw as FailOn) ? (failOnRaw as FailOn) : 'fail';
  if (failOnRaw !== undefined && !FAIL_ON.includes(failOnRaw as FailOn)) warnings.push(`failOn must be "fail", "warn" or "never"; using "fail".`);

  const crawl = isObj(raw.crawl) ? raw.crawl : {};
  const output = isObj(raw.output) ? raw.output : {};
  const project = isObj(raw.project) ? raw.project : {};
  const schema = isObj(raw.schema) ? raw.schema : {};

  const config: ProjectConfig = {
    baseUrl: parsedBase.origin + (baseUrl.trim().replace(/\/+$/, '') === parsedBase.origin ? '' : ''),
    project: { name: typeof project.name === 'string' ? project.name : undefined, description: typeof project.description === 'string' ? project.description : undefined },
    crawl: {
      maxPages: num(crawl.maxPages, 'crawl.maxPages', 1, 500),
      maxLinks: num(crawl.maxLinks, 'crawl.maxLinks', 1, 5000),
      concurrency: num(crawl.concurrency, 'crawl.concurrency', 1, 32),
      timeoutMs: num(crawl.timeoutMs, 'crawl.timeoutMs', 500, 120000),
    },
    modules,
    pages,
    sitemap: {
      url: typeof s.url === 'string' ? s.url : undefined,
      mustInclude: strings(s.mustInclude, 'sitemap.mustInclude'),
      mustNotInclude: strings(s.mustNotInclude, 'sitemap.mustNotInclude'),
      mustNotIncludeSeverity: severity(s.mustNotIncludeSeverity, 'sitemap.mustNotIncludeSeverity'),
      mustIncludeSeverity: severity(s.mustIncludeSeverity, 'sitemap.mustIncludeSeverity'),
      required: bool(s.required, 'sitemap.required'),
      requireAbsoluteUrls: bool(s.requireAbsoluteUrls, 'sitemap.requireAbsoluteUrls'),
      discover,
    },
    robots: {
      url: typeof r.url === 'string' ? r.url : undefined,
      mustIncludeDisallow: strings(r.mustIncludeDisallow, 'robots.mustIncludeDisallow'),
      mustNotIncludeDisallow: strings(r.mustNotIncludeDisallow, 'robots.mustNotIncludeDisallow'),
      mustIncludeSitemap: bool(r.mustIncludeSitemap, 'robots.mustIncludeSitemap'),
      mustIncludeDisallowSeverity: severity(r.mustIncludeDisallowSeverity, 'robots.mustIncludeDisallowSeverity'),
      mustNotIncludeDisallowSeverity: severity(r.mustNotIncludeDisallowSeverity, 'robots.mustNotIncludeDisallowSeverity'),
      required: bool(r.required, 'robots.required'),
    },
    schema: {
      requiredTypes: strings(schema.requiredTypes, 'schema.requiredTypes'),
      recommendedTypes: strings(schema.recommendedTypes, 'schema.recommendedTypes'),
    },
    failOn,
    output: {
      html: typeof output.html === 'string' ? output.html : undefined,
      json: typeof output.json === 'string' ? output.json : undefined,
      markdown: typeof output.markdown === 'string' ? output.markdown : undefined,
    },
    ai: resolveAiConfig(raw.ai),
  };
  return { config, warnings };
}

/** Resolve a page URL (absolute or relative) against baseUrl. */
export function resolveUrl(baseUrl: string, url: string): string {
  try {
    return new URL(url, baseUrl.endsWith('/') ? baseUrl : baseUrl + '/').href;
  } catch {
    return url;
  }
}

/** The pathname of a URL, relative to baseUrl, always starting with "/" and without a trailing slash (except "/"). */
export function urlPath(url: string, baseUrl?: string): string {
  let path: string;
  try {
    path = new URL(url, baseUrl).pathname;
  } catch {
    path = url;
  }
  const clean = '/' + path.replace(/^\/+/, '');
  return clean.length > 1 ? clean.replace(/\/+$/, '') : '/';
}

/** Turn "/services/*" into a RegExp that matches a URL path. "*" matches one path segment or more. */
export function pathPattern(pattern: string): RegExp {
  const core = pattern.trim().replace(/\/+$/, '') || '/';
  const escaped = core.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^?#]*');
  return new RegExp(`^${escaped}/?(?:$|[?#])`);
}

/** Does a path match any of these patterns, or is it equal to (or below) one of these prefixes? */
export function pathMatches(path: string, patterns: string[]): boolean {
  return patterns.some((p) => pathPattern(p).test(path) || (p.includes('*') && pathPattern(p.replace(/\/?\*$/, '/*')).test(path)));
}

/** Days/parse helper: does this page rule accept the given path? */
export function pageRuleMatches(rule: PageRule, path: string): boolean {
  const p = rule.url.trim();
  if (p.includes('*')) return pathPattern(p.startsWith('http') ? new URL(p).pathname : p).test(path);
  let target: string;
  try {
    target = new URL(p, 'http://placeholder.local').pathname;
  } catch {
    target = p;
  }
  const a = target.replace(/\/+$/, '') || '/';
  return a === path || (a === '' && path === '/');
}
