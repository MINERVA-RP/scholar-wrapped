import { describe, expect, it } from 'vitest';
import {
  affiliationOptions,
  authoredAt,
  fallbackSplits,
  hIndex,
  institutionMatches,
  matchAffiliation,
  parseQuery,
  rankByHint,
  scopeAuthor,
} from '../src/data/search';
import { computeStats } from '../src/data/stats';
import type { RawAuthor, RawInstitution, RawWork } from '../src/data/types';

const MANC = { id: 'https://openalex.org/I28407311', display_name: 'University of Manchester', country_code: 'GB' };
const SGPGI = { id: 'https://openalex.org/I161370692', display_name: 'Sanjay Gandhi Post Graduate Institute of Medical Sciences', country_code: 'IN' };

const merged: RawAuthor = {
  id: 'https://openalex.org/A1',
  display_name: 'Aditya Kapoor',
  works_count: 336,
  cited_by_count: 9000,
  summary_stats: { h_index: 40 },
  last_known_institutions: [SGPGI],
  affiliations: [
    { institution: SGPGI, years: [2026, 2025, 1999] },
    { institution: MANC, years: [2025] },
  ],
};

function work(id: string, year: number, cites: number, inst: RawInstitution | null, extra: Partial<RawWork> = {}): RawWork {
  return {
    id,
    title: `A long enough title for work ${id}`,
    publication_year: year,
    cited_by_count: cites,
    counts_by_year: [{ year, cited_by_count: cites }],
    authorships: [
      { author_position: 'first', author: { id: 'https://openalex.org/A1', display_name: 'Aditya Kapoor' }, institutions: inst ? [inst] : [] },
      { author_position: 'last', author: { id: 'https://openalex.org/A2', display_name: 'Someone Else' }, institutions: [MANC] },
    ],
    ...extra,
  };
}

describe('parseQuery', () => {
  it('splits name and institution', () => {
    expect(parseQuery('Aditya Kapoor, Manchester')).toEqual({ name: 'Aditya Kapoor', inst: 'Manchester' });
    expect(parseQuery('aditya kapoor at University of Manchester')).toEqual({ name: 'aditya kapoor', inst: 'University of Manchester' });
    expect(parseQuery('jane doe @ MIT')).toEqual({ name: 'jane doe', inst: 'MIT' });
    expect(parseQuery('  Geoffrey   Hinton ')).toEqual({ name: 'Geoffrey Hinton', inst: null });
  });

  it('offers fallbacks that treat trailing words as an institution', () => {
    expect(fallbackSplits('aditya kapoor manchester')).toEqual([{ name: 'aditya kapoor', inst: 'manchester' }]);
    expect(fallbackSplits('jane doe king college')).toEqual([
      { name: 'jane doe king', inst: 'college' },
      { name: 'jane doe', inst: 'king college' },
    ]);
    expect(fallbackSplits('jane doe')).toEqual([]);
  });
});

describe('institutionMatches', () => {
  it('matches loose hints, prefixes and acronyms', () => {
    expect(institutionMatches('University of Manchester', 'manchester')).toBe(true);
    expect(institutionMatches('University of Manchester', 'Uni of Manchester')).toBe(true);
    expect(institutionMatches('University of Manchester', 'manch')).toBe(true);
    expect(institutionMatches('Massachusetts Institute of Technology', 'MIT')).toBe(true);
    expect(institutionMatches('Université de Montréal', 'montreal')).toBe(true);
    expect(institutionMatches('University of Nebraska–Lincoln', 'manchester')).toBe(false);
    expect(institutionMatches('University of Oxford', 'university')).toBe(false);
  });
});

describe('affiliations', () => {
  it('lists institutions most recent first and finds the hinted one', () => {
    expect(affiliationOptions(merged).map((o) => o.id)).toEqual(['I161370692', 'I28407311']);
    expect(matchAffiliation(merged, 'manchester')?.id).toBe('I28407311');
    expect(matchAffiliation(merged, 'oxford')).toBeNull();
    expect(matchAffiliation(merged, null)).toBeNull();
  });

  it('ranks hinted authors first, otherwise keeps order', () => {
    const other: RawAuthor = { ...merged, id: 'https://openalex.org/A9', affiliations: [{ institution: SGPGI, years: [2020] }] };
    expect(rankByHint([other, merged], 'manchester').map((a) => a.id)).toEqual([merged.id, other.id]);
    expect(rankByHint([other, merged], null).map((a) => a.id)).toEqual([other.id, merged.id]);
  });
});

describe('scoping a merged profile', () => {
  it('only counts works where this author lists the institution', () => {
    expect(authoredAt(work('W1', 2025, 5, MANC), merged.id, MANC.id)).toBe(true);
    // A co-author at Manchester is not enough.
    expect(authoredAt(work('W2', 2025, 5, SGPGI), merged.id, MANC.id)).toBe(false);
    // Departments count via lineage.
    const dept: RawInstitution = { id: 'https://openalex.org/I999', display_name: 'Dept of CS', lineage: [MANC.id] };
    expect(authoredAt(work('W3', 2025, 5, dept), merged.id, MANC.id)).toBe(true);
  });

  it('computes h-index', () => {
    expect(hIndex([10, 8, 5, 4, 3])).toBe(4);
    expect(hIndex([])).toBe(0);
    expect(hIndex([0, 0])).toBe(0);
  });

  it('rebuilds career totals from the scoped works', () => {
    const works = [work('W1', 2025, 12, MANC), work('W2', 2024, 3, MANC), work('W3', 2025, 1, MANC)];
    const a = scopeAuthor(merged, works, { id: 'I28407311', name: 'University of Manchester' });
    expect(a.works_count).toBe(3);
    expect(a.cited_by_count).toBe(16);
    expect(a.summary_stats).toEqual({ h_index: 2, i10_index: 1, '2yr_mean_citedness': 0 });
    expect(a.last_known_institutions?.[0].display_name).toBe('University of Manchester');
    expect(a.counts_by_year?.find((c) => c.year === 2025)).toEqual({ year: 2025, works_count: 2, cited_by_count: 13 });

    const s = computeStats({
      author: a,
      year: 2025,
      yearWorks: works.filter((w) => w.publication_year === 2025),
      prevYearWorks: works.filter((w) => w.publication_year === 2024),
      topWorks: works,
      scope: { id: 'I28407311', name: 'University of Manchester' },
    });
    expect(s.player.scope).toBe('University of Manchester');
    expect(s.player.hIndex).toBe(2);
    expect(s.papers.count).toBe(2);
    expect(s.citations.thisYear).toBe(13);
  });
});
