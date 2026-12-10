import '@fontsource/press-start-2p/400.css';
import '@fontsource/vt323/400.css';
import './styles/main.css';

import { fetchBundle, findPlayers, getApiKey, getAuthor, OpenAlexError, setApiKey, shortId } from './api/openalex';
import { demoBundle } from './data/demo';
import { affiliationOptions, matchAffiliation, type AffiliationOption } from './data/search';
import { computeStats } from './data/stats';
import type { RawAuthor, Scope, WrappedStats } from './data/types';
import { esc, fmt, isAbort, truncate } from './fx/anim';
import { sound } from './fx/audio';
import { Backdrop } from './fx/background';
import { spriteEl } from './fx/sprites';
import { Story } from './story/engine';
import { SLIDES } from './story/slides';

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

const REPO = __REPO_URL__;
const app = document.getElementById('app')!;
// The crawlable about text ships in index.html; keep it for the HOW IT WORKS modal.
const aboutArticle = document.getElementById('about');
aboutArticle?.remove();
app.innerHTML = `
  <main class="cabinet crt" id="cabinet">
    <div class="screen-host"></div>
    <div class="hud">
      <button class="icon-btn fs-btn" aria-label="Toggle fullscreen" title="Fullscreen (F)" hidden><svg viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M0 0h3v1H1v2H0zM4 0h3v3H6V1H4zM0 4h1v2h2v1H0zM6 4h1v3H4V6h2z"/></svg></button>
      <button class="icon-btn sound-btn" aria-label="Toggle sound" title="Sound (M)">♪</button>
    </div>
    <div class="overlay" hidden><div class="modal-box" role="dialog" aria-modal="true"></div></div>
    <div class="toast" role="status" aria-live="polite"></div>
    <div class="rotate-hint" aria-hidden="true"><div class="rot-phone"></div><p>ROTATE YOUR DEVICE</p><p class="fine">Best played in portrait</p></div>
  </main>`;

const cabinet = document.getElementById('cabinet')!;
const host = cabinet.querySelector<HTMLElement>('.screen-host')!;
const overlay = cabinet.querySelector<HTMLElement>('.overlay')!;
const modal = cabinet.querySelector<HTMLElement>('.modal-box')!;
const toastEl = cabinet.querySelector<HTMLElement>('.toast')!;
const soundBtn = cabinet.querySelector<HTMLButtonElement>('.sound-btn')!;
const fsBtn = cabinet.querySelector<HTMLButtonElement>('.fs-btn')!;
const backdrop = new Backdrop(cabinet);

const NOW = new Date();
const THIS_YEAR = NOW.getFullYear();
// Wrapped season starts in November; before that, default to last year.
const DEFAULT_YEAR = NOW.getMonth() >= 10 ? THIS_YEAR : THIS_YEAR - 1;
const MIN_YEAR = THIS_YEAR - 40;

type Pick = { kind: 'author'; author: RawAuthor; scope?: Scope } | { kind: 'demo' };

let picked: Pick | null = null;
let year = DEFAULT_YEAR;
let story: Story | null = null;
let credits = 0;
let searchCtl: AbortController | null = null;

const TIPS = [
  'TIP: tap the right side to skip, the left side to go back. Hold to pause.',
  'TIP: press M to mute. Arrow keys work too.',
  'TIP: all data comes from OpenAlex, a free and open catalogue of research.',
  'TIP: profile looks wrong? You can fix your author record at openalex.org.',
  'TIP: search by ORCID for an exact match.',
  'TIP: save your card at the end and share it.',
];

// ---------------------------------------------------------------------------
// Sound button, credits, toast
// ---------------------------------------------------------------------------

function renderSoundBtn() {
  soundBtn.classList.toggle('muted', sound.muted);
  soundBtn.setAttribute('aria-pressed', String(!sound.muted));
  soundBtn.title = sound.muted ? 'Sound off (M)' : 'Sound on (M)';
}
sound.onChange(renderSoundBtn);
renderSoundBtn();
soundBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.unlock();
  sound.toggle();
  if (!sound.muted) sound.blip();
});

