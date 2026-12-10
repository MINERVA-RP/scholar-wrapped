import { parseAuthorId, parseOrcid, shortId } from '../data/ids';
import { authoredAt, fallbackSplits, parseQuery, rankByHint, scopeAuthor } from '../data/search';
import type { RawAuthor, RawBundle, RawWork, Scope } from '../data/types';

export { parseAuthorId, parseOrcid, shortId };

// OpenAlex is free and CORS-enabled. Without an API key each visitor's IP gets
// a small daily budget ($0.10 ≈ 1,000 list calls or 100 searches); single-record
// lookups are free. A full wrap costs roughly $0.0004 plus $0.001 if the player
// was found by name search. Visitors may paste their own free key for more.
const BASE = 'https://api.openalex.org';
const KEY_STORAGE = 'sw.apiKey';
const CACHE_PREFIX = 'sw.cache.v1.';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const WORK_FIELDS = [
  'id',
  'doi',
  'title',
  'publication_year',
  'publication_date',
  'publication_date_precision',
  'type',
  'cited_by_count',
  'counts_by_year',
  'authorships',
  'primary_location',
  'open_access',
  'primary_topic',
  'fwci',
  'citation_normalized_percentile',
  'is_retracted',
].join(',');

const TOP_WORK_FIELDS = [
  'id',
  'doi',
  'title',
  'publication_year',
  'cited_by_count',
  'counts_by_year',
  'primary_location',
  'citation_normalized_percentile',
  'is_retracted',
].join(',');

const AUTHOR_SEARCH_FIELDS = [
  'id',
  'display_name',
  'orcid',
  'works_count',
  'cited_by_count',
  'summary_stats',
  'last_known_institutions',
  'affiliations',
  'topics',
].join(',');

export type OpenAlexErrorKind = 'budget' | 'bad-key' | 'not-found' | 'network' | 'http';

export class OpenAlexError extends Error {
  constructor(
    message: string,
    readonly kind: OpenAlexErrorKind,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'OpenAlexError';
  }
}

// --------------------------------------------------------------------------
// API key (optional, user-supplied, stored only in this browser)
// --------------------------------------------------------------------------

export function getApiKey(): string | null {
  try {
    return localStorage.getItem(KEY_STORAGE);
  } catch {
    return null;
  }
}

export function setApiKey(key: string | null): void {
  try {
    if (key && key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    /* storage unavailable: key just won't persist */
  }
}

// --------------------------------------------------------------------------
// Low-level fetch with caching, retries and friendly errors
// --------------------------------------------------------------------------

function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const { t, v } = JSON.parse(raw) as { t: number; v: T };
    if (Date.now() - t > CACHE_TTL_MS) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

function cacheSet(key: string, value: unknown): void {
  const payload = JSON.stringify({ t: Date.now(), v: value });
  try {
    localStorage.setItem(CACHE_PREFIX + key, payload);
  } catch {
    // Quota exceeded: drop our old cache entries and try once more.
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k?.startsWith(CACHE_PREFIX)) localStorage.removeItem(k);
      }
      localStorage.setItem(CACHE_PREFIX + key, payload);
    } catch {
      /* give up silently: caching is an optimisation */
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get<T>(path: string, params: Record<string, string | number> = {}, signal?: AbortSignal): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const cacheKey = url.pathname + url.search;
  const cached = cacheGet<T>(cacheKey);
  if (cached) return cached;

  const key = getApiKey();
  if (key) url.searchParams.set('api_key', key);

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      throw new OpenAlexError('Could not reach OpenAlex. Check your connection.', 'network');
    }

    if (res.ok) {
      const data = (await res.json()) as T;
      cacheSet(cacheKey, data);
      return data;
    }

    if (res.status === 429) {
      const remaining = res.headers.get('X-RateLimit-Remaining');
      const outOfBudget = remaining === '0';
      if (!outOfBudget && attempt < 2) {
        // Per-second limit: back off briefly and retry.
        await sleep(600 * (attempt + 1));
        continue;
      }
      throw new OpenAlexError(
        key
          ? 'Your OpenAlex API key has used up its daily budget.'
          : 'This network has used up its free OpenAlex budget for today.',
        'budget',
        429,
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw new OpenAlexError(
        'OpenAlex rejected the API key. If you just created it, click the link in the verification email first.',
        'bad-key',
        res.status,
      );
    }
    if (res.status === 404) throw new OpenAlexError('Player not found.', 'not-found', 404);
    if (res.status >= 500 && attempt < 2) {
      await sleep(800 * (attempt + 1));
      continue;
    }
    throw new OpenAlexError(`OpenAlex returned an error (HTTP ${res.status}).`, 'http', res.status);
  }
}

interface ListResponse<T> {
  meta: { count: number; page?: number; per_page?: number };
  results: T[];
}

async function listAll<T>(
  path: string,
  params: Record<string, string | number>,
  maxPages: number,
  signal?: AbortSignal,
): Promise<T[]> {
  const perPage = Number(params.per_page ?? 200);
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await get<ListResponse<T>>(path, { ...params, page }, signal);
    out.push(...res.results);
    if (res.results.length < perPage || out.length >= res.meta.count) break;
  }
  return out;
}

