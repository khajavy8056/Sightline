/**
 * Re-check comparison — what changed between two audits of the same address.
 *
 * The flow this serves: an audit reports a list of findings, the owner fixes them, then presses
 * "Re-check" to run the audit again. This module pairs the checks of the two reports by
 * (category, id, target) and classifies every pair so the answer is immediate:
 *
 *   fixed    was bad, now good            → the fix worked
 *   improved was fail, now warn (or vice) → on the right track, not finished
 *   still    was bad, still bad           → the fix did not take
 *   worse    was good, now bad            → a NEW problem appeared (possibly from the fix)
 *   gone     was bad, no longer reported  → the item itself was removed (link dropped, tag gone)
 *   added    new finding that is bad      → something new to look at
 *
 * The graphical app shows the result as a "Re-check" panel on top of the new report.
 */

export interface CheckDelta {
  id: string;
  category: SL.CategoryKey;
  target?: string;
  title: string;
  before: SL.Status;
  after: SL.Status;
  detail: string;
  fix: string;
}

export interface ReportDiff {
  scoreBefore: number | null;
  scoreAfter: number | null;
  scoreDelta: number | null;
  fixed: CheckDelta[];
  improved: CheckDelta[];
  worse: CheckDelta[];
  still: CheckDelta[];
  added: CheckDelta[];
  gone: CheckDelta[];
  /** checks that were fine (pass/info) in both reports */
  unchangedGood: number;
  /** brand-new checks that are already passing */
  addedGood: number;
}

/** fail < warn < pass/info: higher is better. */
function rank(s: SL.Status): number {
  return s === 'fail' ? 0 : s === 'warn' ? 1 : 2;
}
function bad(s: SL.Status): boolean {
  return s === 'fail' || s === 'warn';
}

interface Entry {
  cat: SL.CategoryKey;
  c: SL.Check;
}

function indexReport(r: SL.Report): Map<string, Entry> {
  const out = new Map<string, Entry>();
  for (const [key, cat] of Object.entries(r.categories || {})) {
    if (!cat || !Array.isArray(cat.checks)) continue;
    for (const c of cat.checks) {
      // Project-rule checks repeat the same id per target — the target is part of the identity.
      out.set(`${key}\u0000${c.id}\u0000${c.target || ''}`, { cat: key as SL.CategoryKey, c });
    }
  }
  return out;
}

function delta(e: Entry, before: SL.Status, after: SL.Status): CheckDelta {
  return {
    id: e.c.id,
    category: e.cat,
    target: e.c.target,
    title: e.c.title,
    before,
    after,
    detail: e.c.detail,
    fix: e.c.fix || '',
  };
}

export function diffReports(before: SL.Report, after: SL.Report): ReportDiff {
  const a = indexReport(before);
  const b = indexReport(after);

  const scoreBefore = before.score ?? null;
  const scoreAfter = after.score ?? null;
  const diff: ReportDiff = {
    scoreBefore,
    scoreAfter,
    scoreDelta: scoreBefore != null && scoreAfter != null ? scoreAfter - scoreBefore : null,
    fixed: [],
    improved: [],
    worse: [],
    still: [],
    added: [],
    gone: [],
    unchangedGood: 0,
    addedGood: 0,
  };

  for (const [key, eb] of a) {
    const ea = b.get(key);
    if (!ea) {
      // The finding is not reported any more: the element it pointed at is gone.
      if (bad(eb.c.status)) diff.gone.push(delta(eb, eb.c.status, 'info'));
      continue;
    }
    const rb = eb.c.status;
    const ra = ea.c.status;
    if (bad(rb) && !bad(ra)) diff.fixed.push(delta(ea, rb, ra));
    else if (!bad(rb) && bad(ra)) diff.worse.push(delta(ea, rb, ra));
    else if (bad(rb) && bad(ra)) {
      if (rank(ra) > rank(rb)) diff.improved.push(delta(ea, rb, ra));
      else diff.still.push(delta(ea, rb, ra));
    } else diff.unchangedGood++;
  }

  for (const [key, ea] of b) {
    if (a.has(key)) continue;
    if (bad(ea.c.status)) diff.added.push(delta(ea, 'info', ea.c.status));
    else diff.addedGood++;
  }

  return diff;
}
