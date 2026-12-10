// Small cancellable animation helpers. Every helper takes an AbortSignal so a
// slide can be skipped mid-animation without leaving timers running.

export class Aborted extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

export const isAbort = (e: unknown) => (e as Error)?.name === 'AbortError';

export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Aborted());
    const id = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      reject(new Aborted());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export interface CountOpts {
  ms?: number;
  /** Number of visible updates: low values give a chunky, arcade feel. */
  frames?: number;
  format?: (n: number) => string;
  onTick?: (n: number, i: number) => void;
}

/** Count an element's text from 0 up to `to` in discrete steps. */
export async function countUp(el: HTMLElement, to: number, signal: AbortSignal, opts: CountOpts = {}): Promise<void> {
  const { ms = 1400, frames = Math.min(30, Math.max(1, Math.round(to))), format = fmt, onTick } = opts;
  // Lets CSS size big monospaced numbers so the final value fits the screen.
  el.style.setProperty('--chars', String(format(Math.max(0, to)).length));
  if (to <= 0) {
    el.textContent = format(0);
    return;
  }
  const stepMs = ms / frames;
  for (let i = 1; i <= frames; i++) {
    await wait(stepMs, signal);
    // Ease-out so the last digits roll in slowly.
    const p = 1 - Math.pow(1 - i / frames, 2);
    const v = i === frames ? to : Math.floor(to * p);
    el.textContent = format(v);
    onTick?.(v, i);
  }
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@?!';

/** Reveal text left-to-right through random glyph noise. */
export async function scramble(el: HTMLElement, text: string, signal: AbortSignal, ms = 1000, onTick?: () => void) {
  const frames = 18;
  for (let f = 1; f <= frames; f++) {
    await wait(ms / frames, signal);
    const revealed = Math.floor((f / frames) * text.length);
    el.textContent = [...text]
      .map((ch, i) => (i < revealed || ch === ' ' ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
      .join('');
    if (f % 2 === 0) onTick?.();
  }
  el.textContent = text;
}

/** Typewriter effect. */
export async function typeOut(el: HTMLElement, text: string, signal: AbortSignal, cps = 40, onChar?: (i: number) => void) {
  el.textContent = '';
  for (let i = 0; i < text.length; i++) {
    await wait(1000 / cps, signal);
    el.textContent += text[i];
    onChar?.(i);
  }
}

export function esc(s: string | null | undefined): string {
  return (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | undefined> = {},
  html = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
  if (html) el.innerHTML = html;
  return el;
}
