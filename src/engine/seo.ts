import { check, category, fetchUrl } from './util';
import { clean, type Page } from './page';
import type { SiteInfo } from './site';
import { socialChecks } from './social';
import { contentQualityChecks } from './content-quality';
import { analyseSchema, describeProblem } from './schema';

export interface SeoData {
  title: string;
  description: string;
  h1: string;
  words: number;
  lang: string;
  schemaTypes: string[];
  pagesCrawled: number;
}

export async function auditSeo(page: Page, site: SiteInfo, extraChecks: SL.Check[] = []): Promise<SL.Category<SeoData>> {
  const { $, finalUrl, headers } = page;
  const checks: SL.Check[] = [];

  // Title
  const title = clean($('head > title').first().text());
  if (!title) {
    checks.push(check('seo.title', 'Page title', 'fail', 'No <title> element found.', { weight: 3, fix: 'Add a unique, descriptive <title> of 30–60 characters.' }));
  } else if (title.length < 30 || title.length > 60) {
    checks.push(check('seo.title', 'Page title', 'warn', `"${title}" is ${title.length} characters (ideal 30–60).`, { weight: 3, fix: 'Rewrite the title to 30–60 characters so it is not truncated in results.' }));
  } else {
    checks.push(check('seo.title', 'Page title', 'pass', `"${title}" (${title.length} chars)`, { weight: 3 }));
  }
  const titleCount = $('title').length;
  if (titleCount > 1) checks.push(check('seo.title-multi', 'Single title element', 'warn', `${titleCount} <title> elements found.`, { fix: 'Keep exactly one <title> in <head>.' }));

  // Meta description
  const desc = clean($('meta[name="description" i]').attr('content'));
  if (!desc) checks.push(check('seo.description', 'Meta description', 'fail', 'Missing meta description.', { weight: 2, fix: 'Add a 70–160 character description summarising the page.' }));
  else if (desc.length < 70 || desc.length > 160) checks.push(check('seo.description', 'Meta description', 'warn', `${desc.length} characters (ideal 70–160).`, { weight: 2, fix: 'Adjust the description to 70–160 characters.' }));
  else checks.push(check('seo.description', 'Meta description', 'pass', `${desc.length} characters.`, { weight: 2 }));

  // H1 and heading hierarchy
  const h1s = $('h1').map((_, el) => clean($(el).text())).get().filter(Boolean);
  if (h1s.length === 0) checks.push(check('seo.h1', 'H1 heading', 'fail', 'No <h1> on the page.', { weight: 2, fix: 'Add one <h1> describing the main topic.' }));
  else if (h1s.length > 1) checks.push(check('seo.h1', 'H1 heading', 'warn', `${h1s.length} <h1> elements.`, { weight: 2, items: h1s.slice(0, 10), fix: 'Use a single <h1>; demote the rest to <h2>.' }));
  else checks.push(check('seo.h1', 'H1 heading', 'pass', `"${h1s[0].slice(0, 90)}"`, { weight: 2 }));

  const levels = $('h1,h2,h3,h4,h5,h6').map((_, el) => Number((el as { tagName: string }).tagName.slice(1))).get();
  const skips = new Set<string>();
  for (let i = 1; i < levels.length; i++) if (levels[i] - levels[i - 1] > 1) skips.add(`h${levels[i - 1]} → h${levels[i]}`);
  checks.push(skips.size
    ? check('seo.headings', 'Heading hierarchy', 'warn', `${skips.size} kind(s) of skipped heading level.`, { items: [...skips], fix: 'Do not skip levels (e.g. h2 straight to h4).' })
    : check('seo.headings', 'Heading hierarchy', 'pass', `${levels.length} headings in logical order.`));

  // Canonical
  const canonicals = $('link[rel="canonical" i]').map((_, el) => $(el).attr('href') || '').get();
  let canonicalAbs: string | null = null;
  if (canonicals.length === 0) {
    checks.push(check('seo.canonical', 'Canonical URL', 'warn', 'No canonical link.', { weight: 2, fix: 'Add <link rel="canonical" href="…"> pointing to the preferred URL.' }));
  } else if (canonicals.length > 1) {
    checks.push(check('seo.canonical', 'Canonical URL', 'fail', 'Multiple canonical tags conflict.', { weight: 2, items: canonicals }));
  } else {
    canonicalAbs = new URL(canonicals[0], finalUrl).href;
    const self = canonicalAbs.replace(/\/$/, '') === finalUrl.replace(/\/$/, '');
    checks.push(check('seo.canonical', 'Canonical URL', self ? 'pass' : 'info', self ? 'Self-referencing canonical.' : `Canonicalised to ${canonicalAbs}`, { weight: 2 }));
  }

  // Deeper: does the canonical target itself work? A canonical that points at a broken URL
  // makes Google drop the page instead of trusting the declaration — a fix that looks right
  // in the HTML but does not take effect.
  if (canonicalAbs) {
    const selfRef = canonicalAbs.replace(/\/$/, '') === finalUrl.replace(/\/$/, '');
    let sameOrigin = false;
    try { sameOrigin = new URL(canonicalAbs).origin === new URL(finalUrl).origin; } catch { /* invalid URL */ }
    if (selfRef) {
      checks.push(check('seo.canonical-target', 'Canonical target reachable', 'pass', 'Self-referencing — the target is this page.', { weight: 1 }));
    } else if (!sameOrigin) {
      checks.push(check('seo.canonical-target', 'Canonical target reachable', 'info', `Points to another origin (${new URL(canonicalAbs).origin}) — not fetched.`, { weight: 1 }));
    } else {
      const cres = await fetchUrl(canonicalAbs, { timeout: 8000, readBody: false });
      checks.push(cres.status >= 400 || cres.status === 0
        ? check('seo.canonical-target', 'Canonical target reachable', 'fail', `Canonical URL responds ${cres.status || 'with an error'} — Google treats the page as mis-declared.`, { weight: 1.5, current: canonicalAbs, fix: 'Point the canonical at a URL that returns 200, or make it self-referencing.' })
        : check('seo.canonical-target', 'Canonical target reachable', 'pass', `Target responds ${cres.status}.`, { weight: 1.5 }));
    }
  }

  // Indexability
  const robotsMeta = ($('meta[name="robots" i]').attr('content') || '').toLowerCase();
  const xRobots = (headers['x-robots-tag'] || '').toLowerCase();
  const noindex = robotsMeta.includes('noindex') || xRobots.includes('noindex');
  // A noindex page is not automatically a failure: private areas are *supposed* to be noindex.
  // The project config (rules.ts) decides whether this particular URL must be indexable.
  checks.push(noindex
    ? check('seo.indexable', 'Indexable', 'warn', `Page is set to noindex (${robotsMeta || 'X-Robots-Tag: ' + xRobots}).`, { weight: 3, current: robotsMeta || `X-Robots-Tag: ${xRobots}`, why: 'A noindex page is dropped from Google. That is correct for private areas and wrong for public ones.', fix: 'Remove noindex if this page should appear in search (login, register, services, blog). Keep it on admin/panel/token pages.' })
    : check('seo.indexable', 'Indexable', 'pass', 'No noindex directive.', { weight: 3 }));
  if (site.robots) {
    checks.push(site.robots.isBlocked(new URL(finalUrl).pathname)
      ? check('seo.robots-block', 'Allowed by robots.txt', 'fail', 'robots.txt disallows this URL for all crawlers.', { weight: 3 })
      : check('seo.robots-block', 'Allowed by robots.txt', 'pass', 'Crawlable under robots.txt rules.', { weight: 3 }));
  }

  // Language
  const lang = $('html').attr('lang') || '';
  checks.push(lang
    ? check('seo.lang', 'Document language', 'pass', `lang="${lang}"`)
    : check('seo.lang', 'Document language', 'warn', 'Missing <html lang>.', { fix: 'Add lang (e.g. <html lang="en">) for search engines and screen readers.' }));

  // Image alt text
  const imgs = $('img');
  const noAlt = imgs.filter((_, el) => $(el).attr('alt') === undefined).map((_, el) => $(el).attr('src') || '(inline)').get();
  if (imgs.length === 0) checks.push(check('seo.alt', 'Image alt text', 'info', 'No <img> elements in the HTML.'));
  else checks.push(noAlt.length
    ? check('seo.alt', 'Image alt text', noAlt.length / imgs.length > 0.2 ? 'fail' : 'warn', `${noAlt.length} of ${imgs.length} images missing alt.`, { items: noAlt.slice(0, 25), fix: 'Add descriptive alt text (alt="" for decorative images).' })
    : check('seo.alt', 'Image alt text', 'pass', `All ${imgs.length} images have alt attributes.`));

  // The deeper half of the same question: alt attributes exist, but is the text worth anything?
  // This is the classic "fixed but not really" case — alt="image" on every image passes the
  // presence check while telling Google and screen readers nothing.
  const GENERIC_ALT = /^(image|photo|picture|img|icon|logo|banner|screenshot|graphic|untitled|alt|new|image \d+|photo \d+|picture \d+|dsc\d*)$/i;
  const weakAlts: string[] = [];
  if (imgs.length && noAlt.length < imgs.length) {
    imgs.each((_, el) => {
      const alt = ($(el).attr('alt') ?? '').trim();
      if (!alt) return; // missing alt belongs to seo.alt; alt="" is correct for decorative images
      const src = $(el).attr('src') || '';
      const stem = (src.split('/').pop() || '').replace(/\.[a-z0-9]+$/i, '');
      const generic = GENERIC_ALT.test(alt) || alt.length <= 2 || (stem.length > 2 && alt.toLowerCase() === stem.toLowerCase());
      if (generic) weakAlts.push(`"${alt}" → ${src || '(inline)'}`);
    });
    if (weakAlts.length) {
      checks.push(check('seo.alt-quality', 'Image alt text quality', 'warn', `${weakAlts.length} image(s) carry placeholder-style alt text that describes nothing.`, { items: weakAlts.slice(0, 25), weight: 0.5, fix: 'Describe what the image actually shows — or use alt="" if it is purely decorative.' }));
    } else {
      checks.push(check('seo.alt-quality', 'Image alt text quality', 'pass', 'Alt text that is present is descriptive.', { weight: 0.5 }));
    }
  }

  // Content depth
  const body = $('body').clone();
  body.find('script,style,noscript,svg,template').remove();
  const words = clean(body.text()).split(' ').filter((w) => /\p{L}/u.test(w)).length;
  checks.push(words < 300
    ? check('seo.content', 'Content depth', words < 100 ? 'fail' : 'warn', `${words} words of visible text in the HTML.`, { fix: 'Thin pages rank poorly; aim for 300+ useful words. If content is rendered by JavaScript, consider server-side rendering.' })
    : check('seo.content', 'Content depth', 'pass', `${words} words of visible text.`));

  // Mass-produced, low-effort content signals (Google's scaled content abuse policy)
  checks.push(...contentQualityChecks($, finalUrl));

  // Social previews (Open Graph and Twitter / X cards)
  checks.push(...socialChecks($, finalUrl), ...extraChecks);

  // Structured data: parse, list types, and check required fields for each type (schema.ts)
  const schema = analyseSchema($);
  const uniqueTypes = schema.types;
  const ldErrors = schema.errors.map((e) => `block ${e.block}: ${e.message}${e.snippet ? ` — …${e.snippet}…` : ''}`);
  if (ldErrors.length) {
    checks.push(check('seo.schema', 'Structured data (JSON-LD)', 'fail', `${ldErrors.length} JSON-LD block(s) fail to parse.`, {
      items: ldErrors, weight: 1.5, current: ldErrors[0], why: 'A block that does not parse is ignored entirely, so every type inside it is lost.', fix: 'Fix the JSON syntax (a trailing comma or a smart quote is the usual cause).',
    }));
  } else if (uniqueTypes.length) {
    checks.push(check('seo.schema', 'Structured data (JSON-LD)', 'pass', `Types: ${uniqueTypes.join(', ')}`, { weight: 1.5 }));
  } else {
    checks.push(check('seo.schema', 'Structured data (JSON-LD)', 'warn', 'No JSON-LD structured data.', { weight: 1.5, why: 'Structured data is how Google builds rich results (site name, breadcrumbs, FAQ, product price).', fix: 'Add schema.org JSON-LD (Organization, WebSite, WebPage, BreadcrumbList…) for rich results.' }));
  }
  const requiredProblems = schema.missing.filter((p) => p.level === 'required');
  const recommendedProblems = schema.missing.filter((p) => p.level === 'recommended');
  if (requiredProblems.length) {
    checks.push(check('seo.schema-fields', 'Structured data fields', 'fail', `${requiredProblems.length} type(s) are missing required fields.`, {
      weight: 2, items: requiredProblems.map(describeProblem), current: requiredProblems.map(describeProblem).join('; '),
      why: 'A schema type without its required properties is ignored by Google, so the rich result never appears.',
      fix: 'Add the missing properties (see the schema.org page for each type).',
    }));
  } else if (uniqueTypes.length) {
    checks.push(check('seo.schema-fields', 'Structured data fields', 'pass', 'Required fields are present for the declared types.', { weight: 2 }));
  }
  if (recommendedProblems.length) {
    checks.push(check('seo.schema-recommended', 'Recommended schema fields', 'warn', `${recommendedProblems.length} suggestion(s) for richer results.`, {
      weight: 0.5, items: recommendedProblems.map(describeProblem), why: 'These fields are optional but make the rich result more complete (logo, image, author, offers).', fix: 'Add the suggested properties to the JSON-LD.',
    }));
  }
  if (schema.unsupported.length) {
    checks.push(check('seo.schema-types', 'Schema types recognised', 'info', `Types without built-in rules: ${schema.unsupported.join(', ')}`, { weight: 0.5 }));
  }

  // URL hygiene
  const u = new URL(finalUrl);
  const urlIssues: string[] = [];
  if (/[A-Z]/.test(u.pathname)) urlIssues.push('uppercase characters');
  if (u.pathname.includes('_')) urlIssues.push('underscores');
  if (u.pathname.length > 100) urlIssues.push('more than 100 characters');
  if (u.searchParams.size > 3) urlIssues.push('many query parameters');
  checks.push(urlIssues.length
    ? check('seo.url', 'URL structure', 'warn', `URL has ${urlIssues.join(', ')}.`, { weight: 0.5 })
    : check('seo.url', 'URL structure', 'pass', 'Clean, readable URL.', { weight: 0.5 }));

  // Site-level files
  checks.push(site.robotsStatus === 200
    ? check('seo.robots', 'robots.txt', 'pass', `Found, ${site.robots?.sitemaps.length ?? 0} sitemap reference(s).`)
    : check('seo.robots', 'robots.txt', 'warn', `robots.txt returned ${site.robotsStatus || 'no response'}.`, { why: 'robots.txt is where private areas are kept out of crawlers.', fix: 'Publish /robots.txt with a Sitemap: line.' }));
  checks.push(site.sitemap.ok
    ? check('seo.sitemap', 'XML sitemap', 'pass', `${site.sitemap.url} — ${site.sitemap.count}.`, { weight: 1.5 })
    : check('seo.sitemap', 'XML sitemap', 'fail', 'No valid XML sitemap found.', { weight: 1.5, why: 'Without a sitemap, new pages are discovered slowly and there is no declaration of what is public.', fix: 'Generate sitemap.xml and reference it from robots.txt.' }));
  if (site.sitemap.ok && site.sitemapUrls.length && !site.sitemapUrls.some((s) => s.replace(/\/$/, '') === finalUrl.replace(/\/$/, ''))) {
    checks.push(check('seo.in-sitemap', 'Page listed in sitemap', 'info', 'This URL was not found in the first sitemap file.'));
  }

  // Crawl-wide checks
  const pages = site.pages;
  if (pages.length > 1) {
    const dupes = (key: 'title' | 'description') => {
      const m = new Map<string, string[]>();
      for (const p of pages) if (p[key]) m.set(p[key], [...(m.get(p[key]) ?? []), p.url]);
      return [...m.entries()].filter(([, urls]) => urls.length > 1);
    };
    const dt = dupes('title');
    const dd = dupes('description');
    checks.push(dt.length
      ? check('seo.dup-title', 'Unique titles across site', 'warn', `${dt.length} title(s) reused on multiple pages.`, { items: dt.slice(0, 15).map(([t, u2]) => `"${t}" × ${u2.length}`) })
      : check('seo.dup-title', 'Unique titles across site', 'pass', `${pages.length} crawled pages have unique titles.`));
    checks.push(dd.length
      ? check('seo.dup-desc', 'Unique descriptions across site', 'warn', `${dd.length} description(s) reused.`, { items: dd.slice(0, 15).map(([t, u2]) => `"${t.slice(0, 60)}…" × ${u2.length}`) })
      : check('seo.dup-desc', 'Unique descriptions across site', 'pass', 'Descriptions are unique across crawled pages.'));
    const broken = pages.filter((p) => p.status >= 400 || p.status === 0);
    checks.push(broken.length
      ? check('seo.crawl-status', 'Crawled pages healthy', 'fail', `${broken.length} internal page(s) return errors.`, { weight: 2, items: broken.map((p) => `${p.status || 'ERR'}  ${p.url}`) })
      : check('seo.crawl-status', 'Crawled pages healthy', 'pass', `All ${pages.length} crawled pages respond successfully.`, { weight: 2 }));
    const slow = pages.filter((p) => p.timeMs > 2000);
    if (slow.length) checks.push(check('seo.crawl-slow', 'Slow pages', 'warn', `${slow.length} page(s) took over 2 s to respond.`, { items: slow.map((p) => `${p.timeMs} ms  ${p.url}`) }));
    const ni = pages.filter((p) => p.noindex);
    if (ni.length) checks.push(check('seo.crawl-noindex', 'Noindex pages in crawl', 'info', `${ni.length} crawled page(s) are noindex.`, { items: ni.map((p) => p.url) }));
  }

  return category('seo', checks, { title, description: desc, h1: h1s[0] ?? '', words, lang, schemaTypes: uniqueTypes, pagesCrawled: pages.length });
}
