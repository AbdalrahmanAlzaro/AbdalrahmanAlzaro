// Draws every profile card as an animated SVG, in a dark and a light version.
// Run: node profile/generate.mjs   (reads profile/config.json and profile/data/stats.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const config = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));
const statsPath = path.join(here, 'data', 'stats.json');
const SAMPLE = !fs.existsSync(statsPath);
const stats = SAMPLE ? sampleStats() : JSON.parse(fs.readFileSync(statsPath, 'utf8'));

// ---------- look ----------
const ACCENTS = {
  red:    { dark: ['#2a1215', '#5c1a20', '#9e2530', '#e5404d', '#ff6b75'], light: ['#ffe1e3', '#ffb3b9', '#f46a75', '#d92f3d', '#a3121f'] },
  green:  { dark: ['#0e2a19', '#0e4429', '#006d32', '#26a641', '#39d353'], light: ['#dff5e5', '#9be9a8', '#40c463', '#30a14e', '#216e39'] },
  blue:   { dark: ['#0c1d36', '#103a6b', '#1f5fb4', '#388bfd', '#79c0ff'], light: ['#ddeeff', '#a5cdfb', '#5a9ef5', '#1f6feb', '#0b4bb0'] },
  purple: { dark: ['#1f1433', '#3b2266', '#6537b0', '#a371f7', '#d2a8ff'], light: ['#efe5ff', '#d2b8fd', '#a37cf2', '#8250df', '#5a32a3'] },
};
const acc = ACCENTS[config.accent] || ACCENTS.red;
const THEMES = {
  dark:  { name: 'dark', bg: '#0d1117', card: '#0d1117', border: '#30363d', empty: '#161b22', tile: '#161b22', text: '#e6edf3', muted: '#7d8590', lv: acc.dark },
  light: { name: 'light', bg: '#ffffff', card: '#ffffff', border: '#d0d7de', empty: '#ebedf0', tile: '#f6f8fa', text: '#1f2328', muted: '#656d76', lv: acc.light },
};
const MONO = `ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace`;
const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif`;
const T = 12;           // seconds per loop: build, hold, clear, build again
const CLEAR = 10.6;     // when cards start clearing
const W = 900;

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = n => +n.toFixed(2);
function rng(seed) { let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fmt = n => n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : n.toLocaleString('en-US');

// Each card collects its own @keyframes. An element appears at `at`, stays, then leaves at `out`.
class Anim {
  constructor() { this.frames = new Map(); }
  cls(at, { type = 'fade', dur = 0.35, out = CLEAR, outDur = 0.4 } = {}) {
    at = Math.max(0, Math.round(at * 20) / 20); out = Math.round(out * 20) / 20;
    const key = `${type}-${at}-${dur}-${out}-${outDur}`;
    if (!this.frames.has(key)) this.frames.set(key, { name: 'k' + this.frames.size, type, at, dur, out, outDur });
    return this.frames.get(key).name;
  }
  css() {
    const hidden = { fade: 'opacity:0', pop: 'opacity:0;transform:scale(.2)', drop: 'opacity:0;transform:translateY(-60px)', flip: 'opacity:0;transform:scaleX(0)', slide: 'opacity:0;transform:translateX(-14px)', rise: 'opacity:0;transform:translateY(10px)', grow: 'opacity:1;transform:scaleX(0)' };
    const shown = 'opacity:1;transform:none';
    const p = t => Math.min(100, Math.max(0, (t / T) * 100)).toFixed(3) + '%';
    let out = '';
    for (const k of this.frames.values()) {
      const a = Math.min(k.at, T - 1), b = Math.min(a + k.dur, k.out - 0.01), c = Math.max(k.out, b + 0.01), d = Math.min(c + k.outDur, T);
      out += `@keyframes ${k.name}{0%,${p(a)}{${hidden[k.type]}}${p(b)},${p(c)}{${shown}}${p(d)},100%{${hidden[k.type === 'grow' ? 'fade' : k.type]}}}.${k.name}{animation:${k.name} ${T}s cubic-bezier(.2,.8,.2,1) infinite both}`;
    }
    return out;
  }
}

function svg(theme, w, h, anim, body, { sample = false, extraCss = '' } = {}) {
  const tag = sample ? `<g><rect x="${w - 118}" y="14" width="100" height="22" rx="11" fill="none" stroke="${theme.border}"/><text x="${w - 68}" y="29" text-anchor="middle" font-size="11" fill="${theme.muted}" font-family="${SANS}">Sample data</text></g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<style>*{transform-box:fill-box;transform-origin:center}.t{font-family:${SANS}}.m{font-family:${MONO}}${anim.css()}${extraCss}