// --------------------------------------------------------------------------
// Public API
// --------------------------------------------------------------------------

/**
 * Find candidate players. Accepts a name, an ORCID (bare or URL) or an
 * OpenAlex author ID (bare or URL). ORCID and ID lookups are free.
 */
export async function searchAuthors(query: string, signal?: AbortSignal): Promise<RawAuthor[]> {
  const q = query.trim();
  if (!q) return [];

  const orcid = parseOrcid(q);
  if (orcid) return [await get<RawAuthor>(`/authors/orcid:${orcid}`, {}, signal)];

  const id = parseAuthorId(q);
  if (id) return [await get<RawAuthor>(`/authors/${id}`, {}, signal)];

  const res = await get<ListResponse<RawAuthor>>(
    '/authors',
    { search: q, per_page: 25, select: AUTHOR_SEARCH_FIELDS },
    signal,
  );
  return res.results;
}

/**
 * Search that understands "Name, Institution" (or "Name at Institution").
 * OpenAlex only searches names, so the institution part is used to rank
 * results. If a plain query finds nobody, trailing words are retried as an
 * institution: "aditya kapoor manchester" -> "aditya kapoor" + "manchester".
 */
export async function findPlayers(query: string, signal?: AbortSignal): Promise<{ authors: RawAuthor[]; hint: string | null }> {
  const parsed = parseQuery(query);
  let authors = await searchAuthors(parsed.name, signal);
  let hint = parsed.inst;
  if (!authors.length && !hint) {
    for (const alt of fallbackSplits(parsed.name)) {
      authors = await searchAuthors(alt.name, signal);
      if (authors.length) {
        hint = alt.inst;
        break;
      }
    }
  }
  return { authors: rankByHint(authors, hint), hint };
}

export async function getAuthor(id: string, signal?: AbortSignal): Promise<RawAuthor> {
  return get<RawAuthor>(`/authors/${shortId(id)}`, {}, signal);
}

export type ProgressFn = (step: string, done: number, total: number) => void;

/** Fetch everything needed to build one researcher's wrap for a given year. */
export async function fetchBundle(
  authorId: string,
  year: number,
  onProgress: ProgressFn = () => {},
  signal?: AbortSignal,
  scope?: Scope,
): Promise<RawBundle> {
  const id = shortId(authorId);
  if (scope) return fetchScopedBundle(id, year, scope, onProgress, signal);
  const total = 4;

  onProgress('LOADING PLAYER PROFILE', 0, total);
  const author = await getAuthor(id, signal);

  onProgress(`COLLECTING ${year} COINS`, 1, total);
  const yearWorks = await listAll<RawWork>(
    '/works',
    {
      filter: `author.id:${id},publication_year:${year},is_paratext:false`,
      sort: 'cited_by_count:desc',
      per_page: 200,
      select: WORK_FIELDS,
    },
    5,
    signal,
  );

  onProgress(`REPLAYING ${year - 1}`, 2, total);
  const prevYearWorks = await listAll<RawWork>(
    '/works',
    {
      filter: `author.id:${id},publication_year:${year - 1},is_paratext:false`,
      per_page: 200,
      select: WORK_FIELDS,
    },
    5,
    signal,
  );

  onProgress('SCANNING HIGH SCORE TABLE', 3, total);
  const topWorks = await listAll<RawWork>(
    '/works',
    {
      filter: `author.id:${id},is_paratext:false`,
      sort: 'cited_by_count:desc',
      per_page: 100,
      select: TOP_WORK_FIELDS,
    },
    1,
    signal,
  );

  onProgress('READY', total, total);
  return { author, year, yearWorks, prevYearWorks, topWorks };
}

/**
 * Only count works where this author lists `scope` as their affiliation, and
 * rebuild career totals from those works. Untangles merged profiles.
 */
async function fetchScopedBundle(
  id: string,
  year: number,
  scope: Scope,
  onProgress: ProgressFn,
  signal?: AbortSignal,
): Promise<RawBundle> {
  const total = 3;
  onProgress('LOADING PLAYER PROFILE', 0, total);
  const author = await getAuthor(id, signal);

  onProgress(`COLLECTING PAPERS FROM ${scope.name.toUpperCase()}`, 1, total);
  const all = await listAll<RawWork>(
    '/works',
    {
      filter: `author.id:${id},authorships.institutions.lineage:${shortId(scope.id)},is_paratext:false`,
      sort: 'cited_by_count:desc',
      per_page: 200,
      select: WORK_FIELDS,
    },
    5,
    signal,
  );
  const mine = all.filter((w) => authoredAt(w, id, scope.id));

  onProgress('SCANNING HIGH SCORE TABLE', 2, total);
  const bundle: RawBundle = {
    author: scopeAuthor(author, mine, scope),
    year,
    yearWorks: mine.filter((w) => w.publication_year === year),
    prevYearWorks: mine.filter((w) => w.publication_year === year - 1),
    topWorks: mine,
    scope,
  };
  onProgress('READY', total, total);
  return bundle;
}