// Real browser fullscreen, where supported (not on iPhone Safari).
function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}
if (document.fullscreenEnabled) {
  fsBtn.hidden = false;
  fsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sound.blip();
    toggleFullscreen();
  });
  document.addEventListener('fullscreenchange', () => {
    fsBtn.setAttribute('aria-pressed', String(!!document.fullscreenElement));
  });
}

function addCredit() {
  sound.unlock();
  credits = Math.min(99, credits + 1);
  sound.coin();
  const c = host.querySelector('[data-credits]');
  if (c) c.textContent = String(credits).padStart(2, '0');
  const insert = host.querySelector<HTMLElement>('.insert');
  if (insert) {
    insert.textContent = 'PLAYER 1 READY';
    insert.classList.remove('blink');
  }
}

// The first interaction anywhere "inserts a coin" (and unlocks audio). Uses
// pointerup because mobile browsers only allow audio after a tap ends.
const firstGesture = () => {
  if (credits === 0) addCredit();
  window.removeEventListener('pointerup', firstGesture);
  window.removeEventListener('keydown', firstGesture);
};
window.addEventListener('pointerup', firstGesture);
window.addEventListener('keydown', firstGesture);

window.addEventListener('keydown', (e) => {
  const typing = !!(e.target as HTMLElement).closest('input, textarea');
  if (!story && (e.key === 'm' || e.key === 'M') && !typing) sound.toggle();
  if ((e.key === 'f' || e.key === 'F') && !typing && document.fullscreenEnabled) toggleFullscreen();
  if (e.key === 'Escape' && !overlay.hidden) {
    // Close the modal only; don't let the story also treat Esc as "exit".
    e.preventDefault();
    e.stopImmediatePropagation();
    closeModal();
  }
});

let toastTimer = 0;
function toast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2400);
}

// ---------------------------------------------------------------------------
// Modals
// ---------------------------------------------------------------------------

let lastFocus: HTMLElement | null = null;

function openModal(html: string, label: string): HTMLElement {
  lastFocus = document.activeElement as HTMLElement | null;
  modal.innerHTML = html;
  modal.setAttribute('aria-label', label);
  overlay.hidden = false;
  modal.querySelector<HTMLElement>('input, button')?.focus();
  return modal;
}

function closeModal() {
  overlay.hidden = true;
  modal.innerHTML = '';
  lastFocus?.focus();
}

overlay.addEventListener('pointerdown', (e) => {
  if (e.target === overlay) closeModal();
});

function openKeyModal(onSaved?: () => void) {
  const current = getApiKey();
  const m = openModal(
    `
    <h3>OPENALEX API KEY</h3>
    <p>Optional. Without a key, OpenAlex gives every network a small free daily budget, which covers dozens of wraps.
       A free key raises that tenfold.</p>
    <p>Your key stays in this browser and is only ever sent to api.openalex.org.</p>
    <input type="password" name="key" placeholder="Paste your key" value="${esc(current ?? '')}" autocomplete="off" spellcheck="false" aria-label="OpenAlex API key">
    <p><a href="https://openalex.org/settings/api" target="_blank" rel="noopener">Get a free key at openalex.org →</a></p>
    <div class="row">
      ${current ? '<button class="btn ghost" data-act="clear">REMOVE</button>' : ''}
      <button class="btn ghost" data-act="close">CANCEL</button>
      <button class="btn" data-act="save">SAVE</button>
    </div>`,
    'OpenAlex API key',
  );
  const input = m.querySelector<HTMLInputElement>('input')!;
  m.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    sound.select();
    if (act === 'save') {
      setApiKey(input.value);
      toast(input.value.trim() ? 'KEY SAVED' : 'KEY REMOVED');
      closeModal();
      onSaved?.();
    } else if (act === 'clear') {
      setApiKey(null);
      toast('KEY REMOVED');
      closeModal();
    } else closeModal();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') m.querySelector<HTMLElement>('[data-act="save"]')!.click();
  });
}

