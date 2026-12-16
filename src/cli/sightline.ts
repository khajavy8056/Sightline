#!/usr/bin/env node
import * as fs from 'node:fs/promises';
import { runAudit, VERSION, BROWSER_MODULES } from '../engine';
import { renderHtmlReport, CATEGORY_NAMES } from '../engine/report-html';
import { testCasesToCsv, testCasesToMarkdown, testCasesToPlaywright } from '../engine/testcases';
import { formatSecretsText, isGitUrl, scanLocalTarget, type LocalScanResult } from '../engine/secrets/local';
import { findUnusedCode, formatUnusedLog } from '../engine/unused-code';
import { describeLocation, type SecretFinding } from '../engine/secrets/scan';
import { loadConfig, writePreset, PRESETS } from '../engine/config-load';
import { startServer } from '../webui/server';
import { ConfigError } from '../engine/config';
import { DEFAULT_CRAWL } from '../engine/config';

const HELP = `
Sightline ${VERSION} — website audit from the command line

Usage
  sightline <url> [options]                         quick audit (unchanged)
  sightline audit [url] [--config <file>] [options] audit with project rules from a config
  sightline init --preset <name> [--out <file>]     write a ready-made config (presets: ${PRESETS.join(', ')})
  sightline ui [--port <n>] [--host <addr>]         open the graphical app (English + Persian) in a browser
  sightline secrets <url | folder | repository | git-url> [secrets options]
  sightline unused [folder] [--log <file>] [--json <file>] [--ignore <names>] [--skip-exported] [--fail-on-found]

Audit options
  --config <file>      Project rules: sightline.config.mjs/.js/.cjs/.json, or a preset name (${PRESETS.join(', ')})
  --fail-on <level>    Override the config: fail (default) | warn | never
  --pages <n>          Pages to crawl for site-wide SEO checks (default 15, or crawl.maxPages)
  --links <n>          Maximum links to status-check (default 150, or crawl.maxLinks)
  --modules <list>     Comma list: seo,rules,hreflang,links,website,cloudflare,security  (default: config or all)
  --json <file>        Write the full report as JSON
  --html <file>        Write a standalone HTML report (styled like the audited site)
  --markdown <file>    Write a Markdown summary (good for pull-request comments)
  --test-cases <file>  Write the launch-day test plan: .csv (Excel), .md, or .spec.ts (Playwright)
  --fail-under <n>     Exit with code 1 when the overall score is below n (for CI)
  --ai [provider]      Print an AI analysis of the report. No provider = the built-in
                       analyser (offline, free). Others: ollama | openai | custom
  --model <name>       Model for --ai (e.g. llama3.2, gpt-4o-mini)
  --ai-base <url>      OpenAI-compatible base URL for --ai custom
  --verbose            Show passed checks as well as problems
  --quiet              Only print the final result
  -h, --help           Show this help

Init options
  --preset <name>      Preset to write: ${PRESETS.join(', ')}
  --out <file>         Where to write it (default ./sightline.config.mjs)
  --force              Overwrite the target file if it exists

Secrets options
  --json <file>        Write the findings as JSON (values are masked)
  --fail-on-found      Exit with code 1 when any secret is found (for CI)
  --verify             Ask each provider whether found keys still work (read-only).
                       Only for your own site or code: requires --i-own-this
  --only-verified      With --verify, report only keys confirmed live
  --no-history         For a local repository, scan the current files instead of every commit

Environment
  CLOUDFLARE_API_TOKEN Read-only API token to review Cloudflare zone settings

Performance, Lighthouse, code coverage, iPhone/iPad and memory-leak audits need a browser
engine and run in the desktop app (or via its MCP server).

Website and free tools: https://sightaud.com
`;

