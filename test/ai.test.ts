import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeReport, askAboutReport, resolveAiConfig, aiStatus, missingKey } from '../src/engine/ai';

/** A small but realistic report: one failing rule, one SEO warning, one passing check. */
function fakeReport(): SL.Report {
  const cat = (key: SL.CategoryKey, score: number, checks: SL.Check[]): SL.Category => ({
    key,
    score,
    checks,
    data: {},
    summary: {
      pass: checks.filter((c) => c.status === 'pass').length,
      warn: checks.filter((c) => c.status === 'warn').length,
      fail: checks.filter((c) => c.status === 'fail').length,
      info: 0,
    },
  });
  const check = (id: string, title: string, status: SL.Status, weight = 2): SL.Check => ({
    id, title, status, weight, detail: `${title} detail`, items: [], fix: `Fix: ${title}`,
  });
  return {
    finalUrl: 'https://example.com/',
    score: 64,
    durationMs: 1200,
    startedAt: new Date().toISOString(),
    version: '1.2.0',
    meta: { status: 200, title: 'Example' } as SL.Report['meta'],
    categories: {
      rules: cat('rules', 70, [
        check('rules.page.page./panel.noindex', '/panel is noindex', 'fail', 3),
        check('rules.robots.sitemap', 'robots.txt names the sitemap', 'pass'),
      ]),
      seo: cat('seo', 80, [check('seo.description', 'Meta description', 'warn', 1)]),
      links: cat('links', 100, [check('links.count', 'Links discovered', 'pass')]),
    },
    configCheck: { ok: false, fails: 1, warns: 0, failOn: 'fail' } as SL.Report['configCheck'],
  } as unknown as SL.Report;
}

test('resolveAiConfig defaults to the free local analyser', () => {
  const cfg = resolveAiConfig(undefined);
  assert.equal(cfg.provider, 'local');
  assert.equal(cfg.enabled, false);
  assert.equal(cfg.model, 'built-in');
});

test('resolveAiConfig reads a provider block and keeps per-provider defaults', () => {
  const ollama = resolveAiConfig({ provider: 'ollama' });
  assert.equal(ollama.provider, 'ollama');
  assert.equal(ollama.baseUrl, 'http://127.0.0.1:11434');
  assert.equal(ollama.enabled, true);

  const openai = resolveAiConfig({ provider: 'openai', model: 'gpt-4o' });
  assert.equal(openai.baseUrl, 'https://api.openai.com/v1');
  assert.equal(openai.apiKeyEnv, 'OPENAI_API_KEY');
  assert.equal(openai.model, 'gpt-4o');

  const custom = resolveAiConfig({ provider: 'custom', baseUrl: 'http://localhost:1234/v1/' });
  assert.equal(custom.baseUrl, 'http://localhost:1234/v1');
});

test('an unknown provider falls back to local instead of throwing', () => {
  assert.equal(resolveAiConfig({ provider: 'nope' }).provider, 'local');
});

test('the local analyser needs no key and no network', async () => {
  const res = await analyzeReport(fakeReport(), resolveAiConfig({}), 'en');
  assert.equal(res.source, 'local');
  assert.equal(res.provider, 'local');
  assert.match(res.text, /## Summary/);
  assert.match(res.text, /## Top three actions/);
  // The failing rule is quoted, so the answer is grounded in the report.
  assert.match(res.text, /\/panel is noindex/);
  assert.match(res.summary, /64 of 100/);
});

test('the local analyser answers in Persian with Persian digits', async () => {
  const res = await analyzeReport(fakeReport(), resolveAiConfig({}), 'fa');
  assert.match(res.text, /## خلاصه/);
  assert.match(res.text, /## سه کار مهم/);
  assert.match(res.text, /[۰-۹]/);
  // Technical identifiers stay in English so they can be copied.
  assert.match(res.text, /\/panel is noindex/);
});

test('it says which env var is missing instead of failing', async () => {
  const cfg = resolveAiConfig({ provider: 'openai', apiKeyEnv: 'SIGHTLINE_TEST_MISSING_KEY' });
  assert.equal(missingKey(cfg), 'SIGHTLINE_TEST_MISSING_KEY');
  const res = await analyzeReport(fakeReport(), cfg, 'en');
  assert.equal(res.source, 'local');
  assert.match(String(res.warning), /SIGHTLINE_TEST_MISSING_KEY/);
});

test('an unreachable model falls back to the analyser and explains why', async () => {
  const cfg = resolveAiConfig({ provider: 'custom', baseUrl: 'http://127.0.0.1:9/v1', timeoutMs: 500 });
  const res = await analyzeReport(fakeReport(), cfg, 'en');
  assert.equal(res.source, 'local');
  assert.ok(res.text.length > 0);
  assert.match(String(res.warning), /could not be reached|No API key/);
});

test('questions are routed to the right part of the report without a model', async () => {
  const report = fakeReport();
  const cfg = resolveAiConfig({});
  const rules = await askAboutReport(report, 'which private pages are exposed?', cfg, 'en');
  assert.match(rules.text, /noindex/);
  assert.match(String(rules.warning), /built-in/);

  const first = await askAboutReport(report, 'what should I fix first?', cfg, 'en');
  assert.match(first.text, /Fix these first/);

  const empty = await askAboutReport(report, '   ', cfg, 'en');
  assert.match(String(empty.warning), /Ask a question/);
});

test('aiStatus reports the provider and whether it needs a key', () => {
  const local = aiStatus(resolveAiConfig({}));
  assert.equal(local.offline, true);
  assert.equal(local.needsKey, null);
  const openai = aiStatus(resolveAiConfig({ provider: 'openai', apiKeyEnv: 'SIGHTLINE_TEST_MISSING_KEY' }));
  assert.equal(openai.needsKey, 'SIGHTLINE_TEST_MISSING_KEY');
  assert.equal(openai.offline, false);
});
