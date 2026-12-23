// Reads a floor plan picture: where the walls are, and which rectangles they enclose. Pure functions, no DOM, so it also runs in Node.
// img = { data: RGBA, width, height }. All points and rectangles going in and out are in that picture's pixels.

const MAX = 900;

// Shrink by averaging: thin lines fade, thick walls stay dark.
function greyOf({ data, width, height }) {
  const f = Math.max(1, Math.max(width, height) / MAX), w = Math.max(1, Math.round(width / f)), h = Math.max(1, Math.round(height / f));
  const sum = new Float64Array(w * h), n = new Uint32Array(w * h);
  for (let y = 0; y < height; y++) {
    const Y = Math.min(h - 1, y / f | 0) * w;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, al = data[i + 3] / 255, j = Y + Math.min(w - 1, x / f | 0);
      sum[j] += (data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11) * al + 255 * (1 - al); n[j]++;
    }
  }
  const g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = sum[i] / (n[i] || 1);
  return { g, w, h, f };
}

// Paper brightness = the commonest light tone.
function paperOf(g) { const hist = new Uint32Array(256); for (const v of g) hist[v]++; let best = 255; for (let v = 128; v < 256; v++) if (hist[v] > hist[best]) best = v; return best; }

// Pixels that sit inside an all-dark k x k square.
function opening(src, w, h, k) {
  if (k < 2) return src.slice();
  const S = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += src[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; }
  const box = (M, x0, y0, x1, y1) => M[y1 * (w + 1) + x1] - M[y0 * (w + 1) + x1] - M[y1 * (w + 1) + x0] + M[y0 * (w + 1) + x0];
  const C = new Int32Array((w + 1) * (h + 1)); // square top-left corners that fit
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += x + k <= w && y + k <= h && box(S, x, y, x + k, y + k) === k * k ? 1 : 0; C[(y + 1) * (w + 1) + x + 1] = C[y * (w + 1) + x + 1] + row; }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (src[y * w + x] && box(C, Math.max(0, x - k + 1), Math.max(0, y - k + 1), x + 1, y + 1)) out[y * w + x] = 1;
  return out;
}

// Length of the straight run through every pixel, across (dir 0) or down (dir 1).
function runs(src, w, h, dir) {
  const out = new Uint16Array(w * h), N = dir ? w : h, M = dir ? h : w, step = dir ? w : 1;
  for (let n = 0; n < N; n++) {
    const base = dir ? n : n * w;
    for (let m = 0; m < M;) {
      if (!src[base + m * step]) { m++; continue; }
      let e = m; while (e < M && src[base + e * step]) e++;
      for (const len = e - m; m < e; m++) out[base + m * step] = len;
    }
  }
  return out;
}

function extract(g, w, h, T) {
  const long = Math.max(w, h), dark = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) dark[i] = g[i] < T ? 1 : 0;
  const H = runs(dark, w, h, 0), V = runs(dark, w, h, 1), L0 = long * .05, maxT = Math.round(long * .045);
  // wall thickness = the commonest cross-section of long straight strokes (hairlines ignored)
  const hist = new Float64Array(maxT + 1);
  for (let i = 0; i < g.length; i++) { if (!dark[i]) continue; const a = H[i], b = V[i]; if (a >= L0 && b >= 3 && b <= maxT) hist[b]++; else if (b >= L0 && a >= 3 && a <= maxT) hist[a]++; }
  let t = 0; for (let v = 3; v <= maxT; v++) if (hist[v] > (hist[t] || 0)) t = v;
  const k = t ? Math.max(2, Math.round(t * .6)) : 1;
  const thick = opening(dark, w, h, k);
  // solid areas far fatter than a wall (phone bars, dark fills) are not walls
  const blob = opening(dark, w, h, Math.max((t || 4) * 3, Math.round(long * .035)));
  for (let i = 0; i < g.length; i++) if (blob[i]) thick[i] = 0;
  const h2 = runs(thick, w, h, 0), v2 = runs(thick, w, h, 1), L = Math.max((t || 3) * 2.5, long * .018);
  const data = new Uint8Array(w * h); let count = 0;
  for (let i = 0; i < data.length; i++) if (thick[i] && (h2[i] >= L || v2[i] >= L)) { data[i] = 1; count++; }
  return { data, count, t: t || 2 };
}

// Close door-sized gaps in line with a wall, so a room does not leak through its doors.
function bridge(data, w, h, t) {
  const long = Math.max(w, h), G = long * .085, need = Math.max(t * 2, long * .015), out = data.slice();
  for (const dir of [0, 1]) {
    const R = runs(data, w, h, dir), N = dir ? w : h, M = dir ? h : w, step = dir ? w : 1;
    for (let n = 0; n < N; n++) {
      const base = dir ? n : n * w; let last = -1;
      for (let m = 0; m < M; m++) {
        const i = base + m * step; if (!data[i]) continue;
        if (last >= 0 && m - last > 1 && m - last <= G && Math.max(R[i], R[base + last * step]) >= need) for (let q = last + 1; q < m; q++) out[base + q * step] = 1;
        last = m;
      }
    }
  }
  return out;
}

