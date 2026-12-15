import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { analyseSchema, hasType, validateNode, parseJsonLd } from '../src/engine/schema';

const HTML = (blocks: string[]) =>
  `<html><head>${blocks.map((b) => `<script type="application/ld+json">${b}</script>`).join('')}</head><body></body></html>`;

const report = (blocks: string[]) => analyseSchema(cheerio.load(HTML(blocks)));

test('a valid graph reports no problems', () => {
  const r = report([JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: 'Pishkan', url: 'https://pishkan.example' },
      { '@type': 'WebSite', name: 'Pishkan', url: 'https://pishkan.example' },
      { '@type': 'WebPage', name: 'Home' },
    ],
  })]);
  assert.deepEqual(r.types, ['Organization', 'WebSite', 'WebPage']);
  assert.equal(r.errors.length, 0);
  assert.equal(r.missing.filter((p) => p.level === 'required').length, 0);
});

test('a broken block is reported with its index and does not throw', () => {
  const r = report(['{"@type":"Service",}', '{"@type":"WebPage","name":"ok"}']);
  assert.equal(r.errors.length, 1);
  assert.equal(r.errors[0].block, 1);
  assert.match(r.errors[0].message, /JSON/i);
  // The second block is still parsed.
  assert.deepEqual(r.types, ['WebPage']);
});

test('missing required fields are named per type and per location', () => {
  const r = report([JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'Organization', name: 'Pishkan' }] })]);
  const p = r.missing.find((x) => x.type === 'Organization' && x.level === 'required');
  assert.ok(p, JSON.stringify(r.missing));
  assert.deepEqual(p!.missing, ['url']);
  assert.match(p!.where, /block 1 @graph\[0\]/);
});

test('WebPage accepts name or url but not neither', () => {
  const required = (node: Record<string, unknown>) => validateNode('WebPage', node, 'b').filter((p) => p.level === 'required');
  assert.equal(required({ '@type': 'WebPage', url: 'https://x.example/' }).length, 0);
  assert.equal(required({ '@type': 'WebPage', name: 'X' }).length, 0);
  assert.deepEqual(required({ '@type': 'WebPage' })[0].missing, ['name or url']);
});

test('BreadcrumbList checks every item', () => {
  const r = report([JSON.stringify({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Services', item: 'https://x.example/services' },
      { '@type': 'ListItem', position: 2 },
    ],
  })]);
  const p = r.missing.find((x) => x.type === 'BreadcrumbList')!;
  assert.ok(p.missing.some((m) => /itemListElement\[1\]/.test(m) && /name/.test(m)), JSON.stringify(p));
  assert.ok(p.missing.some((m) => /itemListElement\[1\]/.test(m) && /item\/url/.test(m)));
});

test('FAQPage checks questions and answers', () => {
  const good = report([JSON.stringify({
    '@type': 'FAQPage',
    mainEntity: [{ '@type': 'Question', name: 'Is it free?', acceptedAnswer: { '@type': 'Answer', text: 'Yes.' } }],
  })]);
  assert.equal(good.missing.filter((p) => p.level === 'required').length, 0);

  const bad = report([JSON.stringify({ '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'Is it free?' }] })]);
  const p = bad.missing.find((x) => x.type === 'FAQPage')!;
  assert.ok(p.missing.some((m) => /acceptedAnswer/.test(m)));
});

test('Article needs headline and a date', () => {
  const r = report([JSON.stringify({ '@type': 'BlogPosting' })]);
  const p = r.missing.find((x) => x.type === 'BlogPosting' && x.level === 'required')!;
  assert.ok(p.missing.includes('headline'));
  assert.ok(p.missing.some((m) => /datePublished or dateModified/.test(m)));
});

test('recommended fields are separate from required ones', () => {
  const r = report([JSON.stringify({ '@type': 'Organization', name: 'P', url: 'https://p.example' })]);
  const rec = r.missing.find((x) => x.type === 'Organization' && x.level === 'recommended')!;
  assert.deepEqual(rec.missing, ['logo']);
});

test('subtypes satisfy a parent requirement but not the other way round', () => {
  assert.equal(hasType(['CollectionPage'], 'WebPage'), true);
  assert.equal(hasType(['BlogPosting'], 'Article'), true);
  assert.equal(hasType(['WebPage'], 'BlogPosting'), false);
  assert.equal(hasType(['Service'], 'WebPage'), false);
});

test('arrays of blocks and nested @graph are both walked', () => {
  const r = report([JSON.stringify([
    { '@type': 'Organization', name: 'A', url: 'https://a.example' },
    { '@graph': [{ '@type': 'WebSite', name: 'A', url: 'https://a.example' }] },
  ])]);
  assert.deepEqual(r.types, ['Organization', 'WebSite']);
});

test('an empty block is reported, not ignored', () => {
  const parsed = parseJsonLd(cheerio.load(HTML(['   '])));
  assert.equal(parsed.errors.length, 1);
  assert.match(parsed.errors[0].message, /Empty/);
});

test('no JSON-LD at all is reported as absent', () => {
  const r = analyseSchema(cheerio.load('<html><head></head></html>'));
  assert.equal(r.present, false);
  assert.equal(r.types.length, 0);
  assert.equal(r.errors.length, 0);
});
