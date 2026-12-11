/**
 * Structured data (schema.org JSON-LD) validation.
 *
 * Older versions of Sightline only parsed the blocks and listed the @type values.
 * This module also checks that each type carries the fields Google actually needs,
 * so the report can say "Service is missing description" instead of "3 types found".
 */
import type { CheerioAPI } from 'cheerio';
import { clean } from './page';

export interface LdNode {
  type: string;
  /** The raw object, for further inspection. */
  node: Record<string, unknown>;
  /** Where in the page it came from, e.g. "JSON-LD block 2, @graph[1]". */
  where: string;
}

export interface LdParseError {
  block: number;
  message: string;
  /** A short snippet of the offending text, to make the error findable. */
  snippet: string;
}

export interface SchemaFieldProblem {
  type: string;
  where: string;
  /** Required or recommended. */
  level: 'required' | 'recommended';
  /** Field names that are missing. */
  missing: string[];
  /** Human-readable description of the rule. */
  rule: string;
}

export interface SchemaReport {
  /** Every type found on the page (deduplicated). */
  types: string[];
  /** All parsed nodes (including duplicates of the same type). */
  nodes: LdNode[];
  errors: LdParseError[];
  missing: SchemaFieldProblem[];
  /** Types present but unknown to this validator (reported as info only). */
  unsupported: string[];
  /** True when at least one block was found (even a broken one). */
  present: boolean;
}

type Rule = { fields: string[]; note: string };

/**
 * The minimum Google asks for, per type. Each entry lists the fields where at least one
 * member of the first group is required (a "one of" group is described in `note`).
 */
const REQUIRED: Record<string, Rule> = {
  Organization: { fields: ['name', 'url'], note: 'Google shows the organisation name and logo from here.' },
  Corporation: { fields: ['name', 'url'], note: 'Google shows the organisation name and logo from here.' },
  LocalBusiness: { fields: ['name', 'url'], note: 'Local businesses also need an address; name and url are the minimum.' },
  WebSite: { fields: ['name', 'url'], note: 'WebSite tells Google the site name for the sitelinks search box.' },
  WebPage: { fields: [], note: 'WebPage needs name or url (at least one).' },
  BreadcrumbList: { fields: ['itemListElement'], note: 'Breadcrumbs need itemListElement items with position, name and item.' },
  Service: { fields: ['name', 'description'], note: 'A Service needs a name and a description of what is offered.' },
  ProfessionalService: { fields: ['name', 'description'], note: 'A Service needs a name and a description of what is offered.' },
  FAQPage: { fields: ['mainEntity'], note: 'FAQPage needs mainEntity questions, each with a name and an acceptedAnswer.text.' },
  HowTo: { fields: ['name', 'step'], note: 'HowTo needs a name and at least one step.' },
  Article: { fields: [], note: 'Article needs headline, plus datePublished or dateModified.' },
  BlogPosting: { fields: [], note: 'BlogPosting needs headline, plus datePublished or dateModified.' },
  NewsArticle: { fields: [], note: 'NewsArticle needs headline, plus datePublished or dateModified.' },
  SoftwareApplication: { fields: ['name', 'operatingSystem', 'applicationCategory'], note: 'SoftwareApplication needs a name, operating system and application category.' },
  ItemList: { fields: ['itemListElement'], note: 'ItemList needs itemListElement items.' },
  CollectionPage: { fields: ['name'], note: 'CollectionPage needs a name.' },
};

/** Fields that are not blocking but that Google recommends for rich results. */
const RECOMMENDED: Record<string, string[]> = {
  Organization: ['logo'],
  WebSite: ['potentialAction'],
  WebPage: ['description'],
  Article: ['image', 'author'],
  BlogPosting: ['image', 'author'],
  NewsArticle: ['image', 'author'],
  Service: ['provider', 'areaServed'],
  FAQPage: ['name'],
  SoftwareApplication: ['offers', 'aggregateRating'],
  Product: ['offers'],
  BreadcrumbList: ['@id'],
};

/** Types this validator knows about. Everything else is reported as unrecognised (info only). */
export const KNOWN_TYPES = new Set([...Object.keys(REQUIRED), ...Object.keys(RECOMMENDED), 'Product', 'Offer', 'Person', 'ImageObject', 'SiteNavigationElement', 'Event', 'Course', 'JobPosting']);

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

