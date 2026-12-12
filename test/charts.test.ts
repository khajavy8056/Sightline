import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barsChart, donutChart, stackedChart, legend } from '../src/engine/report-charts';
import { renderHtmlReport } from '../src/engine/report-html';

const report = {
  finalUrl: 'https://example.com/',
  score: 72,
  durationMs: 900,
  startedAt: new Date().toISOString(),
  version: '1.2.0',
  meta: { status: 200, title: 'Example', brand: { source: 'default' } },
  categories: {
    seo: { key: 'seo', score: 80, data: {}, checks: [], summary: { pass: 4, warn: 1, fail: 0, info: 0 } },
    links: { key: 'links', score: null, data: {}, checks: [], summary: { pass: 0, warn: 0, fail: 0, info: 0 } },
  },
  configCheck: { ok: true, fails: 0, warns: 0, failOn: 'fail' },
  ruleSummary: [],
} as unknown as SL.Report;

test('the bar chart draws one row per area and escapes its labels', () => {
  const svg = barsChart([
    { key: 'seo', label: 'SEO', score: 90 },
    { key: 'x', label: '<script>', score: null },
  ]);
  assert.equal((svg.match(/<rect/g) ?? []).length, 4); // track + value per row
  assert.match(svg, /&lt;script&gt;/);
  assert.doesNotMatch(svg, /<script>/);
  assert.match(svg, />90</);
});

test('the donut splits by value and never divides by zero', () => {
  const svg = donutChart([
    { key: 'pass', label: 'Passed', value: 3, color: '#1f9d55' },
    { key: 'fail', label: 'Failed', value: 1, color: '#d93025' },
  ], '4');
  assert.equal((svg.match(/<circle/g) ?? []).length, 3); // track + two arcs
  assert.match(svg, /<title>Passed: 3<\/title>/);
  const empty = donutChart([], '0');
  assert.doesNotMatch(empty, /NaN/);
});

test('the stacked chart keeps each segment inside the track', () => {
  const svg = stackedChart([{ label: 'SEO', pass: 8, warn: 1, fail: 1 }]);
  assert.doesNotMatch(svg, /NaN/);
  assert.equal((svg.match(/<rect/g) ?? []).length, 4); // track + three segments
});

test('the legend prints values when given', () => {
  const html = legend([{ label: 'Passed', color: '#0f0', value: 12 }]);
  assert.match(html, /Passed/);
  assert.match(html, /<b>12<\/b>/);
});

test('the HTML report includes a charts section', () => {
  const en = renderHtmlReport(report);
  assert.match(en, /Charts/);
  assert.match(en, /Score by area/);
  assert.match(en, /Findings by status/);
  assert.equal((en.match(/<svg class="chart/g) ?? []).length, 3);
  assert.doesNotMatch(en, /NaN/);

  const fa = renderHtmlReport(report, { language: 'fa' });
  assert.match(fa, /dir="rtl"/);
  assert.match(fa, /نمودارها/);
  assert.match(fa, /امتیاز هر بخش/);
});
