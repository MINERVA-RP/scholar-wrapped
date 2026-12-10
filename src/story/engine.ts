import type { WrappedStats } from '../data/types';
import { isAbort } from '../fx/anim';
import { sound, type Sound } from '../fx/audio';
import type { Backdrop } from '../fx/background';

export const THEMES: Record<string, string> = {
  cyan: '#29f0ff',
  pink: '#ff2e88',
  yellow: '#ffe94d',
  green: '#5dff7a',
  orange: '#ff9f1c',
  purple: '#9b5cff',
  red: '#ff3b3b',
};

export interface StoryActions {
  replay(): void;
  exit(): void;
  shareUrl: string;
  share(): void;
  toast(msg: string): void;
}

/** Everything a slide may use while it plays. */
export interface Kit {
  signal: AbortSignal;
  sfx: Sound;
  burst: Backdrop['burst'];
  shake(): void;
  actions: StoryActions;
}

export interface SlideDef {
  id: string;
  theme: keyof typeof THEMES;
  /** Milliseconds before auto-advancing. 0 = stay until the player moves on. */
  duration: number;
  sun?: boolean;
  when?: (s: WrappedStats) => boolean;
  render: (el: HTMLElement, s: WrappedStats, kit: Kit) => void | Promise<void>;
}

const HOLD_MS = 220;

/**
 * A "stories" style player: segmented progress bar, tap right/left to move,
 * hold to pause, keyboard shortcuts, auto-advance.
 */
export class Story {
  private root: HTMLElement;
  private stage: HTMLElement;
  private fills: HTMLElement[] = [];
  private slides: SlideDef[];
  private index = -1;
  private elapsed = 0;
  private paused = false;
  private hidden = false;
  private raf = 0;
  private last = 0;
  private controller: AbortController | null = null;
  private holdTimer: number | null = null;
  private holding = false;
  private downAt: { x: number; t: number } | null = null;
  private cleanup: (() => void)[] = [];

  constructor(
    host: HTMLElement,
    allSlides: SlideDef[],
    private stats: WrappedStats,
    private backdrop: Backdrop,
    private actions: StoryActions,
  ) {
    this.slides = allSlides.filter((s) => !s.when || s.when(stats));

    this.root = document.createElement('div');
    this.root.className = 'story';
    this.root.innerHTML = `
      <div class="progress" aria-hidden="true">${this.slides.map(() => '<div class="seg"><i></i></div>').join('')}</div>
      <button class="story-close icon-btn" aria-label="Exit to title screen" title="Exit (Esc)">✕</button>
      <div class="stage-host" aria-live="polite"></div>
      <div class="paused-badge" aria-hidden="true">PAUSED</div>
      <div class="tap-hint" aria-hidden="true">TAP ▶ · HOLD ❚❚</div>`;
    this.stage = this.root.querySelector('.stage-host')!;
    this.fills = [...this.root.querySelectorAll<HTMLElement>('.seg > i')];
    host.append(this.root);

    this.root.querySelector('.story-close')!.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.back();
      this.actions.exit();
    });
    this.bind();
    sound.startMusic();
    this.go(0);
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  private bind() {
    const isUi = (e: Event) => !!(e.target as HTMLElement).closest('button, a, input, select, .no-nav');

    const down = (e: PointerEvent) => {
      if (isUi(e) || e.button > 0) return;
      this.downAt = { x: e.clientX, t: performance.now() };
      this.holdTimer = window.setTimeout(() => {
        this.holding = true;
        this.setPaused(true);
      }, HOLD_MS);
    };
    const up = (e: PointerEvent) => {
      if (this.holdTimer) clearTimeout(this.holdTimer);
      this.holdTimer = null;
      if (!this.downAt) return;
      const start = this.downAt;
      this.downAt = null;
      if (this.holding) {
        this.holding = false;
        this.setPaused(false);
        return;
      }
      if (isUi(e)) return;
      const r = this.root.getBoundingClientRect();
      if (start.x - r.left < r.width * 0.3) this.prev();
      else this.next();
    };
    const cancel = () => {
      if (this.holdTimer) clearTimeout(this.holdTimer);
      this.downAt = null;
      if (this.holding) {
        this.holding = false;
        this.setPaused(false);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (document.querySelector('.overlay:not([hidden])')) return;
      switch (e.key) {
        case 'ArrowRight':
        case 'Enter':
          if ((e.target as HTMLElement).closest('button')) return;
          e.preventDefault();
          this.next();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          this.prev();
          break;
        case ' ':
          e.preventDefault();
          this.setPaused(!this.paused);
          break;
        case 'm':
        case 'M':
          sound.toggle();
          break;
        case 'Escape':
          this.actions.exit();
          break;
      }
    };
    const vis = () => {
      this.hidden = document.hidden;
    };
    const ctxMenu = (e: Event) => e.preventDefault();

    this.root.addEventListener('pointerdown', down);
    this.root.addEventListener('pointerup', up);
    this.root.addEventListener('pointercancel', cancel);
    this.root.addEventListener('pointerleave', cancel);
    this.root.addEventListener('contextmenu', ctxMenu);
    window.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', vis);
    this.cleanup.push(
      () => window.removeEventListener('keydown', key),
      () => document.removeEventListener('visibilitychange', vis),
    );
  }

  private setPaused(p: boolean) {
    this.paused = p;
    this.root.classList.toggle('is-paused', p);
  }

  private tick(now: number) {
    const dt = now - this.last;
    this.last = now;
    const slide = this.slides[this.index];
    if (slide && slide.duration > 0 && !this.paused && !this.hidden) {
      this.elapsed += dt;
      const p = Math.min(1, this.elapsed / slide.duration);
      // Quantise for a chunky, pixel-stepped fill.
      this.fills[this.index].style.width = `${Math.floor(p * 24) / 0.24}%`;
      if (p >= 1) this.next();
    }
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  next() {
    if (this.index < this.slides.length - 1) this.go(this.index + 1);
  }

  prev() {
    this.go(Math.max(0, this.index - 1));
  }

  go(i: number) {
    this.controller?.abort();
    this.controller = new AbortController();
    const first = this.index === -1;
    this.index = i;
    this.elapsed = 0;
    this.setPaused(false);
    this.fills.forEach((f, k) => (f.style.width = k < i ? '100%' : '0%'));
    if (i === this.slides.length - 1) this.fills[i].style.width = '100%';
    if (!first) sound.whoosh();
    if (i > 0) this.root.classList.add('hint-done');

    const def = this.slides[i];
    this.backdrop.setTheme(THEMES[def.theme], def.sun ?? true);
    const el = document.createElement('section');
    el.className = `slide slide-${def.id}`;
    el.dataset.theme = def.theme;
    this.stage.replaceChildren(el);

    const kit: Kit = {
      signal: this.controller.signal,
      sfx: sound,
      burst: (...args) => this.backdrop.burst(...args),
      shake: () => {
        this.root.classList.remove('shake');
        void this.root.offsetWidth;
        this.root.classList.add('shake');
      },
      actions: this.actions,
    };
    Promise.resolve()
      .then(() => def.render(el, this.stats, kit))
      .catch((err) => {
        if (!isAbort(err)) console.error(`slide ${def.id} failed`, err);
      });
  }

  restart() {
    this.go(0);
  }

  destroy() {
    this.controller?.abort();
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((fn) => fn());
    sound.stopMusic();
    this.root.remove();
  }
}
