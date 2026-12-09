// Chiptune sound effects and an original background loop, synthesised live
// with the Web Audio API. No audio files are shipped.

const MUTE_KEY = 'sw.muted';

type Wave = OscillatorType;

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  muted: boolean;
  private listeners = new Set<(muted: boolean) => void>();

  constructor() {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(MUTE_KEY);
    } catch {
      /* ignore */
    }
    this.muted = stored === '1';
  }

  /** Must be called from a user gesture (click / key press). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.5;
      this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate * 0.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  onChange(fn: (muted: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    this.listeners.forEach((fn) => fn(muted));
  }

  toggle(): void {
    this.setMuted(!this.muted);
  }

  // ------------------------------------------------------------------ primitives

  private tone(freq: number, start: number, dur: number, wave: Wave = 'square', vol = 0.15, slideTo?: number, out?: AudioNode) {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(out ?? this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private burstNoise(start: number, dur: number, vol = 0.25, cutoff = 2000) {
    if (!this.ctx || !this.master || !this.noise) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start);
    filter.frequency.exponentialRampToValueAtTime(80, start + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(start);
    src.stop(start + dur);
  }

  private get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  private seq(notes: [number, number][], wave: Wave = 'square', vol = 0.12) {
    if (!this.ctx) return;
    let t = this.now;
    for (const [f, d] of notes) {
      if (f > 0) this.tone(f, t, d * 0.95, wave, vol);
      t += d;
    }
  }

  // ------------------------------------------------------------------ effects

  coin() {
    const t = this.now;
    this.tone(988, t, 0.07, 'square', 0.1);
    this.tone(1319, t + 0.07, 0.22, 'square', 0.1);
  }

  blip() {
    this.tone(660, this.now, 0.05, 'square', 0.06);
  }

  tick() {
    this.tone(1200, this.now, 0.025, 'square', 0.035);
  }

  select() {
    const t = this.now;
    this.tone(523, t, 0.06, 'square', 0.1);
    this.tone(784, t + 0.06, 0.1, 'square', 0.1);
  }

  back() {
    const t = this.now;
    this.tone(523, t, 0.06, 'square', 0.08);
    this.tone(392, t + 0.06, 0.1, 'square', 0.08);
  }

  powerUp() {
    this.seq(
      [
        [523, 0.06],
        [659, 0.06],
        [784, 0.06],
        [1047, 0.06],
        [1319, 0.14],
      ],
      'square',
      0.09,
    );
  }

  hit() {
    const t = this.now;
    this.burstNoise(t, 0.08, 0.15, 3000);
    this.tone(180, t, 0.08, 'square', 0.08, 90);
  }

  boom() {
    const t = this.now;
    this.burstNoise(t, 0.6, 0.35, 1800);
    this.tone(120, t, 0.5, 'triangle', 0.25, 40);
  }

  beep(high = false) {
    this.tone(high ? 880 : 440, this.now, high ? 0.35 : 0.12, 'square', 0.1);
  }

  whoosh() {
    const t = this.now;
    this.tone(200, t, 0.18, 'sawtooth', 0.04, 1200);
  }

  fanfare() {
    this.seq(
      [
        [523, 0.1],
        [523, 0.1],
        [523, 0.1],
        [698, 0.3],
        [0, 0.05],
        [880, 0.1],
        [784, 0.1],
        [880, 0.45],
      ],
      'square',
      0.1,
    );
  }

  // ------------------------------------------------------------------ music
  // An original 4-bar loop in A minor (Am - F - C - G), 132 bpm.

  private static readonly BASS = [110, 87.31, 130.81, 98];
  private static readonly CHORDS = [
    [440, 523.25, 659.25, 880],
    [349.23, 440, 523.25, 698.46],
    [523.25, 659.25, 783.99, 1046.5],
    [392, 493.88, 587.33, 783.99],
  ];
  // Melody: one note per 8th, 0 = rest. 4 bars x 8.
  private static readonly MELODY = [
    880, 0, 784, 659, 0, 659, 784, 0,
    698, 0, 659, 523, 0, 0, 440, 0,
    523, 0, 659, 784, 0, 1047, 988, 0,
    784, 0, 0, 587, 659, 0, 0, 0,
  ];

  startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    const sixteenth = 60 / 132 / 4;
    const schedule = () => {
      if (!this.ctx || !this.musicGain) return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.15) {
        const bar = Math.floor(this.step / 16) % 4;
        const s = this.step % 16;
        const t = this.nextNoteTime;
        const out = this.musicGain;
        // Bass on 8ths, octave jump on the off-beat.
        if (s % 2 === 0) {
          const f = Sound.BASS[bar] * (s % 4 === 2 ? 2 : 1);
          this.tone(f, t, sixteenth * 1.8, 'triangle', 0.16, undefined, out);
        }
        // Quiet arpeggio on 16ths.
        const chord = Sound.CHORDS[bar];
        this.tone(chord[s % 4], t, sixteenth * 0.8, 'square', 0.018, undefined, out);
        // Melody on 8ths, only every other loop so it does not get tiring.
        const loop = Math.floor(this.step / 64);
        if (s % 2 === 0 && loop % 2 === 1) {
          const m = Sound.MELODY[bar * 8 + s / 2];
          if (m) this.tone(m, t, sixteenth * 1.7, 'square', 0.035, undefined, out);
        }
        // Hi-hat-ish tick.
        if (s % 4 === 2 && this.noise) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noise;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 7000;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.05, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
          src.connect(hp).connect(g).connect(out);
          src.start(t);
          src.stop(t + 0.05);
        }
        this.nextNoteTime += sixteenth;
        this.step++;
      }
    };
    schedule();
    this.musicTimer = window.setInterval(schedule, 40);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const sound = new Sound();
