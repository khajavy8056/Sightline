import { runAudit, ALL_MODULES, BROWSER_MODULES } from '@engine/index';
import { PRESETS } from '@engine/config-load';
import { allowed, clientIp, json, readJson, slots, WEB_LIMITS, RATE_PER_HOUR } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST { url, modules?, config? } → newline-delimited JSON stream:
 *   {"type":"progress",...}  …  then {"type":"report","report":{…}}  or  {"type":"error","error":"…"}
 * Browser-engine modules are not available on the server and are filtered out.
 */
export async function POST(req: Request): Promise<Response> {
  if (!allowed(clientIp(req))) {
    return json({ error: `Rate limit: ${RATE_PER_HOUR} audits per hour. Download the desktop app for unlimited audits.` }, 429);
  }
  let body: { url?: string; modules?: string[]; config?: unknown };
  try { body = await readJson(req, 20_000); } catch { return json({ error: 'Invalid JSON' }, 400); }
  // A config on the public server is either a built-in preset name or an inline rules object.
  // File paths are refused: the server must never read a file named by a visitor.
  let config: string | Record<string, unknown> | undefined;
  if (typeof body.config === 'string' && body.config.trim()) {
    const name = body.config.trim();
    if (!(PRESETS as readonly string[]).includes(name)) {
      return json({ error: `Unknown preset "${name}". Use one of: ${PRESETS.join(', ')}, or send the rules as an object.` }, 400);
    }
    config = name;
  } else if (body.config && typeof body.config === 'object') {
    config = body.config as Record<string, unknown>;
  }
  if (!body.url || typeof body.url !== 'string') {
    if (!config) return json({ error: 'url is required' }, 400);
  }
  const modules = (Array.isArray(body.modules) ? body.modules : ALL_MODULES)
    .filter((m): m is SL.CategoryKey => ALL_MODULES.includes(m as SL.CategoryKey) && !BROWSER_MODULES.includes(m as SL.CategoryKey));
  if (!slots.take()) {
    return Response.json({ error: 'The server is busy. Please try again in a minute.' }, {
      status: 503,
      // The router may try another replica only before an audit has started.
      headers: { 'cache-control': 'no-store', 'retry-after': '5', 'x-sightline-retryable': '1' },
    });
  }

  const signal = { cancelled: false };
  req.signal.addEventListener('abort', () => { signal.cancelled = true; });
  const enc = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (o: unknown) => { try { controller.enqueue(enc.encode(JSON.stringify(o) + '\n')); } catch { /* client gone */ } };
      try {
        const report = await runAudit(
          { url: body.url || '', modules: modules.length ? modules : ['seo'], config, ...WEB_LIMITS },
          null,
          (p) => write({ type: 'progress', ...p }),
          signal,
        );
        write({ type: 'report', report });
      } catch (err) {
        write({ type: 'error', error: (err as Error).message });
      } finally {
        slots.release();
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });

  return new Response(stream, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
  });
}
