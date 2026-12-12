/**
 * Pishkan preset for Sightline.
 *
 * Pishkan is a Node monorepo (apps/web Vite+React SPA, apps/api Express SSR of meta/canonical/OG/
 * robots/JSON-LD, dynamic /sitemap.xml and /robots.txt). This preset encodes the project rules:
 *
 *   - Public pages must be indexable: /, /services, /services/:slug, /blog, /blog/:slug,
 *     /assistant, /download, /login, /register, /legal
 *   - Private areas must be noindex AND disallowed in robots.txt: /admin/*, /staff/*, /app/*,
 *     /login-admin, /panel, /invite/*, /reset-password, /verify-email
 *   - /login and /register must NEVER be disallowed (they are sign-in entry points).
 *
 * Use it directly:
 *   npx sightline audit --config pishkan
 * or write it to the Pishkan repo and edit it:
 *   npx sightline init --preset pishkan --out ./sightline.config.mjs
 */
export default {
  project: {
    name: 'Pishkan',
    description: 'Pishkan public site: services, blog, assistant, download and legal pages must be indexable; admin, panel and token pages must not be.',
  },
  baseUrl: 'http://localhost:3000',
  crawl: { maxPages: 25, maxLinks: 150, concurrency: 6, timeoutMs: 15000 },
  modules: ['seo', 'rules', 'links', 'website', 'security'],
  failOn: 'fail',
  output: { html: './seo-report/index.html', json: './seo-report/report.json' },

  // schema.requiredTypes would apply to every page; Pishkan instead names the types per page below,
  // because a service page needs Service and a post needs BlogPosting.
  schema: { recommendedTypes: ['BreadcrumbList'] },

  pages: [
    { url: '/', indexable: true, requiredSchemaTypes: ['Organization', 'WebSite', 'WebPage'], recommendedSchemaTypes: ['BreadcrumbList'] },
    { url: '/services', indexable: true, requiredSchemaTypes: ['CollectionPage'], recommendedSchemaTypes: ['ItemList', 'BreadcrumbList'] },
    { url: '/blog', indexable: true, requiredSchemaTypes: ['CollectionPage'], recommendedSchemaTypes: ['ItemList', 'BreadcrumbList'] },
    { url: '/assistant', indexable: true, requiredSchemaTypes: ['WebPage'], recommendedSchemaTypes: ['SoftwareApplication'] },
    { url: '/download', indexable: true, requiredSchemaTypes: ['SoftwareApplication', 'FAQPage', 'BreadcrumbList', 'WebPage'] },
    { url: '/login', indexable: true, requiredSchemaTypes: ['WebPage'] },
    { url: '/register', indexable: true, requiredSchemaTypes: ['WebPage'] },
    { url: '/legal', indexable: true, requiredSchemaTypes: ['WebPage'] },

    // Private areas: must be noindex and kept out of the sitemap.
    { url: '/login-admin', indexable: false },
    { url: '/panel', indexable: false },
    { url: '/reset-password', indexable: false },
    { url: '/verify-email', indexable: false },
  ],

  sitemap: {
    url: '/sitemap.xml',
    mustInclude: ['/', '/services', '/blog', '/assistant', '/download', '/login', '/register', '/legal'],
    mustNotInclude: ['/admin', '/staff', '/app', '/login-admin', '/panel', '/invite', '/reset-password', '/verify-email'],
    mustNotIncludeSeverity: 'fail',
    mustIncludeSeverity: 'fail',
    required: true,
    requireAbsoluteUrls: true,
    // Service and blog slugs are dynamic: discover them from the sitemap and apply one rule per group.
    discover: {
      excludePatterns: ['/blog/tag/*', '/blog/category/*', '/blog/page/*'],
      groups: [
        {
          // Every /services/:slug page
          includePatterns: ['/services/*'],
          maxUrls: 200,
          rule: {
            indexable: true,
            requiredSchemaTypes: ['Service', 'WebPage', 'BreadcrumbList'],
            // FAQ and HowTo blocks are a strong win on service pages but not every service has them: warn.
            recommendedSchemaTypes: ['FAQPage', 'HowTo'],
          },
        },
        {
          // Every /blog/:slug post
          includePatterns: ['/blog/*'],
          maxUrls: 200,
          rule: {
            indexable: true,
            requiredSchemaTypes: ['BlogPosting', 'WebPage', 'BreadcrumbList'],
            recommendedSchemaTypes: ['FAQPage'],
          },
        },
      ],
    },
  },

  robots: {
    url: '/robots.txt',
    mustIncludeDisallow: ['/api/', '/app/', '/admin/', '/staff/', '/login-admin', '/reset-password', '/verify-email', '/invite/', '/panel'],
    // Never block the public sign-in pages.
    mustNotIncludeDisallow: ['/login', '/register'],
    mustIncludeDisallowSeverity: 'fail',
    mustNotIncludeDisallowSeverity: 'fail',
    mustIncludeSitemap: true,
    required: true,
  },

  // AI analysis of the report. 'local' is the built-in analyser: free, offline, no key.
  // Switch to 'ollama' for a model on this machine, or 'openai'/'custom' with a key
  // named in apiKeyEnv (the key itself is never written here).
  ai: {
    provider: 'local',
    model: 'built-in',
  },
};
