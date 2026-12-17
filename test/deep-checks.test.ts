/**
 * The deeper checks — the ones that verify a fix actually took effect rather than that a
 * tag merely exists: viewport, placeholder alt text, a canonical that resolves, in-page
 * anchors, a dangerous CORS reflection, a weak HSTS policy and session-cookie flags.
 * One crafted local page exercises every failure path in a single audit run.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { runAudit } from '../src/engine';

function find(report: SL.Report, id: string): SL.Check | undefined {
  for (const cat of Object.values(report.categories || {})) {
    const hit = cat?.checks?.find((c) => c.id === id);
    if (hit) return hit;
  }
  return undefined;
}

test('deep checks flag every broken or half-fixed case on a crafted page', async () => {
  const description = 'A description that is comfortably inside the seventy to one hundred and sixty character window for search results.';
  const server = http.createServer((req, res) => {
    if (req.url === '/missing') {
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html lang="en"><head><title>Not found</title></head><body>gone</body></html>');
      return;
    }
    const origin = req.headers.origin;
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      // too short (600s), no includeSubDomains → web.h.strict-transport-security = warn
      'strict-transport-security': 'max-age=600',
      // session cookie without HttpOnly → web.cookies = warn
      'set-cookie': 'session=abc123; Path=/; Secure; SameSite=Lax',
      // reflects ANY origin with credentials → sec.cors = fail
      ...(origin ? { 'access-control-allow-origin': String(origin), 'access-control-allow-credentials': 'true' } : {}),
    });
    res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Deep checks fixture page for automated testing</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${'http://127.0.0.1:' + (server.address() as AddressInfo).port}/missing">
</head>
<body>
  <h1>Deep checks</h1>
  <img src="/hero.png" alt="image">
  <a href="#nowhere">jump to a section that does not exist</a>
  <p>${'word '.repeat(400)}</p>
</body>
</html>`);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}/`;

  try {
    const report = await runAudit(
      { url: base, modules: ['seo', 'links', 'website', 'security'], maxPages: 2, maxLinks: 10 },
      null,
      () => undefined,
    );

    const viewport = find(report, 'web.viewport');
    assert.ok(viewport, 'web.viewport is reported');
    assert.equal(viewport.status, 'fail', 'no viewport meta is a failure');
    assert.match(viewport.fix, /width=device-width/);

    const altQuality = find(report, 'seo.alt-quality');
    assert.ok(altQuality, 'seo.alt-quality is reported');
    assert.equal(altQuality.status, 'warn', 'alt="image" is present but worthless');
    assert.ok(altQuality.items.some((i) => i.includes('image')), 'the placeholder alt is listed');

    const canonicalTarget = find(report, 'seo.canonical-target');
    assert.ok(canonicalTarget, 'seo.canonical-target is reported');
    assert.equal(canonicalTarget.status, 'fail', 'canonical pointing at a 404 is a failure');
    assert.match(canonicalTarget.detail, /404/);

    const anchor = find(report, 'links.anchor');
    assert.ok(anchor, 'links.anchor is reported');
    assert.equal(anchor.status, 'warn', 'a #fragment with no id is a warning');
    assert.deepEqual(anchor.items, ['#nowhere']);

    const cors = find(report, 'sec.cors');
    assert.ok(cors, 'sec.cors is reported');
    assert.equal(cors.status, 'fail', 'reflecting any origin with credentials is a failure');
    assert.match(cors.detail, /credentials/i);

    const hsts = find(report, 'web.h.strict-transport-security');
    assert.ok(hsts, 'web.h.strict-transport-security is reported');
    assert.equal(hsts.status, 'warn', 'max-age=600 without includeSubDomains is too weak');
    assert.match(hsts.detail, /includeSubDomains/);

    const cookies = find(report, 'web.cookies');
    assert.ok(cookies, 'web.cookies is reported');
    assert.equal(cookies.status, 'warn', 'session cookie without HttpOnly is a warning');
    assert.ok(cookies.items.some((i) => i.includes('HttpOnly')), 'HttpOnly is named in the fix list');
  } finally {
    server.close();
  }
});

test('corsVerdict classifies reflection, wildcards and fixed origin lists', async () => {
  const { corsVerdict } = await import('../src/engine/security');
  const probe = 'https://evil.example';

  assert.equal(corsVerdict(null, null, probe).status, 'info', 'no header at all is normal');
  assert.equal(corsVerdict('*', null, probe).status, 'info', 'public API');
  assert.equal(corsVerdict('*', 'true', probe).status, 'warn', 'broken combination');
  assert.equal(corsVerdict('null', null, probe).status, 'warn');

  const reflectedCred = corsVerdict(probe, 'true', probe);
  assert.equal(reflectedCred.status, 'fail', 'echo + credentials is the dangerous case');

  const reflected = corsVerdict(probe, null, probe);
  assert.equal(reflected.status, 'warn', 'echo without credentials is sloppy but common');

  const fixed = corsVerdict('https://app.example, https://admin.example', 'true', probe);
  assert.equal(fixed.status, 'pass', 'an explicit origin list is the right answer');
  assert.match(fixed.detail, /2 origin/);
});
