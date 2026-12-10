import { shortId } from './ids';
import type { RawAuthor, RawWork, Scope } from './types';

// Helpers for finding the right person when names are common, and for
// untangling OpenAlex profiles that merge several people with the same name.

export interface ParsedQuery {
  name: string;
  /** Free-text institution hint, e.g. "manchester". */
  inst: string | null;
}

/** "Jane Doe, Manchester" / "Jane Doe at Manchester" / "Jane Doe @ MIT" -> name + institution. */
export function parseQuery(q: string): ParsedQuery {
  const t = q.trim().replace(/\s+/g, ' ');
  const parts = t.split(/\s*[,;]\s*|\s+@\s*|\s+(?:at|from)\s+/i).filter(Boolean);
  if (parts.length >= 2) return { name: parts[0], inst: parts.slice(1).join(' ') };
  return { name: t, inst: null };
}

/**
 * When "aditya kapoor manchester" finds nobody, the last words are probably an
 * institution. Returns fallbacks to try, shortest institution first.
 */
export function fallbackSplits(name: string): ParsedQuery[] {
  const words = name.split(' ').filter(Boolean);
  const out: ParsedQuery[] = [];
  for (let drop = 1; drop <= 2 && words.length - drop >= 2; drop++) {
    out.push({ name: words.slice(0, -drop).join(' '), inst: words.slice(-drop).join(' ') });
  }
  return out;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const GENERIC = new Set([
  'university', 'universite', 'universidad', 'universita', 'universitat', 'uni', 'univ',
  'of', 'the', 'and', 'de', 'du', 'di', 'for', 'college', 'institute',
]);
const ACRONYM_SKIP = new Set(['of', 'the', 'and', 'for', 'de', 'du', 'di']);

/** Does an institution name match a loose hint like "manchester", "uni of oxford" or "MIT"? */
export function institutionMatches(instName: string, hint: string): boolean {
  const name = norm(instName).split(' ').filter(Boolean);
  const words = new Set(name);
  const wanted = norm(hint)
    .split(' ')
    .filter((t) => t && !GENERIC.has(t));
  if (!wanted.length) return false;
  if (wanted.every((t) => words.has(t) || (t.length >= 4 && name.some((n) => n.startsWith(t))))) return true;
  if (wanted.length === 1 && wanted[0].length >= 2) {
    const acronym = name.filter((w) => !ACRONYM_SKIP.has(w)).map((w) => w[0]).join('');
    return acronym === wanted[0];
  }
  return false;
}

export interface AffiliationOption extends Scope {
  years: number[];
  last: number;
}

/** The author's institutions, most recent first. */
export function affiliationOptions(a: RawAuthor): AffiliationOption[] {
  const seen = new Map<string, AffiliationOption>();
  for (const aff of a.affiliations ?? []) {
    const inst = aff.institution;
    if (!inst?.id || !inst.display_name) continue;
    const years = [...(aff.years ?? [])].sort((x, y) => y - x);
    seen.set(shortId(inst.id), { id: shortId(inst.id), name: inst.display_name, years, last: years[0] ?? 0 });
  }
  for (const inst of a.last_known_institutions ?? []) {
    if (!inst?.id || !inst.display_name || seen.has(shortId(inst.id))) continue;
    seen.set(shortId(inst.id), { id: shortId(inst.id), name: inst.display_name, years: [], last: 9999 });
  }
  return [...seen.values()].sort((x, y) => y.last - x.last || x.name.localeCompare(y.name));
}

/** The most recent of the author's institutions that matches the hint. */
export function matchAffiliation(a: RawAuthor, hint: string | null): AffiliationOption | null {
  if (!hint) return null;
  return affiliationOptions(a).find((o) => institutionMatches(o.name, hint)) ?? null;
}

/** Put authors linked to the hinted institution first (stable otherwise). */
export function rankByHint(authors: RawAuthor[], hint: string | null): RawAuthor[] {
  if (!hint) return authors;
  return authors
    .map((a, i) => ({ a, i, hit: matchAffiliation(a, hint) ? 0 : 1 }))
    .sort((x, y) => x.hit - y.hit || x.i - y.i)
    .map((x) => x.a);
}

/** True if this author's own authorship on the work lists the institution (or a child of it). */
export function authoredAt(w: RawWork, authorId: string, instId: string): boolean {
  const me = shortId(authorId);
  const inst = shortId(instId);
  const mine = w.authorships?.find((a) => a.author.id && shortId(a.author.id) === me);
  return !!mine?.institutions?.some(
    (i) => (i.id && shortId(i.id) === inst) || i.lineage?.some((l) => shortId(l) === inst),
  );
}

export function hIndex(citations: number[]): number {
  const s = [...citations].sort((a, b) => b - a);
  let h = 0;
  while (h < s.length && s[h] >= h + 1) h++;
  return h;
}

/**
 * Rebuild the author's career numbers from only the given works, so a scoped
 * wrap doesn't show totals belonging to other people merged into the profile.
 */
export function scopeAuthor(author: RawAuthor, works: RawWork[], scope: Scope): RawAuthor {
  const cites = works.map((w) => w.cited_by_count);
  const byYear = new Map<number, { works_count: number; cited_by_count: number }>();
  const slot = (y: number) => {
    let v = byYear.get(y);
    if (!v) byYear.set(y, (v = { works_count: 0, cited_by_count: 0 }));
    return v;
  };
  for (const w of works) {
    slot(w.publication_year).works_count++;
    for (const c of w.counts_by_year ?? []) slot(c.year).cited_by_count += c.cited_by_count;
  }
  const inst = author.affiliations?.find((a) => a.institution.id && shortId(a.institution.id) === shortId(scope.id))?.institution;
  return {
    ...author,
    works_count: works.length,
    cited_by_count: cites.reduce((a, b) => a + b, 0),
    summary_stats: { h_index: hIndex(cites), i10_index: cites.filter((c) => c >= 10).length, '2yr_mean_citedness': 0 },
    last_known_institutions: [inst ?? { id: scope.id, display_name: scope.name }],
    counts_by_year: [...byYear.entries()].sort((a, b) => b[0] - a[0]).map(([year, v]) => ({ year, ...v })),
  };
}
