# Changelog

## Unreleased

- **Re-check after fixes**: every report has a **Re-check** button that runs the same audit again and compares it with the previous run of that address. The report opens with a comparison panel — Fixed, Improved, Still broken, New problems, Gone (item removed) — plus the score change, so it is immediately visible whether a fix worked and whether it broke anything else. The panel switches language with the rest of the app (English/Persian, RTL).
- **Deeper checks**: mobile viewport, placeholder alt text (`alt="image"`), canonical targets that return 404, in-page `#anchors` with no matching id, CORS origins reflected together with credentials, HSTS in depth (max-age / includeSubDomains / preload) and `HttpOnly` on session cookies.
- **Phone-ready layout**: the graphical app is fully responsive — wrapped header with a scrollable nav, single-column cards, larger touch targets, no iOS zoom-on-focus in forms, horizontally scrollable tables and chips, RTL-safe spacing.

- **Unused code finder**: `sightline unused <folder>` finds code that is written but never used in TypeScript, JavaScript, Rust, Java and CSS, and writes a log with the file and line of every item. A name used even once anywhere is not reported. See docs/unused-code

- **Free tools on sightaud.com**: Open Graph checker, sitemap generator, Impression check and Ranking Intelligence, now linked from the web app menu
- **Package page**: install the command line and the MCP server for your AI editor from sightaud.com/package

- **Open Graph and social preview checks**: text length, image address (absolute https), declared size against 1200x630, alt text, og:url against the canonical, duplicates, type, site name, locale and valid Twitter/X card types

## 1.2.0 — Project rules, Pishkan preset and one-command setup

- **Graphical app** (`sightline ui`): a local server with a bilingual English/Persian interface
  (correct RTL, switchable mid-report), audit controls, the scored report, HTML/JSON/Markdown
  exports and an AI analysis card.
- **Charts in reports**: an inline SVG bar chart of every area's score, a status donut and a
  stacked per-area breakdown — drawn inside the HTML file itself, no JavaScript and no CDN, so the
  report opens offline and prints or converts to PDF as-is. The graphical app renders the same
  charts live.
- **AI analysis (optional plugin)**: plain-language summary, top three actions, quick wins and
  risks, plus follow-up questions. The default provider is the built-in analyser — free, offline,
  no key. Optional providers: Ollama, OpenAI and any OpenAI-compatible endpoint (LM Studio, Groq,
  free OpenRouter models) through the `ai` config or the `SIGHTLINE_AI_*` environment variables.
  Keys are read from an environment variable by name and never stored; if a model is unreachable
  the built-in analyser answers instead. Surfaces: the app's AI card, `--ai` on the CLI and the
  new `explain_report` MCP tool.
- **One-command runner** (`termux.sh`): a single `curl … | bash` line downloads it from GitHub and
  runs it — on Termux (Android) or any Linux — installing every prerequisite (nodejs, git), the
  dependencies and the build on the first run, then starting the graphical app on
  http://localhost:4319 on every later run. On Termux it installs a “Sightline” home-screen icon
  (Termux:Widget add-on) that starts the app and opens the browser. Supports `--port`,
  `--reinstall` and a one-word alias tip. Also fixes `--no-open` (the flag was parsed but ignored) and a missing-browser
  crash (`xdg-open` ENOENT no longer stops the server).
- **Self-update in the app**: “Check for updates” in the header pulls the connected
  repository, reinstalls when the lockfile changed, rebuilds and restarts — with a step-by-step
  progress bar and localized errors. `termux.sh` pulls and rebuilds on every run as well.
- **Site connections**: save a site address with optional access headers (`Authorization` /
  `Cookie`) on the home page, test it in one tap (status, title, timing) or audit it with those
  headers. Headers are applied only to that site's own origin and stored only in the browser.
- **Progress everywhere**: a sticky progress strip for updates and restarts, an indeterminate
  bar for the AI analysis and questions, shimmer on the audit bar. The interface was redesigned
  (gradient accents, glassy header, animated cards and buttons, RTL-safe, polished dark mode),
  and dynamically created placeholders are now translated when they are created.
- **Persian documentation**: docs/report-fa.html — the complete description of what the system
  does, in Persian (RTL).

