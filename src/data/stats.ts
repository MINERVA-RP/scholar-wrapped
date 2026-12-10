import { shortId } from './ids';
import { pickArchetype } from './archetype';
import type { Named, PaperSummary, RawBundle, RawWork, WrappedStats } from './types';

/** Count occurrences and return them sorted by count desc, then name asc. */
export function tally(values: Iterable<string | null | undefined>): Named[] {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function normTitle(t: string | null | undefined): string {
  return (t ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/<[^>]+>/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Strip the light HTML (e.g. <i>, <sub>) OpenAlex sometimes keeps in titles. */
export function cleanTitle(t: string | null | undefined): string {
  return (t ?? 'Untitled')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * OpenAlex often lists a preprint and its published version as separate works.
 * Merge works with the same (reasonably long) title, keeping the published one,
 * or failing that the most cited.
 */
export function dedupeWorks(works: RawWork[]): { works: RawWork[]; merged: number } {
  const byKey = new Map<string, RawWork>();
  const better = (a: RawWork, b: RawWork) => {
    const aPre = a.type === 'preprint';
    const bPre = b.type === 'preprint';
    if (aPre !== bPre) return aPre ? b : a;
    return b.cited_by_count > a.cited_by_count ? b : a;
  };
  for (const w of works) {
    const t = normTitle(w.title);
    const key = t.length >= 25 ? `t:${t}` : `id:${w.id}`;
    const existing = byKey.get(key);
    byKey.set(key, existing ? better(existing, w) : w);
  }
  const out = [...byKey.values()];
  return { works: out, merged: works.length - out.length };
}

function citesIn(w: RawWork, year: number): number {
  return w.counts_by_year?.find((c) => c.year === year)?.cited_by_count ?? 0;
}

function summarise(w: RawWork, year: number): PaperSummary {
  const pct = w.citation_normalized_percentile;
  return {
    id: w.id,
    title: cleanTitle(w.title),
    year: w.publication_year,
    venue: w.primary_location?.source?.display_name ?? null,
    doi: w.doi ?? null,
    citations: w.cited_by_count,
    citationsThisYear: citesIn(w, year),
    topPercent: pct?.is_in_top_1_percent ? 1 : pct?.is_in_top_10_percent ? 10 : null,
  };
}

/** The month (0-11) a work came out, or null if OpenAlex only knows the year. */
function monthOf(w: RawWork): number | null {
  if (!w.publication_date || w.publication_date_precision === 'year') return null;
  const m = Number(w.publication_date.slice(5, 7));
  return m >= 1 && m <= 12 ? m - 1 : null;
}

function coauthorKey(a: { id: string | null; display_name: string }): string {
  return a.id ? shortId(a.id) : `name:${a.display_name.toLowerCase()}`;
}

/** A toy arcade score. Not a metric. Do not put it in a grant application. */
export function arcadeScore(s: Omit<WrappedStats, 'score' | 'archetype'>): number {
  const raw =
    s.papers.count * 1000 +
    s.citations.thisYear * 10 +
    s.coop.uniqueCoauthors * 100 +
    s.coop.countries.length * 500 +
    s.papers.topPercentHits * 2000 +
    s.topics.distinctTopics * 250 +
    s.openAccess.count * 300;
  return Math.round(raw / 10) * 10;
}

export function computeStats(bundle: RawBundle): WrappedStats {
  const { author, year } = bundle;
  const me = shortId(author.id);

  const { works, merged } = dedupeWorks(bundle.yearWorks);
  const prev = dedupeWorks(bundle.prevYearWorks).works;
  const n = works.length;

  // ---- Player card --------------------------------------------------------
  const cby = author.counts_by_year ?? [];
  const yearsWithWorks = [
    ...cby.filter((c) => c.works_count > 0).map((c) => c.year),
    ...bundle.topWorks.map((w) => w.publication_year),
  ].filter((y) => y > 1900);
  const firstYear = yearsWithWorks.length ? Math.min(...yearsWithWorks) : null;
  const inst = author.last_known_institutions?.[0];

  // ---- Papers ---------------------------------------------------------------
  const byMonth = new Array<number>(12).fill(0);
  let firstDate: string | null = null;
  let firstAuthor = 0;
  let lastAuthor = 0;
  let corresponding = 0;
  let solo = 0;
  for (const w of works) {
    const m = monthOf(w);
    if (m !== null) {
      byMonth[m]++;
      if (!firstDate || w.publication_date! < firstDate) firstDate = w.publication_date!;
    }
    const auths = w.authorships ?? [];
    const mine = auths.find((a) => a.author.id && shortId(a.author.id) === me);
    if (auths.length === 1 && mine) solo++;
    else if (mine?.author_position === 'first') firstAuthor++;
    else if (mine?.author_position === 'last') lastAuthor++;
    if (mine?.is_corresponding) corresponding++;
  }
  const maxMonth = Math.max(...byMonth);
  const busiestMonth = maxMonth > 0 ? byMonth.indexOf(maxMonth) : null;
  const topPercentHits = works.filter((w) => w.citation_normalized_percentile?.is_in_top_10_percent).length;

  // ---- Citations ------------------------------------------------------------
  const citeYear = (y: number) => cby.find((c) => c.year === y)?.cited_by_count ?? 0;
  const thisYear = citeYear(year);
  const history = Array.from({ length: 8 }, (_, i) => year - 7 + i).map((y) => ({ year: y, count: citeYear(y) }));
  const bestBefore = Math.max(0, ...cby.filter((c) => c.year < year).map((c) => c.cited_by_count));
  const isPersonalBest = thisYear > 0 && thisYear > bestBefore;

  // ---- Top track: the paper (from any year) that got cited most this year ----
  const pool = new Map<string, RawWork>();
  for (const w of [...bundle.topWorks, ...works]) if (!w.is_retracted) pool.set(w.id, w);
  let topTrack: PaperSummary | null = null;
  for (const w of pool.values()) {
    const c = citesIn(w, year);
    if (c <= 0) continue;
    if (!topTrack || c > topTrack.citationsThisYear || (c === topTrack.citationsThisYear && w.cited_by_count > topTrack.citations)) {
      topTrack = summarise(w, year);
    }
  }

  // ---- High scores: this year's papers ranked by citations ------------------
  const highScores = works
    .filter((w) => !w.is_retracted)
    .sort((a, b) => b.cited_by_count - a.cited_by_count || cleanTitle(a.title).localeCompare(cleanTitle(b.title)))
    .slice(0, 5)
    .map((w) => summarise(w, year));

  // ---- Co-op ----------------------------------------------------------------
  const partners = new Map<string, { name: string; count: number }>();
  const countries = new Set<string>();
  const institutions = new Set<string>();
  let teamTotal = 0;
  let biggestTeam = 0;
  for (const w of works) {
    const auths = w.authorships ?? [];
    teamTotal += auths.length;
    biggestTeam = Math.max(biggestTeam, auths.length);
    const seenHere = new Set<string>();
    for (const a of auths) {
      for (const c of a.countries ?? []) countries.add(c);
      for (const i of a.institutions ?? []) if (i.id) institutions.add(i.id);
      const key = coauthorKey(a.author);
      if (key === me || seenHere.has(key)) continue;
      seenHere.add(key);
      const p = partners.get(key);
      if (p) p.count++;
      else partners.set(key, { name: a.author.display_name, count: 1 });
    }
  }
  const prevPartners = new Set<string>();
  for (const w of prev) for (const a of w.authorships ?? []) prevPartners.add(coauthorKey(a.author));
  const newCoauthors = [...partners.keys()].filter((k) => !prevPartners.has(k)).length;
  const topPartners = [...partners.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5);

  // ---- Topics, venues, open access ------------------------------------------
  const fields = tally(works.map((w) => w.primary_topic?.field?.display_name));
  const topics = tally(works.map((w) => w.primary_topic?.display_name));
  const venues = tally(works.map((w) => w.primary_location?.source?.display_name));
  const oaWorks = works.filter((w) => w.open_access?.is_oa);

  const base: Omit<WrappedStats, 'score' | 'archetype'> = {
    year,
    player: {
      id: me,
      name: author.display_name,
      orcid: author.orcid ? author.orcid.replace(/^https?:\/\/orcid\.org\//, '') : null,
      institution: inst?.display_name ?? null,
      countryCode: inst?.country_code ?? null,
      worksCount: author.works_count,
      citedByCount: author.cited_by_count,
      hIndex: author.summary_stats?.h_index ?? 0,
      i10Index: author.summary_stats?.i10_index ?? 0,
      twoYearMeanCitedness: author.summary_stats?.['2yr_mean_citedness'] ?? 0,
      firstYear,
      careerYears: firstYear ? year - firstYear + 1 : null,
      scope: bundle.scope?.name ?? null,
    },
    papers: {
      count: n,
      prevYearCount: prev.length,
      duplicatesMerged: merged,
      byMonth,
      busiestMonth,
      firstDate,
      byType: tally(works.map((w) => w.type ?? 'other')),
      firstAuthor,
      lastAuthor,
      corresponding,
      solo,
      topPercentHits,
    },
    citations: {
      thisYear,
      prevYear: citeYear(year - 1),
      lifetime: author.cited_by_count,
      history,
      isPersonalBest,
    },
    topTrack,
    highScores,
    coop: {
      uniqueCoauthors: partners.size,
      newCoauthors,
      top: topPartners,
      countries: [...countries].sort(),
      institutions: institutions.size,
      avgTeamSize: n ? teamTotal / n : 0,
      biggestTeam,
    },
    topics: { fields, topics, distinctTopics: topics.length },
    venues: { distinct: venues.length, top: venues.slice(0, 3) },
    openAccess: {
      count: oaWorks.length,
      ratio: n ? oaWorks.length / n : 0,
      byStatus: tally(oaWorks.map((w) => w.open_access?.oa_status)),
    },
  };

  return { ...base, score: arcadeScore(base), archetype: pickArchetype(base) };
}
