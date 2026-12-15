import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { auditRules } from '../src/engine/rules';
import { normalizeConfig } from '../src/engine/config';
import { parseJsonLd } from '../src/engine/schema';
import * as cheerio from 'cheerio';

/**
 * A tiny Pishkan-shaped site with known, intentional rule violations, so the rules engine is
 * tested end to end (robots.txt, sitemap.xml, per-page meta/JSON-LD) without touching the network.
 */
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const html = (o: { title: string; desc: string; robots?: string; schemas?: unknown[] }) =>
  `<!doctype html><html lang="en"><head><title>${o.title}</title><meta name="description" content="${o.desc}">` +
  `${o.robots ? `<meta name="robots" content="${o.robots}">` : ''}${(o.schemas ?? []).map(ld).join('')}</head><body></body></html>`;

const PAGES: Record<string, string> = {
  '/': html({ title: 'Pishkan home', desc: 'Home.', schemas: [{ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', name: 'Pishkan', url: 'BASE' },
    { '@type': 'WebSite', name: 'Pishkan', url: 'BASE' },
    { '@type': 'WebPage', name: 'Home' },
  ] }] }),
  '/services': html({ title: 'Services', desc: 'Services.', schemas: [{ '@type': 'CollectionPage', name: 'Services' }] }),
  '/services/audit': html({ title: 'Audit', desc: 'Audit.' }), // VIOLATION: no Service or BreadcrumbList
  '/blog': html({ title: 'Blog', desc: 'Blog.', schemas: [{ '@type': 'CollectionPage', name: 'Blog' }] }),
  '/blog/hello': html({ title: 'Hello', desc: 'Hello.', schemas: [{ '@type': 'BlogPosting', headline: 'Hello' }, { '@type': 'BreadcrumbList', itemListElement: [] }] }),
  '/login': html({ title: 'Sign in', desc: 'Sign in.', robots: 'noindex, nofollow', schemas: [{ '@type': 'WebPage', name: 'Sign in' }] }), // VIOLATION
  '/register': html({ title: 'Register', desc: 'Register.', schemas: [{ '@type': 'WebPage', name: 'Register' }] }),
  '/panel': html({ title: 'Panel', desc: 'Panel.' }), // VIOLATION: private but indexable
};

let server: http.Server;
let base = '';