@media (prefers-reduced-motion:reduce){*{animation:none!important;opacity:1!important;transform:none!important}}</style>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="12" fill="${theme.card}" stroke="${theme.border}"/>
${body}${tag}</svg>`;
}

function title(theme, anim, text, x = 30, y = 38) {
  return `<g class="${anim.cls(0, { type: 'slide' })}"><rect x="${x}" y="${y - 10}" width="10" height="10" rx="2" fill="${theme.lv[3]}"/><text x="${x + 18}" y="${y}" class="m" font-size="13" fill="${theme.muted}">${esc(text)}</text></g>`;
}

// ---------- 5x7 pixel font ----------
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'], D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'], F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'], H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'], J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'], L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'], R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'], T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'], X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'], Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], 1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'], 3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'], '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
};
function textBitmap(str) {
  const chars = [...str.toUpperCase()].map(c => FONT[c] || FONT[' ']);
  const cols = chars.length * 6 - 1, grid = Array.from({ length: 7 }, () => Array(cols).fill(0));
  chars.forEach((g, i) => g.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') grid[y][i * 6 + x] = 1; })));
  return grid;
}

// ---------- photo → 40x40 squares ----------
function loadPhotoGrid(n = 40) {
  const candidates = ['photo.jpg', 'photo.jpeg', 'photo.png', 'data/avatar.png', 'data/avatar.jpg'].map(p => path.join(here, p));
  const file = candidates.find(p => fs.existsSync(p));
  if (!file) return null;
  let img;
  try {
    const buf = fs.readFileSync(file);
    img = buf[0] === 0x89 ? PNG.sync.read(buf) : jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 512 });
  } catch (e) { console.warn('Could not read photo:', e.message); return null; }
  const { width: w, height: h, data } = img;
  const s = Math.min(w, h), ox = (w - s) / 2, oy = (h - s) / 2, cell = s / n;
  const lum = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0, cnt = 0;
    for (let yy = Math.floor(oy + y * cell); yy < oy + (y + 1) * cell; yy++) for (let xx = Math.floor(ox + x * cell); xx < ox + (x + 1) * cell; xx++) {
      const i = (yy * w + xx) * 4, a = data[i + 3] / 255;
      sum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * a + 255 * (1 - a); cnt++;
    }
    lum.push(sum / cnt);
  }
  const sorted = [...lum].sort((a, b) => a - b), lo = sorted[Math.floor(n * n * 0.03)], hi = sorted[Math.floor(n * n * 0.97)];
  return lum.map(v => { const d = 1 - Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1))); return d < 0.12 ? 0 : Math.min(4, 1 + Math.floor(d * 4)); });
}
const photo = loadPhotoGrid();

// ---------- cards ----------
function header(th) {
  const a = new Anim(), r = rng('head'), H = 300;
  let b = '';
  // portrait
  const px = 34, py = 30, pitch = 6, n = 40;
  const grid = photo || initialsGrid(n);
  b += `<rect x="${px - 6}" y="${py - 6}" width="${n * pitch + 11}" height="${n * pitch + 11}" rx="8" fill="${th.empty}" opacity=".5"/>`;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = grid[y * n + x]; if (!v) continue;
    b += `<rect class="${a.cls(0.1 + (x + y) * 0.03 + r() * 0.15, { type: 'pop', out: CLEAR + (x + y) * 0.01 })}" x="${px + x * pitch}" y="${py + y * pitch}" width="5" height="5" rx="1" fill="${th.lv[v]}"/>`;
  }
  // name: random contribution graph that resolves into letters
  const bm = textBitmap(config.pixelName || config.name);
  const cols = bm[0].length + 2, rows = 9;
  const nx0 = 310, areaW = W - nx0 - 34, p2 = Math.min(10, Math.floor(areaW / cols)), cs = p2 - 2;
  const ny0 = 58;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const X = nx0 + x * p2, Y = ny0 + y * p2;
    b += `<rect x="${X}" y="${Y}" width="${cs}" height="${cs}" rx="1.5" fill="${th.empty}"/>`;
    const lvl = 1 + Math.floor(r() * r() * 4);
    if (r() < 0.62) b += `<rect class="${a.cls(r() * 1.0, { out: 2.4 + r() * 1.2, outDur: 0.3 })}" x="${X}" y="${Y}" width="${cs}" height="${cs}" rx="1.5" fill="${th.lv[lvl]}"/>`;
    const on = y >= 1 && y <= 7 && x >= 1 && x <= cols - 2 && bm[y - 1][x - 1];
    if (on) b += `<rect class="${a.cls(2.6 + x * 0.025 + r() * 0.2, { type: 'pop' })}" x="${X}" y="${Y}" width="${cs}" height="${cs}" rx="1.5" fill="${th.lv[4]}"/>`;
  }
  const ty = ny0 + rows * p2 + 42;
  b += `<text class="t ${a.cls(3.6, { type: 'rise' })}" x="${nx0}" y="${ty}" font-size="26" font-weight="600" fill="${th.text}">${esc(config.name)}</text>`;
  b += `<text class="t ${a.cls(4.0, { type: 'rise' })}" x="${nx0}" y="${ty + 32}" font-size="16" fill="${th.muted}">${esc([config.role, config.location].filter(Boolean).join('  ·  '))}</text>`;
  b += `<g class="${a.cls(4.4, { type: 'rise' })}"><rect x="${nx0}" y="${ty + 50}" width="${12 + 8.4 * (config.username.length + 1)}" height="26" rx="13" fill="none" stroke="${th.lv[2]}"/><text class="m" x="${nx0 + 12}" y="${ty + 67}" font-size="13" fill="${th.lv[4]}">@${esc(config.username)}</text></g>`;
  return svg(th, W, H, a, b);
}
function initialsGrid(n) {
  const parts = config.name.split(/\s+/), ini = (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase(), bm = textBitmap(ini);
  const g = Array(n * n).fill(0), s = 3, w = bm[0].length * s, ox = Math.floor((n - w) / 2), oy = Math.floor((n - 7 * s) / 2), r = rng('ini');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) g[y * n + x] = r() < 0.18 ? 1 : 0;
  bm.forEach((row, y) => row.forEach((v, x) => { if (v) for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) g[(oy + y * s + dy) * n + ox + x * s + dx] = 4; }));
  return g;
}

function about(th) {
  const a = new Anim(), lines = config.about || [], lh = 38, top = 74, H = top + lines.length * lh + 18;
  let b = title(th, a, '$ git log --oneline --graph');
  const gx = 48, len = (lines.length - 1) * lh;
  b += `<line x1="${gx}" y1="${top}" x2="${gx}" y2="${top + len}" stroke="${th.lv[2]}" stroke-width="2" stroke-dasharray="${len}" class="draw"/>`;
  lines.forEach((l, i) => {
    const y = top + i * lh, t0 = 0.5 + i * 0.55, hash = hex(l.msg);
    b += `<rect class="${a.cls(t0, { type: 'pop' })}" x="${gx - 6}" y="${y - 6}" width="12" height="12" rx="2" fill="${th.lv[4]}"/>`;
    let x = gx + 26, g = `<text class="m" x="${x}" y="${y + 5}" font-size="14" fill="${th.lv[4]}">${hash}</text>`;
    x += 72;
    if (l.tag) { const tw = l.tag.length * 8 + 16; g += `<rect x="${x}" y="${y - 10}" width="${tw}" height="20" rx="4" fill="none" stroke="${th.lv[3]}"/><text class="m" x="${x + 8}" y="${y + 4}" font-size="12" fill="${th.lv[4]}">${esc(l.tag)}</text>`; x += tw + 10; }
    g += `<text class="t" x="${x}" y="${y + 5}" font-size="15" fill="${th.text}">${esc(l.msg)}</text>`;
    b += `<g class="${a.cls(t0 + 0.1, { type: 'slide' })}">${g}</g>`;
  });
  const p = t => ((t / T) * 100).toFixed(2) + '%';
  const css = `.draw{animation:draw ${T}s linear infinite both}@keyframes draw{0%,${p(0.5)}{stroke-dashoffset:${len}}${p(0.5 + (lines.length - 1) * 0.55)},${p(CLEAR)}{stroke-dashoffset:0;opacity:1}${p(CLEAR + 0.4)},100%{stroke-dashoffset:0;opacity:0}}`;
  return svg(th, W, H, a, b, { extraCss: css });
}
const hex = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7); };

const iconByTitle = new Map(Object.values(si).filter(x => x && x.title).map(x => [x.title.toLowerCase(), x]));
const ALIAS = { 'c# / .net': '.net', 'c#': '.net', 'css3': 'css', 'html': 'html5', 'nextjs': 'next.js', 'node': 'node.js', 'nodejs': 'node.js', 'tailwind': 'tailwind css', 'js': 'javascript', 'ts': 'typescript' };
const lumOf = h => { const n = parseInt(h, 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

function stack(th) {
  const a = new Anim(), items = config.stack || [], per = 6, tw = 130, tg = 12, thh = 96, top = 62;
  const rows = Math.ceil(items.length / per), H = top + rows * (thh + tg) + 16;
  let b = title(th, a, 'stack');
  items.forEach((name, i) => {
    const cx = 30 + (i % per) * (tw + tg), cy = top + Math.floor(i / per) * (thh + tg);
    const ic = iconByTitle.get(ALIAS[name.toLowerCase()] || name.toLowerCase());
    let color = ic ? '#' + ic.hex : th.lv[4];
    if (ic && th.name === 'dark' && lumOf(ic.hex) < 0.25) color = th.text;
    if (ic && th.name === 'light' && lumOf(ic.hex) > 0.8) color = '#b59a00';
    let g = `<rect x="${cx}" y="${cy}" width="${tw}" height="${thh}" rx="8" fill="${th.tile}" stroke="${th.border}"/>`;
    g += `<rect x="${cx + 8}" y="${cy + 8}" width="6" height="6" rx="1" fill="${th.lv[3]}"/>`;
    if (ic) g += `<g transform="translate(${cx + tw / 2 - 16} ${cy + 18}) scale(${32 / 24})"><path d="${ic.path}" fill="${color}"/></g>`;
    else g += `<text class="m" x="${cx + tw / 2}" y="${cy + 44}" text-anchor="middle" font-size="22" font-weight="700" fill="${color}">${esc(name.slice(0, 2))}</text>`;
    g += `<text class="t" x="${cx + tw / 2}" y="${cy + 78}" text-anchor="middle" font-size="13" fill="${th.text}">${esc(name)}</text>`;
    b += `<g class="${a.cls(0.4 + i * 0.22, { type: 'flip', dur: 0.45, out: CLEAR + i * 0.03 })}">${g}</g>`;
  });
  return svg(th, W, H, a, b);
}

function statsCard(th) {
  const a = new Anim(), H = 350;
  const items = [['Commits', stats.commits], ['Pull requests', stats.prs], ['Issues', stats.issues], ['Stars', stats.stars], ['Repos', stats.repos]];
  const max = Math.max(...items.map(i => i[1]), 1), maxBlocks = 10, bs = 14, bg = 3, colW = W / items.length, base = 290;
  let b = title(th, a, 'stats  ·  last 12 months');
  items.forEach(([label, v], i) => {
    const n = Math.max(1, Math.round((Math.log10(v + 1) / Math.log10(max + 1)) * maxBlocks));
    const cx = colW * i + colW / 2, bw = 3 * bs + 2 * bg, x0 = cx - bw / 2;
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) {
      const lvl = Math.min(4, 1 + Math.floor((k / maxBlocks) * 4));
      b += `<rect class="${a.cls(0.4 + i * 0.35 + k * 0.08 + c * 0.02, { type: 'drop', dur: 0.4 })}" x="${x0 + c * (bs + bg)}" y="${base - (k + 1) * (bs + bg)}" width="${bs}" height="${bs}" rx="2" fill="${th.lv[lvl]}"/>`;
    }
    const tt = 0.6 + i * 0.35 + n * 0.08;
    b += `<text class="t ${a.cls(tt, { type: 'rise' })}" x="${cx}" y="${base - n * (bs + bg) - 12}" text-anchor="middle" font-size="22" font-weight="700" fill="${th.text}">${fmt(v)}</text>`;
    b += `<text class="t ${a.cls(0.3 + i * 0.1)}" x="${cx}" y="${base + 26}" text-anchor="middle" font-size="13" fill="${th.muted}">${label}</text>`;
  });
  b += `<line x1="30" x2="${W - 30}" y1="${base + 2}" y2="${base + 2}" stroke="${th.border}"/>`;
  return svg(th, W, H, a, b, { sample: SAMPLE });
}

function languages(th) {
  const a = new Anim(), H = 340;
  const all = stats.languages || [], total = all.reduce((s, l) => s + l.size, 0) || 1;
  let top = all.slice(0, 6), rest = all.slice(6).reduce((s, l) => s + l.size, 0);
  if (rest > 0) top = [...top, { name: 'Other', color: th.muted, size: rest }];
  // largest remainder so the squares add up to exactly 100
  const raw = top.map(l => (l.size / total) * 100), pct = raw.map(Math.floor);
  let left = 100 - pct.reduce((s, v) => s + v, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (left-- > 0) pct[i]++; });
  const cells = []; top.forEach((l, i) => { for (let k = 0; k < pct[i]; k++) cells.push(i); });
  let b = title(th, a, 'languages  ·  1 square = 1%');
  const gx = 40, gy = 66, cs = 22, gp = 4;
  for (let k = 0; k < 100; k++) {
    const x = gx + (k % 10) * (cs + gp), y = gy + Math.floor(k / 10) * (cs + gp);
    b += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" rx="3" fill="${th.empty}"/>`;
    if (cells[k] !== undefined) b += `<rect class="${a.cls(0.4 + k * 0.035, { type: 'pop', out: CLEAR + k * 0.004 })}" x="${x}" y="${y}" width="${cs}" height="${cs}" rx="3" fill="${top[cells[k]].color}"/>`;
  }
  const lx = 340, maxBar = W - lx - 120;
  top.forEach((l, i) => {
    const y = 80 + i * 36, t0 = 0.6 + i * 0.4;
    b += `<g class="${a.cls(t0, { type: 'slide' })}"><rect x="${lx}" y="${y - 11}" width="12" height="12" rx="2" fill="${l.color}"/><text class="t" x="${lx + 22}" y="${y}" font-size="15" fill="${th.text}">${esc(l.name)}</text><text class="m" x="${W - 40}" y="${y}" text-anchor="end" font-size="14" fill="${th.muted}">${pct[i]}%</text></g>`;
    b += `<rect class="${a.cls(t0 + 0.2, { type: 'grow', dur: 0.8 })}" style="transform-origin:left" x="${lx + 150}" y="${y - 8}" width="${Math.max(4, (pct[i] / Math.max(...pct)) * (maxBar - 150))}" height="6" rx="3" fill="${l.color}" opacity=".85"/>`;
  });
  if (!top.length) b += `<text class="t" x="${lx}" y="90" font-size="15" fill="${th.muted}">No language data yet</text>`;
  return svg(th, W, H, a, b, { sample: SAMPLE });
}

