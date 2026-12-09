import type { Archetype, ArchetypeId, WrappedStats } from './types';

type BaseStats = Omit<WrappedStats, 'score' | 'archetype'>;

interface ClassDef {
  id: ArchetypeId;
  title: string;
  sprite: string;
  /** Higher wins. Roughly 0..1.2; 1.0 means "this is clearly you". */
  score: (s: BaseStats) => number;
  tagline: (s: BaseStats) => string;
}

const clamp = (x: number, lo = 0, hi = 1.2) => Math.max(lo, Math.min(hi, x));
const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/**
 * Rule-based "researcher classes". Order matters only for ties: earlier wins.
 * Every rule is deterministic so the same data always yields the same class.
 */
export const CLASSES: ClassDef[] = [
  {
    id: 'legend',
    title: 'THE LEGEND',
    sprite: 'trophy',
    score: (s) => clamp(s.player.hIndex / 60),
    tagline: (s) => `h-index ${s.player.hIndex}. Your name is already on the high score table.`,
  },
  {
    id: 'speedrunner',
    title: 'THE SPEEDRUNNER',
    sprite: 'bolt',
    score: (s) => clamp(s.papers.count / 12),
    tagline: (s) => `${plural(s.papers.count, 'paper')} in ${s.year}. Frame-perfect.`,
  },
  {
    id: 'boss-slayer',
    title: 'THE BOSS SLAYER',
    sprite: 'sword',
    score: (s) => {
      const t = s.topTrack;
      if (!t || t.citationsThisYear < 25 || s.citations.thisYear === 0) return 0;
      return clamp((t.citationsThisYear / s.citations.thisYear) * 1.6);
    },
    tagline: (s) => `One paper took ${plural(s.topTrack?.citationsThisYear ?? 0, 'hit')} this year. Critical damage.`,
  },
  {
    id: 'party-leader',
    title: 'THE PARTY LEADER',
    sprite: 'party',
    score: (s) => clamp(s.coop.uniqueCoauthors / 40),
    tagline: (s) => `${plural(s.coop.uniqueCoauthors, 'co-op partner')}. The lobby is always full.`,
  },
  {
    id: 'globetrotter',
    title: 'THE GLOBETROTTER',
    sprite: 'globe',
    score: (s) => clamp((s.coop.countries.length - 1) / 6),
    tagline: (s) => `Parties formed across ${plural(s.coop.countries.length, 'country')}.`,
  },
  {
    id: 'explorer',
    title: 'THE EXPLORER',
    sprite: 'map',
    score: (s) => (s.papers.count >= 3 ? clamp((s.topics.fields.length - 1) / 3) : 0),
    tagline: (s) => `${plural(s.topics.fields.length, 'field')} visited. No zone left unexplored.`,
  },
  {
    id: 'final-boss',
    title: 'THE FINAL BOSS',
    sprite: 'crown',
    score: (s) => (s.papers.count >= 3 ? clamp((s.papers.lastAuthor / s.papers.count) * 1.1) : 0),
    tagline: (s) => `Senior author on ${s.papers.lastAuthor} of ${s.papers.count} papers. Everyone has to get past you.`,
  },
  {
    id: 'free-player',
    title: 'THE FREE PLAYER',
    sprite: 'unlock',
    score: (s) => (s.papers.count >= 3 && s.openAccess.ratio >= 0.9 ? s.openAccess.ratio * 0.9 : 0),
    tagline: (s) => `${Math.round(s.openAccess.ratio * 100)}% open access. No coins needed to read your work.`,
  },
  {
    id: 'lone-wolf',
    title: 'THE LONE WOLF',
    sprite: 'moon',
    score: (s) => (s.papers.count >= 2 && s.coop.avgTeamSize <= 2.5 ? 0.95 : 0),
    tagline: (s) => `Average party size ${s.coop.avgTeamSize.toFixed(1)}. Small team, big focus.`,
  },
  {
    id: 'rising-star',
    title: 'THE RISING STAR',
    sprite: 'star',
    score: (s) => {
      const y = s.player.careerYears;
      if (y === null || y > 6 || s.citations.thisYear <= s.citations.prevYear) return 0;
      const growth = s.citations.prevYear ? s.citations.thisYear / s.citations.prevYear : 2;
      return clamp(0.6 + growth / 8, 0, 1.1);
    },
    tagline: (s) => `Year ${s.player.careerYears} of your career and the citations keep climbing.`,
  },
  {
    id: 'grinder',
    title: 'THE STEADY GRINDER',
    sprite: 'pick',
    score: () => 0.45,
    tagline: () => `Level after level, you keep playing. That is how high scores get made.`,
  },
];

export function pickArchetype(s: BaseStats): Archetype {
  let best = CLASSES[CLASSES.length - 1];
  let bestScore = -Infinity;
  for (const c of CLASSES) {
    const v = c.score(s);
    if (v > bestScore) {
      best = c;
      bestScore = v;
    }
  }
  return { id: best.id, title: best.title, tagline: best.tagline(s), sprite: best.sprite };
}