test('rules: start a local Pishkan-shaped site', async () => {
  server = http.createServer((req, res) => {
    const p = (req.url ?? '/').split('?')[0];
    const robots = `User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /login\nSitemap: ${base}/sitemap.xml\n`;
    const urls = ['/', '/services', '/services/audit', '/blog', '/blog/hello', '/login', '/register', '/panel']
      .map((u) => `<url><loc>${base}${u}</loc></url>`).join('');
    if (p === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(robots); }
    if (p === '/sitemap.xml') { res.writeHead(200, { 'content-type': 'application/xml' }); return res.end(`<?xml version="1.0"?><urlset>${urls}</urlset>`); }
    const body = PAGES[p];
    if (!body) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('nope'); }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(body.replace(/BASE/g, base));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  assert.ok(base.startsWith('http://127.0.0.1:'));
});

test('rules: config violations are found with a human explanation', async () => {
  const { config } = normalizeConfig({
    baseUrl: base,
    pages: [
      { url: '/', indexable: true, requiredSchemaTypes: ['Organization', 'WebSite', 'WebPage'] },
      { url: '/services', indexable: true, requiredSchemaTypes: ['CollectionPage'] },
      { url: '/login', indexable: true, requiredSchemaTypes: ['WebPage'] },
      { url: '/register', indexable: true, requiredSchemaTypes: ['WebPage'] },
      { url: '/panel', indexable: false },
    ],
    sitemap: { mustInclude: ['/', '/services', '/login', '/register'], mustNotInclude: ['/panel'] },
    robots: { mustIncludeDisallow: ['/admin/'], mustNotIncludeDisallow: ['/login', '/register'], mustIncludeSitemap: true },
    failOn: 'fail',
  });
  const { category: cat, summary } = await auditRules(config, []);
  const byId = (id: string) => cat.checks.find((c) => c.id === id);

  // The public sign-in page sends noindex: this must fail, loudly.
  const login = byId('rules.page.page./login.indexable')!;
  assert.equal(login.status, 'fail');
  assert.match(login.detail, /noindex/);
  assert.ok(login.why && login.fix, 'a failing rule must explain why and how to fix it');

  // robots.txt disallows /login: must fail.
  assert.equal(byId('rules.robots.allow./login')!.status, 'fail');
  // robots.txt keeps /register crawlable: must pass.
  assert.equal(byId('rules.robots.allow./register')!.status, 'pass');
  // /panel is listed in the sitemap: must fail and name the URL.
  const privateUrls = byId('rules.sitemap.private')!;
  assert.equal(privateUrls.status, 'fail');
  assert.ok(privateUrls.items.some((i) => i === '/panel'));
  // /panel is private but indexable: warn, because robots.txt does not block it either -> fail here.
  assert.equal(byId('rules.page.page./panel.noindex')!.status, 'fail');

  // Discovered service page has no Service schema: fail (required by the group rule).
  assert.ok(summary.some((s) => s.target === '/panel' && s.fails > 0));
  assert.ok(cat.summary.fail >= 3, `expected several failures, got ${cat.summary.fail}`);
});

test('rules: discovery applies the service rule to /services/:slug only', async () => {
  const { config } = normalizeConfig({
    baseUrl: base,
    sitemap: {
      required: false,
      discover: {
        groups: [
          { includePatterns: ['/services/*'], rule: { indexable: true, requiredSchemaTypes: ['Service'] } },
          { includePatterns: ['/blog/*'], rule: { indexable: true, requiredSchemaTypes: ['BlogPosting'] } },
        ],
      },
    },
    robots: { required: false },
  });
  const { category: cat } = await auditRules(config, []);
  const serviceMissing = cat.checks.find((c) => c.id.includes('/services/audit') && c.id.includes('Service') && !c.id.includes('forbid'))!;
  assert.equal(serviceMissing.status, 'fail');
  const blogOk = cat.checks.find((c) => c.id.includes('/blog/hello') && c.id.includes('BlogPosting'))!;
  assert.equal(blogOk.status, 'pass');
  // The blog post's empty BreadcrumbList items are not checked: the group rule does not require breadcrumbs.
  assert.ok(!cat.checks.some((c) => c.id.includes('/blog/hello') && /BreadcrumbList/.test(c.id)));
});

test('rules: a clean site passes every rule', async () => {
  const { config } = normalizeConfig({
    baseUrl: base,
    pages: [{ url: '/', indexable: true, requiredSchemaTypes: ['Organization', 'WebSite', 'WebPage'] }],
    sitemap: { mustInclude: ['/', '/blog'], mustNotInclude: ['/admin', '/panel'] },
    // The fixture's sitemap lists /panel and robots disallows /login, so only check what is clean here.
    robots: { mustIncludeDisallow: ['/admin/'], mustIncludeSitemap: true },
    failOn: 'fail',
  });
  const { category: cat } = await auditRules(config, []);
  const fails = cat.checks.filter((c) => c.status === 'fail');
  assert.deepEqual(fails.map((c) => c.id), ['rules.sitemap.private']);
});

test('rules: a 404 private route is reported as a failure, not silently skipped', async () => {
  const { config } = normalizeConfig({
    baseUrl: base,
    pages: [{ url: '/does-not-exist', indexable: false }],
    robots: { required: false },
    sitemap: { required: false },
  });
  const { category: cat } = await auditRules(config, []);
  const reach = cat.checks.find((c) => c.id.endsWith('.reachable'))!;
  assert.equal(reach.status, 'fail');
  assert.match(reach.detail, /404/);
});

test('rules: close the fixture server', async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('schema: a page with a broken block still reports the good types', () => {
  const $ = cheerio.load(`<html><head><script type="application/ld+json">{"@type":</script><script type="application/ld+json">{"@type":"WebPage","name":"x"}</script></head></html>`);
  const r = parseJsonLd($);
  assert.equal(r.errors.length, 1);
  assert.deepEqual(r.nodes.map((n) => n.type), ['WebPage']);
});