function streak(th) {
  const a = new Anim(), H = 270, days = stats.days || [];
  const lvl = c => { if (!c) return 0; const m = Math.max(...days.map(d => d.count), 1); return Math.min(4, 1 + Math.floor((c / m) * 3.999)); };
  // longest and current streak
  let best = { len: 0, start: -1 }, run = 0, start = 0;
  days.forEach((d, i) => { if (d.count > 0) { if (!run) start = i; run++; if (run > best.len) best = { len: run, start }; } else run = 0; });
  let cur = 0; for (let i = days.length - 1; i >= 0; i--) { if (days[i].count > 0) cur++; else if (i === days.length - 1) continue; else break; }
  const total = stats.totalContributions ?? days.reduce((s, d) => s + d.count, 0);
  let b = title(th, a, 'contributions  ·  longest streak');
  const cs = 11, gp = 3, gx = 54, gy = 64, firstDow = days.length ? new Date(days[0].date + 'T00:00:00Z').getUTCDay() : 0;
  days.forEach((d, i) => {
    const k = i + firstDow, x = gx + Math.floor(k / 7) * (cs + gp), y = gy + (k % 7) * (cs + gp), wk = Math.floor(k / 7);
    const L = lvl(d.count);
    b += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" rx="2" fill="${th.empty}"/>`;
    if (L) b += `<rect class="${a.cls(0.2 + wk * 0.03, { out: CLEAR + wk * 0.005 })}" x="${x}" y="${y}" width="${cs}" height="${cs}" rx="2" fill="${th.lv[L]}" opacity=".45"/>`;
    if (best.len && i >= best.start && i < best.start + best.len) {
      const j = i - best.start, step = Math.min(0.12, 3.2 / best.len);
      b += `<rect class="${a.cls(2.2 + j * step, { type: 'pop' })}" x="${x}" y="${y}" width="${cs}" height="${cs}" rx="2" fill="${th.lv[4]}"/>`;
    }
  });
  ['Mon', 'Wed', 'Fri'].forEach((d, i) => { b += `<text class="m" x="${gx - 8}" y="${gy + (1 + i * 2) * (cs + gp) + 9}" text-anchor="end" font-size="10" fill="${th.muted}">${d}</text>`; });
  const sd = best.len ? `${short(days[best.start].date)} – ${short(days[best.start + best.len - 1].date)}` : '';
  const nums = [[fmt(total), 'contributions this year', ''], [`${cur}`, cur === 1 ? 'day current streak' : 'days current streak', ''], [`${best.len}`, 'days longest streak', sd]];
  nums.forEach(([v, l, s], i) => {
    const x = 54 + i * 280, t0 = 1.6 + i * 0.4;
    b += `<g class="${a.cls(t0, { type: 'rise' })}"><text class="t" x="${x}" y="202" font-size="28" font-weight="700" fill="${i === 2 ? th.lv[4] : th.text}">${v}</text><text class="t" x="${x}" y="226" font-size="13" fill="${th.muted}">${l}</text>${s ? `<text class="m" x="${x}" y="246" font-size="11" fill="${th.muted}">${s}</text>` : ''}</g>`;
  });
  return svg(th, W, H, a, b, { sample: SAMPLE });
}
const short = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function project(th, p, i) {
  const a = new Anim(), w = 440, H = 150, r = rng(p.name);
  let b = `<g class="${a.cls(0.2, { type: 'rise' })}"><path transform="translate(24 26) scale(1.1)" fill="${th.muted}" d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z"/>`;
  b += `<text class="t" x="50" y="40" font-size="17" font-weight="600" fill="${th.lv[4]}">${esc(p.name)}</text></g>`;
  const desc = wrap(p.description || 'Open the repo to see what it does.', 52).slice(0, 2);
  desc.forEach((line, k) => { b += `<text class="t ${a.cls(0.5 + k * 0.15, { type: 'rise' })}" x="24" y="${72 + k * 20}" font-size="13.5" fill="${th.muted}">${esc(line)}</text>`; });
  const lang = p.primaryLanguage;
  let meta = '';
  if (lang) meta += `<circle cx="30" cy="${H - 26}" r="6" fill="${lang.color || th.muted}"/><text class="t" x="42" y="${H - 21}" font-size="13" fill="${th.text}">${esc(lang.name)}</text>`;
  meta += `<text class="t" x="${lang ? 150 : 24}" y="${H - 21}" font-size="13" fill="${th.muted}">★ ${p.stargazerCount ?? 0}</text>`;
  b += `<g class="${a.cls(0.9, { type: 'rise' })}">${meta}</g>`;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) {
    const L = r() < 0.3 ? 0 : 1 + Math.floor(r() * 4), X = w - 24 - (7 - x) * 12, Y = 22 + y * 12;
    b += `<rect x="${X}" y="${Y}" width="9" height="9" rx="1.5" fill="${th.empty}"/>`;
    if (L) b += `<rect class="${a.cls(0.3 + (x + y) * 0.08, { type: 'pop' })}" x="${X}" y="${Y}" width="9" height="9" rx="1.5" fill="${th.lv[L]}"/>`;
  }
  b += `<text class="t ${a.cls(1.2)}" x="${w - 24}" y="${H - 21}" text-anchor="end" font-size="12" fill="${th.muted}">open repo →</text>`;
  return svg(th, w, H, a, b, { sample: SAMPLE && i === 0 && false });
}
function wrap(s, n) { const out = []; let line = ''; for (const w of s.split(/\s+/)) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); if (out.length > 2) out[1] = out[1].replace(/.{0,3}$/, '…'); return out; }