function openAbout() {
  const m = openModal(
    `
    <div class="about-copy"></div>
    <h3>CONTROLS</h3>
    <ul>
      <li>Tap right / <kbd>→</kbd>: next. Tap left / <kbd>←</kbd>: back.</li>
      <li>Hold / <kbd>SPACE</kbd>: pause. <kbd>M</kbd>: sound. <kbd>F</kbd>: fullscreen. <kbd>ESC</kbd>: exit.</li>
    </ul>
    <div class="row"><button class="btn" data-act="close">GOT IT</button></div>`,
    'How it works',
  );
  if (aboutArticle) {
    const copy = aboutArticle.cloneNode(true) as HTMLElement;
    copy.removeAttribute('id');
    copy.className = '';
    copy.querySelectorAll('a').forEach((a) => {
      a.target = '_blank';
      a.rel = 'noopener';
    });
    m.querySelector('.about-copy')!.append(copy);
  }
  m.querySelector('[data-act="close"]')!.addEventListener('click', () => {
    sound.select();
    closeModal();
  });
}

/** Copy text; falls back to a selection + execCommand where the Clipboard API is unavailable (e.g. http). */
async function copyText(text: string, field?: HTMLInputElement): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  const el = field ?? document.createElement('input');
  if (!field) {
    el.value = text;
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(el);
  }
  const wasReadOnly = el.readOnly;
  el.readOnly = false;
  el.focus();
  el.select();
  el.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  el.readOnly = wasReadOnly;
  if (!field) el.remove();
  return ok;
}

/** A share panel that stays open: the link, a copy button, and quick share targets. */
function openShare(url: string, text: string) {
  const enc = encodeURIComponent;
  const m = openModal(
    `
    <h3>SHARE YOUR RUN</h3>
    <p>Anyone with this link can replay this wrap.</p>
    <div class="share-row">
      <input class="share-url" type="text" readonly value="${esc(url)}" aria-label="Share link">
      <button class="btn" data-act="copy">COPY</button>
    </div>
    <p class="status copy-status" aria-live="polite"></p>
    <div class="share-targets">
      ${'share' in navigator ? '<button class="btn alt" data-act="native">SHARE…</button>' : ''}
      <a class="btn ghost" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}">LINKEDIN</a>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://bsky.app/intent/compose?text=${enc(`${text} ${url}`)}">BLUESKY</a>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}">X</a>
      <a class="btn ghost" href="mailto:?subject=${enc('My Scholar Wrapped')}&body=${enc(`${text}\n${url}`)}">EMAIL</a>
    </div>
    <div class="row"><button class="btn ghost" data-act="close">CLOSE</button></div>`,
    'Share link',
  );
  const field = m.querySelector<HTMLInputElement>('.share-url')!;
  const status = m.querySelector<HTMLElement>('.copy-status')!;
  const copyBtn = m.querySelector<HTMLButtonElement>('[data-act="copy"]')!;
  field.addEventListener('focus', () => field.select());
  field.addEventListener('click', () => field.select());
  copyBtn.focus();
  m.addEventListener('click', async (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'copy') {
      const ok = await copyText(url, field);
      sound.coin();
      copyBtn.textContent = ok ? 'COPIED!' : 'COPY';
      status.textContent = ok ? 'LINK COPIED TO CLIPBOARD.' : 'SELECT THE LINK ABOVE AND COPY IT.';
      status.classList.toggle('ok', ok);
      if (!ok) field.select();
    } else if (act === 'native') {
      try {
        await navigator.share({ title: 'Scholar Wrapped', text, url });
      } catch {
        /* cancelled */
      }
    } else if (act === 'close') {
      sound.select();
      closeModal();
    }
  });
}

// ---------------------------------------------------------------------------
// URL state
// ---------------------------------------------------------------------------

function baseUrl() {
  return `${location.origin}${location.pathname}`;
}