/** Walk any JSON value and collect every object that carries an @type. Supports @graph and arrays. */
function walk(value: unknown, where: string, out: LdNode[]): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, `${where}[${i}]`, out));
    return;
  }
  if (!value || typeof value !== 'object') return;
  const o = value as Record<string, unknown>;
  for (const t of asArray(o['@type'])) {
    const type = text(t);
    if (type) out.push({ type, node: o, where });
  }
  if (o['@graph'] !== undefined) walk(o['@graph'], `${where} @graph`, out);
}

/** Parse every <script type="application/ld+json"> block on the page. Broken blocks are reported, not thrown. */
export function parseJsonLd($: CheerioAPI): { nodes: LdNode[]; errors: LdParseError[]; blocks: number } {
  const nodes: LdNode[] = [];
  const errors: LdParseError[] = [];
  let block = 0;
  $('script[type="application/ld+json" i]').each((_, el) => {
    block++;
    const raw = $(el).contents().text();
    if (!raw.trim()) {
      errors.push({ block, message: 'Empty JSON-LD block.', snippet: '' });
      return;
    }
    try {
      walk(JSON.parse(raw), `JSON-LD block ${block}`, nodes);
    } catch (err) {
      const e = err as Error;
      // Find the offending offset from the engine's own message when Node provides it.
      const pos = /position (\d+)/.exec(e.message)?.[1];
      const at = pos ? Number(pos) : 0;
      const snippet = raw.slice(Math.max(0, at - 40), at + 40).replace(/\s+/g, ' ');
      errors.push({ block, message: e.message, snippet });
    }
  });
  return { nodes, errors, blocks: block };
}

