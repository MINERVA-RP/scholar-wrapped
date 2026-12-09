import type { WrappedStats } from '../data/types';
import { fmt, truncate } from '../fx/anim';
import { drawSprite, spriteSize } from '../fx/sprites';

const W = 1080;
const H = 1920;
const PIXEL = '"Press Start 2P", monospace';
const MONO = '"VT323", monospace';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = truncate(lines[maxLines - 1], Math.max(4, lines[maxLines - 1].length - 1)) + '…';
  }
  return lines;
}

function glowText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, shadow = '#ff2e88') {
  ctx.fillStyle = shadow;
  ctx.fillText(text, x + 6, y + 6);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Render the shareable 9:16 summary card. */
export async function renderCard(s: WrappedStats, url: string): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(`32px ${PIXEL}`), document.fonts.load(`32px ${MONO}`)]).catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Sky + grid floor.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b0420');
  sky.addColorStop(0.7, '#2a0b4f');
  sky.addColorStop(1, '#0d0224');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rand() > 0.7 ? '#ffffff' : '#6c62a0';
    const sz = rand() > 0.85 ? 8 : 4;
    ctx.fillRect(Math.floor(rand() * W / 4) * 4, Math.floor(rand() * H * 0.75 / 4) * 4, sz, sz);
  }
  const horizon = H - 250;
  ctx.fillStyle = '#0d0224';
  ctx.fillRect(0, horizon, W, H - horizon);
  ctx.strokeStyle = 'rgba(255, 46, 136, 0.7)';
  ctx.lineWidth = 4;
  for (let i = -10; i <= 10; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2, horizon);
    ctx.lineTo(W / 2 + i * 160, H);
    ctx.stroke();
  }
  for (let k = 1; k < 7; k++) {
    const y = horizon + (H - horizon) * (k / 7) ** 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  // Title.
  ctx.font = `52px ${PIXEL}`;
  glowText(ctx, 'SCHOLAR WRAPPED', W / 2, 90, '#29f0ff');
  ctx.font = `150px ${PIXEL}`;
  glowText(ctx, String(s.year), W / 2, 180, '#ffe94d');

  // Player.
  ctx.font = `42px ${PIXEL}`;
  ctx.fillStyle = '#f4f1ff';
  const nameLines = wrap(ctx, s.player.name.toUpperCase(), W - 140, 2);
  nameLines.forEach((l, i) => ctx.fillText(l, W / 2, 390 + i * 58));
  let y = 390 + nameLines.length * 58 + 10;
  if (s.player.institution) {
    ctx.font = `44px ${MONO}`;
    ctx.fillStyle = '#9d93c7';
    ctx.fillText(truncate(s.player.institution, 48), W / 2, y);
    y += 60;
  }

  // Stat rows: this year only.
  y += 20;
  const rows: [string, string, string][] = [
    ['PAPERS', fmt(s.papers.count), '#ffe94d'],
    [`CITED IN ${s.year}`, fmt(s.citations.thisYear), '#ff2e88'],
    ['CO-AUTHORS', fmt(s.coop.uniqueCoauthors), '#9b5cff'],
    ['COUNTRIES', fmt(s.coop.countries.length), '#5dff7a'],
    ['OPEN ACCESS', `${Math.round(s.openAccess.ratio * 100)}%`, '#29f0ff'],
  ];
  for (const [label, value, color] of rows) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(90, y - 8, W - 180, 80);
    ctx.textAlign = 'left';
    ctx.font = `28px ${PIXEL}`;
    ctx.fillStyle = '#c9c2ea';
    ctx.fillText(label, 120, y + 18);
    ctx.textAlign = 'right';
    ctx.font = `48px ${PIXEL}`;
    ctx.fillStyle = color;
    ctx.fillText(value, W - 120, y + 8);
    y += 94;
  }
  ctx.textAlign = 'center';

  // Top paper.
  if (s.topTrack) {
    y += 24;
    ctx.font = `26px ${PIXEL}`;
    ctx.fillStyle = '#ff3b3b';
    ctx.fillText(`BOSS PAPER · ${fmt(s.topTrack.citationsThisYear)} HITS`, W / 2, y);
    y += 46;
    ctx.font = `44px ${MONO}`;
    ctx.fillStyle = '#f4f1ff';
    for (const l of wrap(ctx, `“${s.topTrack.title}”`, W - 180, 2)) {
      ctx.fillText(l, W / 2, y);
      y += 46;
    }
  }

  // Class: sprite and title side by side.
  y += 40;
  const sp = spriteSize(s.archetype.sprite);
  const scale = Math.floor(84 / Math.max(sp.w, sp.h));
  const spW = sp.w * scale;
  ctx.font = `36px ${PIXEL}`;
  const titleW = ctx.measureText(s.archetype.title).width;
  const rowW = spW + 30 + titleW;
  const x0 = (W - rowW) / 2;
  drawSprite(ctx, s.archetype.sprite, x0, y, scale);
  ctx.textAlign = 'left';
  glowText(ctx, s.archetype.title, x0 + spW + 30, y + (sp.h * scale) / 2 - 18, '#ffe94d', '#6a4cff');
  ctx.textAlign = 'center';
  y += Math.max(sp.h * scale, 50) + 44;

  // Score.
  ctx.font = `26px ${PIXEL}`;
  ctx.fillStyle = '#a69ccf';
  ctx.fillText('FINAL SCORE', W / 2, y);
  ctx.font = `56px ${PIXEL}`;
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText(String(s.score).padStart(8, '0'), W / 2, y + 42);

  // Footer.
  ctx.font = `40px ${MONO}`;
  ctx.fillStyle = '#f4f1ff';
  ctx.fillText(truncate(url.replace(/^https?:\/\//, ''), 56), W / 2, H - 110);
  ctx.font = `32px ${MONO}`;
  ctx.fillStyle = '#9d93c7';
  ctx.fillText('Data: OpenAlex (CC0)', W / 2, H - 64);

  // Scanlines.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let sy = 0; sy < H; sy += 6) ctx.fillRect(0, sy, W, 2);

  return canvas;
}

export async function downloadCard(s: WrappedStats, url: string): Promise<void> {
  const canvas = await renderCard(s, url);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Could not render card');
  const slug = s.player.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const filename = `scholar-wrapped-${slug || 'player'}-${s.year}.png`;

  const file = new File([blob], filename, { type: 'image/png' });
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Scholar Wrapped' });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
