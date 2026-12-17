import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffReports } from '../src/engine/compare';
import { category, check } from '../src/engine/util';
import { reportWith } from './fixtures';

function report(score: number, cats: Partial<Record<SL.CategoryKey, SL.Category<any>>>): SL.Report {
  return { ...reportWith(cats), score };
}

test('a finding that now passes lands in fixed, with the score delta', () => {
  const before = report(60, { seo: category('seo', [check('seo.title', 'Page title', 'fail', 'Missing.', { fix: 'Add a title.' })], {}) });
  const after = report(75, { seo: category('seo', [check('seo.title', 'Page title', 'pass', 'OK.', {})], {}) });
  const d = diffReports(before, after);
  assert.equal(d.fixed.length, 1);
  assert.equal(d.fixed[0].before, 'fail');
  assert.equal(d.fixed[0].after, 'pass');
  assert.equal(d.fixed[0].detail, 'OK.', 'the row shows the new state');
  assert.equal(d.scoreDelta, 15);
  assert.equal(d.worse.length, 0);
  assert.equal(d.still.length, 0);
  assert.equal(d.added.length, 0);
  assert.equal(d.gone.length, 0);
});

test('a passing check that breaks lands in worse — a NEW problem', () => {
  const before = report(90, { website: category('website', [check('web.https', 'Served over HTTPS', 'pass', 'Yes.', {})], {}) });
  const after = report(70, { website: category('website', [check('web.https', 'Served over HTTPS', 'fail', 'Plain HTTP.', {})], {}) });
  const d = diffReports(before, after);
  assert.equal(d.worse.length, 1);
  assert.equal(d.worse[0].before, 'pass');
  assert.equal(d.worse[0].after, 'fail');
  assert.equal(d.fixed.length, 0);
  assert.equal(d.scoreDelta, -20);
});

test('fail → warn is improved; warn → fail and fail → fail are still broken', () => {
  const before = report(50, {
    seo: category('seo', [
      check('seo.description', 'Meta description', 'fail', 'Missing.', {}),
      check('seo.h1', 'H1 heading', 'warn', 'Two h1s.', {}),
    ], {}),
  });
  const after = report(55, {
    seo: category('seo', [
      check('seo.description', 'Meta description', 'warn', 'Too short.', {}),
      check('seo.h1', 'H1 heading', 'fail', 'Three h1s.', {}),
    ], {}),
  });
  const d = diffReports(before, after);
  assert.equal(d.improved.length, 1);
  assert.equal(d.improved[0].id, 'seo.description');
  assert.equal(d.still.length, 1);
  assert.equal(d.still[0].id, 'seo.h1');
  assert.equal(d.fixed.length, 0);
});

test('a bad finding whose element disappeared counts as gone, not still', () => {
  const before = report(70, { links: category('links', [check('links.anchor', 'In-page anchor targets', 'warn', '#x missing.', {})], {}) });
  const after = report(70, { links: category('links', [], {}) });
  const d = diffReports(before, after);
  assert.equal(d.gone.length, 1);
  assert.equal(d.gone[0].before, 'warn');
  assert.equal(d.still.length, 0);
});

test('a bad finding that did not exist before counts as added', () => {
  const before = report(80, { seo: category('seo', [check('seo.title', 'Page title', 'pass', 'OK.', {})], {}) });
  const after = report(65, {
    seo: category('seo', [
      check('seo.title', 'Page title', 'pass', 'OK.', {}),
      check('seo.alt-quality', 'Image alt text quality', 'warn', 'alt="image".', {}),
    ], {}),
  });
  const d = diffReports(before, after);
  assert.equal(d.added.length, 1);
  assert.equal(d.added[0].before, 'info');
  assert.equal(d.added[0].after, 'warn');
  assert.equal(d.addedGood, 0);
});

test('project-rule checks with different targets are tracked separately', () => {
  const mk = (a: SL.Status, b: SL.Status) => report(50, {
    rules: category('rules', [
      check('rules.sitemap.include', 'In sitemap', a, 'page a', { target: 'https://x.test/a' }),
      check('rules.sitemap.include', 'In sitemap', b, 'page b', { target: 'https://x.test/b' }),
    ], {}),
  });
  const d = diffReports(mk('fail', 'pass'), mk('pass', 'pass'));
  assert.equal(d.fixed.length, 1);
  assert.equal(d.fixed[0].target, 'https://x.test/a');
  assert.equal(d.unchangedGood, 1, 'the untouched target counts as unchanged, not re-listed');
  assert.equal(d.still.length + d.worse.length, 0);
});

test('info is healthy: info → fail is worse, info → info is unchanged', () => {
  const before = report(70, { website: category('website', [check('web.http3', 'HTTP/3 advertised', 'info', 'n/a', {})], {}) });
  const after = report(55, { website: category('website', [check('web.http3', 'HTTP/3 advertised', 'fail', 'No alt-svc.', {})], {}) });
  const d = diffReports(before, after);
  assert.equal(d.worse.length, 1);

  const d2 = diffReports(before, before);
  assert.equal(d2.unchangedGood, 1);
  assert.equal(d2.worse.length + d2.fixed.length + d2.still.length + d2.added.length + d2.gone.length, 0);
  assert.equal(d2.scoreDelta, 0);
});

test('missing scores produce a null delta instead of a fake number', () => {
  const a = report(0, {});
  a.score = null;
  const b = report(0, {});
  b.score = null;
  assert.equal(diffReports(a, b).scoreDelta, null);
});
