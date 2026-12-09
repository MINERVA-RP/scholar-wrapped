import type { RawAuthorship, RawBundle, RawWork } from './types';

// A fictional researcher so the site can be tried without touching the API.
// Every name, paper and venue here is made up.

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const ME = { id: 'https://openalex.org/A0000000001', display_name: 'Ada Pixelton' };

const PEOPLE: [string, string, string][] = [
  ['Bram Okafor', 'Lumen Institute of Technology', 'NL'],
  ['Chen Wei-Lin', 'Harbor Bay University', 'TW'],
  ['Dara Mbeki', 'Cape Meridian University', 'ZA'],
  ['Elif Sarıgül', 'Bosphorus Applied Sciences', 'TR'],
  ['Felipe Arroyo', 'Universidad del Altiplano', 'CL'],
  ['Greta Lindqvist', 'Nordvik University', 'SE'],
  ['Hiro Tanabe', 'Kansai Institute of Science', 'JP'],
  ['Ines Duarte', 'Atlantic Coast University', 'PT'],
  ['Jonas Weber', 'Rheinland Technical University', 'DE'],
  ['Kemi Adeyemi', 'Lagos Lagoon University', 'NG'],
  ['Luca Ferraro', 'Politecnico di Valdora', 'IT'],
  ['Maya Goldberg', 'Northshore University', 'US'],
  ['Nikhil Rao', 'Deccan Institute of Science', 'IN'],
  ['Olivia Brennan', 'Northshore University', 'US'],
];

const HOME = { id: 'https://openalex.org/I0000000001', display_name: 'University of Neon Valley', country_code: 'GB' };

const TOPICS = [
  ['Machine Learning for Materials', 'Materials Chemistry', 'Materials Science'],
  ['Graph Neural Networks', 'Artificial Intelligence', 'Computer Science'],
  ['Battery Electrode Design', 'Electrochemistry', 'Chemistry'],
  ['Scientific Data Visualization', 'Computer Graphics', 'Computer Science'],
  ['Open Research Software', 'Information Systems', 'Computer Science'],
] as const;

const VENUES = ['Journal of Pixel Science', 'Proceedings of RetroConf', 'Open Arcade Letters', 'arXiv-like Preprints'];

const TITLES = [
  'Learning to Predict Crystal Stability with Equivariant Graph Networks',
  'A Benchmark Suite for Generative Materials Discovery',
  'Coin-Operated Science: Incentives for Reproducible Workflows',
  'Self-Driving Labs Meet Active Learning: A Field Report',
  'Visualising High-Dimensional Phase Diagrams in 8 Bits',
  'Uncertainty-Aware Screening of Solid Electrolytes',
  'Open Tools for Battery Degradation Analysis',
  'When Small Data Wins: Transfer Learning for Catalysts',
  'Graph Transformers for Defect Energetics',
  'An Interactive Atlas of Ionic Conductors',
  'Ten Simple Rules for Research Software Teams',
  'Pixel-Level Segmentation of Electron Micrographs',
  'Scaling Laws for Materials Foundation Models',
];

function authorship(name: string, inst: { id: string; display_name: string; country_code: string }, pos: string, corr = false): RawAuthorship {
  return {
    author_position: pos,
    author: { id: `https://openalex.org/A9${name.length}${name.charCodeAt(0)}${name.charCodeAt(1)}`, display_name: name },
    institutions: [inst],
    countries: [inst.country_code],
    is_corresponding: corr,
  };
}

function makeWorks(year: number, count: number, seed: number): RawWork[] {
  const r = rng(seed);
  const works: RawWork[] = [];
  for (let i = 0; i < count; i++) {
    const nCo = 1 + Math.floor(r() * 5);
    const co = Array.from({ length: nCo }, () => PEOPLE[Math.floor(r() * PEOPLE.length)]).filter(
      (p, idx, arr) => arr.indexOf(p) === idx,
    );
    const myPos = r() < 0.35 ? 'first' : r() < 0.7 ? 'last' : 'middle';
    const auths: RawAuthorship[] = co.map(([n, inst, cc], idx) =>
      authorship(n, { id: `https://openalex.org/I8${idx}${cc.charCodeAt(0)}`, display_name: inst, country_code: cc }, 'middle'),
    );
    const mine = authorship(ME.display_name, HOME, myPos, myPos !== 'middle');
    mine.author.id = ME.id;
    if (myPos === 'first') auths.unshift(mine);
    else auths.push(mine);
    auths[0].author_position = 'first';
    auths[auths.length - 1].author_position = 'last';
    if (auths.length > 2) for (let k = 1; k < auths.length - 1; k++) auths[k].author_position = 'middle';

    const topic = TOPICS[Math.floor(r() * TOPICS.length)];
    const month = 1 + Math.floor(r() * 12);
    const cites = year === 2026 ? Math.floor(r() ** 2 * 40) : Math.floor(r() ** 2 * 90);
    const pct = r();
    works.push({
      id: `https://openalex.org/W9${year}${i}`,
      doi: null,
      title: TITLES[(i + seed) % TITLES.length] + (i >= TITLES.length ? ' II' : ''),
      publication_year: year,
      publication_date: `${year}-${String(month).padStart(2, '0')}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')}`,
      publication_date_precision: 'day',
      type: r() < 0.2 ? 'preprint' : 'article',
      cited_by_count: cites,
      counts_by_year: [{ year, cited_by_count: cites }],
      authorships: auths,
      primary_location: { source: { display_name: VENUES[Math.floor(r() * VENUES.length)], type: 'journal' } },
      open_access: { is_oa: r() < 0.8, oa_status: r() < 0.5 ? 'gold' : 'green' },
      primary_topic: {
        display_name: topic[0],
        subfield: { display_name: topic[1] },
        field: { display_name: topic[2] },
        domain: { display_name: 'Physical Sciences' },
      },
      citation_normalized_percentile: { value: pct, is_in_top_1_percent: pct > 0.99, is_in_top_10_percent: pct > 0.85 },
      is_retracted: false,
    });
  }
  return works;
}

export function demoBundle(year: number): RawBundle {
  const yearWorks = makeWorks(year, 11, 7);
  const prevYearWorks = makeWorks(year - 1, 8, 3);
  const classic: RawWork = {
    id: 'https://openalex.org/W9000000001',
    doi: null,
    title: 'PixelNet: Learning the Periodic Table One Sprite at a Time',
    publication_year: year - 4,
    cited_by_count: 1873,
    counts_by_year: [
      { year, cited_by_count: 412 },
      { year: year - 1, cited_by_count: 388 },
      { year: year - 2, cited_by_count: 301 },
    ],
    primary_location: { source: { display_name: 'Journal of Pixel Science' } },
    citation_normalized_percentile: { value: 0.995, is_in_top_1_percent: true, is_in_top_10_percent: true },
    is_retracted: false,
  };

  const counts_by_year = Array.from({ length: 12 }, (_, i) => {
    const y = year - 11 + i;
    const t = i + 1;
    return { year: y, works_count: 2 + Math.round(t * 0.8), cited_by_count: Math.round(12 * t * t) };
  });
  counts_by_year[11].cited_by_count = 1712;
  counts_by_year[10].cited_by_count = 1401;

  return {
    year,
    author: {
      id: ME.id,
      display_name: ME.display_name,
      orcid: null,
      works_count: 87,
      cited_by_count: 6420,
      summary_stats: { h_index: 31, i10_index: 54, '2yr_mean_citedness': 6.8 },
      last_known_institutions: [HOME],
      counts_by_year,
    },
    yearWorks,
    prevYearWorks,
    topWorks: [classic, ...prevYearWorks],
  };
}
