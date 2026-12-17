<div align="center">

<img src="build/icon.png" width="112" alt="Sightline logo">

# Sightline

**Every detail. Audited.**

A free, open-source **website audit tool** that runs an SEO audit, Lighthouse-style scores, Core Web Vitals, accessibility checks, a broken-link check, hreflang validation, JavaScript/CSS code coverage, **memory-leak detection**, iPhone/iOS Safari testing and a Cloudflare & DNS review — in **one click**, explained in plain language.

[![CI](https://github.com/Zubair-hussain/Sightline/actions/workflows/ci.yml/badge.svg)](https://github.com/Zubair-hussain/Sightline/actions/workflows/ci.yml)
[![Deployment status](https://img.shields.io/website?url=https%3A%2F%2Fsightaud.com%2Fhealthz&label=deployment&up_message=live&down_message=unavailable&logo=cloudflare)](https://sightaud.com)
[![CodeQL](https://github.com/Zubair-hussain/Sightline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Zubair-hussain/Sightline/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-lightgrey)
![MCP](https://img.shields.io/badge/MCP-server-6e56cf)

[Download](#-download) · [Features](#-what-sightline-checks) · [Architecture](#-system-architecture) · [MCP](#-ai-apps-mcp-server) · [AI](#-ai-analysis) · [CLI](#-command-line-interface) · [Discussions](https://github.com/Zubair-hussain/Sightline/discussions)

[Open Sightline online](https://sightaud.com) · [Start a website audit](https://sightaud.com/app)

<img src="web/public/assets/app-report.png" alt="Sightline website audit report showing an overall score and scores for each audit category" width="860">

</div>

## Watch the intro

[Watch the 40-second Sightline intro video](https://github.com/Zubair-hussain/Sightline/blob/feat/social-preview/video/renders/sightline-intro.mp4) (720p MP4, 1.47 MB, with audio).

The editable video project, scenes and assets are in [`video/`](video/). To preview or render it locally:

```bash
cd video
npm run dev       # open the HyperFrames preview
npm run render    # render the video to MP4
```

See [`video/CREDITS.md`](video/CREDITS.md) for media credits.

---

## Table of contents

1. [What is Sightline?](#-what-is-sightline)
2. [Who it is for](#-who-it-is-for)
3. [What Sightline checks](#-what-sightline-checks)
4. [Download](#-download)
5. [Quick start](#-quick-start)
6. [How an audit works](#-how-an-audit-works)
7. [System architecture](#-system-architecture)
8. [Audit modules in depth](#-audit-modules-in-depth)
9. [Scoring methodology](#-scoring-methodology)
10. [Reports](#-reports)
11. [Launch-day test plan](#-launch-day-test-plan)
12. [Memory-leak test and safety](#-memory-leak-test-and-safety)
13. [Exposed-secrets scanner](#-exposed-secrets-scanner)
14. [AI apps (MCP server)](#-ai-apps-mcp-server)
15. [AI analysis](#-ai-analysis)
16. [Command-line interface](#-command-line-interface)
17. [Use in Pishkan](#-use-in-pishkan)
18. [Web version and HTTP API](#-web-version-and-http-api)
19. [Security and privacy model](#-security-and-privacy-model)
20. [Deployment](#-deployment)
21. [Configuration reference](#-configuration-reference)
22. [Project structure](#-project-structure)
23. [Tech stack](#-tech-stack)
24. [How Sightline compares](#-how-sightline-compares)
25. [FAQ](#-faq)
26. [Roadmap](#-roadmap)
27. [Contributing](#-contributing)
28. [License](#license)

---

## 💡 What is Sightline?

Before a website goes live, teams usually juggle many separate tools: Lighthouse for speed, an SEO crawler, a broken-link checker, an hreflang validator, Chrome DevTools for memory and coverage, a real iPhone for Safari quirks, and the Cloudflare dashboard. Each tool speaks its own language, and none of them produce one report you can hand to a client.

**Sightline runs all of these audits together** and turns the results into one scored report. Every finding says **what is wrong, why it matters and how to fix it**, so marketers, founders, QA testers and developers can all act on it.

It ships as:

- 🖥 a **desktop app** for Windows, macOS and Linux (all 10 audits),
- 🌐 a **web app** that runs in any browser (5 server-side audits),
- ⌨️ a **command-line tool** for CI pipelines,
- 🤖 an **MCP server** so AI assistants and AI code editors can run audits for you.

## 👥 Who it is for

| You are… | Sightline helps you… |
|---|---|
| A **founder or marketer** launching a site | Get a plain-language checklist of what to fix before launch |
| An **agency or freelancer** | Hand clients a PDF report styled in *their* brand colours and logo |
| An **SEO specialist** | Audit titles, indexability, sitemaps, structured data and hreflang return tags |
| A **QA tester** | Generate a launch-day test plan with automated pass/fail evidence |
| A **front-end developer** | Find memory leaks, unused JavaScript/CSS, layout shifts and iOS Safari bugs |
| A **DevOps / platform engineer** | Verify TLS, security headers, Cloudflare caching and DNS security |

## 🔍 What Sightline checks

| Audit | Highlights | Where it runs |
|---|---|---|
| **Lighthouse-style scores** | Performance, Accessibility, Best Practices and SEO (0–100) on a throttled mobile or desktop profile, including Speed Index | Desktop |
| **SEO** | Title, meta description, headings, canonical, robots.txt, noindex, XML sitemap, JSON-LD, Open Graph and Twitter/X card checks (tag text length, image URL and size, og:url vs canonical), duplicate titles across a crawl, alt-text quality and a canonical that actually resolves | Desktop · Web · CLI |
| **Core Web Vitals** | LCP, FCP, CLS, TBT, TTFB, page weight, JavaScript size, console errors, failed requests | Desktop |
| **Code coverage** | Unused JavaScript and CSS per file, like the Chrome DevTools Coverage tab | Desktop |
| **Broken links** | Every `<a href>`: 404/5xx, redirect chains, empty and `javascript:` links, missing link text, unsafe `target=_blank`, in-page `#anchors` with no matching id | Desktop · Web · CLI |
| **Hreflang** | ISO 639-1 / 3166-1 codes, `x-default`, self-reference, conflicts and **return tags** verified on every language version | Desktop · Web · CLI |
| **Memory leaks** | JS heap, DOM nodes, event listeners, timers and detached nodes across repeated use, behind a safety confirmation | Desktop |
| **iPhone & iPad** | iOS Safari emulation: 44 pt tap targets, input auto-zoom, safe areas, `100vh`, touch icon, Universal Links, device screenshot | Desktop |
| **Website health** | HTTPS, TLS expiry and version, HSTS in depth (max-age / includeSubDomains / preload), CSP, clickjacking, cookies (Secure / SameSite / HttpOnly on session cookies), compression, caching, HTTP/3, mixed content, mobile viewport, accessibility basics | Desktop · Web · CLI |
| **Cloudflare & DNS** | Proxy detection, edge caching, minimum TLS, origin-IP exposure, DNSSEC, CAA, SPF/DMARC, optional zone-settings review via API | Desktop · Web · CLI |
| **Cloudflare security** | CSP quality, Referrer/Permissions-Policy, nosniff, COOP, `security.txt`, SPF `-all` / DMARC `p=reject` / MTA-STS, subdomain takeover, CORS origins reflected with credentials, origins revealed by certificate-transparency logs; with a token: WAF managed rules, rate limiting, Bot Fight Mode, leaked-credential detection | Desktop · Web · CLI |
| **Exposed secrets** | 51 kinds of API keys, tokens, private keys and database passwords in the page, scripts and **public source maps**, plus leaked `.env`, `.git` and other files; also folders and full **Git history**; optional read-only key verification | Desktop · Web · CLI |

## ⬇️ Download

| Platform | Installer |
|---|---|
| **Windows 10/11** (x64, runs on ARM via emulation) | [`Sightline-Setup-x64.exe`](https://github.com/Zubair-hussain/Sightline/releases/latest/download/Sightline-Setup-x64.exe) |
| **macOS 11+** (universal: Apple Silicon M1–M4 and Intel) | [`Sightline-mac-universal.dmg`](https://github.com/Zubair-hussain/Sightline/releases/latest/download/Sightline-mac-universal.dmg) |
| **Linux** | [AppImage](https://github.com/Zubair-hussain/Sightline/releases/latest/download/Sightline-linux-x86_64.AppImage) · [.deb](https://github.com/Zubair-hussain/Sightline/releases/latest/download/Sightline-linux-amd64.deb) · [.rpm](https://github.com/Zubair-hussain/Sightline/releases/latest/download/Sightline-linux-x86_64.rpm) |

> Installers are not code-signed yet. On macOS, right-click the app → **Open** the first time. On Windows, choose **More info → Run anyway**. Signing is tracked in [#3](https://github.com/Zubair-hussain/Sightline/issues/3).

## 🚀 Quick start

**Desktop app** — install, type a website address, press **Audit**.

**From source**

```bash
git clone https://github.com/Zubair-hussain/Sightline.git
cd Sightline
npm install
npm start          # desktop app
npm run web        # website + web app (Next.js) on http://localhost:3000
```

**Graphical app** — audit, charts and AI analysis in the browser, English + Persian:

```bash
npm run build
node out/cli/sightline.js ui       # http://localhost:4319
```

**One line (Termux on Android, or any Linux)** — downloads the installer from GitHub, installs
every prerequisite (Termux: `nodejs`, `git`), the dependencies and the build, then starts the app
on http://localhost:4319; every later run just starts it:

```bash
curl -fsSL https://raw.githubusercontent.com/khajavy8056/Sightline/main/termux.sh | bash
```

On Termux it also installs a **“Sightline” home-screen icon**: install the *Termux:Widget*
add-on from F-Droid once, add its widget to the home screen, and tapping the icon starts the app
and opens it in the browser. (A fresh Termux without `curl`: run `pkg install curl` first.)

Inside the app:

- **⟳ Check for updates** (header) pulls the connected repository, reinstalls when the
  lockfile changed, rebuilds and restarts — with a step-by-step progress bar. `termux.sh`
  also pulls and rebuilds on every run, so re-running the one-liner updates too.
- **Site connections** (home page) saves your address with optional access headers
  (`Authorization`, `Cookie`) — *Test* shows status, title and timing; *Audit* runs with those
  headers. They are sent only to that site's own origin and stored only in the browser.
- Every long operation shows progress: the audit bar, an indeterminate bar for the AI analysis
  and follow-up questions, and the update strip.

**Command line**

```bash
npm run build
node out/cli/sightline.js example.com --html report.html --test-cases test-plan.csv
```

## ⚙️ How an audit works

```mermaid
sequenceDiagram
    autonumber
    participant U as You
    participant UI as Sightline UI
    participant E as Audit engine
    participant S as Audited website
    participant B as Hidden browser (desktop only)

    U->>UI: Enter URL, press Audit
    UI->>UI: Memory test? Show safety confirmation
    UI->>E: runAudit(url, modules)
    E->>S: Fetch page, robots.txt, sitemap
    E->>S: Crawl internal pages, check links, alternates, TLS, DNS
    E->>B: Performance, Lighthouse-style, coverage, iPhone, memory
    B->>S: Load page in a private, sandboxed session
    B-->>E: Metrics, screenshots, coverage, heap samples
    E->>E: Score each category, detect brand, generate test plan
    E-->>UI: Report (streamed progress, then result)
    UI-->>U: Scored report, PDF/HTML/JSON, test-plan exports
```

Each module returns a list of **checks** — `pass`, `warn`, `fail` or `info` — with a detail, an optional list of affected items and a plain-language fix. Modules run with individual time limits, so one slow website feature never blocks the whole report.

## 🏗 System architecture

```mermaid
flowchart TB
    subgraph Clients
        D["🖥 Desktop app<br/>(Electron)"]
        W["🌐 Web app<br/>(browser)"]
        C["⌨️ CLI"]
        M["🤖 AI apps<br/>(MCP clients)"]
    end

    subgraph Shared["Audit engine — src/engine (Node.js, TypeScript)"]
        O["Orchestrator<br/>index.ts"]
        SEO["SEO + crawler"] --- HL["Hreflang"] --- LK["Links"]
        WS["Website health"] --- CF["Cloudflare & DNS"] --- BR["Brand detection"]
        TC["Test-case generator"] --- RH["Report renderer"] --- LS["Lighthouse scoring"]
    end

    subgraph Browser["Browser audits — src/electron/audits"]
        PF["Core Web Vitals"] --- LH["Lighthouse-style + axe-core"]
        CV["Code coverage"] --- MB["iPhone & iPad"] --- ML["Memory leaks"]
        PR["Sandboxed probe<br/>(Chrome DevTools Protocol)"]
    end

    D -- IPC --> O
    W -- "HTTP + NDJSON stream" --> SV["Website &amp; API<br/>web/ (Next.js)"] --> O
    C --> O
    M -- "stdio JSON-RPC" --> MCP["MCP server<br/>src/mcp"] --> O
    O --> Shared
    O -. "desktop / MCP via app only" .-> Browser
    PF & LH & CV & MB & ML --> PR
```

**Key design decisions**

- **One engine, four front ends.** The desktop app, web server, CLI and MCP server all call the same `runAudit()`, so results are identical everywhere.
- **Browser audits are pluggable.** The engine receives an optional `BrowserRunner`. The desktop app supplies one built on Electron's Chromium, so no separate Chrome install is needed. The CLI and web server run without it.
- **Every browser test runs in a throw-away session** — a hidden window with an in-memory partition, permissions denied, downloads and pop-ups blocked.
- **Streaming progress.** The web API streams newline-delimited JSON (`progress` events, then the `report`), and the desktop app uses IPC events.
- **Plain types shared everywhere.** `types/report.d.ts` defines `Report`, `Category`, `Check` and friends for every layer, including the UI.

## 🔬 Audit modules in depth

<details>
<summary><b>SEO</b> — <code>src/engine/seo.ts</code>, <code>site.ts</code></summary>

- Parses `robots.txt` (groups, `Allow`/`Disallow`, `*` and `$` wildcards, longest-match rule) and checks the page is crawlable.
- Discovers sitemaps from `robots.txt`, `/sitemap.xml` and `/sitemap_index.xml`, following sitemap indexes.
- Crawls internal pages breadth-first (configurable, default 15) to find duplicate titles and descriptions, broken pages and slow pages.
- On-page checks: title and description length, single H1, heading order, canonical, `noindex` (meta and `X-Robots-Tag`), `lang`, image `alt`, word count, Open Graph (length, image URL, size and alt text, og:url against the canonical, type, site name, locale, duplicates), Twitter card type, JSON-LD validity and types, URL hygiene.
</details>

<details>
<summary><b>Hreflang</b> — <code>src/engine/hreflang.ts</code>, <code>iso.ts</code></summary>

- Reads annotations from HTML `<link>` tags, HTTP `Link` headers and sitemap `xhtml:link` entries.
- Validates every code against ISO 639-1 languages, ISO 3166-1 regions, script subtags and common mistakes (`en-UK` → `en-GB`, `jp` → `ja`, underscores).
- Detects conflicts, missing self-reference, missing `x-default`, relative URLs and tags inside `<body>`.
- Fetches each alternate and verifies it returns 200, **links back** (return tag), is self-canonical and declares a matching `<html lang>`.
</details>

<details>
<summary><b>Links</b> — <code>src/engine/links.ts</code></summary>

Checks every unique link (HEAD, falling back to GET), separating internal from external. Reports broken links, redirect chains, links that block bots, placeholder `#` and `javascript:` links, missing accessible text, generic "click here" anchors, `target=_blank` without `noopener`, and insecure `http://` links.
</details>

<details>
<summary><b>Website health & security</b> — <code>src/engine/website.ts</code></summary>

HTTP status and redirect chain, HTTPS and HTTP→HTTPS redirect, TLS certificate expiry and negotiated protocol, HSTS, CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, clickjacking protection, technology-version leaks, cookie flags, Brotli/gzip, `Cache-Control`, HTTP/3, time to first byte, doctype, charset, HTML size, render-blocking scripts, image dimensions, lazy loading, modern formats, mixed content, form labels and button names.
</details>

<details>
<summary><b>Cloudflare & DNS</b> — <code>src/engine/cloudflare.ts</code></summary>

Detects Cloudflare from `cf-ray`, IP ranges, nameservers and `/cdn-cgi/trace`. Checks crawler challenges, HTML and asset edge caching, whether TLS 1.0/1.1 are still accepted, TLS 1.3, Always Use HTTPS, HSTS, HTTP/3, Brotli/Zstandard, feature fingerprints (Rocket Loader, Email Obfuscation, Turnstile, APO), **origin-IP exposure** through sibling DNS records, DNSSEC, CAA, IPv6 and SPF/DMARC. With a read-only API token it also reviews SSL mode, development mode, security level, Early Hints and more.
</details>

<details>
<summary><b>Core Web Vitals</b> — <code>src/electron/audits/performance.ts</code></summary>

Loads the page in the bundled Chromium and records LCP, FCP, CLS and long tasks (TBT) through `PerformanceObserver`, plus every network response, console errors and a desktop screenshot. It also reads the site's computed brand colours and fonts for themed reports.
</details>

<details>
<summary><b>Lighthouse-style scores</b> — <code>src/electron/audits/lighthouse.ts</code>, <code>src/engine/lighthouse-score.ts</code></summary>

- **Throttling:** mobile uses a Moto G Power profile with slow-4G network (562.5 ms RTT, ~1.4 Mbps) and 4× CPU slowdown; desktop uses 40 ms RTT, 10 Mbps, no CPU slowdown.
- **Speed Index:** computed from screencast frames with the histogram-based visual-progress method.
- **Performance:** each metric is scored on Lighthouse's published log-normal curves and combined with Lighthouse's weights.
- **Accessibility:** runs **axe-core** (WCAG 2.0/2.1/2.2 A and AA plus best practices) inside the page.
- **Best Practices** and **SEO** use live-DOM checks (HTTPS, console errors, deprecated APIs, image aspect ratio and resolution, crawlable links, legible fonts, and more).

This is an independent implementation, so scores are close to Google Lighthouse but not guaranteed identical.
</details>

<details>
<summary><b>Code coverage</b> — <code>src/electron/audits/coverage.ts</code></summary>

Uses the DevTools Protocol's precise block coverage (`Profiler.takePreciseCoverage`) and CSS rule-usage tracking while the page loads and scrolls. Reports unused bytes per file, first-party versus third-party waste and oversized bundles. Code used only after clicks or on other pages counts as unused, so check before deleting.
</details>

<details>
<summary><b>iPhone & iPad</b> — <code>src/electron/audits/mobile.ts</code></summary>

Emulates iPhone 16 Pro (402×874, 3×) or iPad Air with the Safari user agent and touch input. Checks viewport and pinch-zoom, horizontal overflow, 44×44 pt tap targets (Apple Human Interface Guidelines), legible text, inputs under 16 px that trigger iOS auto-zoom, intrusive overlays, safe-area insets, `100vh`, `background-attachment: fixed`, inline autoplay video, apple-touch-icon, theme-color, web app manifest, Smart App Banner and `apple-app-site-association` (Universal Links).
</details>

## 📊 Scoring methodology

- **Check status → value:** `pass` = 1, `warn` = 0.5, `fail` = 0, `info` is not scored.
- **Category score** = weighted average of its checks × 100. Important checks carry more weight (for example, "indexable" weighs 3, "Twitter card" weighs 0.5).
- **Lighthouse-style category** = the average of its four scores.
- **Overall score** = weighted average of category scores: Lighthouse 3, SEO 3, Website 2.5, Performance 2.5, Links 2, Mobile 2, Cloudflare 1.5, Memory 1.5, Coverage 1, Hreflang 1.
- **Colour bands** follow Lighthouse: 90–100 good, 50–89 needs work, 0–49 poor. Every score is printed as a number, so colour is never the only signal.

**Lighthouse performance weights**

| Metric | Weight | Mobile p10 / median | Desktop p10 / median |
|---|---|---|---|
| First Contentful Paint | 10% | 1.8 s / 3.0 s | 0.93 s / 1.6 s |
| Speed Index | 10% | 3.4 s / 5.8 s | 1.3 s / 2.3 s |
| Largest Contentful Paint | 25% | 2.5 s / 4.0 s | 1.2 s / 2.4 s |
| Total Blocking Time | 30% | 200 ms / 600 ms | 150 ms / 350 ms |
| Cumulative Layout Shift | 25% | 0.1 / 0.25 | 0.1 / 0.25 |

## 📄 Reports

Exports: **PDF**, **HTML** and **JSON**. By default reports are styled like the **audited website**: Sightline detects its brand colour (from the live page, CSS variables, buttons or `theme-color`), fonts and logo, adjusts colours for readable contrast, and builds:

1. a branded cover page with the overall score,
2. a summary with every category score and **"Fix these first"**,
3. desktop and iPhone screenshots (plus a live iframe preview in HTML when the site allows framing),
4. every category with its findings, Lighthouse gauges, coverage table and memory chart,
5. a **charts section** — an inline SVG bar chart of every area's score, a status donut and a
   stacked per-area breakdown, drawn inside the file itself (no JavaScript, no CDN, offline and
   print-ready),
6. the launch-day test plan.

Switch to the neutral house style in **Settings → Report style**.

Reports from the graphical app are available in **English or Persian (RTL)** with a Persian
explanation for every finding; the whole system is documented in Persian in
[docs/report-fa.html](docs/report-fa.html).

**Re-check after fixes**: press **Re-check** on any report to run the same audit again. The new
result is compared with the previous run of that address and the report opens with a comparison
panel — **Fixed**, **Improved**, **Still broken**, **New problems** and **Gone (item removed)** —
together with the score change, so it is immediately visible whether a fix worked and whether it
broke anything else. The panel follows the language switch (English/Persian, RTL).

## ✅ Launch-day test plan

Every audit generates about 40 test cases across SEO, links, security, performance, accessibility, mobile, infrastructure and business-critical flows. Each has an ID, priority (P0–P2), steps, expected result and status.

- **Automated cases** are linked to audit checks and get pass/fail with quoted evidence.
- **Manual cases** cover what software can't confirm: forms and emails, payments in test mode, analytics and consent, keyboard-only use, screen readers, real devices, backups and rollback.
- Update statuses and notes in the app, then export to **Excel/CSV**, **Markdown** or a runnable **Playwright** test suite (TypeScript, with `@axe-core/playwright`).

## 🧠 Memory-leak test and safety

The memory test uses the website like a visitor, many times in a row, and measures memory after forced garbage collection each round. A page that leaks gets slower the longer it's used and eventually crashes the tab — especially on phones.

**Automatic mode (default):** scroll, resize, open and close menus and accordions, press Escape, and — when in-app navigation is detected — visit up to three internal pages and come back.

**Your own steps:** click, go to an in-app page, go back, type, press a key, scroll and wait, using CSS selectors.

**Safety, enforced in code**

- A confirmation screen lists exactly what will happen, what never will, and an estimate of the traffic. Nothing runs until you confirm you own the site or have permission. The desktop app's main process enforces this too.
- Never clicks controls inside forms, or anything labelled buy, pay, delete, submit, log out and similar; never follows links to other websites; blocks Enter inside forms.
- Runs in a private, empty session: no logins or cookies, downloads and pop-ups blocked, camera/microphone/location denied.
- Risky custom steps are flagged before you run them.
- Through MCP, AI apps must pass `i_have_permission: true` after asking you.

## 🔑 Exposed-secrets scanner

Sightline Secrets looks for API keys, tokens, passwords and private keys where other people can read them. It is written for Sightline under MIT, with no code from other scanners; the patterns follow each provider's published key format.

- **Websites:** the page, every same-site script, **public source maps with the original source they embed**, and files often published by mistake (`/.env`, `/.git/config`, `/.npmrc`, backups …).
- **Folders and Git history:** every commit on every branch, so a key that was committed and later deleted is still found, with commit, author, file and line.
- **51 detectors:** AWS, Google Cloud, Azure, GitHub, GitLab, npm, Stripe, OpenAI, Anthropic, Slack, SendGrid, Supabase `service_role`, database URLs, private keys and more. Keys hidden with base64, URL or unicode encoding are found too.
- **Masked results:** reports show `sk_l…9fQ2`, never the full value.
- **Optional verification for your own site or code:** one read-only "who am I" request per key tells you whether it is still live (23 providers). Off by default, requires confirmation, never in the web version.

```text
sightline secrets https://your-site.com
sightline secrets ./my-project --fail-on-found
```

Full details: [docs/secrets-scanner.md](docs/secrets-scanner.md).

## 🤖 AI apps (MCP server)

Sightline implements the **Model Context Protocol**, so MCP-compatible AI assistants and code editors (for example Cursor and VS Code) can run audits on request.

**Setup:** open **Settings → Connect AI apps** in the desktop app and copy the snippet into your AI app's MCP configuration:

```json
{
  "mcpServers": {
    "sightline": {
      "command": "/Applications/Sightline.app/Contents/MacOS/Sightline",
      "args": ["--mcp"]
    }
  }
}
```

Without the desktop app, `node out/mcp/stdio.js` runs the seven server-side checks (SEO, hreflang, links, Cloudflare, Cloudflare security, secrets and website security).

VS Code reads a different shape from `.vscode/mcp.json`: use `"servers"` instead of `"mcpServers"` and add `"type": "stdio"` to the server entry.

| Tool | What it does |
|---|---|
| `audit_website` | Full audit with selectable modules; returns a scored Markdown report |
| `explain_report` | Explains the report in plain language (summary, what to fix first, quick wins, risks) and answers questions about it — free built-in analyser by default |
| `generate_test_cases` | Launch-day test plan as Markdown, CSV or Playwright |
| `check_lighthouse` | Lighthouse-style scores (mobile or desktop) |
| `check_seo` | SEO audit |
| `check_links` | Broken link check |
| `check_hreflang` | Hreflang validation |
| `check_security` | Website health and security headers |
| `check_cloudflare` | Cloudflare and DNS review |
| `check_cloudflare_security` | Security headers, email spoofing, subdomain takeover, exposed origins, WAF settings |
| `check_secrets` | Leaked keys on a website, in a folder or in Git history (`verify` requires `i_have_permission`) |
| `check_performance` | Core Web Vitals |
| `check_coverage` | Unused JavaScript and CSS |
| `check_mobile_ios` | iPhone/iPad Safari audit |
| `check_memory_leaks` | Memory-leak test (requires `i_have_permission`) |

Example prompts: *"Audit example.com and tell me what to fix first"*, *"Generate a launch-day test plan for example.com as CSV"*, *"Check example.com for memory leaks"*, *"Explain the report and tell me which private pages are exposed"*.

## 🧠 AI analysis

Every report can be explained in plain language: a summary, the three things to fix first, quick
wins, the main risk — and answers to follow-up questions. **The default needs nothing: no key, no
account, no internet.** The built-in analyser reads the report and writes the explanation inside
this process, so it works offline and costs nothing.

| provider | What it talks to | Cost |
|---|---|---|
| `local` (default) | the built-in analyser | free, offline |
| `ollama` | a model on your own machine (`ollama serve`) | free, offline |
| `openai` | `api.openai.com` | your account |
| `custom` | any OpenAI-compatible endpoint: LM Studio, vLLM, Groq, free OpenRouter models | depends |

```js
// sightline.config.mjs
ai: { provider: 'local' }                                 // default: free, offline
ai: { provider: 'ollama', model: 'llama3.2' }             // a model on this computer
ai: { provider: 'openai', model: 'gpt-4o-mini', apiKeyEnv: 'OPENAI_API_KEY' }
ai: { provider: 'custom', baseUrl: 'http://127.0.0.1:1234/v1', model: 'llama-3.1-8b-instruct', apiKeyEnv: 'SIGHTLINE_AI_API_KEY' }
```

The API key is read from the environment **by name** — it is never written to a config file, a
report or the browser. If a model is unreachable, has no key, or answers nothing, the built-in
analyser answers instead and says why; an audit never fails because of the AI step.

Where it shows up:

| Surface | How |
|---|---|
| Graphical app (`sightline ui`) | the **AI analysis** card in the report, with a follow-up question box |
| CLI | `--ai` (built-in), `--ai ollama`, `--ai openai`, `--ai custom --ai-base <url>` |
| MCP / agents | the `explain_report` tool, with an optional `question` |

`SIGHTLINE_AI_PROVIDER` · `SIGHTLINE_AI_MODEL` · `SIGHTLINE_AI_BASE_URL` · `SIGHTLINE_AI_KEY_ENV`
configure the same without a config file. Every option: [CONFIG.md](CONFIG.md).

## ⌨️ Command-line interface

```text
sightline <url> [options]                         quick audit (unchanged)
sightline audit [url] --config <file|preset>      audit with project rules
sightline init --preset pishkan --out <file>      write a ready-made sightline.config.mjs
sightline ui [--port <n>] [--host <addr>]         open the graphical app (English + Persian) in a browser
sightline secrets <url | folder | repository | git-url> [--fail-on-found] [--json <file>] [--verify --i-own-this]

  --config <file>      Project rules: sightline.config.mjs/.js/.cjs/.json, or a preset name (pishkan)
  --fail-on <level>    Override the config: fail (default) | warn | never
  --modules <list>     seo,rules,hreflang,links,website,cloudflare,security,secrets  (default: all)
  --pages <n>          Pages to crawl for site-wide SEO checks (default 15)
  --links <n>          Maximum links to status-check (default 150)
  --json <file>        Full report as JSON
  --html <file>        Standalone HTML report (styled like the audited site)
  --markdown <file>    Markdown summary (good for a pull-request comment)
  --test-cases <file>  Test plan: .csv (Excel), .md, or .spec.ts (Playwright)
  --fail-under <n>     Exit with code 1 when the overall score is below n
  --verbose            Show passed checks and the current/why/fix detail for each finding
  --quiet              Only print the final result
  --ai [provider]      Explain the report: local (default, free, offline), ollama, openai or custom
  --model <name>       Model for --ai (default: the provider's own)
  --ai-base <url>      Base URL for --ai custom

sightline unused [folder]   Code that is written but never used (TypeScript, JavaScript, Rust, Java, CSS).
                            Writes sightline-unused.log. Guide: docs/unused-code/README.md
```

**Exit codes with a config:** `0` all rules pass · `1` a rule failed (`failOn: "fail"`) or a warning
appeared (`failOn: "warn"`) · `2` invalid config or the site is unreachable. See
[CONFIG.md](CONFIG.md) for every option.

**GitHub Actions example**

```yaml
- uses: actions/checkout@v4
  with: { repository: Zubair-hussain/Sightline, path: sightline }
- run: cd sightline && npm ci && npm run build
  env: { ELECTRON_SKIP_BINARY_DOWNLOAD: '1' }
- run: node sightline/out/cli/sightline.js https://your-site.com --fail-under 80 --html report.html
```

## 🧭 Use in Pishkan

This fork ships a **Pishkan preset** and a one-command setup, so the audit runs inside the Pishkan
monorepo (`apps/web` Vite + React, `apps/api` Express SSR) and enforces the project's own SEO rules:

- public routes (`/`, `/services`, `/services/:slug`, `/blog`, `/blog/:slug`, `/assistant`, `/download`, `/login`, `/register`, `/legal`) must stay **indexable** and be in `sitemap.xml`;
- private routes (`/admin/*`, `/staff/*`, `/app/*`, `/login-admin`, `/panel`, `/invite/*`, `/reset-password`, `/verify-email`) must be **noindex**, disallowed in `robots.txt` and **absent from `sitemap.xml`**;
- **`/login` and `/register` must never be disallowed** — a `Disallow: /login` line fails the audit;
- each page must carry the JSON-LD it needs (`Organization`/`WebSite`/`WebPage` on `/`, `CollectionPage` on `/services`, `Service` + `BreadcrumbList` on `/services/:slug`, `BlogPosting` + `BreadcrumbList` on `/blog/:slug`, `SoftwareApplication` + `FAQPage` + `BreadcrumbList` + `WebPage` on `/download`), with the required fields present.

### 1. Install (one command)

```bash
# from the fork (recommended for Pishkan)
npm install -D @pishkan/seo-guard@git+https://github.com/<YOUR_ORG>/<YOUR_SIGHTLINE_FORK>.git

# or straight from Git under the original name
npm install -D git+https://github.com/<YOUR_ORG>/<YOUR_SIGHTLINE_FORK>.git
```

Installing from Git runs the package's `prepare` script, which builds `out/` (so the `sightline`
binary in `node_modules/.bin` works immediately) and ships `presets/`. Electron is an **optional**
dependency here: it is a ~200 MB download that a project installing this package for SEO checks
does not need, so the install builds only the engine, CLI and MCP server. All you need is Node 20+
and the three build dependencies (`typescript`, `@types/node`, `cheerio`), which `npm` installs for you.

### 2. Write the config (one command)

```bash
npx sightline init --preset pishkan --out ./sightline.config.mjs
```

Set `baseUrl` in the generated file (`http://localhost:3000` for local, your staging URL for CI).

### 3. Add the scripts to Pishkan's `package.json`

```json
{
  "scripts": {
    "seo:check": "sightline audit --config ./sightline.config.mjs",
    "seo:report": "sightline audit --config ./sightline.config.mjs --html ./seo-report/index.html --json ./seo-report/report.json --markdown ./seo-report/report.md",
    "seo:web": "npm --prefix ./node_modules/@pishkan/seo-guard run web:install && npm --prefix ./node_modules/@pishkan/seo-guard run web",
    "seo:init": "sightline init --preset pishkan --out ./sightline.config.mjs"
  }
}
```

```bash
# apps/api and apps/web must be running
pnpm --filter api dev        # or npm run dev in apps/api
npm run seo:check            # terminal report; exit 1 on any rule failure
npm run seo:report           # standalone HTML + JSON + Markdown in ./seo-report/
npm run seo:web              # the graphical web app on :3000 (audits through the HTTP API)
```

> `seo:web` runs the Next.js web UI (the first run installs `web/`'s own dependencies; it listens on
> the port Next.js picks and audits through the HTTP API). For a quick, dependency-free view open the
> `seo-report/index.html` file written by `seo:report` — it is standalone (no server, no assets),
> includes the "Project rules" section with a pass/fail verdict and a per-page problem table.

### 4. Keep it passing in CI

```yaml
# .github/workflows/seo.yml in the Pishkan repo
name: SEO rules
on: [pull_request]
jobs:
  rules:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run build --workspace=apps/api
      - run: node apps/api/dist/index.js &
      - run: npx wait-on http://localhost:3000/robots.txt
      - run: npx sightline audit --config ./sightline.config.mjs --html ./seo-report/index.html
      - uses: actions/upload-artifact@v4
        if: always()
        with: { name: seo-report, path: seo-report/ }
```

`failOn` controls the gate: `fail` (default) blocks on any rule failure, `warn` also blocks on
warnings, `never` only saves the report.

### What the report tells you

| Where | What |
|---|---|
| Terminal | the `Project rules` section first (failures and warnings with *current*, *why*, *fix*), then each audit module, then the overall score |
| `seo-report/index.html` | a "Project rules" page with the verdict, the config that was used and a table of pages with their failure/warning counts; every issue row shows **Current**, **Why it matters** and **How to fix** |
| `seo-report/report.json` | `report.configCheck` = `{ ok, fails, warns, failOn }` plus `report.categories.rules.checks` for machine use |
| `seo-report/report.md` | a PR-comment-ready summary |

Adjusting the rules needs no code: everything the preset enforces lives in `sightline.config.mjs`.
See [CONFIG.md](CONFIG.md).

## 🌐 Web version and HTTP API

The website is a **Next.js (App Router)** app in `web/`. The landing page is pre-rendered to static HTML with full SEO metadata, Open Graph cards and `SoftwareApplication` + `FAQPage` structured data. The API routes call the shared audit engine directly, and `/app` serves the same UI as the desktop app, wired to the API through a web bridge.

```bash
npm run web          # dev server on http://localhost:3000
npm run web:build    # production build
```

| Route | Purpose |
|---|---|
| `GET /` | Landing page with OS-aware download buttons |
| `GET /app` | The Sightline UI in the browser |
| `GET /robots.txt` · `/sitemap.xml` · `/llms.txt` | Search-engine and AI-assistant discovery |
| `POST /api/audit` | `{ "url": "...", "modules": [...] }` → NDJSON stream of `progress` events, then `report` |
| `POST /api/report-html` | `{ report, theme, target }` → standalone HTML report |
| `POST /api/testcases` | `{ report, cases, format }` → CSV, Markdown or Playwright file |
| `GET /api/config` | Version and installer availability |
| `GET /download/:platform` | `windows`, `mac`, `linux`, `linux-deb`, `linux-rpm` |
| `GET /healthz` | Health check |

## 🔒 Security and privacy model

| Risk | Protection |
|---|---|
| **SSRF** (public server fetching internal addresses) | Every request and redirect hop resolves DNS and rejects loopback, private, link-local, CGNAT, cloud-metadata and reserved ranges, internal hostnames and unusual ports |
| **Audited content injecting code** | The UI renders site text as text nodes only; reports escape all values; PDF rendering runs with JavaScript disabled |
| **Browser tests touching accounts** | In-memory session per test, no cookies, permissions denied, downloads and pop-ups blocked |
| **Abuse of the public server** | Per-IP hourly rate limit and a concurrency cap |
| **Secrets** | The Cloudflare token is stored encrypted with the OS keychain (`safeStorage`) and never written in plain text |
| **Clickjacking and sniffing** | The website sends `X-Frame-Options: DENY`, HSTS, `nosniff`, a strict referrer policy and hides `X-Powered-By` |

Desktop audits run entirely on your computer. The web version fetches the audited page from the server and does not store reports — history stays in your browser. Report vulnerabilities privately via [SECURITY.md](SECURITY.md).

## 🚢 Deployment

**Desktop installers** — push a tag like `v1.0.0`. The **Build & release installers** workflow builds Windows, macOS and Linux installers and publishes them to a GitHub Release.

**Website / web app**

| Option | How |
|---|---|
| **Cloudflare frontend + custom router** (recommended) | Cloudflare serves the frontend and routes API requests to identical Vercel, Render and Netlify replicas. Includes shared audit limits, capacity limits, streaming and health probes. Follow the [deployment guide](deploy/README.md). |
| Vercel alone | Import the repo, set **Root Directory** to `web`, keep "Include files outside the root directory" on, and set `NEXT_PUBLIC_SITE_URL`. Audits run as Node.js functions (60 s declared duration) |
| Docker | `docker run -p 8080:8080 ghcr.io/zubair-hussain/sightline:latest` (Next.js standalone image built by the **Website Docker image** workflow) |
| Render API replica | `render.yaml` enables API-only mode and `/healthz`; enter the shared origin secret. Free services can still sleep or exhaust their monthly allowance. |
| Netlify API replica | `netlify.toml` deploys the same Next.js API from `web`; configure the shared origin secret. |
| Any VPS / Fly.io / Railway | Use the `Dockerfile`, expose port 8080, set `SIGHTLINE_TRUST_PROXY=1` behind a proxy |

> The custom router uses a Durable Object for shared rate limits and capacity tracking. Origin-only deployments retain per-instance limits. Scheduled probes check readiness every five minutes; they do not guarantee Render uptime. See [deployment details and limits](deploy/README.md).

## 🧩 Configuration reference

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Public URL of the website (canonical links, sitemap, social cards) — set at build time |
| `PORT` | `3000` (Docker: `8080`) | Web server port |
| `SIGHTLINE_RELEASES_URL` | this repo's latest release | Where download buttons point |
| `SIGHTLINE_RATE_PER_HOUR` | `20` | Web audits per IP per hour |
| `SIGHTLINE_MAX_CONCURRENT` | `3` | Simultaneous web audits per instance |
| `SIGHTLINE_MAX_PAGES` · `SIGHTLINE_MAX_LINKS` | `6` · `60` | Crawl and link-check limits on the website |
| `SIGHTLINE_TRUST_PROXY` | auto on Vercel | Use `X-Forwarded-For` for client IPs behind a proxy |
| `SIGHTLINE_API_ONLY` | `0` | Set `1` on API replicas to reject frontend routes and require the router secret |
| `SIGHTLINE_ORIGIN_SECRET` | unset | Secret shared by all API replicas and the router's `ORIGIN_SECRET`; never expose in client code |
| `CLOUDFLARE_API_TOKEN` | — | CLI/MCP: read-only token for zone-settings review |
| `SIGHTLINE_AI_PROVIDER` · `SIGHTLINE_AI_MODEL` · `SIGHTLINE_AI_BASE_URL` · `SIGHTLINE_AI_KEY_ENV` | `local` | AI analysis provider (see [AI analysis](#-ai-analysis)); the key itself is never stored |

Desktop settings (language, appearance, report style, crawl and link limits, Lighthouse device, iPhone/iPad, memory steps, allowed sites, Cloudflare token) are in the app's **Settings**.

### Project config file

`sightline.config.mjs` (or `.js` / `.cjs` / `.json`) is the CLI/web equivalent of a settings file, for
rules rather than preferences: `baseUrl`, `crawl` limits, `modules`, per-page `indexable` /
`requiredSchemaTypes` / `titleMustContain`, `sitemap.mustInclude` / `mustNotInclude` and dynamic-route
discovery, `robots.mustIncludeDisallow` / `mustNotIncludeDisallow`, `failOn`, `output` and the optional `ai` analysis provider.
Every field is documented in **[CONFIG.md](CONFIG.md)**.

```bash
npx sightline init --preset pishkan --out ./sightline.config.mjs   # write it
npx sightline audit --config ./sightline.config.mjs               # enforce it
```

## 📁 Project structure

```text
src/
  engine/            Audit engine shared by every front end
    index.ts         Orchestrator: modules, timeouts, overall score, brand, test plan
    seo.ts site.ts   SEO audit, robots.txt, sitemaps, crawler
    schema.ts        JSON-LD validation: parse errors, @graph, required fields per type
    rules.ts         Project rules enforcement (indexable/noindex, sitemap, robots, schema)
    config.ts        Config schema + validation; config-load.ts reads .mjs/.json and presets
    hreflang.ts iso.ts   Hreflang validation
    links.ts         Broken link checker
    website.ts       HTTPS, TLS, headers, page health
    cloudflare.ts    Cloudflare & DNS
    brand.ts         Brand colour, font and logo detection
    lighthouse-score.ts  Lighthouse scoring curves and Speed Index
    testcases.ts     Launch-day test plan and exports
    report-html.ts   PDF/HTML report
    public-guard.ts  SSRF protection and rate limiting for public servers
  electron/          Desktop app, sandboxed probe, browser audits
  tools/             Icon generator
  mcp/               MCP server
  cli/               Command-line interface
renderer/            UI (HTML, CSS, TypeScript)
web/                 Website, browser app and HTTP API (Next.js App Router)
  app/               Landing page, layout/metadata, robots, sitemap, API and download routes
  components/        Client components: hero form, OS-aware downloads, MCP snippet
  lib/               Page content and server helpers (guard, rate limit, limits)
  scripts/           Copies the shared UI into public/app at build time
types/               Shared types
.github/workflows/   CI, CodeQL, Docker, releases
```

## 🧰 Tech stack

TypeScript (strict) · Electron · Next.js 15 (App Router) + React 19 for the website · Chrome DevTools Protocol · Node.js · cheerio · axe-core · Model Context Protocol · Docker · GitHub Actions. The app UI itself uses no framework: it is plain TypeScript with an Apple-inspired design system, light and dark modes, and 14 languages (English, Español, Français, Deutsch, Português, Italiano, Русский, Türkçe, العربية, اردو, हिन्दी, 简体中文, 日本語, 한국어).

## ⚖️ How Sightline compares

| Need | Usual tool | Sightline |
|---|---|---|
| Lighthouse scores | Lighthouse / PageSpeed Insights | ✅ Lighthouse-style scores with the same curves and axe-core |
| Site SEO crawl | Desktop SEO crawlers | ✅ Focused crawl with duplicate and status checks |
| Hreflang return tags | Dedicated hreflang checkers | ✅ Built in |
| Memory leaks | DevTools heap snapshots by hand | ✅ Automated, with safety rules |
| Unused JS/CSS | DevTools Coverage tab | ✅ Built in, per file |
| iOS Safari issues | A real iPhone | ✅ Emulation plus iOS-specific checks (real-device check still recommended) |
| Cloudflare review | Cloudflare dashboard | ✅ External checks plus optional API review |
| Client report | Manual slides | ✅ Branded PDF with test plan |
| AI assistant integration | — | ✅ MCP server |

Sightline is not a replacement for deep enterprise crawls of very large sites or for testing on real devices; it is designed to catch launch blockers fast.

## ❓ FAQ

**Is Sightline free?** Yes — MIT-licensed, no account. The public web version has a fair-use hourly limit.

**Does the AI analysis cost money?** No — the default is a built-in analyser that runs offline with no key. Optionally point it at a free local Ollama model or your own OpenAI-compatible key ([AI analysis](#-ai-analysis)).

**Is my API key stored anywhere?** No — only the name of the environment variable is configured; the key is read at call time and never written to a file, a report or the browser.

**Do I need to code?** No. Type a website address and press Audit; every finding explains itself.

**Does it work on a MacBook?** Yes, natively on Apple Silicon and Intel with macOS 11 or later.

**Why do some audits need the desktop app?** Performance, Lighthouse-style, coverage, iPhone and memory tests must load the page in a real browser engine, which the desktop app bundles.

**Are the scores identical to Google Lighthouse?** They use Lighthouse's published scoring curves and the same accessibility engine, but it is an independent implementation, so expect close — not identical — numbers.

**Can it audit localhost, staging or pages behind a login?** Localhost and staging: yes, in the desktop app. Logged-in pages are on the [roadmap](https://github.com/Zubair-hussain/Sightline/issues/6).

**Will the memory test buy something or submit a form?** No — see [Memory-leak test and safety](#-memory-leak-test-and-safety).

## 🗺 Roadmap

- [Batch audits from a sitemap or URL list](https://github.com/Zubair-hussain/Sightline/issues/1)
- [Translated audit findings](https://github.com/Zubair-hussain/Sightline/issues/2)
- [Code-signed installers](https://github.com/Zubair-hussain/Sightline/issues/3)
- [Scheduled audits and score history](https://github.com/Zubair-hussain/Sightline/issues/4)
- [Optional Google Lighthouse engine](https://github.com/Zubair-hussain/Sightline/issues/5)
- [Audits behind a login](https://github.com/Zubair-hussain/Sightline/issues/6)

Ideas welcome in [Discussions](https://github.com/Zubair-hussain/Sightline/discussions).

## 🤝 Contributing

Contributions of all sizes are welcome — new checks, fixes, translations and docs. Start with [CONTRIBUTING.md](CONTRIBUTING.md), look for [`good first issue`](https://github.com/Zubair-hussain/Sightline/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22), and follow the [Code of Conduct](CODE_OF_CONDUCT.md).

If Sightline saved you time, **⭐ star the repository** so others can find it.

## License

[MIT](LICENSE) © Zubair Hussain.

Lighthouse is a trademark of Google LLC. Sightline is an independent project and is not affiliated with or endorsed by Google, Apple or Cloudflare.