function shareUrlFor(p: Pick, y: number) {
  if (p.kind === 'demo') return `${baseUrl()}?demo=1&year=${y}`;
  const inst = p.scope ? `&inst=${shortId(p.scope.id)}` : '';
  return `${baseUrl()}?author=${shortId(p.author.id)}&year=${y}${inst}`;
}

const DEFAULT_TITLE = document.title;

function syncUrl() {
  const url = picked ? shareUrlFor(picked, year) : baseUrl();
  history.replaceState(null, '', url);
  document.title =
    picked?.kind === 'author'
      ? `${picked.author.display_name} · ${year} · Scholar Wrapped`
      : picked?.kind === 'demo'
        ? `Demo player · ${year} · Scholar Wrapped`
        : DEFAULT_TITLE;
}

function yearSpan(o: AffiliationOption) {
  if (!o.years.length) return 'current';
  const lo = Math.min(...o.years);
  const hi = Math.max(...o.years);
  return lo === hi ? String(hi) : `${lo}–${hi}`;
}

// ---------------------------------------------------------------------------
// Title screen
// ---------------------------------------------------------------------------

function authorLine(a: RawAuthor) {
  const inst = a.last_known_institutions?.[0];
  const where = inst?.display_name ? `${inst.display_name}${inst.country_code ? ` · ${inst.country_code}` : ''}` : 'Institution unknown';
  return esc(truncate(where, 60));
}

function authorStats(a: RawAuthor) {
  const topic = a.topics?.[0]?.display_name;
  return `${fmt(a.works_count)} WORKS · ${fmt(a.cited_by_count)} CITES · H ${a.summary_stats?.h_index ?? '?'}${
    topic ? `<br>${esc(truncate(topic.toUpperCase(), 44))}` : ''
  }`;
}

