/**
 * Project rule enforcement: does the live site obey the rules written in sightline.config.mjs?
 *
 * This is separate from the generic SEO audit (seo.ts). The generic audit asks "is this good SEO?".
 * This module asks "does /login stay indexable and is /admin kept out of the sitemap?" — the
 * questions a project like Pishkan actually needs answered in CI.
 */
import * as cheerio from 'cheerio';
import { fetchUrl, check, category, pool } from './util';
import { clean } from './page';
import { analyseSchema, hasType, type SchemaReport } from './schema';
import { parseRobots, parseSitemapXml } from './site';
import { resolveUrl, urlPath, pathMatches, pathPattern, type PageRule, type ProjectConfig } from './config';

export interface TargetResult {
  url: string;
  finalUrl: string;
  path: string;
  status: number;
  title: string;
  description: string;
  canonical: string;
  /** noindex from a meta robots tag or an X-Robots-Tag header. */
  noindex: boolean;
  /** Which directive caused noindex, for the report. */
  noindexSource: string;
  robotsBlocked: boolean;
  schemaTypes: string[];
  schemaErrors: string[];
  schemaProblems: string[];
  /** True when the crawl could not read the HTML (network error, 4xx/5xx, non-HTML). */
  failed: boolean;
  error: string;
  /** Which rules were applied to this URL (a configured page rule, the discover rule, or both). */
  rules: string[];
}

export interface RulesData {
  baseUrl: string;
  failOn: string;
  pages: { url: string; path: string; indexable: boolean; failed: boolean; fails: number; warns: number }[];
  robots: { url: string; status: number; sitemaps: string[]; disallowed: string[]; parsed: boolean };
  sitemap: { url: string; status: number; found: boolean; count: number; privateUrls: string[]; nonAbsolute: string[]; missing: string[]; unwanted: string[] };
  discovered: string[];
  totals: { pass: number; warn: number; fail: number; info: number };
}

export interface RulesResult {
  category: SL.Category<RulesData>;
  /** One entry per URL with at least one fail or warn. */
  summary: { target: string; fails: number; warns: number }[];
}

const abs = (baseUrl: string, url: string | undefined, fallback: string): string => resolveUrl(baseUrl, url && url.trim() ? url : fallback);

/** Is this sitemap URL private? Matches the config's private prefixes and the built-in token/private hints. */
function looksPrivate(url: string, patterns: string[]): boolean {
  const path = urlPath(url);
  if (pathMatches(path, patterns)) return true;
  // Built-in hints: these are never useful in a sitemap even when a project forgets to list them.
  return /^\/(admin|staff|panel|login-admin|invite|reset-password|verify-email|app)(\/|$)/i.test(path) || /\/(reset|verify)[-_]?(password|token|email)\b/i.test(path);
}

function privatePrefix(patterns: string[]): string[] {
  return patterns.map((p) => p.replace(/\*+$/, '').replace(/\/+$/, '')).filter(Boolean);
}

/** Fetch one page and read the signals the rules care about. */
async function readTarget(url: string, robots: ReturnType<typeof parseRobots> | null, timeoutMs: number): Promise<TargetResult> {
  const path = urlPath(url);
  const base: TargetResult = {
    url, finalUrl: url, path, status: 0, title: '', description: '', canonical: '', noindex: false, noindexSource: '',
    robotsBlocked: false, schemaTypes: [], schemaErrors: [], schemaProblems: [], failed: true, error: '', rules: [],
  };
  const res = await fetchUrl(url, { timeout: timeoutMs });
  if (res.status === 0) return { ...base, error: res.error || 'no response' };
  const ct = res.headers['content-type'] || '';
  const isHtml = !ct || /html|xml/i.test(ct);
  base.status = res.status;
  base.finalUrl = res.finalUrl;
  if (!res.status || res.status >= 400 || !isHtml) {
    return { ...base, error: `HTTP ${res.status || 'no response'}${isHtml ? '' : ` (${ct})`}` };
  }
  const $ = cheerio.load(res.body);
  const robotsMeta = ($('meta[name="robots" i]').attr('content') || '').trim();
  const xRobots = (res.headers['x-robots-tag'] || '').trim();
  const noindex = /noindex/i.test(robotsMeta) || /noindex/i.test(xRobots);
  const schema: SchemaReport = analyseSchema($);
  return {
    ...base,
    title: clean($('head > title').first().text()),
    description: clean($('meta[name="description" i]').attr('content')),
    canonical: clean($('link[rel="canonical" i]').attr('href')),
    finalUrl: res.finalUrl,
    status: res.status,
    noindex,
    noindexSource: /noindex/i.test(robotsMeta) ? `meta robots="${robotsMeta}"` : /noindex/i.test(xRobots) ? `X-Robots-Tag: ${xRobots}` : '',
    robotsBlocked: robots ? robots.isBlocked(path) : false,
    schemaTypes: schema.types,
    schemaErrors: schema.errors.map((e) => `JSON-LD block ${e.block}: ${e.message}`),
    schemaProblems: schema.missing.filter((p) => p.level === 'required').map((p) => `${p.type}: missing ${p.missing.join(', ')}`),
    failed: false,
    error: '',
  };
}