const c = {
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  blue: (s: string) => `\x1b[34m${s}\x1b[0m`,
};
const ICON: Record<SL.Status, string> = { pass: c.green('✓'), warn: c.yellow('!'), fail: c.red('✗'), info: c.dim('i') };
const color = (n: number | null) => (n == null ? c.dim('—') : n >= 90 ? c.green(String(n)) : n >= 50 ? c.yellow(String(n)) : c.red(String(n)));

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') args.help = true;
    else if (a === '--no-open') args.open = false;
    else if (['--quiet', '--skip-exported', '--verify', '--i-own-this', '--fail-on-found', '--only-verified', '--no-history', '--verbose', '--force'].includes(a)) args[a.slice(2)] = true;
    else if (a.startsWith('--')) args[a.slice(2)] = argv[++i] ?? '';
    else positional.push(a);
  }
  return { args, positional };
}

async function main(): Promise<void> {
  const { args, positional } = parseArgs(process.argv.slice(2));
  if (args.help || (!positional[0] && !args.config && !args.preset)) { console.log(HELP); process.exit(args.help ? 0 : 1); }
  const cmd = positional[0];
  if (cmd === 'init') return runInit(args);
  if (cmd === 'ui' || cmd === 'serve') return runUi(args);
  if (cmd === 'secrets') return runSecrets(positional[1], args);
  if (cmd === 'unused') return runUnused(positional[1] ?? '.', args);
  if (cmd === 'audit') return runSiteAudit(positional.slice(1), args);
  // Backward compatible: `sightline <url>` behaves exactly as before.
  return runSiteAudit(positional, args);
}

/** `sightline init --preset pishkan --out ./sightline.config.mjs` */
async function runInit(args: Record<string, string | boolean>): Promise<void> {
  const preset = typeof args.preset === 'string' ? args.preset : 'pishkan';
  const out = typeof args.out === 'string' ? args.out : './sightline.config.mjs';
  try {
    if (args.force === true) await fs.rm(out, { force: true });
    const target = writePreset(preset, out);
    console.log(`\n  ${c.green('✓')} Wrote ${c.bold(target)} from the ${c.bold(preset)} preset.\n`);
    console.log(`  ${c.dim('Base URL:')} http://localhost:3000  ${c.dim('(edit baseUrl in the file for staging/production)')}`);
    console.log(`  ${c.dim('Next:')}      npx sightline audit --config ./sightline.config.mjs\n`);
    console.log(`  ${c.dim('The rules that will be enforced:')}`);
    console.log(`    ${c.dim('·')} indexable pages must not send noindex and must not be disallowed in robots.txt`);
    console.log(`    ${c.dim('·')} private pages must be noindex and kept out of sitemap.xml`);
    console.log(`    ${c.dim('·')} /login and /register must never be disallowed`);
    console.log(`    ${c.dim('·')} required JSON-LD types per page (\`missingSchemaSeverity: "warn"\` downgrades one page)\n`);
  } catch (err) {
    if (err instanceof ConfigError) { console.error(c.red(`\n  Error: ${err.message}\n`)); process.exit(2); }
    throw err;
  }
}

function failLevel(report: SL.Report): { exit: boolean; reason: string } {
  const failOn = report.configCheck?.failOn ?? 'fail';
  if (!report.configCheck) return { exit: false, reason: '' };
  const { fails, warns } = report.configCheck;
  if (failOn === 'never') return { exit: false, reason: '' };
  if (failOn === 'warn') return { exit: fails > 0 || warns > 0, reason: `${fails} rule failure(s) and ${warns} warning(s)` };
  return { exit: fails > 0, reason: `${fails} rule failure(s)` };
}