const nonEmpty = (v: unknown): boolean => {
  if (v === undefined || v === null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0 && v.some(nonEmpty);
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  return true;
};

const valueAt = (o: Record<string, unknown>, path: string): unknown => {
  let cur: unknown = o;
  for (const k of path.split('.')) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
};

/** Validate the inside of a BreadcrumbList / ItemList. Returns human-readable problems. */
function checkListItems(type: string, node: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const items = node['itemListElement'];
  if (!Array.isArray(items) || !items.length) return ['itemListElement is not a non-empty array'];
  items.forEach((raw, i) => {
    const item = raw as Record<string, unknown>;
    if (!item || typeof item !== 'object') {
      problems.push(`itemListElement[${i}] is not an object`);
      return;
    }
    const itemType = text(asArray(item['@type'])[0]);
    if (itemType && type === 'ItemList' && itemType !== 'ListItem') problems.push(`itemListElement[${i}] should be a ListItem (found ${itemType})`);
    if (!nonEmpty(item.position)) problems.push(`itemListElement[${i}].position is missing`);
    const hasName = nonEmpty(item.name) || nonEmpty(valueAt(item, 'item.name'));
    if (!hasName) problems.push(`itemListElement[${i}] has no name (item.name or name)`);
    if (!nonEmpty(item.item) && !nonEmpty(item.url)) problems.push(`itemListElement[${i}] has no item/url`);
  });
  return problems;
}

/** Validate FAQPage mainEntity → Question → acceptedAnswer. */
function checkFaq(node: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const questions = asArray(node['mainEntity']);
  if (!questions.length) return ['mainEntity is empty'];
  questions.forEach((raw, i) => {
    const q = raw as Record<string, unknown>;
    if (!q || typeof q !== 'object') {
      problems.push(`mainEntity[${i}] is not an object`);
      return;
    }
    const t = text(asArray(q['@type'])[0]);
    if (t !== 'Question') problems.push(`mainEntity[${i}] should be a Question (found ${t || 'no @type'})`);
    if (!nonEmpty(q.name)) problems.push(`mainEntity[${i}].name (the question) is missing`);
    const answer = q.acceptedAnswer as Record<string, unknown> | undefined;
    if (!answer || typeof answer !== 'object') problems.push(`mainEntity[${i}].acceptedAnswer is missing`);
    else if (!nonEmpty(answer.text)) problems.push(`mainEntity[${i}].acceptedAnswer.text is missing`);
  });
  return problems;
}

/** Validate HowTo steps. */
function checkHowTo(node: Record<string, unknown>): string[] {
  const steps = asArray(node.step);
  if (!steps.length) return ['step is empty'];
  return steps.some((s) => nonEmpty((s as Record<string, unknown>)?.text) || nonEmpty((s as Record<string, unknown>)?.name))
    ? []
    : ['no step has text or name'];
}

/**
 * Check one node against its type's rules. Returns a list of {level, missing, rule}.
 * Unknown types return an empty list: the validator never invents rules for types it does not know.
 */
export function validateNode(type: string, node: Record<string, unknown>, where: string): SchemaFieldProblem[] {
  const out: SchemaFieldProblem[] = [];
  const rule = REQUIRED[type];
  if (rule) {
    const missing: string[] = [];
    if (type === 'WebPage') {
      if (!nonEmpty(node.name) && !nonEmpty(node.url)) missing.push('name or url');
    } else {
      for (const f of rule.fields) if (!nonEmpty(node[f])) missing.push(f);
    }
    if (type === 'Article' || type === 'BlogPosting' || type === 'NewsArticle') {
      if (!nonEmpty(node.headline)) missing.push('headline');
      if (!nonEmpty(node.datePublished) && !nonEmpty(node.dateModified)) missing.push('datePublished or dateModified');
    }
    if (missing.length) out.push({ type, where, level: 'required', missing, rule: rule.note });
    const deep: string[] = [];
    if (type === 'BreadcrumbList' || type === 'ItemList') deep.push(...checkListItems(type, node));
    if (type === 'FAQPage') deep.push(...checkFaq(node));
    if (type === 'HowTo') deep.push(...checkHowTo(node));
    if (deep.length) out.push({ type, where, level: 'required', missing: deep, rule: rule.note });
  }
  const rec = RECOMMENDED[type];
  if (rec) {
    const missing = rec.filter((f) => !nonEmpty(node[f]));
    if (missing.length) out.push({ type, where, level: 'recommended', missing, rule: `Google suggests ${missing.join(', ')} for ${type} rich results.` });
  }
  return out;
}

/** Full schema report for a page: parse, list types, and check every node. */
export function analyseSchema($: CheerioAPI): SchemaReport {
  const { nodes, errors, blocks } = parseJsonLd($);
  const missing: SchemaFieldProblem[] = [];
  for (const n of nodes) missing.push(...validateNode(n.type, n.node, n.where));
  const types = [...new Set(nodes.map((n) => n.type))];
  return {
    types,
    nodes,
    errors,
    missing,
    unsupported: types.filter((t) => !KNOWN_TYPES.has(t)),
    present: blocks > 0,
  };
}

/**
 * schema.org subtypes. Requiring a parent type is satisfied by a child:
 * a CollectionPage *is* a WebPage, a BlogPosting *is* an Article.
 * The reverse is not true: requiring BlogPosting is not satisfied by a plain Article.
 */
const SUBTYPES: Record<string, string[]> = {
  WebPage: ['AboutPage', 'CheckoutPage', 'CollectionPage', 'ContactPage', 'FAQPage', 'ItemPage', 'MedicalWebPage', 'ProfilePage', 'QAPage', 'RealEstateListing', 'SearchResultsPage'],
  Organization: ['Corporation', 'LocalBusiness', 'OnlineBusiness', 'NGO', 'EducationalOrganization', 'GovernmentOrganization', 'SportsOrganization'],
  LocalBusiness: ['Restaurant', 'Store', 'ProfessionalService', 'MedicalBusiness', 'FinancialService'],
  Article: ['BlogPosting', 'NewsArticle', 'TechArticle', 'Report', 'ScholarlyArticle', 'SocialMediaPosting'],
  CreativeWork: ['Article', 'BlogPosting', 'NewsArticle', 'WebPage', 'SoftwareApplication', 'HowTo', 'FAQPage'],
  Service: ['ProfessionalService', 'FinancialProduct', 'DeliveryService'],
  Event: [],
};

/** Does the page contain this schema type (directly, or as a subtype of what was asked for)? */
export function hasType(types: string[], wanted: string): boolean {
  const w = wanted.toLowerCase();
  const accepted = new Set([w, ...(SUBTYPES[wanted] ?? []).map((t) => t.toLowerCase())]);
  return types.some((t) => t.toLowerCase().split('/').some((part) => accepted.has(part)));
}

/** Compact one-line description of what is wrong, for the CLI. */
export function describeProblem(p: SchemaFieldProblem): string {
  return `${p.type}: ${p.missing.join(', ')} ${p.missing.length === 1 ? 'is' : 'are'} missing (${p.where})`;
}
