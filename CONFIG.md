# Project config — `sightline.config.mjs`

Sightline's generic SEO audit asks "is this good SEO?".
A **project config** adds a second question: **"does *this* site obey *our* rules?"** — is `/login`
still indexable, is `/admin` kept out of the sitemap, does `/download` still carry its JSON-LD?

Everything in the config is optional. With no config, Sightline behaves exactly as before.

```bash
# write a ready-made config (Pishkan preset)
npx sightline init --preset pishkan --out ./sightline.config.mjs

# audit with it
npx sightline audit --config ./sightline.config.mjs

# or use the preset without writing a file
npx sightline audit --config pishkan
```

If `./sightline.config.mjs` exists in the folder you run from, it is picked up automatically.

## Exit codes

| Situation | Exit |
|---|---|
| Every rule passes | `0` |
| A rule fails while `failOn: "fail"` (default) | `1` |
| Any warning while `failOn: "warn"` | `1` |
| `failOn: "never"` | `0` (report only) |
| Invalid config, or the site cannot be reached at all | `2` |

Only the `rules` category decides the exit code. The general SEO score stays advisory so a project
is not blocked by an unrelated warning in another module.

## Reference

```js
// sightline.config.mjs
export default {
  project: { name: 'Pishkan', description: 'Public site rules' },   // shown at the top of the report
  baseUrl: 'http://localhost:3000',   // required; page URLs may be relative to this

  crawl: {
    maxPages: 25,        // pages to crawl for site-wide SEO checks (default 15)
    maxLinks: 150,       // links to status-check (default 150)
    concurrency: 6,      // parallel requests for rule checks (default 6)
    timeoutMs: 15000,    // per-request timeout (default 15000)
  },

  modules: ['seo', 'rules', 'links', 'website', 'security'],  // can be a comma list too: 'seo,rules'

  // "schema" applies to every indexable page that has a page rule.
  schema: {
    requiredTypes: [],            // e.g. ['WebPage'] — missing → fail
    recommendedTypes: ['BreadcrumbList'], // missing → warn
  },

  pages: [
    {
      url: '/download',              // absolute, relative, or a pattern such as '/services/*'
      indexable: true,               // must not send noindex and must not be blocked by robots.txt
      requiredSchemaTypes: ['SoftwareApplication', 'FAQPage', 'BreadcrumbList', 'WebPage'],
      forbiddenSchemaTypes: [],      // present → fail
      recommendedSchemaTypes: [],    // missing → warn
      titleMustContain: ['Pishkan'],       // case-insensitive; missing → fail
      descriptionMustContain: [],          // case-insensitive; missing → fail
      missingSchemaSeverity: 'fail',       // 'warn' downgrades a missing required type for this page
      skip: false,                          // park a page while it is being fixed
    },
    { url: '/login', indexable: true, requiredSchemaTypes: ['WebPage'] },
    { url: '/panel', indexable: false },   // must be noindex (and kept out of the sitemap)
  ],

  sitemap: {
    url: '/sitemap.xml',
    required: true,                  // the sitemap must be served and be valid XML
    mustInclude: ['/', '/services', '/blog', '/login', '/register'],
    mustNotInclude: ['/admin', '/staff', '/app', '/panel', '/verify-email'],
    mustIncludeSeverity: 'fail',     // 'warn' to report without failing CI
    mustNotIncludeSeverity: 'fail',
    requireAbsoluteUrls: true,       // every <loc> must be an absolute URL

    // Dynamic routes (service/blog slugs) discovered from the sitemap.
    discover: {
      excludePatterns: ['/blog/tag/*'],
      groups: [
        { includePatterns: ['/services/*'], maxUrls: 200, rule: { indexable: true, requiredSchemaTypes: ['Service', 'WebPage', 'BreadcrumbList'], recommendedSchemaTypes: ['FAQPage', 'HowTo'] } },
        { includePatterns: ['/blog/*'],     maxUrls: 200, rule: { indexable: true, requiredSchemaTypes: ['BlogPosting', 'WebPage', 'BreadcrumbList'] } },
      ],
      // A single rule for everything can be written instead of groups:
      // includePatterns: ['/services/*'], rule: { requiredSchemaTypes: ['Service'] }
    },
  },

  robots: {
    url: '/robots.txt',
    required: true,
    mustIncludeDisallow: ['/api/', '/admin/', '/staff/', '/panel'],  // protected areas must be disallowed
    mustNotIncludeDisallow: ['/login', '/register'],                  // public pages must stay crawlable
    mustIncludeSitemap: true,                                        // a Sitemap: line must exist
    mustIncludeDisallowSeverity: 'fail',
    mustNotIncludeDisallowSeverity: 'fail',
  },

  failOn: 'fail',           // 'fail' | 'warn' | 'never'
  output: {                 // used by the CLI when no --json/--html/--markdown flag is given
    html: './seo-report/index.html',
    json: './seo-report/report.json',
    markdown: './seo-report/report.md',
  },
};
```