/** Apply one configured page rule to one fetched page and push checks. */
function applyPageRule(
  checks: SL.Check[], target: TargetResult, rule: PageRule, kind: string,
  robotsSitemapDisallowed: boolean, config: ProjectConfig, globalSchema: { required: string[]; recommended: string[] },
): void {
  const id = `rules.page.${kind}.${target.path}`;
  target.rules.push(kind === 'discover' ? `discover rule` : `page rule`);

  // 1) Is the page reachable at all? Every other rule depends on this.
  if (target.failed) {
    checks.push(check(`${id}.reachable`, `${target.path} loads`, 'fail', `Could not read ${target.url}: ${target.error}`, {
      weight: 3, items: [target.url], current: `HTTP ${target.status || 'no response'}`, why: `A public route that does not load cannot rank, and the sitemap or links pointing to it are broken.`,
      fix: target.status >= 400 ? `Fix the route so it returns 200 (currently ${target.status}).` : 'Check that the dev server is running and that baseUrl in sightline.config.mjs is correct.',
    }));
    return;
  }
  checks.push(check(`${id}.reachable`, `${target.path} loads`, 'pass', `HTTP ${target.status} · "${target.title.slice(0, 70)}"`, { weight: 3 }));

  // 2) Indexability: config says it must (or must not) be indexable.
  if (rule.indexable === true) {
    const blockers: string[] = [];
    if (target.noindex) blockers.push(`the page sends noindex (${target.noindexSource})`);
    if (target.robotsBlocked || robotsSitemapDisallowed) blockers.push('robots.txt disallows the path');
    // Blocked in robots.txt but crawled anyway (a browser audit ignores robots.txt): say so honestly.
    const note = target.robotsBlocked ? ' (robots.txt blocks a real crawler; Sightline fetched it anyway to check the page)' : '';
    checks.push(blockers.length
      ? check(`${id}.indexable`, `${target.path} is indexable`, 'fail', `Not indexable: ${blockers.join(' and ')}.`, {
          weight: 4, items: blockers, current: target.noindexSource || 'robots.txt Disallow',
          why: 'A page that is noindex or disallowed is removed from Google results even when it is linked from the menu.',
          fix: `Remove the noindex directive${robotsSitemapDisallowed ? ' and drop the Disallow line for this path from robots.txt' : ''}. Public pages such as /login and /register must stay indexable.`,
        })
      : check(`${id}.indexable`, `${target.path} is indexable`, 'pass', `No noindex, allowed by robots.txt.${note}`, { weight: 4 }));
  } else if (rule.indexable === false) {
    // A robots.txt Disallow alone does not keep a URL out of the index: Google may still list the
    // URL (without a snippet) when it is linked from elsewhere. A noindex directive is what removes it.
    const blocked = target.robotsBlocked || robotsSitemapDisallowed;
    checks.push(target.noindex
      ? check(`${id}.noindex`, `${target.path} is noindex`, 'pass', `noindex via ${target.noindexSource}.${blocked ? ' Also disallowed in robots.txt.' : ''}`, { weight: 3 })
      : check(`${id}.noindex`, `${target.path} is noindex`, blocked ? 'warn' : 'fail',
        blocked
          ? 'Private page is not noindex; only robots.txt blocks it.'
          : 'Private page is indexable (no noindex, and robots.txt allows it).',
        {
          weight: 3, target: target.url,
          current: blocked ? 'robots.txt Disallow only, no noindex directive' : 'no noindex directive, path crawlable',
          why: 'robots.txt stops crawling but not indexing: a disallowed URL that is linked can still appear in results. Private areas (admin, panel, token pages) must send noindex as well.',
          fix: `Add <meta name="robots" content="noindex, nofollow"> (or X-Robots-Tag) to this page's SSR head${blocked ? '' : `, and a Disallow line for ${target.path} in robots.txt`}.`,
        }));
  }

  // 3) Schema requirements.
  const required = [...new Set([...(rule.requiredSchemaTypes ?? []), ...(rule.indexable === false ? [] : globalSchema.required)])];
  // A type that is required must not also be reported as missing-and-recommended.
  const requiredLower = new Set(required.map((t) => t.toLowerCase()));
  const recommended = [...new Set([...(rule.recommendedSchemaTypes ?? []), ...(rule.indexable === false ? [] : globalSchema.recommended)])]
    .filter((t) => !requiredLower.has(t.toLowerCase()));
  const missingSeverity: SL.Status = rule.missingSchemaSeverity ?? 'fail';
  for (const type of required) {
    if (hasType(target.schemaTypes, type)) {
      checks.push(check(`${id}.schema.${type}`, `${target.path} has ${type} schema`, 'pass', `${type} found.`, { weight: 2 }));
    } else {
      checks.push(check(`${id}.schema.${type}`, `${target.path} has ${type} schema`, missingSeverity, `Missing required ${type} JSON-LD.`, {
        weight: 2, target: target.url, current: target.schemaTypes.length ? `found: ${target.schemaTypes.join(', ')}` : 'no JSON-LD on the page',
        why: `${type} is what Google reads for this page type (rich results, site name, breadcrumbs). Without it the page can still rank but loses the enhanced listing.`,
        fix: `Render a <script type="application/ld+json"> block with "@type": "${type}" in the SSR head for ${target.path}.`,
        items: [`expected: ${type}`, `found: ${target.schemaTypes.join(', ') || 'none'}`],
      }));
    }
  }
  for (const type of rule.forbiddenSchemaTypes ?? []) {
    checks.push(hasType(target.schemaTypes, type)
      ? check(`${id}.schema.forbid.${type}`, `${target.path} must not use ${type}`, 'fail', `${type} is present but forbidden for this page.`, {
          weight: 2, target: target.url, current: `${type} present`, why: 'Wrong structured data confuses Google and can trigger a manual action for misleading markup.', fix: `Remove ${type} from the page's JSON-LD.`,
        })
      : check(`${id}.schema.forbid.${type}`, `${target.path} must not use ${type}`, 'pass', `${type} is absent.`));
  }
  for (const type of recommended) {
    if (hasType(target.schemaTypes, type)) continue;
    checks.push(check(`${id}.schema.rec.${type}`, `${target.path} could add ${type} schema`, 'warn', `Recommended ${type} JSON-LD is missing.`, {
      weight: 1, target: target.url, current: target.schemaTypes.join(', ') || 'no JSON-LD', why: `${type} adds rich results and clearer context for search engines; it is not blocking.`,
      fix: `Add ${type} JSON-LD to ${target.path}.`,
    }));
  }

  // 4) JSON-LD that does not parse at all: always a fail, whatever the page type.
  checks.push(target.schemaErrors.length
    ? check(`${id}.schema-parse`, `${target.path} JSON-LD parses`, 'fail', `${target.schemaErrors.length} broken JSON-LD block(s).`, {
        weight: 2, target: target.url, items: target.schemaErrors, current: target.schemaErrors.join('; '),
        why: 'Invalid JSON-LD is ignored completely, so every type declared in that block is lost.',
        fix: 'Fix the JSON syntax (usually a trailing comma or an unescaped quote) and validate it with the Rich Results Test.',
      })
    : check(`${id}.schema-parse`, `${target.path} JSON-LD parses`, helpPass(target), target.schemaTypes.length ? `Types: ${target.schemaTypes.join(', ')}` : 'No JSON-LD on the page.', { weight: 2 }));

  // 5) Required fields inside the types the page declares.
  const fieldProblems = target.schemaProblems;
  checks.push(fieldProblems.length
    ? check(`${id}.schema-fields`, `${target.path} schema fields`, 'warn', `${fieldProblems.length} type(s) missing required fields.`, {
        weight: 2, target: target.url, items: fieldProblems, current: fieldProblems.join('; '),
        why: 'A type without its required fields is ignored by Google, so the rich result does not appear.',
        fix: 'Add the missing properties to the JSON-LD (Google ignores a type whose required properties are absent).',
      })
    : check(`${id}.schema-fields`, `${target.path} schema fields`, 'pass', 'Required schema fields are present.', { weight: 2 }));

  // 6) Text rules from config.
  for (const needle of rule.titleMustContain ?? []) {
    const ok = target.title.toLowerCase().includes(needle.toLowerCase());
    checks.push(check(`${id}.title.${needle}`, `${target.path} title contains "${needle}"`, ok ? 'pass' : 'fail', ok ? `"${target.title}"` : `"${target.title}" does not contain "${needle}".`, {
      weight: 2, target: target.url, current: target.title || '(no title)', why: 'The title is the headline in search results; a required word (brand, product) missing loses clarity.', fix: `Include "${needle}" in the <title> of ${target.path}.`,
    }));
  }
  for (const needle of rule.descriptionMustContain ?? []) {
    const ok = target.description.toLowerCase().includes(needle.toLowerCase());
    checks.push(check(`${id}.desc.${needle}`, `${target.path} description contains "${needle}"`, ok ? 'pass' : 'fail', ok ? 'Found.' : `Description does not contain "${needle}".`, {
      weight: 1, target: target.url, current: target.description || '(no description)', why: 'The meta description is the snippet under the title; missing the required wording weakens the click-through.', fix: `Include "${needle}" in the meta description of ${target.path}.`,
    }));
  }
}

