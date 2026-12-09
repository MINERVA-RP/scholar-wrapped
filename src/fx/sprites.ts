// Original pixel-art sprites, drawn as character grids. '.' is transparent.

export const PALETTE: Record<string, string> = {
  w: '#f4f1ff', // white
  l: '#a9a3c9', // light grey
  k: '#1a1033', // ink
  y: '#ffe94d', // yellow
  o: '#ff9f1c', // orange
  p: '#ff2e88', // pink
  r: '#ff3b3b', // red
  c: '#29f0ff', // cyan
  b: '#2a6cff', // blue
  g: '#5dff7a', // green
  s: '#ffcf9e', // skin
  m: '#6a4cff', // indigo
  n: '#a0522d', // brown
};

export const SPRITES: Record<string, string[]> = {
  coin: [
    '..yyyy..',
    '.yywyyy.',
    'yywyyyyo',
    'yywyyyyo',
    'yywyyyyo',
    'yyyyyyoo',
    '.yyyyoo.',
    '..oooo..',
  ],
  heart: ['.pp.pp.', 'pwppppp', 'ppppppr', '.pppppr', '..pppr.', '...p...'],
  player: [
    '..mmmmmmmm..',
    'mmmmmmmmmmmm',
    '...mmmmmm.y.',
    '...ssssss.y.',
    '...skssks.y.',
    '...ssssss...',
    '...ssrrss...',
    '....ssss....',
    '..wwwwwwww..',
    '.wwwwccwwww.',
    '.wwwwccwwww.',
    '.swwwccwwws.',
    '..wwwwwwww..',
    '..mmm..mmm..',
    '..mmm..mmm..',
    '.nnnn..nnnn.',
  ],
  boss: [
    '...wwwwwwwwl....',
    '...wwwwwwwwll...',
    '...wwwwwwwwlll..',
    '...wwwwwwwwwwww.',
    '...wkwwwwwwkwww.',
    '...wwkkwwkkwwww.',
    '...wwrrwwrrwwww.',
    '...wwrrwwrrwwww.',
    '...wwwwwwwwwwww.',
    '...wkkkkkkkkkww.',
    '...wkwkwkwkwkww.',
    '...wwkkkkkkkkww.',
    '...wwwwwwwwwwww.',
    '....ll....ll....',
    '...lll...lll....',
    '................',
  ],
  trophy: [
    '..yyyyyyyy..',
    'yyywyyyyyoyy',
    'y.ywyyyyyo.y',
    'y.ywyyyyyo.y',
    '.yywyyyyyoy.',
    '...yyyyyoo..',
    '....yyoo....',
    '.....yo.....',
    '.....yo.....',
    '...oyyyyoo..',
    '..nnnnnnnn..',
    '..nnnnnnnn..',
  ],
  bolt: [
    '.....wyy.',
    '....wyy..',
    '...wyy...',
    '..wyy....',
    '.wyyyyyy.',
    '.....yy..',
    '....yy...',
    '...yy....',
    '..yy.....',
    '.yo......',
  ],
  sword: [
    '..........lw',
    '.........lwl',
    '........lwl.',
    '.......lwl..',
    '......lwl...',
    '.....lwl....',
    '..y.lwl.....',
    '...ylw......',
    '...nyy......',
    '..n..yy.....',
    '.n..........',
    'n...........',
  ],
  party: [
    '..ss......ss..',
    '.ssss....ssss.',
    '.ssss....ssss.',
    '..ss......ss..',
    '.pppp....cccc.',
    'pppppp..cccccc',
    'p.pp.p..c.cc.c',
    '..pp......cc..',
    '..pp......cc..',
    '.p..p....c..c.',
  ],
  globe: [
    '....cccc....',
    '..ccggcccc..',
    '.cgggggccgc.',
    '.cggggcccgg.',
    'cccgggccccgc',
    'ccccggcccccc',
    'cccccgcccggc',
    'cccccccgggbc',
    '.cccccggggb.',
    '.ccccccggbb.',
    '..cccccbbb..',
    '....bbbb....',
  ],
  map: [
    'wwwwllllwwww',
    'wwwwllllwrwr',
    'wwwwllllwwrw',
    'wwwwlllowrwr',
    'wwwwlloowwww',
    'wwwolollwwww',
    'wwowllllwwww',
    'wowwllllwwww',
    'owwwllllwwww',
    'wwwwllllwwww',
  ],
  crown: [
    'c....p....c',
    'y...yyy...y',
    'yy.yyyyy.yy',
    'yyyyyyyyyyy',
    'ycyyypyyycy',
    'yyyyyyyyyyy',
    'ooooooooooo',
  ],
  unlock: [
    '...llll...',
    '..l....l..',
    '..l....l..',
    '..l.......',
    '..l.......',
    'yyyyyyyyyy',
    'yywyyyyyyo',
    'yywyykyyyo',
    'yywyykyyyo',
    'yyyyyyyyyo',
    'yyyyyyyyoo',
    'oooooooooo',
  ],
  moon: [
    '..llll....',
    '.lllw.....',
    'lllw......',
    'llll......',
    'llll.....y',
    'llll......',
    'lllw......',
    '.lllw.....',
    '..llll....',
  ],
  star: [
    '.....y.....',
    '.....y.....',
    '....yyy....',
    'yyyyyyyyyyy',
    '.yyywyyyyo.',
    '..yywyyyo..',
    '...yyyyo...',
    '..yyy.yyo..',
    '.yyo...yyo.',
    '.yo.....yo.',
  ],
};

/** Draw a sprite onto a 2D context at (x, y) with each pixel scaled to `scale`. */
export function drawSprite(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, scale: number): void {
  const rows = SPRITES[name];
  if (!rows) return;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const color = PALETTE[rows[r][c]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x + c * scale), Math.round(y + r * scale), Math.ceil(scale), Math.ceil(scale));
    }
  }
}

export function spriteSize(name: string): { w: number; h: number } {
  const rows = SPRITES[name] ?? [''];
  return { w: Math.max(...rows.map((r) => r.length)), h: rows.length };
}

/**
 * A crisp canvas element for a sprite. Size it with CSS (`width`), and
 * `image-rendering: pixelated` keeps the pixels square.
 */
export function spriteEl(name: string, className = ''): HTMLCanvasElement {
  const { w, h } = spriteSize(name);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.className = `sprite sprite-${name} ${className}`.trim();
  canvas.style.aspectRatio = `${w} / ${h}`;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (ctx) drawSprite(ctx, name, 0, 0, 1);
  return canvas;
}