function showTitle() {
  story?.destroy();
  story = null;
  cabinet.classList.remove('in-story');
  backdrop.setTheme('#9b5cff', false);

  host.innerHTML = `
    <section class="screen title-screen">
      <div class="top-row"><span>1UP</span><span>CREDIT <b data-credits>${String(credits).padStart(2, '0')}</b></span></div>
      <div class="title-col title-brand">
        <h1 class="logo" aria-label="Scholar Wrapped"><span class="l1">SCHOLAR</span><span class="l2">WRAPPED</span></h1>
        <p class="tag">YOUR RESEARCH YEAR · ARCADE EDITION</p>
        <div class="hero-row" aria-hidden="true"></div>
        <button class="insert ${credits ? '' : 'blink'}">${credits ? 'PLAYER 1 READY' : 'INSERT COIN'}</button>
      </div>

      <div class="title-col title-play">
      <div class="panel">
        <form class="search" autocomplete="off">
          <label for="q">ENTER PLAYER</label>
          <div class="search-row">
            <input id="q" name="q" type="search" placeholder="Name, ORCID or OpenAlex ID" required spellcheck="false" enterkeyhint="search" autocapitalize="words">
            <button class="btn" type="submit">FIND</button>
          </div>
        </form>
        <p class="status search-status" aria-live="polite">TIP: COMMON NAME? ADD A COMMA AND YOUR INSTITUTION, E.G. "JANE DOE, MANCHESTER".</p>
        <div class="results" role="listbox" aria-label="Matching researchers"></div>
        <div class="picked" hidden>
          <label class="scope-row" hidden>
            <span class="status">COUNT PAPERS FROM</span>
            <select class="scope-select"></select>
            <span class="fine scope-note">Pick one institution if this profile mixes several people.</span>
          </label>
          <div class="picked-row">
            <div>
              <div class="status">LEVEL (YEAR)</div>
              <div class="year-select">
                <button type="button" data-y="-1" aria-label="Previous year">◀</button>
                <span class="year" aria-live="polite">${year}</span>
                <button type="button" data-y="1" aria-label="Next year">▶</button>
              </div>
            </div>
            <button class="btn pink start" type="button">PRESS START</button>
          </div>
        </div>
      </div>

      <button class="link demo" type="button">NO ACCOUNT? TRY THE DEMO PLAYER</button>
      </div>

      <footer class="foot">
        <div class="foot-links">
          <button class="link about" type="button">HOW IT WORKS</button>
          <button class="link key" type="button">API KEY</button>
          <a class="link" href="https://openalex.org" target="_blank" rel="noopener">DATA: OPENALEX</a>
          <a class="link" href="${REPO}" target="_blank" rel="noopener">SOURCE CODE</a>
        </div>
        <p class="credit">MADE BY <a href="https://nenuadrian.com" target="_blank" rel="noopener">ADRIAN MIRCEA NENU</a> &amp; CLAUDE</p>
      </footer>
    </section>`;

  const screen = host.querySelector<HTMLElement>('.title-screen')!;
  const heroRow = screen.querySelector('.hero-row')!;
  const coin = spriteEl('coin');
  heroRow.append(spriteEl('player'), coin, spriteEl('boss'));
  coin.addEventListener('click', addCredit);
  screen.querySelector('.insert')!.addEventListener('click', addCredit);

  const form = screen.querySelector<HTMLFormElement>('form')!;
  const input = screen.querySelector<HTMLInputElement>('#q')!;
  const status = screen.querySelector<HTMLElement>('.search-status')!;
  const scopeRow = screen.querySelector<HTMLElement>('.scope-row')!;
  const scopeSelect = screen.querySelector<HTMLSelectElement>('.scope-select')!;
  let hint: string | null = null;
  const results = screen.querySelector<HTMLElement>('.results')!;
  const pickedEl = screen.querySelector<HTMLElement>('.picked')!;
  const yearEl = screen.querySelector<HTMLElement>('.year')!;
  const startBtn = screen.querySelector<HTMLButtonElement>('.start')!;

  const setStatus = (msg: string, err = false) => {
    status.innerHTML = msg;
    status.classList.toggle('err', err);
  };

  const renderYear = () => {
    yearEl.textContent = String(year);
    screen.querySelector<HTMLButtonElement>('[data-y="-1"]')!.disabled = year <= MIN_YEAR;
    screen.querySelector<HTMLButtonElement>('[data-y="1"]')!.disabled = year >= THIS_YEAR;
    if (picked) syncUrl();
  };

  const renderScope = (p: Pick) => {
    if (p.kind !== 'author') {
      scopeRow.hidden = true;
      return;
    }
    const opts = affiliationOptions(p.author);
    scopeRow.hidden = opts.length < 2;
    scopeSelect.innerHTML =
      `<option value="">ALL PAPERS ON THIS PROFILE</option>` +
      opts.map((o) => `<option value="${esc(o.id)}">${esc(truncate(o.name, 46))} (${yearSpan(o)})</option>`).join('');
    scopeSelect.value = p.scope ? shortId(p.scope.id) : '';
    scopeSelect.onchange = () => {
      const o = opts.find((x) => x.id === scopeSelect.value);
      if (picked?.kind === 'author') picked.scope = o ? { id: o.id, name: o.name } : undefined;
      sound.tick();
      syncUrl();
    };
  };

  const choose = (p: Pick, btn?: HTMLElement) => {
    picked = p;
    results.querySelectorAll('.result').forEach((r) => {
      r.classList.toggle('selected', r === btn);
      r.setAttribute('aria-selected', String(r === btn));
    });
    pickedEl.hidden = false;
    renderScope(p);
    renderYear();
    syncUrl();
  };

  const pickAuthor = (a: RawAuthor): Pick => {
    const m = matchAffiliation(a, hint);
    return { kind: 'author', author: a, scope: m ? { id: m.id, name: m.name } : undefined };
  };

  const renderResults = (authors: RawAuthor[]) => {
    results.innerHTML = authors
      .map(
        (a, i) => `
        <button class="result" type="button" role="option" aria-selected="false" data-i="${i}">
          <span class="rn">${esc(a.display_name)}</span>
          <span class="ri">${authorLine(a)}</span>
          ${(() => {
            const m = matchAffiliation(a, hint);
            return m ? `<span class="rm">✓ ${esc(truncate(m.name, 50))} (${yearSpan(m)})</span>` : '';
          })()}
          <span class="rs">${authorStats(a)}</span>
        </button>`,
      )
      .join('');
    results.querySelectorAll<HTMLElement>('.result').forEach((btn) =>
      btn.addEventListener('click', () => {
        sound.select();
        choose(pickAuthor(authors[Number(btn.dataset.i)]), btn);
        startBtn.focus({ preventScroll: true });
        pickedEl.scrollIntoView({ block: 'nearest' });
      }),
    );
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    sound.unlock();
    sound.blip();
    searchCtl?.abort();
    searchCtl = new AbortController();
    picked = null;
    pickedEl.hidden = true;
    results.innerHTML = '';
    setStatus('SEARCHING<span class="blink">…</span>');
    try {
      const found = await findPlayers(q, searchCtl.signal);
      const authors = found.authors;
      hint = found.hint;
      if (!authors.length) {
        setStatus('NO PLAYERS FOUND. TRY ANOTHER SPELLING OR AN ORCID.', true);
        return;
      }
      const matched = hint ? authors.filter((a) => matchAffiliation(a, hint)).length : 0;
      setStatus(
        authors.length === 1
          ? 'PLAYER FOUND!'
          : hint
            ? `${authors.length} PLAYERS FOUND · ${matched} LINKED TO "${esc(hint.toUpperCase())}" (SHOWN FIRST):`
            : `${authors.length} PLAYERS FOUND. SELECT YOURS:`,
      );
      renderResults(authors);
      if (authors.length === 1 || matched === 1) {
        const btn = results.querySelector<HTMLElement>('.result')!;
        choose(pickAuthor(authors[0]), btn);
      }
    } catch (err) {
      if (isAbort(err)) return;
      const e2 = err as OpenAlexError;
      setStatus(esc(e2.message).toUpperCase(), true);
      if (e2.kind === 'budget' || e2.kind === 'bad-key') {
        status.insertAdjacentHTML('beforeend', ' <button class="link key-inline" type="button">ADD API KEY</button>');
        status.querySelector('.key-inline')!.addEventListener('click', () => openKeyModal());
      }
    }
  });

  screen.querySelectorAll<HTMLButtonElement>('[data-y]').forEach((b) =>
    b.addEventListener('click', () => {
      year = Math.max(MIN_YEAR, Math.min(THIS_YEAR, year + Number(b.dataset.y)));
      sound.tick();
      renderYear();
    }),
  );

  startBtn.addEventListener('click', () => {
    if (picked) void play(picked, year);
  });

  screen.querySelector('.demo')!.addEventListener('click', () => {
    sound.unlock();
    void play({ kind: 'demo' }, year);
  });
  screen.querySelector('.about')!.addEventListener('click', () => {
    sound.select();
    openAbout();
  });
  screen.querySelector('.key')!.addEventListener('click', () => {
    sound.select();
    openKeyModal();
  });

  // Restore a selection (e.g. coming back from a story or from a shared link).
  if (picked?.kind === 'author') {
    renderResults([picked.author]);
    choose(picked, results.querySelector<HTMLElement>('.result')!);
    setStatus('READY TO PLAY:');
  } else if (picked?.kind === 'demo') {
    pickedEl.hidden = false;
    setStatus('DEMO PLAYER SELECTED.');
    renderYear();
  }
}