- **Project config**: `sightline.config.mjs` (or `.js` / `.cjs` / `.json`) describes the site's own
  rules — which pages must stay indexable, which must stay private, what robots.txt and the sitemap
  must contain, and which JSON-LD each page needs. The whole config is validated field by field
  before any request is made.
- **New `rules` audit category** (part of the score and the HTML/Markdown report): enforces the
  config and explains every finding with what was found, why it matters and how to fix it.
- **Stricter JSON-LD validation** (`src/engine/schema.ts`): parses every block safely, reports the
  block index and snippet of a broken one, walks `@graph` and arrays, knows schema.org subtypes
  (a `CollectionPage` satisfies `WebPage`), and checks required fields per type: Organization,
  WebSite, WebPage, BreadcrumbList (per item), Service, FAQPage (per question), HowTo, Article /
  BlogPosting, SoftwareApplication, ItemList and CollectionPage. Recommended fields are reported
  separately as warnings.
- **CLI**: `sightline audit --config <file|preset>`, `sightline init --preset pishkan --out …`,
  `--fail-on`, `--markdown`, `--verbose`, and output paths from the config. `sightline <url>` is
  unchanged.
- **Pishkan preset** (`presets/pishkan.mjs`): public routes indexable, admin/panel/token routes
  noindex and disallowed, `/login` and `/register` never disallowed, sitemap must/must-not-include,
  and per-group discovery rules for `/services/*` (Service, WebPage, BreadcrumbList) and
  `/blog/*` (BlogPosting, WebPage, BreadcrumbList).
- **Reports**: a "Project rules" section at the top of the HTML report with a pass/fail verdict and
  a per-page problem table; Markdown output for pull-request comments.
- **Web/MCP**: the audit API accepts a preset name or an inline rules object (never a file path);
  MCP gains `check_project_rules` and an optional `config` argument on `audit_website`.
- The package is published as `@pishkan/seo-guard` and can be installed straight from Git.

## 1.1.1 — Linux .rpm and download fixes

- Fixed: the Linux .rpm package (Fedora, RHEL) is now built and published
- Fixed: download buttons on sightaud.com never lead to a missing file; if an installer is unavailable you are taken back to the download section
- Fixed: terms and the What's new tab build correctly in every deployment

## 1.1.0 — security audits, secrets scanner, terms and updates

- **Cloudflare security audit**: Content-Security-Policy quality and other protection headers, security.txt, email spoofing protection (SPF, DMARC, MTA-STS), subdomain takeover, origin servers revealed by certificate-transparency logs, and with an API token: WAF managed rules, rate limiting, Bot Fight Mode and leaked-credential detection
- **Exposed secrets scanner**: 51 kinds of API keys, tokens, private keys and database passwords on websites (including public source maps and leaked .env or .git files), in folders and in the full Git history; masked results; optional read-only key verification for your own site or code; new sightline secrets command
- **Code coverage in reports**: totals, used and unused bars, your own versus third-party code, the biggest wins and every file
- **What's new**: the app tells you when a new version is available and shows what changed; it never installs anything by itself
- **Terms of use**: shown in the installers, before downloading from sightaud.com and when the app first starts
- The app window is sandboxed and refuses camera, microphone, location and other permission requests
- Fixed: placeholders such as the website name in the memory-test dialog were shown as {host}
- Fixed: Windows, macOS and Linux installers are built again

## 1.0.0 — first public release

- Cloudflare-hosted frontend with a custom audit router, shared rate and capacity limits, health probes and interchangeable Vercel, Netlify and Render API replicas
- Compressed Sightline intro video, editable video source, live deployment link and health-status badge
- 10 audits: SEO, hreflang, links, website health & security, performance (Core Web Vitals), Lighthouse-style scores, code coverage, iPhone & iPad, memory leaks, Cloudflare & DNS
- Lighthouse-style Performance / Accessibility (axe-core) / Best Practices / SEO scores with mobile throttling and Speed Index
- Memory-leak test with automatic or custom steps and a safety confirmation before any interaction
- Launch-day test plan with CSV, Markdown and Playwright exports
- PDF/HTML reports styled with the audited site's brand, with desktop and iPhone screenshots
- Desktop app for Windows, macOS (universal) and Linux; web app; CLI; MCP server for AI apps
- 14 languages including right-to-left Arabic and Urdu
