import type { WrappedStats } from '../data/types';
import { countUp, esc, fmt, scramble, truncate, typeOut, wait } from '../fx/anim';
import { spriteEl } from '../fx/sprites';
import { downloadCard } from '../share/card';
import type { Kit, SlideDef } from './engine';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTHS_LONG = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];
const RANKS = ['1ST', '2ND', '3RD', '4TH', '5TH'];

const plural = (n: number, one: string, many = one + 'S') => (n === 1 ? one : many);
const stage = (label: string) => `<div class="stage reveal" style="--i:0">${label}</div>`;
const $ = <T extends HTMLElement = HTMLElement>(el: HTMLElement, sel: string) => el.querySelector<T>(sel)!;

function regionName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function pop(el: HTMLElement) {
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function isCurrentYear(s: WrappedStats) {
  return s.year >= new Date().getFullYear();
}

// ---------------------------------------------------------------------------

const ready: SlideDef = {
  id: 'ready',
  theme: 'cyan',
  duration: 5600,
  async render(el, s, k) {
    const long = s.player.name.length > 18 ? 'long' : '';
    el.innerHTML = `
      <div class="kicker blink">PLAYER 1</div>
      <h1 class="player-name reveal ${long}" style="--i:1">${esc(s.player.name)}</h1>
      ${s.player.institution ? `<p class="sub reveal" style="--i:2">${esc(s.player.institution)}</p>` : ''}
      <div class="hero reveal" style="--i:3"></div>
      <div class="level-tag reveal" style="--i:4">LEVEL ${s.year}</div>
      <div class="countdown" aria-hidden="true"></div>`;
    $(el, '.hero').append(spriteEl('player', 'bob'));
    const cd = $(el, '.countdown');
    await wait(1500, k.signal);
    for (const n of ['3', '2', '1']) {
      cd.textContent = n;
      pop(cd);
      k.sfx.beep();
      await wait(750, k.signal);
    }
    cd.textContent = 'GO!';
    pop(cd);
    k.sfx.beep(true);
    k.burst(0.5, 0.8);
  },
};

const coins: SlideDef = {
  id: 'coins',
  theme: 'yellow',
  duration: 7500,
  async render(el, s, k) {
    const n = s.papers.count;
    const d = n - s.papers.prevYearCount;
    const delta =
      d > 0
        ? `<span class="up">▲ ${d}</span> MORE THAN ${s.year - 1}`
        : d < 0
          ? `<span class="down">▼ ${-d}</span> VS ${s.year - 1}`
          : `SAME AS ${s.year - 1}. CONSISTENT!`;
    el.innerHTML = `
      ${stage('STAGE 1')}
      <h2 class="reveal" style="--i:1">COINS COLLECTED</h2>
      <div class="mega" data-n>0</div>
      <p class="sub reveal" style="--i:3">${n === 0 ? 'NO COINS THIS LEVEL' : `${plural(n, 'PAPER')} PUBLISHED IN ${s.year}`}</p>
      ${
        n
          ? `<p class="delta reveal" style="--i:4">${delta}</p>`
          : `<p class="body reveal" style="--i:4">Every legend has a training arc. Insert coin and try again next year.</p>`
      }
      ${
        s.papers.duplicatesMerged
          ? `<p class="fine reveal" style="--i:5">${s.papers.duplicatesMerged} preprint/published ${plural(s.papers.duplicatesMerged, 'duplicate', 'duplicates')} merged</p>`
          : ''
      }
      <div class="coin-pile" aria-hidden="true"></div>`;
    const pile = $(el, '.coin-pile');
    const shown = Math.min(n, 40);
    for (let i = 0; i < shown; i++) {
      const c = spriteEl('coin', 'pile-coin');
      c.style.setProperty('--d', `${0.5 + i * (1.4 / Math.max(shown, 1))}s`);
      pile.append(c);
    }
    await wait(500, k.signal);
    await countUp($(el, '[data-n]'), n, k.signal, {
      ms: 1500,
      onTick: (_, i) => (n <= 15 || i % 2 === 0) && k.sfx.coin(),
    });
    if (n > 0) k.burst(0.5, 0.38);
  },
};

const splits: SlideDef = {
  id: 'splits',
  theme: 'green',
  duration: 7500,
  when: (s) => s.papers.count >= 2 && s.papers.busiestMonth !== null,
  async render(el, s, k) {
    const by = s.papers.byMonth;
    const max = Math.max(...by);
    const busiest = s.papers.busiestMonth!;
    const dated = by.reduce((a, b) => a + b, 0);
    const first = s.papers.firstDate ? `${Number(s.papers.firstDate.slice(8, 10))} ${MONTHS[Number(s.papers.firstDate.slice(5, 7)) - 1]}` : null;
    el.innerHTML = `
      ${stage('STAGE 2')}
      <h2 class="reveal" style="--i:1">SPEEDRUN SPLITS</h2>
      <p class="sub reveal" style="--i:2">YOUR ${s.year} PAPERS, MONTH BY MONTH</p>
      <div class="chart months">
        ${by
          .map(
            (v, i) => `
          <div class="col" style="--h:${(v / max) * 100}%;--i:${i}">
            <span class="v">${v || ''}</span>
            <div class="bar ${i === busiest ? 'hot' : ''}"></div>
            <span class="lbl">${MONTHS[i][0]}</span>
          </div>`,
          )
          .join('')}
      </div>
      <p class="body reveal" style="--i:5">Busiest month: <b>${MONTHS_LONG[busiest]}</b> with ${max} ${plural(max, 'paper', 'papers')}</p>
      ${first ? `<p class="body reveal" style="--i:6">First coin of the year: <b>${first}</b></p>` : ''}
      ${dated < s.papers.count ? `<p class="fine reveal" style="--i:7">${s.papers.count - dated} without an exact date not shown</p>` : ''}`;
    for (let i = 0; i < 12; i++) {
      await wait(110, k.signal);
      if (by[i]) k.sfx.tick();
    }
  },
};

const combo: SlideDef = {
  id: 'combo',
  theme: 'pink',
  duration: 8000,
  async render(el, s, k) {
    const c = s.citations;
    const max = Math.max(1, ...c.history.map((h) => h.count));
    const ratio = c.prevYear > 0 ? c.thisYear / c.prevYear : null;
    const badge = c.isPersonalBest
      ? 'NEW PERSONAL BEST!'
      : ratio && ratio > 1.05
        ? `COMBO ×${ratio.toFixed(1)} VS ${s.year - 1}`
        : `${fmt(c.lifetime)} CITATIONS ALL TIME`;
    el.innerHTML = `
      ${stage('STAGE 3')}
      <h2 class="reveal" style="--i:1">COMBO METER</h2>
      <div class="mega" data-n>0</div>
      <p class="sub reveal" style="--i:2">TIMES YOUR WORK WAS CITED IN ${s.year}</p>
      <div class="chart history">
        ${c.history
          .map(
            (h, i) => `
          <div class="col" style="--h:${(h.count / max) * 100}%;--i:${i}">
            <div class="bar ${h.year === s.year ? 'hot' : ''}"></div>
            <span class="lbl">'${String(h.year).slice(2)}</span>
          </div>`,
          )
          .join('')}
      </div>
      <p class="badge" data-badge>${badge}</p>
      ${isCurrentYear(s) ? `<p class="fine reveal" style="--i:6">* ${s.year} is still in progress</p>` : ''}`;
    await wait(400, k.signal);
    await countUp($(el, '[data-n]'), c.thisYear, k.signal, { ms: 1800, onTick: () => k.sfx.tick() });
    $(el, '[data-badge]').classList.add('show');
    if (c.isPersonalBest) {
      k.sfx.powerUp();
      k.burst(0.5, 0.3);
    } else {
      k.sfx.select();
    }
  },
};

const boss: SlideDef = {
  id: 'boss',
  theme: 'red',
  duration: 9000,
  sun: false,
  when: (s) => !!s.topTrack,
  async render(el, s, k) {
    const t = s.topTrack!;
    el.innerHTML = `
      ${stage('BOSS LEVEL')}
      <h2 class="reveal" style="--i:1">BOSS PAPER</h2>
      <p class="sub reveal" style="--i:2">YOUR MOST-HIT PAPER IN ${s.year}</p>
      <div class="boss-wrap"><div class="defeated">K.O.!</div></div>
      <div class="hp reveal" style="--i:3"><span>HP</span><div class="hp-bar"><i></i></div></div>
      <div class="hits reveal" style="--i:3"><b data-n>0</b> HITS IN ${s.year}</div>
      <p class="paper-title reveal" style="--i:4">“${esc(truncate(t.title, 120))}”</p>
      <p class="meta reveal" style="--i:5">${t.venue ? `${esc(truncate(t.venue, 48))} · ` : ''}${t.year}
        ${t.year === s.year ? '<span class="chip">NEW RELEASE</span>' : ''}
        ${t.topPercent ? `<span class="chip hot">TOP ${t.topPercent}%</span>` : ''}</p>
      <p class="fine reveal" style="--i:6">${fmt(t.citations)} citations all time</p>`;
    const bossSprite = spriteEl('boss', 'boss');
    $(el, '.boss-wrap').prepend(bossSprite);
    const bar = $(el, '.hp-bar > i');
    await wait(1000, k.signal);
    const total = t.citationsThisYear;
    await countUp($(el, '[data-n]'), total, k.signal, {
      ms: 2200,
      frames: Math.min(18, Math.max(1, total)),
      onTick: (v) => {
        k.sfx.hit();
        bar.style.width = `${100 - (v / total) * 100}%`;
        pop(bossSprite);
      },
    });
    await wait(250, k.signal);
    bossSprite.classList.add('dead');
    $(el, '.defeated').classList.add('show');
    k.sfx.boom();
    k.shake();
    k.burst(0.5, 0.33, ['#ff3b3b', '#ff9f1c', '#ffe94d', '#f4f1ff'], 90);
  },
};

const highScores: SlideDef = {
  id: 'highscores',
  theme: 'cyan',
  duration: 9000,
  when: (s) => s.highScores.length > 0,
  async render(el, s, k) {
    const allZero = s.highScores.every((p) => p.citations === 0);
    el.innerHTML = `
      ${stage('HALL OF FAME')}
      <h2 class="reveal" style="--i:1">HIGH SCORES</h2>
      <p class="sub reveal" style="--i:2">YOUR ${s.year} PAPERS, RANKED BY CITATIONS</p>
      <div class="hs-head reveal" style="--i:3"><span>RANK</span><span>SCORE</span><span>PAPER</span></div>
      <ol class="hiscore">
        ${s.highScores
          .map(
            (p, i) => `
          <li class="row r${i + 1}">
            <span class="rank">${RANKS[i]}</span>
            <span class="pts">${String(p.citations).padStart(5, '0')}</span>
            <span class="name">${esc(truncate(p.title, 64))}${p.topPercent ? ` <em>★TOP ${p.topPercent}%</em>` : ''}</span>
          </li>`,
          )
          .join('')}
      </ol>
      ${
        allZero
          ? `<p class="fine reveal" style="--i:6">Fresh releases: the citations are still loading…</p>`
          : s.papers.topPercentHits
            ? `<p class="badge show reveal" style="--i:6">★ ${s.papers.topPercentHits} IN THE TOP 10% FOR THEIR FIELD</p>`
            : ''
      }`;
    await wait(700, k.signal);
    for (const row of el.querySelectorAll<HTMLElement>('.row')) {
      row.classList.add('in');
      k.sfx.blip();
      await wait(320, k.signal);
    }
    el.querySelector('.r1 .rank')?.classList.add('blink');
  },
};

const coop: SlideDef = {
  id: 'coop',
  theme: 'purple',
  duration: 8500,
  when: (s) => s.papers.count > 0,
  async render(el, s, k) {
    const c = s.coop;
    if (c.uniqueCoauthors === 0) {
      el.innerHTML = `
        ${stage('SINGLE PLAYER')}
        <h2 class="reveal" style="--i:1">SOLO RUN</h2>
        <div class="hero reveal" style="--i:2"></div>
        <p class="body reveal" style="--i:3">You played every level of ${s.year} alone.</p>
        <p class="sub reveal" style="--i:4">RESPECT.</p>`;
      $(el, '.hero').append(spriteEl('moon', 'bob'));
      return;
    }
    el.innerHTML = `
      ${stage('MULTIPLAYER')}
      <div class="banner">PLAYER 2 HAS JOINED!</div>
      <h2 class="reveal" style="--i:1">CO-OP MODE</h2>
      <div class="mega" data-n>0</div>
      <p class="sub reveal" style="--i:2">${plural(c.uniqueCoauthors, 'CO-AUTHOR')} JOINED YOUR PARTY</p>
      ${c.newCoauthors ? `<p class="delta reveal" style="--i:3"><span class="up">+${c.newCoauthors}</span> NEW VS ${s.year - 1}</p>` : ''}
      <p class="label reveal" style="--i:4">TOP CO-OP PARTNERS</p>
      <ol class="roster">
        ${c.top
          .slice(0, 4)
          .map(
            (p, i) => `
          <li style="--i:${i + 5}" class="reveal">
            <span class="ptag p${i + 2}">P${i + 2}</span>
            <span class="pname">${esc(truncate(p.name, 24))}</span>
            <span class="pcount">×${p.count}</span>
          </li>`,
          )
          .join('')}
      </ol>
      <p class="fine reveal" style="--i:9">Avg party size ${c.avgTeamSize.toFixed(1)} · biggest raid ${c.biggestTeam} players</p>`;
    k.sfx.select();
    await wait(900, k.signal);
    await countUp($(el, '[data-n]'), c.uniqueCoauthors, k.signal, { ms: 1400, onTick: () => k.sfx.tick() });
  },
};

const worlds: SlideDef = {
  id: 'worlds',
  theme: 'green',
  duration: 7500,
  when: (s) => s.coop.countries.length >= 2,
  async render(el, s, k) {
    const cs = s.coop.countries;
    const shown = cs.slice(0, 30);
    el.innerHTML = `
      ${stage('WORLD MAP')}
      <h2 class="reveal" style="--i:1">COUNTRIES UNLOCKED</h2>
      <div class="hero reveal" style="--i:2"></div>
      <div class="mega" data-n>0</div>
      <p class="sub reveal" style="--i:3">COUNTRIES IN YOUR PARTY</p>
      <div class="tiles">
        ${shown.map((c) => `<span class="tile" title="${esc(regionName(c))}">${esc(c)}</span>`).join('')}
        ${cs.length > shown.length ? `<span class="tile more">+${cs.length - shown.length}</span>` : ''}
      </div>
      <p class="body reveal" style="--i:5">${fmt(s.coop.institutions)} ${plural(s.coop.institutions, 'institution', 'institutions')} teamed up with you</p>`;
    $(el, '.hero').append(spriteEl('globe', 'spin'));
    await wait(500, k.signal);
    await countUp($(el, '[data-n]'), cs.length, k.signal, { ms: 900 });
    for (const t of el.querySelectorAll<HTMLElement>('.tile')) {
      t.classList.add('in');
      k.sfx.tick();
      await wait(60, k.signal);
    }
  },
};

const zones: SlideDef = {
  id: 'zones',
  theme: 'orange',
  duration: 8000,
  when: (s) => s.topics.topics.length > 0,
  async render(el, s, k) {
    const t = s.topics;
    el.innerHTML = `
      ${stage('LEVEL SELECT')}
      <h2 class="reveal" style="--i:1">ZONES EXPLORED</h2>
      <p class="sub reveal" style="--i:2">${t.distinctTopics} ${plural(t.distinctTopics, 'TOPIC')} ACROSS ${t.fields.length} ${plural(t.fields.length, 'FIELD')}</p>
      <div class="zones">
        ${t.topics
          .slice(0, 4)
          .map(
            (z, i) => `
          <div class="zone" style="--i:${i}">
            <span class="wl">WORLD 1-${i + 1}</span>
            <span class="zn">${esc(truncate(z.name, 52))}</span>
            <span class="zc">×${z.count}</span>
          </div>`,
          )
          .join('')}
      </div>
      ${t.fields[0] ? `<p class="body reveal" style="--i:6">Home world: <b>${esc(t.fields[0].name)}</b></p>` : ''}`;
    await wait(500, k.signal);
    for (const z of el.querySelectorAll<HTMLElement>('.zone')) {
      z.classList.add('in');
      k.sfx.select();
      await wait(380, k.signal);
    }
  },
};

const powerUps: SlideDef = {
  id: 'powerups',
  theme: 'yellow',
  duration: 8500,
  when: (s) => s.papers.count > 0,
  async render(el, s, k) {
    const p = s.papers;
    const pct = Math.round(s.openAccess.ratio * 100);
    const items = [
      ['bolt', p.firstAuthor, 'LEAD PLAYER', 'first-author papers'],
      ['crown', p.lastAuthor, 'FINAL BOSS', 'last-author papers'],
      ['heart', p.corresponding, 'CAPTAIN', 'as corresponding author'],
      ['star', p.topPercentHits, 'TOP 10% HIT', 'field-normalised citations'],
      ['moon', p.solo, 'SOLO RUN', 'single-author papers'],
    ].filter(([, n]) => (n as number) > 0) as [string, number, string, string][];
    el.innerHTML = `
      ${stage('INVENTORY')}
      <h2 class="reveal" style="--i:1">POWER-UPS</h2>
      <div class="meter reveal" style="--i:2">
        <div class="meter-top"><span>FREE PLAY</span><b data-pct>0%</b></div>
        <div class="meter-bar"><i style="--w:${pct}%"></i></div>
        <p class="fine">${s.openAccess.count} of ${p.count} papers open access</p>
      </div>
      <ul class="inventory">
        ${items
          .map(
            ([sprite, n, label, desc]) => `
          <li data-sprite="${sprite}">
            <span class="slot"></span>
            <span class="qty">×${n}</span>
            <span class="what"><b>${label}</b><small>${desc}</small></span>
          </li>`,
          )
          .join('')}
      </ul>
      ${
        s.venues.top[0]
          ? `<p class="body reveal" style="--i:4">${s.venues.distinct} ${plural(s.venues.distinct, 'arena', 'arenas')} visited. Most played: <b>${esc(truncate(s.venues.top[0].name, 44))}</b></p>`
          : ''
      }`;
    for (const li of el.querySelectorAll<HTMLElement>('.inventory li')) li.querySelector('.slot')!.append(spriteEl(li.dataset.sprite!));
    await wait(500, k.signal);
    void countUp($(el, '[data-pct]'), pct, k.signal, { ms: 1200, format: (v) => `${v}%` }).catch(() => {});
    await wait(800, k.signal);
    for (const li of el.querySelectorAll<HTMLElement>('.inventory li')) {
      li.classList.add('in');
      k.sfx.select();
      await wait(420, k.signal);
    }
  },
};

const sheet: SlideDef = {
  id: 'character',
  theme: 'cyan',
  duration: 8500,
  async render(el, s, k) {
    const pl = s.player;
    const stats: [string, number, string][] = [
      ['LVL', pl.hIndex, 'h-index'],
      ['XP', pl.citedByCount, 'total citations'],
      ['ACH', pl.i10Index, 'i10-index'],
      ['RUNS', pl.worksCount, 'works'],
    ];
    if (pl.careerYears && pl.firstYear) stats.push(['TIME', pl.careerYears, `years since ${pl.firstYear}`]);
    el.innerHTML = `
      ${stage('STATUS SCREEN')}
      <h2 class="reveal" style="--i:1">CHARACTER SHEET</h2>
      <div class="char reveal" style="--i:2">
        <div class="char-sprite"></div>
        <div class="char-id">
          <b>${esc(pl.name)}</b>
          ${pl.institution ? `<span>${esc(pl.institution)}</span>` : ''}
          ${pl.orcid ? `<span>ORCID ${esc(pl.orcid)}</span>` : ''}
        </div>
      </div>
      <dl class="sheet">
        ${stats
          .map(
            ([k2, v, d], i) => `
          <div class="stat reveal" style="--i:${i + 3}">
            <dt>${k2}</dt><dd data-v="${v}">0</dd><span>${d}</span>
          </div>`,
          )
          .join('')}
      </dl>
      <p class="fine reveal" style="--i:9">Career totals from OpenAlex</p>`;
    $(el, '.char-sprite').append(spriteEl('player'));
    await wait(900, k.signal);
    const dds = [...el.querySelectorAll<HTMLElement>('dd')];
    await Promise.all(
      dds.map((dd, i) =>
        countUp(dd, Number(dd.dataset.v), k.signal, { ms: 1500, onTick: (_, f) => i === 0 && f % 2 === 0 && k.sfx.tick() }),
      ),
    );
    k.sfx.select();
  },
};

const archetype: SlideDef = {
  id: 'class',
  theme: 'pink',
  duration: 9000,
  async render(el, s, k) {
    const a = s.archetype;
    el.innerHTML = `
      ${stage('CLASS UNLOCKED')}
      <h2 class="reveal" style="--i:1">YOUR RESEARCHER CLASS</h2>
      <div class="class-sprite mystery"></div>
      <h1 class="class-title">? ? ?</h1>
      <p class="body tagline"></p>`;
    const wrap = $(el, '.class-sprite');
    wrap.append(spriteEl(a.sprite));
    await wait(1300, k.signal);
    await scramble($(el, '.class-title'), a.title, k.signal, 1300, () => k.sfx.tick());
    wrap.classList.remove('mystery');
    pop(wrap);
    k.sfx.fanfare();
    k.burst(0.5, 0.4, undefined, 100);
    await wait(500, k.signal);
    await typeOut($(el, '.tagline'), a.tagline, k.signal, 45);
  },
};

const finale: SlideDef = {
  id: 'final',
  theme: 'purple',
  duration: 0,
  async render(el, s, k: Kit) {
    el.innerHTML = `
      <h2 class="clear">STAGE CLEAR!</h2>
      <p class="sub">${esc(s.player.name)} · ${s.year}</p>
      <div class="final-score"><span>FINAL SCORE</span><b data-score>00000000</b></div>
      <div class="summary">
        <div><b>${fmt(s.papers.count)}</b><span>${plural(s.papers.count, 'PAPER')}</span></div>
        <div><b>${fmt(s.citations.thisYear)}</b><span>CITED IN ${s.year}</span></div>
        <div><b>${fmt(s.coop.uniqueCoauthors)}</b><span>CO-AUTHORS</span></div>
        <div><b>${fmt(s.coop.countries.length)}</b><span>${plural(s.coop.countries.length, 'COUNTRY', 'COUNTRIES')}</span></div>
      </div>
      <div class="class-line"><span class="mini"></span>${esc(s.archetype.title)}</div>
      <div class="actions">
        <button class="btn" data-act="card">SAVE CARD</button>
        <button class="btn alt" data-act="share">SHARE LINK</button>
        <button class="btn ghost" data-act="replay">REPLAY</button>
        <button class="btn ghost" data-act="new">NEW PLAYER</button>
      </div>
      <p class="continue">CONTINUE? <span data-cd>9</span></p>
      <p class="fine">Data: OpenAlex (CC0). The score is a toy, not a metric.</p>`;
    $(el, '.mini').append(spriteEl(s.archetype.sprite));

    el.querySelector('.actions')!.addEventListener('click', async (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (!act) return;
      k.sfx.select();
      if (act === 'card') {
        try {
          await downloadCard(s, k.actions.shareUrl);
          k.actions.toast('CARD SAVED!');
        } catch {
          k.actions.toast('COULD NOT SAVE CARD');
        }
      } else if (act === 'share') {
        const url = k.actions.shareUrl;
        const text = `My ${s.year} research year in review, arcade edition`;
        try {
          if (navigator.share) {
            await navigator.share({ title: 'Scholar Wrapped', text, url });
          } else {
            await navigator.clipboard.writeText(url);
            k.actions.toast('LINK COPIED!');
          }
        } catch (err) {
          if ((err as Error).name !== 'AbortError') k.actions.toast(url);
        }
      } else if (act === 'replay') k.actions.replay();
      else if (act === 'new') k.actions.exit();
    });

    k.sfx.fanfare();
    k.burst(0.3, 0.2);
    k.burst(0.7, 0.25);
    await countUp($(el, '[data-score]'), s.score, k.signal, {
      ms: 2000,
      frames: 30,
      format: (v) => String(v).padStart(8, '0'),
      onTick: (_, i) => i % 3 === 0 && k.sfx.tick(),
    });
    const cd = $(el, '[data-cd]');
    for (let i = 8; i >= 0; i--) {
      await wait(1000, k.signal);
      cd.textContent = String(i);
      k.sfx.blip();
    }
    $(el, '.continue').textContent = 'THANKS FOR PLAYING!';
  },
};

export const SLIDES: SlideDef[] = [
  ready,
  coins,
  splits,
  combo,
  boss,
  highScores,
  coop,
  worlds,
  zones,
  powerUps,
  sheet,
  archetype,
  finale,
];