// ---------------------------------------------------------------------------
// Loading -> story
// ---------------------------------------------------------------------------

async function play(p: Pick, y: number) {
  sound.unlock();
  sound.select();
  picked = p;
  year = y;
  syncUrl();
  backdrop.setTheme('#ffe94d', false);

  host.innerHTML = `
    <section class="screen loading-screen">
      <h2 class="blink">LOADING</h2>
      <div class="pbar"><i></i></div>
      <p class="step">INSERTING CARTRIDGE…</p>
      <p class="tip">${TIPS[Math.floor(Math.random() * TIPS.length)]}</p>
    </section>`;
  const bar = host.querySelector<HTMLElement>('.pbar > i')!;
  const step = host.querySelector<HTMLElement>('.step')!;
  const started = performance.now();

  try {
    let stats: WrappedStats;
    if (p.kind === 'demo') {
      for (const [i, label] of ['LOADING PLAYER PROFILE', `COLLECTING ${y} COINS`, 'SCANNING HIGH SCORE TABLE'].entries()) {
        step.textContent = label;
        bar.style.width = `${((i + 1) / 3) * 100}%`;
        sound.tick();
        await new Promise((r) => setTimeout(r, 350));
      }
      stats = computeStats(demoBundle(y));
    } else {
      const bundle = await fetchBundle(
        p.author.id,
        y,
        (label, done, total) => {
          step.textContent = label;
          bar.style.width = `${(done / total) * 100}%`;
          sound.tick();
        },
        undefined,
        p.scope,
      );
      stats = computeStats(bundle);
    }
    bar.style.width = '100%';
    step.textContent = 'READY!';
    const elapsed = performance.now() - started;
    if (elapsed < 1100) await new Promise((r) => setTimeout(r, 1100 - elapsed));
    startStory(stats, p);
  } catch (err) {
    showError(err as Error, p, y);
  }
}