/** `sightline ui` — the graphical app in a browser. Terminal output stays English. */
async function runUi(args: Record<string, string | boolean>): Promise<void> {
  const port = args.port ? Number(args.port) : 4319;
  const host = typeof args.host === 'string' ? args.host : '127.0.0.1';
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(c.red('\n  Error: --port must be a number between 1 and 65535.\n'));
    process.exit(2);
  }
  console.log(`\n  ${c.bold('Sightline')} ${c.dim(VERSION)}  ${c.dim('graphical app')}`);
  console.log(`  ${c.dim('Starting the local server (English + Persian interface)…')}`);
  try {
    const server = await startServer({
      port,
      host,
      preset: typeof args.preset === 'string' ? args.preset : 'pishkan',
      log: (line) => console.log(`  ${c.dim(line)}`),
    });
    console.log(`\n  ${c.green('✓')} Open ${c.bold(server.url)} in your browser.`);
    console.log(`  ${c.dim('Press Ctrl+C to stop. The terminal keeps English output only.')}\n`);
    if (args.open !== false && host !== '0.0.0.0' && host !== '::') {
      const { spawn } = await import('node:child_process');
      const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
      try {
        const child = spawn(cmd, [server.url], { stdio: 'ignore', detached: true, shell: process.platform === 'win32' });
        child.on('error', () => { /* no browser on this machine (e.g. Termux) */ });
        child.unref();
      } catch { /* no browser available */ }
    }
    await new Promise<void>((resolve) => {
      const stop = () => { void server.close().then(() => resolve()); };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    });
    console.log(c.dim('  Server stopped.'));
  } catch (err) {
    const message = (err as Error).message;
    console.error(c.red(`\n  Error: could not start the graphical app: ${message}`));
    if (/EADDRINUSE/.test(message)) console.error(c.dim('  Another process is using that port. Try: sightline ui --port 4320'));
    console.error('');
    process.exit(2);
  }
}

/** `sightline audit [url] [--config …]` and the legacy `sightline <url>`. */
async function runSiteAudit(positional: string[], args: Record<string, string | boolean>): Promise<void> {
  const quiet = Boolean(args.quiet);
  const verbose = Boolean(args.verbose);

  // Project config: --config <path|preset>. Without it, a sightline.config.mjs in the cwd is picked up.
  let configSource: string | undefined = typeof args.config === 'string' ? args.config : undefined;
  if (!configSource) {
    const auto = await fs.stat('sightline.config.mjs').then((st) => st.isFile(), () => false);
    if (auto) { configSource = './sightline.config.mjs'; if (!quiet) console.error(c.dim('  Using ./sightline.config.mjs (found in this folder)')); }
  }
  let loaded: Awaited<ReturnType<typeof loadConfig>> | null = null;
  try {
    if (configSource) loaded = await loadConfig(configSource);
  } catch (err) {
    if (err instanceof ConfigError) { console.error(c.red(`\n  Config error: ${err.message}\n`)); process.exit(2); }
    throw err;
  }
  for (const w of loaded?.warnings ?? []) console.error(c.yellow(`  ! ${w}`));

  const cfg = loaded?.config;
  const target = positional[0] || cfg?.baseUrl;
  if (!target) { console.log(HELP); process.exit(1); }

  const modules = (typeof args.modules === 'string'
    ? args.modules.split(',')
    : cfg?.modules ?? ['seo', 'hreflang', 'links', 'website', 'cloudflare', 'security', ...(cfg ? ['rules'] : [])])
    .map((m) => m.trim()).filter((m) => !BROWSER_MODULES.includes(m as SL.CategoryKey)) as SL.CategoryKey[];

  let last = '';
  const report = await runAudit(
    {
      url: target,
      modules,
      // Pass the source (path or preset) so the report header names it; runAudit loads and validates it.
      config: configSource ?? cfg,
      maxPages: args.pages ? Number(args.pages) : cfg?.crawl?.maxPages,
      maxLinks: args.links ? Number(args.links) : cfg?.crawl?.maxLinks,
      failOn: typeof args['fail-on'] === 'string' ? (args['fail-on'] as SL.FailOn) : undefined,
      cloudflareToken: process.env.CLOUDFLARE_API_TOKEN,
    },
    null,
    (p) => {
      if (quiet || !process.stderr.isTTY) return;
      const line = `  ${c.dim(`${String(p.pct).padStart(3)}%`)} ${p.step}`.slice(0, (process.stderr.columns || 100) - 1);
      if (line !== last) { process.stderr.write(`\r\x1b[K${line}`); last = line; }
    },
  );
  if (!quiet && process.stderr.isTTY) process.stderr.write('\r\x1b[K');
  printReport(report, { quiet, verbose });

  const out = { ...cfg?.output };
  const html = typeof args.html === 'string' ? args.html : out.html;
  const json = typeof args.json === 'string' ? args.json : out.json;
  const markdown = typeof args.markdown === 'string' ? args.markdown : out.markdown;
  const mkdir = async (f: string) => fs.mkdir(f.replace(/[\\/][^\\/]*$/, '') || '.', { recursive: true });
  if (json) { await mkdir(json); await fs.writeFile(json, JSON.stringify(report, null, 2)); if (!quiet) console.log(c.dim(`  JSON:     ${json}`)); }
  if (html) { await mkdir(html); await fs.writeFile(html, renderHtmlReport(report)); if (!quiet) console.log(c.dim(`  HTML:     ${html}`)); }
  if (markdown) { await mkdir(markdown); await fs.writeFile(markdown, reportToMarkdownText(report)); if (!quiet) console.log(c.dim(`  Markdown: ${markdown}`)); }
  if (typeof args['test-cases'] === 'string') {
    const f = args['test-cases'];
    const cases = report.testCases ?? [];
    await fs.writeFile(f, f.endsWith('.csv') ? testCasesToCsv(cases) : f.endsWith('.ts') ? testCasesToPlaywright(report) : testCasesToMarkdown(cases, report));
  }

  // --ai [provider]: analyse the report with the AI plugin and print it (English only).
  // With no value the built-in analyser runs; a provider name overrides the config.
  if (args.ai !== undefined) {
    const { analyzeReport, resolveAiConfig } = await import('../engine/ai');
    const providerArg = typeof args.ai === 'string' ? args.ai : '';
    const aiCfg = resolveAiConfig({
      ...(cfg?.ai ?? {}),
      ...(providerArg ? { provider: providerArg, enabled: true } : { enabled: true }),
      ...(typeof args.model === 'string' ? { model: args.model } : {}),
      ...(typeof args['ai-base'] === 'string' ? { baseUrl: args['ai-base'] } : {}),
    });
    if (!quiet) console.log(`\n  ${c.bold('AI analysis')} ${c.dim(`· ${aiCfg.provider}/${aiCfg.model}`)}\n`);
    const analysis = await analyzeReport(report, aiCfg, 'en');
    for (const line of analysis.text.split('\n')) console.log(line ? `  ${line}` : '');
    if (analysis.warning) console.error(c.yellow(`\n  ! ${analysis.warning}`));
    console.log('');
  }

  if (args['fail-under'] && (report.score ?? 0) < Number(args['fail-under'])) process.exit(1);
  const verdict = failLevel(report);
  if (verdict.exit) {
    if (!quiet) console.error(c.red(`\n  ✗ Project rules failed: ${verdict.reason}. Exiting 1 (failOn: ${report.configCheck?.failOn}).\n`));
    process.exit(1);
  }
  if (report.configCheck && !quiet) console.error(c.green(`  ✓ Project rules passed (failOn: ${report.configCheck.failOn}).\n`));
}