const LINKS = {
  github: { label: 'GitHub', icon: si.siGithub.path },
  linkedin: { label: 'LinkedIn', icon: 'M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z' },
  instagram: { label: 'Instagram', icon: si.siInstagram.path },
  email: { label: 'Email', icon: 'M1.5 4h21A1.5 1.5 0 0 1 24 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-21A1.5 1.5 0 0 1 0 18.5v-13A1.5 1.5 0 0 1 1.5 4Zm.9 2 9.6 7 9.6-7H2.4Zm19.6 1.9-9.4 6.86a1 1 0 0 1-1.2 0L2 7.9V18h20V7.9Z' },
};
function linkButton(th, key, i) {
  const a = new Anim(), w = 200, h = 56, L = LINKS[key];
  let b = '';
  for (let k = 0; k < 4; k++) b += `<rect class="${a.cls(0.3 + i * 0.2 + k * 0.08, { type: 'pop' })}" x="14" y="${16 + (k % 2) * 13}" width="10" height="10" rx="2" transform="translate(${Math.floor(k / 2) * 13} 0)" fill="${th.lv[1 + k]}"/>`;
  b += `<g class="${a.cls(0.6 + i * 0.2, { type: 'rise' })}"><g transform="translate(56 18) scale(.83)"><path d="${L.icon}" fill="${th.text}"/></g><text class="t" x="86" y="34" font-size="15" font-weight="600" fill="${th.text}">${L.label}</text></g>`;
  return svg(th, w, h, a, b);
}

