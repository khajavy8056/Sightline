import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { normalizeConfig, ConfigError, resolveUrl, urlPath, pathPattern, pathMatches } from '../src/engine/config';
import { loadConfig, loadPreset, PRESETS } from '../src/engine/config-load';

const base = { baseUrl: 'http://localhost:3000' };

test('the pishkan preset is valid and keeps /login and /register crawlable', async () => {
  const raw = await loadPreset('pishkan');
  const { config } = normalizeConfig(raw);
  assert.equal(config.baseUrl, 'http://localhost:3000');
  assert.ok(PRESETS.includes('pishkan'));
  assert.deepEqual(config.robots?.mustNotIncludeDisallow, ['/login', '/register']);
  assert.ok(config.robots?.mustIncludeDisallow?.includes('/admin/'));
  // The public sign-in pages must be indexable.
  const login = config.pages?.find((p) => p.url === '/login');
  const register = config.pages?.find((p) => p.url === '/register');
  assert.equal(login?.indexable, true);
  assert.equal(register?.indexable, true);
  // The private areas must not be.
  assert.equal(config.pages?.find((p) => p.url === '/panel')?.indexable, false);
  assert.equal(config.pages?.find((p) => p.url === '/login-admin')?.indexable, false);
  // Sitemap includes the public routes and excludes the private ones.
  for (const u of ['/', '/services', '/blog', '/assistant', '/download', '/login', '/register', '/legal']) {
    assert.ok(config.sitemap?.mustInclude?.includes(u), `sitemap.mustInclude is missing ${u}`);
  }
  for (const u of ['/admin', '/staff', '/panel', '/verify-email']) {
    assert.ok(config.sitemap?.mustNotInclude?.includes(u), `sitemap.mustNotInclude is missing ${u}`);
  }
});

test('discovery is split per pattern so services and posts get their own schema rules', async () => {
  const { config } = normalizeConfig(await loadPreset('pishkan'));
  const groups = config.sitemap?.discover?.groups ?? [];
  assert.equal(groups.length, 2);
  const services = groups.find((g) => g.includePatterns.includes('/services/*'))!;
  const blog = groups.find((g) => g.includePatterns.includes('/blog/*'))!;
  assert.deepEqual(services.rule?.requiredSchemaTypes, ['Service', 'WebPage', 'BreadcrumbList']);
  assert.ok(services.rule?.recommendedSchemaTypes?.includes('FAQPage'));
  assert.deepEqual(blog.rule?.requiredSchemaTypes, ['BlogPosting', 'WebPage', 'BreadcrumbList']);
});

test('a missing baseUrl is a clear error', () => {
  assert.throws(() => normalizeConfig({}), (e: Error) => e instanceof ConfigError && /baseUrl is required/.test(e.message));
});

test('schema errors name the exact field', () => {
  assert.throws(() => normalizeConfig({ ...base, pages: [{ url: '/' }, { indexable: true }] }), /pages\[1\]\.url is required/);
  assert.throws(() => normalizeConfig({ ...base, robots: { mustIncludeDisallow: '/admin' } }), /robots\.mustIncludeDisallow must be an array/);
  // failOn is lenient on purpose: a typo must not stop an audit, it warns and falls back to "fail".
  const bad = normalizeConfig({ ...base, failOn: 'sometimes' });
  assert.equal(bad.config.failOn, 'fail');
  assert.ok(bad.warnings.some((w) => /failOn/.test(w)));
});

test('unknown modules warn but do not stop the run', () => {
  const { warnings } = normalizeConfig({ ...base, modules: ['seo', 'nope'] });
  assert.ok(warnings.some((w) => /Unknown module/.test(w)));
});

test('failOn accepts only fail, warn or never', () => {
  for (const v of ['fail', 'warn', 'never'] as const) assert.equal(normalizeConfig({ ...base, failOn: v }).config.failOn, v);
});

test('page URLs resolve against baseUrl and keep their path', () => {
  assert.equal(resolveUrl('http://localhost:3000', '/services'), 'http://localhost:3000/services');
  assert.equal(resolveUrl('http://localhost:3000/', 'blog'), 'http://localhost:3000/blog');
  assert.equal(urlPath('http://localhost:3000/services/audit/?x=1'), '/services/audit');
  assert.equal(urlPath('http://localhost:3000/'), '/');
});

test('wildcard patterns match one route, not unrelated routes', () => {
  assert.equal(pathPattern('/services/*').test('/services/audit'), true);
  assert.equal(pathPattern('/services/*').test('/services'), false);
  assert.equal(pathPattern('/admin').test('/administrator'), false);
  assert.equal(pathMatches('/blog/tag/seo', ['/blog/tag/*']), true);
  assert.equal(pathMatches('/blog', ['/blog/tag/*']), false);
});

test('loadConfig reads a .mjs file from disk', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-config-'));
  const file = path.join(dir, 'sightline.config.mjs');
  fs.writeFileSync(file, "export default { baseUrl: 'http://localhost:4000', pages: [{ url: '/login', indexable: true }] };\n");
  const loaded = await loadConfig(file);
  assert.equal(loaded.path, file);
  assert.equal(loaded.config.baseUrl, 'http://localhost:4000');
  assert.equal(loaded.config.pages?.[0].url, '/login');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('loadConfig reads a .json file and a preset name', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-config-'));
  const file = path.join(dir, 'sightline.config.json');
  fs.writeFileSync(file, JSON.stringify({ baseUrl: 'http://localhost:5000' }));
  const fromJson = await loadConfig(file);
  assert.equal(fromJson.config.baseUrl, 'http://localhost:5000');
  const fromPreset = await loadConfig('pishkan');
  assert.equal(fromPreset.preset, 'pishkan');
  assert.equal(fromPreset.config.baseUrl, 'http://localhost:3000');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a config file that does not exist explains itself', async () => {
  await assert.rejects(() => loadConfig('./does-not-exist.config.mjs'), /Config file not found/);
  await assert.rejects(() => loadConfig('nope-preset'), /Unknown preset/);
});
