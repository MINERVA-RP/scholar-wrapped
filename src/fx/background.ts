// A deliberately low-resolution canvas (upscaled with pixelated rendering)
// showing a starfield over a scrolling neon grid, plus a particle layer for
// pixel explosions.

const SCALE = 4; // CSS pixels per canvas pixel
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Star {
  x: number;
  y: number;
  z: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export class Backdrop {
  private bg: HTMLCanvasElement;
  private fx: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D;
  private fctx: CanvasRenderingContext2D;
  private stars: Star[] = [];
  private particles: Particle[] = [];
  private t = 0;
  private last = 0;
  private color = '#29f0ff';
  private sun = true;
  private raf = 0;
  private ro: ResizeObserver;

  constructor(host: HTMLElement) {
    this.bg = document.createElement('canvas');
    this.bg.className = 'bg-canvas';
    this.fx = document.createElement('canvas');
    this.fx.className = 'fx-canvas';
    host.prepend(this.bg);
    host.append(this.fx);
    this.bctx = this.bg.getContext('2d')!;
    this.fctx = this.fx.getContext('2d')!;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private resize() {
    const r = this.bg.parentElement!.getBoundingClientRect();
    const w = Math.max(40, Math.round(r.width / SCALE));
    const h = Math.max(60, Math.round(r.height / SCALE));
    for (const c of [this.bg, this.fx]) {
      c.width = w;
      c.height = h;
    }
    this.stars = Array.from({ length: Math.round((w * h) / 90) }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      z: Math.random() * 0.9 + 0.1,
    }));
  }

  setTheme(color: string, sun = true) {
    this.color = color;
    this.sun = sun;
  }

  /** Pixel explosion at a point given as fractions of the screen (0..1). */
  burst(fx = 0.5, fy = 0.5, colors = ['#ffe94d', '#ff2e88', '#29f0ff', '#f4f1ff'], count = 60) {
    if (reducedMotion()) return;
    const x = fx * this.fx.width;
    const y = fy * this.fx.height;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 20 + Math.random() * 70;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: 0.8 + Math.random() * 0.8,
        color: colors[i % colors.length],
        size: Math.random() < 0.25 ? 2 : 1,
      });
    }
  }

  private frame(now: number) {
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (!reducedMotion()) this.t += dt;
    this.drawBg(dt);
    this.drawFx(dt);
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private drawBg(dt: number) {
    const { width: w, height: h } = this.bg;
    const ctx = this.bctx;
    const horizon = Math.round(h * 0.8);
    const unit = Math.min(w, h * 0.62); // matches the CSS --u virtual screen

    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#0b0420');
    sky.addColorStop(1, '#2a0b4f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Stars drift down at a speed set by their depth.
    for (const s of this.stars) {
      if (!reducedMotion()) {
        s.y += s.z * 8 * dt;
        if (s.y > horizon) {
          s.y = 0;
          s.x = Math.random() * w;
        }
      }
      const twinkle = Math.sin(this.t * 3 + s.x) > 0.6 ? 0.4 : 1;
      ctx.globalAlpha = s.z * twinkle;
      ctx.fillStyle = s.z > 0.75 ? '#ffffff' : '#9d93c7';
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
    ctx.globalAlpha = 1;

    // Striped retro sun sitting on the horizon.
    if (this.sun) {
      const r = Math.round(unit * 0.17);
      const cx = Math.round(w / 2);
      const grad = ctx.createLinearGradient(0, horizon - r, 0, horizon);
      grad.addColorStop(0, '#ffe94d');
      grad.addColorStop(1, '#ff2e88');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.7;
      for (let y = horizon - r; y < horizon; y++) {
        const dy = horizon - y;
        const gapEvery = Math.max(2, Math.round(dy / 3));
        if (dy < r * 0.55 && y % gapEvery === 0) continue;
        const half = Math.round(Math.sqrt(r * r - dy * dy));
        ctx.fillRect(cx - half, y, half * 2, 1);
      }
      ctx.globalAlpha = 1;
    }

    // Ground.
    ctx.fillStyle = '#0d0224';
    ctx.fillRect(0, horizon, w, h - horizon);

    // Perspective grid.
    ctx.fillStyle = this.color;
    const vpX = w / 2;
    const depth = h - horizon;
    ctx.globalAlpha = 0.45;
    const spacing = unit / 8;
    const lines = Math.ceil(w / spacing / 2) + 12;
    for (let i = -lines; i <= lines; i++) {
      const bottomX = vpX + i * spacing;
      for (let y = horizon; y < h; y++) {
        const f = (y - horizon) / depth;
        ctx.fillRect(Math.round(vpX + (bottomX - vpX) * f), y, 1, 1);
      }
    }
    const offset = (this.t * 0.6) % 1;
    for (let k = 0; k < 10; k++) {
      const z = (k + offset) / 10;
      const y = Math.round(horizon + depth * z * z);
      if (y >= h) continue;
      ctx.globalAlpha = 0.15 + 0.5 * z;
      ctx.fillRect(0, y, w, 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.color;
    ctx.fillRect(0, horizon, w, 1);
    void dt;
  }

  private drawFx(dt: number) {
    const ctx = this.fctx;
    ctx.clearRect(0, 0, this.fx.width, this.fx.height);
    if (!this.particles.length) return;
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += 90 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter((p) => p.life > 0 && p.y < this.fx.height + 4);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.bg.remove();
    this.fx.remove();
  }
}