function footer(th) {
  const a = new Anim(), H = 220;
  let b = '';
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { b += `<circle cx="${28 + i * 18}" cy="26" r="6" fill="${c}" opacity=".9"/>`; });
  b += `<line x1="0" x2="${W}" y1="48" y2="48" stroke="${th.border}"/>`;
  const cmd = 'git push origin main', cw = 9, x0 = 52;
  b += `<text class="m" x="30" y="84" font-size="15" fill="${th.lv[4]}">$</text>`;
  [...cmd].forEach((ch, i) => { if (ch !== ' ') b += `<text class="m ${a.cls(0.4 + i * 0.07, { dur: 0.01 })}" x="${x0 + i * cw}" y="84" font-size="15" fill="${th.text}">${esc(ch)}</text>`; });
  const t1 = 0.4 + cmd.length * 0.07 + 0.3;
  b += `<text class="m ${a.cls(t1)}" x="30" y="114" font-size="13" fill="${th.muted}">Enumerating objects: ${stats.repos ?? 0}, done.  Writing objects:</text>`;
  const nb = 40, bw = 14, bx = 30;
  for (let k = 0; k < nb; k++) {
    b += `<rect x="${bx + k * (bw + 3)}" y="128" width="${bw}" height="${bw}" rx="2" fill="${th.empty}"/>`;
    b += `<rect class="${a.cls(t1 + 0.2 + k * 0.06, { dur: 0.05, out: CLEAR })}" x="${bx + k * (bw + 3)}" y="128" width="${bw}" height="${bw}" rx="2" fill="${th.lv[1 + Math.floor((k / nb) * 4)]}"/>`;
  }
  const t2 = t1 + 0.2 + nb * 0.06;
  b += `<text class="m ${a.cls(t2 - 0.3)}" x="${bx + nb * (bw + 3) + 10}" y="140" font-size="13" fill="${th.muted}">100%</text>`;
  b += `<text class="m ${a.cls(t2 + 0.1, { type: 'rise' })}" x="30" y="180" font-size="15" fill="${th.lv[4]}">Everything up-to-date.</text>`;
  const when = SAMPLE ? 'sample data' : 'updated ' + new Date(stats.updated).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  b += `<text class="t ${a.cls(t2 + 0.3)}" x="${W - 30}" y="180" text-anchor="end" font-size="12" fill="${th.muted}">${esc(when)}  ·  thanks for visiting</text>`;
  return svg(th, W, H, a, b);
}

