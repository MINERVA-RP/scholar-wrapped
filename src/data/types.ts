// ---------------------------------------------------------------------------
// Raw shapes: the subset of OpenAlex fields we actually request.
// Docs: https://help.openalex.org/data/
// ---------------------------------------------------------------------------

export interface RawInstitution {
  id?: string;
  display_name?: string;
  country_code?: string | null;
  type?: string | null;
  /** The institution and its parents, e.g. a department and its university. */
  lineage?: string[];
}

/** A subset of an author's institutions: the wrap only counts papers listing it. */
export interface Scope {
  id: string;
  name: string;
}

export interface RawAuthor {
  id: string;
  display_name: string;
  orcid?: string | null;
  works_count: number;
  cited_by_count: number;
  summary_stats?: {
    h_index?: number;
    i10_index?: number;
    '2yr_mean_citedness'?: number;
  };
  last_known_institutions?: RawInstitution[] | null;
  affiliations?: { institution: RawInstitution; years?: number[] }[];
  counts_by_year?: { year: number; works_count: number; cited_by_count: number }[];
  topics?: { display_name: string; count: number; field?: { display_name: string } }[];
}

export interface RawAuthorship {
  author_position?: 'first' | 'middle' | 'last' | string;
  author: { id: string | null; display_name: string };
  institutions?: RawInstitution[];
  countries?: string[];
  is_corresponding?: boolean;
}

export interface RawWork {
  id: string;
  doi?: string | null;
  title?: string | null;
  publication_year: number;
  publication_date?: string | null;
  /** 'day' | 'month' | 'year'. When 'year', the month/day in publication_date is a placeholder. */
  publication_date_precision?: string | null;
  type?: string | null;
  cited_by_count: number;
  counts_by_year?: { year: number; cited_by_count: number }[];
  authorships?: RawAuthorship[];
  primary_location?: {
    source?: { display_name?: string | null; type?: string | null } | null;
  } | null;
  open_access?: { is_oa?: boolean; oa_status?: string | null } | null;
  primary_topic?: {
    display_name: string;
    subfield?: { display_name: string };
    field?: { display_name: string };
    domain?: { display_name: string };
  } | null;
  fwci?: number | null;
  citation_normalized_percentile?: {
    value?: number;
    is_in_top_1_percent?: boolean;
    is_in_top_10_percent?: boolean;
  } | null;
  is_retracted?: boolean;
}

/** Everything fetched for one researcher-year, before any number crunching. */
export interface RawBundle {
  author: RawAuthor;
  year: number;
  yearWorks: RawWork[];
  prevYearWorks: RawWork[];
  /** The researcher's most cited works of all time (with per-year citation counts). */
  topWorks: RawWork[];
  /** Set when only papers from one institution are counted (e.g. to untangle a merged profile). */
  scope?: Scope;
}

// ---------------------------------------------------------------------------
// Computed stats: what the slides render.
// ---------------------------------------------------------------------------

export interface Named {
  name: string;
  count: number;
}

export interface PaperSummary {
  id: string;
  title: string;
  year: number;
  venue: string | null;
  doi: string | null;
  citations: number;
  citationsThisYear: number;
  topPercent: 1 | 10 | null;
}

export type ArchetypeId =
  | 'speedrunner'
  | 'boss-slayer'
  | 'party-leader'
  | 'globetrotter'
  | 'explorer'
  | 'free-player'
  | 'lone-wolf'
  | 'final-boss'
  | 'rising-star'
  | 'legend'
  | 'grinder';

export interface Archetype {
  id: ArchetypeId;
  title: string;
  tagline: string;
  sprite: string;
}

export interface WrappedStats {
  year: number;
  player: {
    id: string;
    name: string;
    orcid: string | null;
    institution: string | null;
    countryCode: string | null;
    worksCount: number;
    citedByCount: number;
    hIndex: number;
    i10Index: number;
    twoYearMeanCitedness: number;
    firstYear: number | null;
    careerYears: number | null;
    /** Institution name when the wrap only counts papers from there. */
    scope: string | null;
  };
  papers: {
    count: number;
    prevYearCount: number;
    /** Deduplicated preprint/published pairs we removed. */
    duplicatesMerged: number;
    byMonth: number[];
    busiestMonth: number | null;
    firstDate: string | null;
    byType: Named[];
    firstAuthor: number;
    lastAuthor: number;
    corresponding: number;
    solo: number;
    topPercentHits: number;
  };
  citations: {
    thisYear: number;
    prevYear: number;
    lifetime: number;
    history: { year: number; count: number }[];
    isPersonalBest: boolean;
  };
  topTrack: PaperSummary | null;
  highScores: PaperSummary[];
  coop: {
    uniqueCoauthors: number;
    newCoauthors: number;
    top: Named[];
    countries: string[];
    institutions: number;
    avgTeamSize: number;
    biggestTeam: number;
  };
  topics: {
    fields: Named[];
    topics: Named[];
    distinctTopics: number;
  };
  venues: { distinct: number; top: Named[] };
  openAccess: { count: number; ratio: number; byStatus: Named[] };
  score: number;
  archetype: Archetype;
}