/** Human-readable terminal output, with the config-rules section first when present. */
function printReport(report: SL.Report, opts: { quiet: boolean; verbose: boolean }): void {
  if (!opts.quiet) {
    console.log(`\n  ${c.bold('Sightline')} ${c.dim(VERSION)}  ${c.blue(report.finalUrl)}`);
    const cfgLine = report.config ? ` · ${c.dim(`config: ${report.config.path ?? report.config.preset ?? 'inline'}`)}` : '';
    console.log(`  ${c.dim(`${(report.durationMs / 1000).toFixed(1)} s · HTTP ${report.meta.status}`)}${cfgLine}\n`);
  }

  const ordered = [...Object.values(report.categories)].filter(Boolean) as SL.Category[];
  ordered.sort((a, b) => (a.key === 'rules' ? -1 : b.key === 'rules' ? 1 : 0));
  for (const cat of ordered) {
    if (opts.quiet && cat.key !== 'rules') continue;
    console.log(`  ${c.bold(CATEGORY_NAMES[cat.key].padEnd(20))} ${color(cat.score)}   ${c.dim(`${cat.summary.pass} pass · ${cat.summary.warn} warn · ${cat.summary.fail} fail`)}`);
    const shown = cat.checks.filter((x) => x.status === 'fail' || x.status === 'warn' || (opts.verbose && x.status === 'pass'));
    for (const ch of shown) {
      console.log(`    ${ICON[ch.status]} ${ch.title} ${c.dim('— ' + ch.detail)}`);
      if (!opts.verbose || ch.status === 'pass') continue;
      if (ch.current) console.log(`        ${c.dim('current:')} ${c.dim(ch.current).slice(0, 160)}`);
      if (ch.why) console.log(`        ${c.dim('why:')}     ${c.dim(ch.why).slice(0, 160)}`);
      if (ch.fix) console.log(`        ${c.dim('fix:')}     ${ch.fix.slice(0, 200)}`);
      for (const item of ch.items.slice(0, 6)) console.log(`        ${c.dim('·')} ${c.dim(item).slice(0, 160)}`);
    }
    if (cat.key === 'rules' && report.ruleSummary?.length) {
      console.log(`    ${c.dim('pages with problems:')} ${report.ruleSummary.slice(0, 12).map((p) => `${p.target} (${p.fails}✗ ${p.warns}!)`).join('  ')}`);
    }
    console.log('');
  }
  console.log(`  ${c.bold('Overall score')}  ${color(report.score)}\n`);
}