export function wallMask(img) {
  const { g, w, h, f } = greyOf(img), paper = paperOf(g);
  let m = extract(g, w, h, paper - 60);
  if (m.count < w * h * .004) { const soft = extract(g, w, h, paper - 28); if (soft.count > m.count) m = soft; } // faint walls
  const solid = bridge(m.data, w, h, m.t);
  const rows = new Int32Array((w + 1) * h), cols = new Int32Array((h + 1) * w); // running totals: any line's wall share in one step
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows[y * (w + 1) + x + 1] = rows[y * (w + 1) + x] + solid[y * w + x];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) cols[x * (h + 1) + y + 1] = cols[x * (h + 1) + y] + solid[y * w + x];
  return { w, h, f, t: m.t, data: m.data, solid, rows, cols };
}

export function growRoom(mask, px, py) {
  const { w, h, f, t, solid, rows, cols } = mask, sx = Math.floor(px / f), sy = Math.floor(py / f);
  if (!(sx >= 0 && sy >= 0 && sx < w && sy < h) || solid[sy * w + sx]) return null;
  const across = (y, a, b) => (rows[y * (w + 1) + b + 1] - rows[y * (w + 1) + a]) / (b - a + 1);
  const down = (x, a, b) => (cols[x * (h + 1) + b + 1] - cols[x * (h + 1) + a]) / (b - a + 1);
  const TH = .55;
  let x0 = sx, y0 = sy, x1 = sx, y1 = sy, moved = true;
  while (moved) {
    moved = false;
    if (down(x0 - (x0 > 0), y0, y1) < TH || !x0) { if (!x0) return null; x0--; moved = true; }
    if (down(x1 + (x1 < w - 1), y0, y1) < TH || x1 === w - 1) { if (x1 === w - 1) return null; x1++; moved = true; }
    if (across(y0 - (y0 > 0), x0, x1) < TH || !y0) { if (!y0) return null; y0--; moved = true; }
    if (across(y1 + (y1 < h - 1), x0, x1) < TH || y1 === h - 1) { if (y1 === h - 1) return null; y1++; moved = true; }
  }
  const min = Math.max(w, h) * .035;
  if (x1 - x0 < min || y1 - y0 < min) return null;
  // share of each side that is really wall (before doors were closed)
  const real = (hz, c) => { let n = 0; const a = hz ? x0 : y0, b = hz ? x1 : y1; for (let q = a; q <= b; q++) n += mask.data[hz ? c * w + q : q * w + c]; return n / (b - a + 1); };
  const sure = Math.min(real(true, y0 - 1), real(true, y1 + 1), real(false, x0 - 1), real(false, x1 + 1)) >= .6;
  // step out to the middle of each wall, so neighbouring rooms share a line
  const half = (line, c, d, lim) => { let n = 0; while (n < t * 2 && c + d * (n + 1) >= 0 && c + d * (n + 1) < lim && line(c + d * (n + 1)) >= TH) n++; return Math.min(n, Math.round(t * 1.5)) / 2; };
  const l = half(x => down(x, y0, y1), x0, -1, w), r = half(x => down(x, y0, y1), x1, 1, w), u = half(y => across(y, x0, x1), y0, -1, h), d = half(y => across(y, x0, x1), y1, 1, h);
  return { x0: (x0 - l) * f, y0: (y0 - u) * f, x1: (x1 + 1 + r) * f, y1: (y1 + 1 + d) * f, sure };
}

const area = r => (r.x1 - r.x0) * (r.y1 - r.y0);
const inter = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

export function findRooms(mask) {
  const { w, h, f } = mask, step = Math.max(6, Math.round(Math.max(w, h) / 40)), all = [];
  for (let y = step >> 1; y < h; y += step) for (let x = step >> 1; x < w; x += step) {
    const r = growRoom(mask, (x + .5) * f, (y + .5) * f); if (!r) continue;
    const same = all.find(q => inter(q, r) > .9 * Math.max(area(q), area(r)));
    if (same) same.hits++; else all.push({ ...r, hits: 1 });
  }
  const holds = (a, b) => area(a) > area(b) * 1.25 && inter(a, b) > area(b) * .85;
  const list = all.filter(a => !all.some(b => b !== a && b.hits > 1 && holds(a, b))).sort((a, b) => b.sure - a.sure || b.hits - a.hits || area(b) - area(a));
  const out = [];
  for (const r of list) if (out.every(q => inter(q, r) < .12 * Math.min(area(q), area(r)))) out.push(r);
  return out.map(({ hits, ...r }) => r).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}