function startStory(stats: WrappedStats, p: Pick) {
  host.innerHTML = '';
  cabinet.classList.add('in-story');
  story = new Story(host, SLIDES, stats, backdrop, {
    replay: () => story?.restart(),
    exit: () => showTitle(),
    shareUrl: shareUrlFor(p, stats.year),
    share: () => openShare(shareUrlFor(p, stats.year), `My ${stats.year} research year in review, arcade edition 🕹️`),
    toast,
  });
}

function showError(err: Error, p: Pick, y: number) {
  const e = err instanceof OpenAlexError ? err : new OpenAlexError(err.message || 'Something went wrong.', 'http');
  const needsKey = e.kind === 'budget' || e.kind === 'bad-key';
  backdrop.setTheme('#ff9f1c', false);
  sound.back();
  host.innerHTML = `
    <section class="screen error-screen">
      <h2>${needsKey ? 'OUT OF CREDITS' : 'GAME OVER'}</h2>
      <p class="body">${esc(e.message)}</p>
      ${needsKey ? '<p class="fine">A free OpenAlex API key gives you your own daily budget.</p>' : ''}
      <div class="stack">
        <button class="btn" data-act="retry">CONTINUE? (RETRY)</button>
        ${needsKey ? '<button class="btn alt" data-act="key">ADD API KEY</button>' : ''}
        <button class="btn ghost" data-act="demo">PLAY DEMO</button>
        <button class="btn ghost" data-act="back">TITLE SCREEN</button>
      </div>
    </section>`;
  host.querySelector('.stack')!.addEventListener('click', (ev) => {
    const act = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'retry') void play(p, y);
    else if (act === 'key') openKeyModal(() => void play(p, y));
    else if (act === 'demo') void play({ kind: 'demo' }, y);
    else if (act === 'back') showTitle();
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function boot() {
  const params = new URLSearchParams(location.search);
  const y = Number(params.get('year'));
  if (Number.isInteger(y) && y >= MIN_YEAR && y <= THIS_YEAR) year = y;

  if (params.get('demo')) {
    picked = { kind: 'demo' };
    showTitle();
    return;
  }

  const id = params.get('author');
  showTitle();
  if (id) {
    const status = host.querySelector<HTMLElement>('.status');
    if (status) status.textContent = 'LOADING SHARED PLAYER…';
    try {
      const author = await getAuthor(id);
      const inst = params.get('inst');
      const opt = inst ? affiliationOptions(author).find((o) => o.id === shortId(inst)) : undefined;
      picked = { kind: 'author', author, scope: opt ? { id: opt.id, name: opt.name } : undefined };
      showTitle();
    } catch (err) {
      if (status) {
        status.textContent = `COULD NOT LOAD THAT PLAYER: ${(err as Error).message.toUpperCase()}`;
        status.classList.add('err');
      }
    }
  }
}

void boot();