/** Markdown summary — good for a pull-request comment or a CI artifact. */
function reportToMarkdownText(report: SL.Report): string {
  const lines: string[] = [`# Sightline audit — ${report.finalUrl}`, ''];
  if (report.config) lines.push(`Project rules: \`${report.config.path ?? report.config.preset ?? 'inline'}\` · failOn: \`${report.config.failOn}\``, '');
  lines.push(`Overall score: **${report.score ?? 'n/a'}/100** · ${(report.durationMs / 1000).toFixed(1)} s · HTTP ${report.meta.status}`, '');
  if (report.configCheck) {
    const v = report.configCheck.ok ? '✅ Project rules passed' : '❌ Project rules failed';
    lines.push(`## ${v}`, '', `${report.configCheck.fails} failure(s), ${report.configCheck.warns} warning(s).`, '');
  }
  for (const cat of Object.values(report.categories)) {
    if (!cat) continue;
    lines.push(`## ${CATEGORY_NAMES[cat.key]} — ${cat.score ?? 'n/a'}/100`, '');
    const issues = cat.checks.filter((x) => x.status === 'fail' || x.status === 'warn');
    if (!issues.length) { lines.push('No issues found.', ''); continue; }
    for (const ch of issues) {
      lines.push(`- ${ICON_TEXT[ch.status]} **${ch.title}** — ${ch.detail}`);
      if (ch.current) lines.push(`  - Current: ${ch.current}`);
      if (ch.why) lines.push(`  - Why: ${ch.why}`);
      if (ch.fix) lines.push(`  - Fix: ${ch.fix}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

const ICON_TEXT: Record<SL.Status, string> = { pass: '✓', warn: '⚠', fail: '✗', info: 'ℹ' };

/** sightline unused [folder]: code that is written but never used (TypeScript, JavaScript, Rust, Java, CSS). */
async function runUnused(folder: string, args: Record<string, string | boolean>): Promise<void> {
  const report = await findUnusedCode(folder, {
    ignore: typeof args.ignore === 'string' ? args.ignore.split(',').map((s) => s.trim()).filter(Boolean) : [],
    skipExported: args['skip-exported'] === true,
    onProgress: (s) => { if (process.stderr.isTTY) process.stderr.write(`\r\x1b[K  ${c.dim(s)}`.slice(0, (process.stderr.columns || 100) - 1)); },
  });
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
  const logFile = typeof args.log === 'string' && args.log ? args.log : 'sightline-unused.log';
  await fs.writeFile(logFile, formatUnusedLog(report));
  if (typeof args.json === 'string' && args.json) await fs.writeFile(args.json, JSON.stringify(report, null, 2));
  const n = report.findings.length;
  console.log(`\n  ${c.bold('Unused code')}  ${n ? c.yellow(String(n)) : c.green('0')} found in ${report.scanned.files} files ${c.dim(`(${(report.durationMs / 1000).toFixed(1)} s)`)}`);
  for (const f of report.findings.slice(0, 15)) console.log(`    ${c.dim(`${f.file}:${f.line}`)}  ${f.kind} ${f.name}${f.exported ? c.dim('  [exported]') : ''}`);
  if (n > 15) console.log(c.dim(`    … and ${n - 15} more in the log`));
  console.log(`\n  ${c.dim('Full log:')} ${logFile}\n`);
  if (args['fail-on-found'] === true && n > 0) process.exit(1);
}

const SEV = { critical: c.red, high: c.red, medium: c.yellow, low: c.dim } as const;

/** sightline secrets <target>: a website, folder, local repository (history) or Git URL. */
async function runSecrets(target: string | undefined, args: Record<string, string | boolean>): Promise<void> {
  if (!target) { console.log(HELP); process.exit(1); }
  const verify = args.verify === true;
  if (verify && args['i-own-this'] !== true) throw new Error('--verify contacts each provider with the found key. Add --i-own-this to confirm the site or code is yours.');
  const progress = (s: string) => { if (process.stderr.isTTY) process.stderr.write(`\r\x1b[K  ${c.dim(s)}`.slice(0, (process.stderr.columns || 100) - 1)); };

  let result: LocalScanResult;
  if (/^https?:\/\//i.test(target) && !isGitUrl(target) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(target) && !(await fs.stat(target).then(() => true, () => false))) {
    const report = await runAudit({ url: target, modules: ['secrets'], verifySecrets: verify }, null, (p) => progress(p.step));
    const cat = report.categories.secrets as SL.Category<{ findings: SecretFinding[]; scanned: { pages: number; scripts: number; sourceMaps: number; bytes: number }; verification: 'on' | 'off'; exposedFiles: string[] }> | undefined;
    if (!cat || cat.error) throw new Error(cat?.error ?? 'The secrets scan did not run.');
    result = { target: report.finalUrl, kind: 'folder', findings: cat.data.findings, scanned: { files: cat.data.scanned.scripts + cat.data.scanned.sourceMaps + 1, commits: 0, bytes: cat.data.scanned.bytes }, verification: cat.data.verification };
    for (const f of cat.data.exposedFiles) console.error(`  ${c.red('✗')} Publicly downloadable: ${f}`);
  } else {
    const opts = { verify, onProgress: progress };
    result = args['no-history'] === true ? await (await import('../engine/secrets/local')).scanFolder(target, opts) : await scanLocalTarget(target, opts);
  }
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');

  if (args['only-verified'] === true) result = { ...result, findings: result.findings.filter((f) => f.verified === 'verified') };
  if (typeof args.json === 'string') await fs.writeFile(args.json, JSON.stringify(result, null, 2));
  if (!args.quiet) {
    console.log(`
  ${c.bold('Sightline secrets')} ${c.dim(VERSION)}  ${c.blue(result.target)}`);
    console.log(`  ${c.dim(`${result.kind === 'git' ? `${result.scanned.commits} commits` : `${result.scanned.files} files`} · ${(result.scanned.bytes / 1048576).toFixed(1)} MB · verification ${result.verification}`)}
`);
    for (const f of result.findings) {
      const live = f.verified === 'verified' ? c.red(' CONFIRMED LIVE') : f.verified === 'invalid' ? c.dim(' (no longer works)') : '';
      console.log(`  ${SEV[f.severity](f.severity.toUpperCase().padEnd(8))} ${f.name}  ${c.bold(f.masked)}${live}`);
      console.log(`           ${c.dim(describeLocation(f.location) + (f.alsoAt.length ? ` (+${f.alsoAt.length} more)` : ''))}`);
    }
    console.log(result.findings.length ? `
  ${c.red(`${result.findings.length} secret(s) found.`)} Rotate each one, then remove it from the code.
` : `  ${c.green('No secrets found.')}
`);
  } else console.log(formatSecretsText(result));
  if (args['fail-on-found'] === true && result.findings.length) process.exit(1);
}

main().catch((err: Error) => { console.error(c.red(`\n  Error: ${err.message}\n`)); process.exit(2); });