### Patterns

`*` matches one path segment or more. `/services/*` matches `/services/audit` but not `/services`.
A path without a wildcard matches exactly (trailing slash ignored), so `/admin` does not match
`/administrator`.

### What each rule checks

| Rule | Fails when |
|---|---|
| `indexable: true` | the page sends `noindex` (meta or `X-Robots-Tag`), or robots.txt blocks its path, or it does not load |
| `indexable: false` | the page sends no `noindex` (a robots.txt Disallow alone only warns) |
| `requiredSchemaTypes` | a type is absent from the page's JSON-LD (subtypes count: `CollectionPage` satisfies `WebPage`) |
| `forbiddenSchemaTypes` | the type is present |
| `titleMustContain` / `descriptionMustContain` | a string is missing from the title / meta description |
| `sitemap.mustInclude` | a listed path is not in the sitemap |
| `sitemap.mustNotInclude` | a sitemap URL matches a private path (built-in hints also catch `/admin`, `/panel`, token URLs) |
| `robots.mustIncludeDisallow` | no Disallow line covers the path |
| `robots.mustNotIncludeDisallow` | a Disallow line blocks a public page (e.g. `/login`) |
| `robots.mustIncludeSitemap` | robots.txt has no `Sitemap:` line |

### JSON-LD validation

Every rule check re-uses the schema validator:

- a block that does not parse → **fail**, with the block number and a snippet of the bad text;
- all blocks are walked, including arrays and `@graph`;
- required fields per type: `Organization` (name, url), `WebSite` (name, url), `WebPage` (name or url),
  `BreadcrumbList` / `ItemList` (non-empty `itemListElement`, each with `position`, `name`, `item`),
  `Service` (name, description), `FAQPage` (`mainEntity`, each `Question` with `name` and
  `acceptedAnswer.text`), `HowTo` (name, step), `Article` / `BlogPosting` (`headline` plus
  `datePublished` or `dateModified`), `SoftwareApplication` (name, operatingSystem,
  applicationCategory), `CollectionPage` (name);
- recommended fields (`logo`, `image`, `author`, `offers`, `provider`, …) → **warn**.


## AI analysis (optional plugin)

The report can be explained in plain language. **The default needs nothing: no key, no
account, no internet.** The built-in analyser reads the report and writes a summary, the
three things to fix first, quick wins and the main risk.

```js
export default {
  // …
  ai: {
    provider: 'local',   // 'local' (default) | 'ollama' | 'openai' | 'custom'
    model: 'built-in',
  },
};
```

| provider | What it talks to | Cost |
|---|---|---|
| `local` | the built-in analyser, in this process | free, offline |
| `ollama` | a model on your own machine (`ollama serve`) | free, offline |
| `openai` | `api.openai.com` | your account |
| `custom` | any OpenAI-compatible endpoint: LM Studio, vLLM, Groq, OpenRouter free models, your gateway | depends |

```js
// A model on this computer
ai: { provider: 'ollama', model: 'llama3.2' }

// A key from the environment — the key itself is never written to a file or a report
ai: { provider: 'openai', model: 'gpt-4o-mini', apiKeyEnv: 'OPENAI_API_KEY' }

// LM Studio, Groq, OpenRouter, a private gateway
ai: { provider: 'custom', baseUrl: 'http://127.0.0.1:1234/v1', model: 'llama-3.1-8b-instruct', apiKeyEnv: 'SIGHTLINE_AI_API_KEY' }
```

The same settings can come from the environment, which is how the graphical app reads them:

```bash
SIGHTLINE_AI_PROVIDER=ollama SIGHTLINE_AI_MODEL=llama3.2 npx sightline ui
```

If a remote provider is unreachable, has no key, or returns nothing, the built-in analyser
answers instead and the result says why. An audit never fails because of the AI step.

### Where it shows up

| Surface | How |
|---|---|
| Graphical app | the **AI analysis** card in the report, with a follow-up question box |
| CLI | `--ai` (built-in), `--ai ollama`, `--ai openai`, `--ai custom --ai-base <url>` |
| MCP / agents | the `explain_report` tool, with an optional `question` |

### Programmatic use

```js
import { runAudit } from '@pishkan/seo-guard';

const report = await runAudit({ url: 'http://localhost:3000', config: './sightline.config.mjs' }, null);
console.log(report.configCheck);   // { ok, fails, warns, failOn, categories }
console.log(report.categories.rules.checks.filter((c) => c.status === 'fail'));
```