// ---------- write files ----------
const projects = config.projects.map(cp => {
  const found = (stats.projects || []).find(p => p.name.toLowerCase() === cp.repo.toLowerCase());
  return { name: cp.repo, url: `https://github.com/${cp.owner || config.username}/${cp.repo}`, description: cp.description || found?.description, primaryLanguage: found?.primaryLanguage || (cp.language ? { name: cp.language } : null), stargazerCount: found?.stargazerCount ?? 0, ...(found?.url ? { url: found.url } : {}) };
});
const links = Object.entries(config.links || {}).filter(([k, v]) => v && LINKS[k]);

for (const th of Object.values(THEMES)) {
  const dir = path.join(root, 'assets', th.name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const out = (name, s) => fs.writeFileSync(path.join(dir, name), s.replace(/\n\s*/g, '\n'));
  out('header.svg', header(th)); out('about.svg', about(th)); out('stack.svg', stack(th));
  out('stats.svg', statsCard(th)); out('languages.svg', languages(th)); out('streak.svg', streak(th));
  projects.forEach((p, i) => out(`project-${i + 1}.svg`, project(th, p, i)));
  links.forEach(([k], i) => out(`link-${k}.svg`, linkButton(th, k, i)));
  out('footer.svg', footer(th));
}

// README
const pic = (file, alt, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/dark/${file}"><img alt="${esc(alt)}" src="assets/light/${file}"${width ? ` width="${width}"` : ' width="100%"'}></picture>`;
const readme = `<!-- Generated by profile/generate.mjs. Edit profile/config.json instead of this file. -->
<div align="center">

${pic('header.svg', `${config.name}, ${config.role}`)}

${pic('about.svg', 'About me')}

${pic('stack.svg', 'Tech stack: ' + config.stack.join(', '))}

${pic('stats.svg', 'GitHub stats')}

${pic('languages.svg', 'Most used languages')}

${pic('streak.svg', 'Contribution streak')}

${projects.map((p, i) => `<a href="${p.url}">${pic(`project-${i + 1}.svg`, p.name, '49%')}</a>`).reduce((acc, s, i) => acc + s + (i % 2 ? '\n<br>\n' : '\n'), '')}
${links.map(([k, v]) => `<a href="${k === 'email' && !v.startsWith('mailto:') ? 'mailto:' + v : v}">${pic(`link-${k}.svg`, LINKS[k].label, '200')}</a>`).join('\n')}

${pic('footer.svg', 'Everything up-to-date')}

</div>
`;
fs.writeFileSync(path.join(root, 'README.md'), readme);
console.log(`Cards written to assets/ (${SAMPLE ? 'sample data' : 'real data'}${photo ? ', photo' : ', initials'})`);

// ---------- sample data until the first GitHub Action run ----------
function sampleStats() {
  const r = rng('sample'), days = [], now = new Date();
  for (let i = 364; i >= 0; i--) {
    const d = new Date(now); d.setUTCDate(d.getUTCDate() - i);
    const busy = Math.sin(i / 23) > -0.2;
    days.push({ date: d.toISOString().slice(0, 10), count: busy && r() < 0.8 ? Math.floor(r() * r() * 14) : 0 });
  }
  for (let i = 120; i < 150; i++) days[i].count ||= 2;
  return {
    commits: 980, prs: 42, issues: 18, stars: 12, repos: 45, totalContributions: 1052, days,
    languages: [{ name: 'TypeScript', color: '#3178c6', size: 46 }, { name: 'JavaScript', color: '#f1e05a', size: 18 }, { name: 'HTML', color: '#e34c26', size: 12 }, { name: 'C#', color: '#178600', size: 10 }, { name: 'CSS', color: '#663399', size: 8 }, { name: 'PHP', color: '#4F5D95', size: 6 }],
    projects: [],
  };
}
