import { describe, expect, it } from 'vitest';
import { CLASSES, pickArchetype } from '../src/data/archetype';
import { demoBundle } from '../src/data/demo';
import { parseAuthorId, parseOrcid, shortId } from '../src/data/ids';
import { cleanTitle, computeStats, dedupeWorks, tally } from '../src/data/stats';
import type { RawAuthorship, RawBundle, RawWork } from '../src/data/types';

const ME = 'https://openalex.org/A111';

function au(id: string, name: string, pos: string, country = 'GB', corr = false): RawAuthorship {
  return {
    author_position: pos,
    author: { id: `https://openalex.org/${id}`, display_name: name },
    institutions: [{ id: `https://openalex.org/I-${country}`, display_name: `Uni ${country}`, country_code: country }],
    countries: [country],
    is_corresponding: corr,
  };
}

function work(over: Partial<RawWork> & { id: string }): RawWork {
  return {
    title: `A sufficiently long title for paper ${over.id}`,
    publication_year: 2025,
    publication_date: '2025-03-10',
    publication_date_precision: 'day',
    type: 'article',
    cited_by_count: 0,
    counts_by_year: [],
    authorships: [au('A111', 'Me', 'first')],
    open_access: { is_oa: false, oa_status: 'closed' },
    ...over,
  };
}

function bundle(over: Partial<RawBundle> = {}): RawBundle {
  return {
    year: 2025,
    author: {
      id: ME,
      display_name: 'Test Player',
      orcid: 'https://orcid.org/0000-0001-2345-6789',
      works_count: 40,
      cited_by_count: 900,
      summary_stats: { h_index: 12, i10_index: 15, '2yr_mean_citedness': 3.2 },
      last_known_institutions: [{ display_name: 'Test University', country_code: 'GB' }],
      counts_by_year: [
        { year: 2018, works_count: 2, cited_by_count: 10 },
        { year: 2023, works_count: 5, cited_by_count: 120 },
        { year: 2024, works_count: 4, cited_by_count: 150 },
        { year: 2025, works_count: 3, cited_by_count: 210 },
      ],
    },
    yearWorks: [],
    prevYearWorks: [],
    topWorks: [],
    ...over,
  };
}

describe('id helpers', () => {
  it('normalises OpenAlex ids', () => {
    expect(shortId('https://openalex.org/A5023888391')).toBe('A5023888391');
    expect(shortId('https://api.openalex.org/authors/a5023888391')).toBe('A5023888391');
    expect(parseAuthorId('https://openalex.org/A5023888391')).toBe('A5023888391');
    expect(parseAuthorId('Jane Doe')).toBeNull();
  });

  it('finds ORCIDs in bare and URL form', () => {
    expect(parseOrcid('0000-0002-9322-351x')).toBe('0000-0002-9322-351X');
    expect(parseOrcid('https://orcid.org/0000-0002-9322-3515')).toBe('0000-0002-9322-3515');
    expect(parseOrcid('Ada Lovelace')).toBeNull();
  });
});

describe('helpers', () => {
  it('tally sorts by count then name', () => {
    expect(tally(['b', 'a', 'b', null, 'c', 'a', 'b'])).toEqual([
      { name: 'b', count: 3 },
      { name: 'a', count: 2 },
      { name: 'c', count: 1 },
    ]);
  });

  it('cleanTitle strips markup', () => {
    expect(cleanTitle('Spin in <i>Drosophila</i>  <sub>2</sub>')).toBe('Spin in Drosophila 2');
    expect(cleanTitle(null)).toBe('Untitled');
  });

  it('dedupes preprint + published pairs, preferring the published version', () => {
    const t = 'Graph networks for crystal stability prediction';
    const { works, merged } = dedupeWorks([
      work({ id: 'W1', title: t, type: 'preprint', cited_by_count: 30 }),
      work({ id: 'W2', title: t.toUpperCase() + '.', type: 'article', cited_by_count: 5 }),
      work({ id: 'W3', title: 'Editorial' }),
      work({ id: 'W4', title: 'Editorial' }),
    ]);
    expect(merged).toBe(1);
    expect(works.map((w) => w.id).sort()).toEqual(['W2', 'W3', 'W4']);
  });
});