/** A pass message that mentions there was nothing to check, so a reader is not misled. */
function helpPass(t: TargetResult): SL.Status {
  return t.schemaTypes.length ? 'pass' : 'info';
}

/**
 * Run every configured rule and return a `rules` category.
 * Network: robots.txt, sitemap, and one request per configured/discovered page.
 */
export async function auditRules(
  config: ProjectConfig,
  pageUrls: string[],
  onLog: (s: string) => void = () => undefined,
): Promise<RulesResult> {
  const checks: SL.Check[] = [];
  const crawl = config.crawl ?? {};
  const timeoutMs = crawl.timeoutMs ?? 15000;
  const concurrency = crawl.concurrency ?? 6;
  const allPages = config.pages ?? [];
  const privatePatterns = privatePrefix([...(config.sitemap?.mustNotInclude ?? []), ...allPages.filter((p) => p.indexable === false).map((p) => p.url)]);

  // ---- robots.txt ----
  onLog('Reading robots.txt against the project rules');
  const robotsUrl = abs(config.baseUrl, config.robots?.url, '/robots.txt');
  const robotsRes = await fetchUrl(robotsUrl, { timeout: 10000 });
  const robotsBody = robotsRes.status === 200 && !/<html/i.test(robotsRes.body.slice(0, 500)) ? robotsRes.body : '';
  const robots = robotsBody ? parseRobots(robotsBody) : null;
  const disallowLines = [...robotsBody.matchAll(/^\s*disallow\s*:\s*(\S.*)$/gim)].map((m) => m[1].trim()).filter((v) => v && v !== '/');

  if (config.robots?.required !== false) {
    checks.push(robots
      ? check('rules.robots.present', 'robots.txt is served', 'pass', `${robotsUrl} — ${disallowLines.length} Disallow rule(s).`, { weight: 2 })
      : check('rules.robots.present', 'robots.txt is served', 'fail', robotsRes.status === 200 ? 'robots.txt returns HTML, not a robots file.' : `robots.txt returned ${robotsRes.status || 'no response'} for ${robotsUrl}.`, {
          weight: 2, current: `HTTP ${robotsRes.status || 'no response'}`, why: 'Without robots.txt Google crawls everything, including admin and token pages.',
          fix: 'Serve /robots.txt from the API (text/plain) and list the private Disallow rules plus the Sitemap line.',
        }));
  }

  for (const want of config.robots?.mustIncludeDisallow ?? []) {
    const covered = disallowLines.some((d) => want === d || want.startsWith(d) || d.startsWith(want.replace(/\/$/, '') + '/') || want.replace(/\/$/, '') === d.replace(/\/$/, ''));
    const sev: SL.Status = config.robots?.mustIncludeDisallowSeverity ?? 'fail';
    checks.push(covered
      ? check(`rules.robots.disallow.${want}`, `robots.txt disallows ${want}`, 'pass', 'Covered by a Disallow rule.', { weight: 2 })
      : check(`rules.robots.disallow.${want}`, `robots.txt disallows ${want}`, sev, `No Disallow rule covers ${want}.`, {
          weight: 2, current: disallowLines.join(', ') || '(no Disallow lines)', why: 'Private areas that are not disallowed can be crawled and indexed, leaking internal screens and token URLs.', fix: `Add "Disallow: ${want}" to robots.txt.`,
        }));
  }

  for (const avoid of config.robots?.mustNotIncludeDisallow ?? []) {
    const hit = disallowLines.find((d) => d === avoid || avoid === d || avoid.startsWith(d));
    const sev: SL.Status = config.robots?.mustNotIncludeDisallowSeverity ?? 'fail';
    checks.push(hit
      ? check(`rules.robots.allow.${avoid}`, `robots.txt keeps ${avoid} crawlable`, sev, `robots.txt has "Disallow: ${hit}", which blocks ${avoid}.`, {
          weight: 4, current: `Disallow: ${hit}`, why: `Disallowing ${avoid} hides a public page that should rank, and Google may still index the URL without a description.`,
          fix: `Remove the Disallow line for ${avoid}. Public pages must stay crawlable and indexable.`,
        })
      : check(`rules.robots.allow.${avoid}`, `robots.txt keeps ${avoid} crawlable`, 'pass', 'No Disallow rule blocks it.', { weight: 4 }));
  }

  if (config.robots?.mustIncludeSitemap !== false) {
    const list = robots?.sitemaps ?? [];
    checks.push(list.length
      ? check('rules.robots.sitemap', 'robots.txt names the sitemap', 'pass', list.join(', '), { weight: 1 })
      : check('rules.robots.sitemap', 'robots.txt names the sitemap', 'warn', 'No Sitemap: line in robots.txt.', {
          weight: 1, current: '(none)', why: 'The Sitemap line is how crawlers discover new pages quickly.', fix: `Add "Sitemap: ${abs(config.baseUrl, config.sitemap?.url, '/sitemap.xml')}" to robots.txt.`,
        }));
  }

  // ---- sitemap ----
  onLog('Reading the sitemap against the project rules');
  const sitemapUrl = abs(config.baseUrl, config.sitemap?.url, '/sitemap.xml');
  const smRes = await fetchUrl(sitemapUrl, { timeout: timeoutMs });
  const smOk = smRes.status === 200 && /<(urlset|sitemapindex)/i.test(smRes.body);
  let sitemapUrls: string[] = smOk ? parseSitemapXml(smRes.body).locs : [];
  if (smOk && /<sitemapindex/i.test(smRes.body)) {
    const children = sitemapUrls.slice(0, 10);
    const childrenContent = await pool(children, 3, async (u) => {
      const r = await fetchUrl(u, { timeout: timeoutMs });
      return r.status === 200 ? parseSitemapXml(r.body).locs : [];
    });
    sitemapUrls = childrenContent.flatMap((x) => x ?? []);
  }

  if (config.sitemap?.required !== false) {
    checks.push(smOk
      ? check('rules.sitemap.present', 'sitemap.xml is served', 'pass', `${sitemapUrl} — ${sitemapUrls.length} URL(s).`, { weight: 2 })
      : check('rules.sitemap.present', 'sitemap.xml is served', 'fail', `sitemap.xml returned ${smRes.status || 'no response'} for ${sitemapUrl}.`, {
          weight: 2, current: `HTTP ${smRes.status || 'no response'}`, why: 'Without a sitemap Google finds new service and blog pages slowly, and the sitemap is where you declare what is public.', fix: 'Serve /sitemap.xml from the API with absolute URLs and no private routes.',
        }));
  }

  const sitemapPaths = sitemapUrls.map((u) => urlPath(u));
  const missingInclude = (config.sitemap?.mustInclude ?? []).filter((want) => {
    const target = urlPath(want);
    return !sitemapUrls.some((u) => u.replace(/\/$/, '') === resolveUrl(config.baseUrl, want).replace(/\/$/, '') || urlPath(u) === target);
  });
  const includeSev: SL.Status = config.sitemap?.mustIncludeSeverity ?? 'fail';
  for (const want of config.sitemap?.mustInclude ?? []) {
    const ok = !missingInclude.includes(want);
    checks.push(check(`rules.sitemap.include.${want}`, `sitemap.xml includes ${want}`, ok ? 'pass' : includeSev, ok ? 'Present.' : `Missing from the sitemap (${sitemapUrls.length} URLs read).`, {
      weight: 2, current: ok ? 'present' : 'absent', why: 'A public page missing from the sitemap is discovered late and looks unintentional to crawlers.', fix: `Add ${resolveUrl(config.baseUrl, want)} to /sitemap.xml.`,
    }));
  }

  const unwanted = sitemapUrls.filter((u) => looksPrivate(u, config.sitemap?.mustNotInclude ?? []));
  const excludeSev: SL.Status = config.sitemap?.mustNotIncludeSeverity ?? 'fail';
  checks.push(unwanted.length
    ? check('rules.sitemap.private', 'sitemap.xml has no private URLs', excludeSev, `${unwanted.length} private URL(s) in the sitemap.`, {
        weight: 4, items: unwanted.slice(0, 20).map((u) => urlPath(u)), current: unwanted.slice(0, 5).join(', '),
        why: 'Listing admin, panel or token URLs in the sitemap invites Google to crawl them and publishes private routes.', fix: 'Filter private routes out of the dynamic sitemap generator, or mark them noindex and keep them out of the sitemap.',
      })
    : check('rules.sitemap.private', 'sitemap.xml has no private URLs', 'pass', `Checked ${sitemapUrls.length} URL(s) against ${(config.sitemap?.mustNotInclude ?? []).length} private pattern(s).`, { weight: 4 }));

  if (config.sitemap?.requireAbsoluteUrls !== false) {
    const nonAbsolute = sitemapUrls.filter((u) => !/^https?:\/\//i.test(u));
    checks.push(nonAbsolute.length
      ? check('rules.sitemap.absolute', 'sitemap URLs are absolute', 'fail', `${nonAbsolute.length} URL(s) are not absolute.`, { weight: 1, items: nonAbsolute.slice(0, 10), fix: 'Every <loc> must be a full https:// URL with the canonical host.' })
      : check('rules.sitemap.absolute', 'sitemap URLs are absolute', sitemapUrls.length ? 'pass' : 'info', `${sitemapUrls.length} URL(s) checked.`, { weight: 1 }));
  }
  if (sitemapPaths.some((p) => p !== '/' && p.endsWith('/'))) {
    checks.push(check('rules.sitemap.slashes', 'Consistent trailing slashes', 'warn', 'Some sitemap URLs end with a slash and some do not.', { fix: 'Pick one canonical form (usually without the trailing slash) and use it everywhere, including the canonical tag.' }));
  }

  // ---- pages ----
  const globalSchema = { required: config.schema?.requiredTypes ?? [], recommended: config.schema?.recommendedTypes ?? [] };
  const explicit = allPages.filter((p) => !p.skip);
  const discovered: string[] = [];
  /** url -> the discover rule(s) that apply to it */
  const discoveredRules = new Map<string, { rule: PageRule; label: string }[]>();
  const disc = config.sitemap?.discover;
  if (disc) {
    const groups = disc.groups?.length ? disc.groups : [{ includePatterns: disc.includePatterns, excludePatterns: disc.excludePatterns, maxUrls: disc.maxUrls, rule: disc.rule }];
    for (const g of groups) {
      const max = g.maxUrls ?? disc.maxUrls ?? 200;
      const label = g.includePatterns.join(' ') || 'discover';
      let taken = 0;
      for (const u of sitemapUrls) {
        if (taken >= max) break;
        const path = urlPath(u);
        if (!g.includePatterns.some((p) => pathPattern(p).test(path))) continue;
        if ((g.excludePatterns ?? disc.excludePatterns ?? []).some((p) => pathPattern(p).test(path))) continue;
        if (explicit.some((e) => urlPath(e.url) === path)) continue;
        if (!g.rule) continue;
        const abs = resolveUrl(config.baseUrl, u);
        if (!discovered.includes(abs)) { discovered.push(abs); taken++; }
        discoveredRules.set(abs, [...(discoveredRules.get(abs) ?? []), { rule: { url: path, ...g.rule }, label }]);
      }
    }
  }
  const targets = [...new Set([...explicit.map((p) => resolveUrl(config.baseUrl, p.url)), ...discovered, ...pageUrls.map((u) => resolveUrl(config.baseUrl, u))])];
  onLog(`Checking ${targets.length} page(s) against the project rules`);
  const fetched = await pool(targets, concurrency, async (u) => readTarget(u, robots, timeoutMs));

  const pageSummary: RulesData['pages'] = [];
  const summary: { target: string; fails: number; warns: number }[] = [];
  fetched.forEach((t, i) => {
    if (!t) return;
    const before = checks.length;
    const path = t.path;
    const explicitRule = explicit.find((p) => (p.url.includes('*') ? pathPattern(p.url).test(path) : urlPath(p.url) === path));
    if (explicitRule) {
      const robotsDisallowed = (config.robots?.mustNotIncludeDisallow ?? []).some((allowed) => allowed === path || path.startsWith(allowed)) && disallowLines.some((d) => path === d || path.startsWith(d.endsWith('/') ? d : d + '/'));
      applyPageRule(checks, t, explicitRule, 'page', Boolean(robotsDisallowed), config, globalSchema);
    } else if (discoveredRules.has(targets[i])) {
      // Discovered from the sitemap: one rule per matching group (services, blog, …).
      const robotsAllowed = !disallowLines.some((d) => path === d || path.startsWith(d.endsWith('/') ? d : d + '/'));
      for (const { rule: dr, label } of discoveredRules.get(targets[i])!) {
        applyPageRule(checks, t, dr, `discover-${label}`, !robotsAllowed, config, globalSchema);
      }
    } else if (pageUrls.includes(t.url)) {
      // An extra page passed on the command line: only check that it loads and is indexable.
      applyPageRule(checks, t, { url: path, indexable: true }, 'cli', false, config, globalSchema);
    }
    const added = checks.slice(before);
    const fails = added.filter((c) => c.status === 'fail').length;
    const warns = added.filter((c) => c.status === 'warn').length;
    pageSummary.push({ url: t.url, path, indexable: explicitRule?.indexable ?? true, failed: t.failed, fails, warns });
    if (fails || warns) summary.push({ target: t.path, fails, warns });
  });

  const data: RulesData = {
    baseUrl: config.baseUrl,
    failOn: config.failOn ?? 'fail',
    pages: pageSummary,
    robots: { url: robotsUrl, status: robotsRes.status, sitemaps: robots?.sitemaps ?? [], disallowed: disallowLines, parsed: Boolean(robots) },
    sitemap: {
      url: sitemapUrl, status: smRes.status, found: smOk, count: sitemapUrls.length,
      privateUrls: unwanted, nonAbsolute: sitemapUrls.filter((u) => !/^https?:\/\//i.test(u)),
      missing: missingInclude, unwanted,
    },
    discovered,
    totals: { pass: 0, warn: 0, fail: 0, info: 0 },
  };
  const cat = category('rules', checks, data);
  data.totals = cat.summary;
  return { category: cat, summary };
}