describe('computeStats', () => {
  const b = bundle({
    yearWorks: [
      work({
        id: 'W1',
        cited_by_count: 40,
        counts_by_year: [{ year: 2025, cited_by_count: 40 }],
        publication_date: '2025-03-01',
        authorships: [au('A111', 'Me', 'first', 'GB', true), au('A2', 'Bo', 'middle', 'DE'), au('A3', 'Cy', 'last', 'US')],
        open_access: { is_oa: true, oa_status: 'gold' },
        primary_topic: { display_name: 'Topic X', field: { display_name: 'Physics' } },
        primary_location: { source: { display_name: 'Venue A' } },
        citation_normalized_percentile: { is_in_top_1_percent: false, is_in_top_10_percent: true },
      }),
      work({
        id: 'W2',
        cited_by_count: 3,
        publication_date: '2025-03-20',
        authorships: [au('A2', 'Bo', 'first', 'DE'), au('A111', 'Me', 'last')],
        primary_topic: { display_name: 'Topic Y', field: { display_name: 'Chemistry' } },
        primary_location: { source: { display_name: 'Venue A' } },
      }),
      work({
        id: 'W3',
        publication_date: '2025-01-01',
        publication_date_precision: 'year', // month unknown: must not count as January
        authorships: [au('A111', 'Me', 'first')],
        primary_topic: { display_name: 'Topic X', field: { display_name: 'Physics' } },
        is_retracted: true,
      }),
    ],
    prevYearWorks: [work({ id: 'P1', publication_year: 2024, authorships: [au('A111', 'Me', 'first'), au('A2', 'Bo', 'last')] })],
    topWorks: [
      work({
        id: 'OLD',
        title: 'An older classic that keeps getting cited',
        publication_year: 2019,
        cited_by_count: 500,
        counts_by_year: [
          { year: 2025, cited_by_count: 90 },
          { year: 2024, cited_by_count: 80 },
        ],
      }),
    ],
  });
  const s = computeStats(b);

  it('counts papers, months and authorship roles', () => {
    expect(s.papers.count).toBe(3);
    expect(s.papers.prevYearCount).toBe(1);
    expect(s.papers.byMonth[2]).toBe(2);
    expect(s.papers.byMonth[0]).toBe(0);
    expect(s.papers.busiestMonth).toBe(2);
    expect(s.papers.firstDate).toBe('2025-03-01');
    expect(s.papers.firstAuthor).toBe(1);
    expect(s.papers.lastAuthor).toBe(1);
    expect(s.papers.solo).toBe(1);
    expect(s.papers.corresponding).toBe(1);
    expect(s.papers.topPercentHits).toBe(1);
  });

  it('reads citations from the author timeline', () => {
    expect(s.citations.thisYear).toBe(210);
    expect(s.citations.prevYear).toBe(150);
    expect(s.citations.isPersonalBest).toBe(true);
    expect(s.citations.history).toHaveLength(8);
    expect(s.citations.history.at(-1)).toEqual({ year: 2025, count: 210 });
    expect(s.citations.history[0]).toEqual({ year: 2018, count: 10 });
  });

  it('picks the most-cited-this-year paper from any year as the top track', () => {
    expect(s.topTrack?.id).toBe('OLD');
    expect(s.topTrack?.citationsThisYear).toBe(90);
  });

  it('ranks high scores from this year and drops retracted papers', () => {
    expect(s.highScores.map((p) => p.id)).toEqual(['W1', 'W2']);
    expect(s.highScores[0].topPercent).toBe(10);
  });

  it('builds the co-op roster', () => {
    expect(s.coop.uniqueCoauthors).toBe(2);
    expect(s.coop.top[0]).toEqual({ name: 'Bo', count: 2 });
    expect(s.coop.newCoauthors).toBe(1); // Cy is new, Bo was there in 2024
    expect(s.coop.countries).toEqual(['DE', 'GB', 'US']);
    expect(s.coop.biggestTeam).toBe(3);
    expect(s.coop.avgTeamSize).toBe(2);
  });

  it('summarises topics, venues and open access', () => {
    expect(s.topics.fields[0]).toEqual({ name: 'Physics', count: 2 });
    expect(s.topics.distinctTopics).toBe(2);
    expect(s.venues.top[0]).toEqual({ name: 'Venue A', count: 2 });
    expect(s.openAccess.count).toBe(1);
    expect(s.openAccess.ratio).toBeCloseTo(1 / 3);
  });

  it('fills the player card', () => {
    expect(s.player.id).toBe('A111');
    expect(s.player.orcid).toBe('0000-0001-2345-6789');
    expect(s.player.firstYear).toBe(2018);
    expect(s.player.careerYears).toBe(8);
    expect(s.score).toBeGreaterThan(0);
  });

  it('handles a year with no papers', () => {
    const empty = computeStats(bundle());
    expect(empty.papers.count).toBe(0);
    expect(empty.highScores).toEqual([]);
    expect(empty.coop.avgTeamSize).toBe(0);
    expect(empty.openAccess.ratio).toBe(0);
    expect(empty.papers.busiestMonth).toBeNull();
    expect(empty.archetype.id).toBeTruthy();
  });
});

describe('archetypes', () => {
  it('every class produces a finite score and a tagline on empty data', () => {
    const s = computeStats(bundle());
    for (const c of CLASSES) {
      expect(Number.isFinite(c.score(s))).toBe(true);
      expect(c.tagline(s).length).toBeGreaterThan(0);
    }
  });

  it('falls back to the steady grinder', () => {
    const s = computeStats(bundle({ author: { ...bundle().author, summary_stats: { h_index: 2 } } }));
    expect(pickArchetype(s).id).toBe('grinder');
  });

  it('crowns prolific players as speedrunners', () => {
    const many = Array.from({ length: 15 }, (_, i) => work({ id: `W${i}`, title: `Distinct long paper title number ${i}` }));
    const s = computeStats(bundle({ yearWorks: many }));
    expect(s.archetype.id).toBe('speedrunner');
  });

  it('demo data produces a complete wrap', () => {
    const s = computeStats(demoBundle(2026));
    expect(s.papers.count).toBeGreaterThan(5);
    expect(s.topTrack?.title).toContain('PixelNet');
    expect(s.coop.uniqueCoauthors).toBeGreaterThan(3);
  });
});
