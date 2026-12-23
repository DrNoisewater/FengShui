// What a home is, as plain data, plus everything that can be worked out from it. No three.js here, so it also runs in Node.
//
// Units are feet. x runs left to right and z runs down the plan (top of the plan = 0). Rooms are upright rectangles.
// home = {
//   id, name, source?: { url, address, beds, baths, sqft, price },
//   rooms: [{ n: 'Living room', type: 'living', x0, z0, x1, z1 }],           // L-shaped rooms = two rooms with k:'n' between them
//   openings: [{ k, hz, c, a, b, side?, hinge?, front? }],                    // on the wall line z = c (hz) or x = c (!hz), from a to b
//        // k: 'd' door, 'o' cased opening, 'n' no wall at all, 'w' window, 's' sliding glass door, 'g' garage door
//   fixed?: [items],   // kitchen and bath fixtures (catalog items with fix: 1)
//   walls?, doors?, blocks?, face?, custom?   // only the built-in home sets these; otherwise they are worked out
// }
// Several floors sit side by side on the plan with a gap between them; every floor gets its own bagua.
export const WALL_IN = .35, WALL_OUT = .5, CEIL = 9;

export const TYPES = {
  living: { n: 'Living room', floor: 'oak', w: 16, d: 14, open: 1 }, family: { n: 'Family room', floor: 'oak', w: 15, d: 14, open: 1 },
  dining: { n: 'Dining room', floor: 'oak', w: 11, d: 11, open: 1 }, kitchen: { n: 'Kitchen', floor: 'oak', w: 12, d: 12, open: 1 },
  primary: { n: 'Primary bedroom', floor: 'carpet', w: 14, d: 13 }, bedroom: { n: 'Bedroom', floor: 'carpet', w: 11, d: 11 },
  office: { n: 'Office', floor: 'oak', w: 10, d: 10 }, bath: { n: 'Bathroom', floor: 'tile', w: 9, d: 6 },
  closet: { n: 'Closet', floor: 'carpet', w: 6, d: 5 }, laundry: { n: 'Laundry', floor: 'tile', w: 7, d: 6 },
  hall: { n: 'Hall', floor: 'oak', w: 12, d: 4, open: 1 }, entry: { n: 'Entry', floor: 'oak', w: 7, d: 6, open: 1 },
  stairs: { n: 'Stairs', floor: 'oak', w: 10, d: 4 }, storage: { n: 'Storage', floor: 'concrete', w: 8, d: 6 },
  garage: { n: 'Garage', floor: 'concrete', w: 20, d: 21, out: 1 }, patio: { n: 'Patio', floor: 'concrete', w: 12, d: 8, out: 1, bare: 1 },
  other: { n: 'Room', floor: 'oak', w: 10, d: 10 },
};
const NAMES = [['garage', /garage|carport/], ['patio', /patio|deck|balcony|porch|terrace|lanai|yard/], ['laundry', /laundry|utility|mud/], ['closet', /closet|wardrobe|\bw\.?i\.?c\b|dressing|pantry|linen/],
  ['bath', /bath|powder|half ba|ensuite|en-suite|\bwc\b|toilet|shower/], ['stairs', /stair|landing/], ['entry', /entry|foyer|vestibule|entrance/], ['hall', /hall|corridor|passage/],
  ['kitchen', /kitchen|kitchenette/], ['dining', /dining|breakfast|nook|eat-in/], ['primary', /(primary|master|main|owner'?s?).*(bed|suite)|^(primary|master)$/], ['office', /office|study|den\b|library|studio|work ?room/],
  ['family', /family|great|bonus|game|media|rec\b|recreation|loft|sun ?room|florida/], ['bedroom', /bed ?room|\bbed\b|\bbr\b|guest|nursery|suite/], ['living', /living|lounge|sitting|front room|parlou?r/], ['storage', /storage|basement|mech|furnace|attic|shed/]];
export function guessType(name) { const s = String(name).toLowerCase(); return (NAMES.find(([, r]) => r.test(s)) || ['other'])[0]; }

const r2 = v => Math.round(v * 100) / 100;
export const roomW = r => r.x1 - r.x0, roomD = r => r.z1 - r.z0;
export const isOut = r => !!TYPES[r.type]?.out;
export function roomAt(home, x, z) { let best = null; for (const r of home.rooms) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && (!best || roomW(r) * roomD(r) < roomW(best) * roomD(best))) best = r; return best; }
export const areaOf = home => home.rooms.reduce((s, r) => s + (isOut(r) ? 0 : roomW(r) * roomD(r)), 0);
export function boundsOf(rooms) { const b = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }; for (const r of rooms) { b.x0 = Math.min(b.x0, r.x0); b.z0 = Math.min(b.z0, r.z0); b.x1 = Math.max(b.x1, r.x1); b.z1 = Math.max(b.z1, r.z1); } return b; }

// Move and scale a whole home. scaleHome keeps door widths real; it slides them along their wall instead.
export function scaleHome(home, k, dx = 0, dz = 0) {
  const X = v => r2(v * k + dx), Z = v => r2(v * k + dz);
  home.rooms = home.rooms.map(r => ({ ...r, x0: X(r.x0), x1: X(r.x1), z0: Z(r.z0), z1: Z(r.z1) }));
  home.openings = (home.openings || []).map(o => { const A = o.hz ? X : Z, C = o.hz ? Z : X, m = A((o.a + o.b) / 2), w = o.k === 'n' ? (o.b - o.a) * k : o.b - o.a; return { ...o, c: C(o.c), a: r2(m - w / 2), b: r2(m + w / 2) }; });
  return home;
}

// Pull room edges that nearly line up onto the same line, so hand-drawn rooms share walls instead of leaving slivers.
export function tidy(rooms, tol = .8) {
  const out = rooms.map(r => ({ ...r }));
  for (const [lo, hi] of [['x0', 'x1'], ['z0', 'z1']]) {
    const es = []; for (const r of out) { es.push({ r, k: lo, v: r[lo] }, { r, k: hi, v: r[hi] }); }
    es.sort((a, b) => a.v - b.v);
    let i = 0;
    while (i < es.length) {
      let j = i; const group = [];
      while (j < es.length && es[j].v - es[i].v <= tol) group.push(es[j++]);
      const m = r2(group.reduce((s, e) => s + e.v, 0) / group.length); for (const e of group) e.n = m; i = j;
    }
    for (const e of es) e.r[e.k] = e.n;
  }
  return out.filter(r => roomW(r) > 1 && roomD(r) > 1);
}

// Every stretch of room edge: { hz, c, a, b, neg, pos } with the room index on the low and high side (-1 = outside).
export function edgesOf(rooms) {
  const lines = new Map(), add = (hz, c, a, b, side, i) => { const k = (hz ? 'h' : 'v') + Math.round(c * 20); if (!lines.has(k)) lines.set(k, { hz, c, s: [] }); lines.get(k).s.push({ a, b, side, i }); };
  rooms.forEach((r, i) => { add(true, r.z0, r.x0, r.x1, 1, i); add(true, r.z1, r.x0, r.x1, -1, i); add(false, r.x0, r.z0, r.z1, 1, i); add(false, r.x1, r.z0, r.z1, -1, i); });
  const out = [];
  for (const { hz, c, s } of lines.values()) {
    const cuts = [...new Set(s.flatMap(e => [e.a, e.b]))].sort((p, q) => p - q); let last = null;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1]; if (b - a < .05) continue; const m = (a + b) / 2;
      const at = side => s.find(e => e.side === side && e.a < m && e.b > m)?.i ?? -1, neg = at(-1), pos = at(1);
      if (neg < 0 && pos < 0) { last = null; continue; }
      if (last && last.neg === neg && last.pos === pos && Math.abs(last.b - a) < .05) last.b = b; else out.push(last = { hz, c, a, b, neg, pos });
    }
  }
  return out;
}

const bare = r => !r || !!TYPES[r.type]?.bare;
// Walls in the builder's format: [x1, z1, x2, z2, thickness, ops, exterior], ops = [a, b, kind, side, hinge]
export function wallsOf(home) {
  if (home.walls) return home.walls;
  const runs = [];
  for (const e of edgesOf(home.rooms)) {
    const A = home.rooms[e.neg], B = home.rooms[e.pos]; if (bare(A) && bare(B)) continue;
    const ext = bare(A) || bare(B) || isOut(A) || isOut(B);
    const p = runs.find(q => q.hz === e.hz && q.ext === ext && Math.abs(q.c - e.c) < .03 && Math.abs(q.b - e.a) < .05);
    if (p) p.b = e.b; else runs.push({ hz: e.hz, c: e.c, a: e.a, b: e.b, ext });
  }
  return runs.map(w => {
    const ops = (home.openings || []).filter(o => o.hz === w.hz && Math.abs(o.c - w.c) < .3)
      .map(o => [Math.max(o.a, w.a), Math.min(o.b, w.b), o.k, o.side ?? 1, o.hinge ?? 0]).filter(o => o[1] - o[0] > .6);
    const e = w.ext ? WALL_OUT / 2 : 0, a = w.a - e, b = w.b + e;
    return w.hz ? [a, w.c, b, w.c, w.ext ? WALL_OUT : WALL_IN, ops, w.ext ? 1 : 0] : [w.c, a, w.c, b, w.ext ? WALL_OUT : WALL_IN, ops, w.ext ? 1 : 0];
  });
}

/* ---------- a first guess at doors and windows ---------- */
const PRIV = { bath: 3, closet: 4, bedroom: 2, primary: 2, garage: 3, storage: 4, laundry: 3, office: 2, other: 2, stairs: 2 };
const OPENP = new Set(['living', 'family', 'dining', 'kitchen', 'entry', 'hall']);
function linkCost(A, B) {
  const a = A.type, b = B.type, bath = a === 'bath' ? A : b === 'bath' ? B : null;
  if (bath && /primary|master|en-?suite/i.test(bath.n)) return a === 'primary' || b === 'primary' ? 1 : 6;
  if (bath && (a === 'hall' || b === 'hall')) return 1;
  if (OPENP.has(a) && OPENP.has(b)) return 1;
  const p = [a, b].sort().join('+');
  if (/bath\+primary|bedroom\+closet|closet\+primary/.test(p)) return 2;
  if (a === 'hall' || b === 'hall') return 2;
  if (OPENP.has(a) || OPENP.has(b)) return /garage/.test(p) ? (/entry|kitchen/.test(p) ? 3 : 5) : /closet/.test(p) ? 5 : 3;
  if (/bath\+bedroom/.test(p) || /garage\+laundry/.test(p)) return 4;
  return 8;
}
export function autoOpenings(rooms) {
  const out = [], es = edgesOf(rooms), taken = [];
  const free = (hz, c, a, b) => !taken.some(o => o.hz === hz && Math.abs(o.c - c) < .3 && o.a < b + .3 && o.b > a - .3);
  const put = o => { o.c = r2(o.c); o.a = r2(o.a); o.b = r2(o.b); out.push(o); taken.push(o); return o; };
  const T = i => rooms[i].type;
  const links = es.filter(e => e.neg >= 0 && e.pos >= 0 && !bare(rooms[e.neg]) && !bare(rooms[e.pos]) && e.b - e.a > 3).map(e => ({ ...e, cost: linkCost(rooms[e.neg], rooms[e.pos]) - Math.min(.9, (e.b - e.a) / 40) }));
  // join every room with the fewest, most natural doors (a minimum spanning tree), plus the open-plan gaps
  const root = rooms.map((_, i) => i), find = i => root[i] === i ? i : root[i] = find(root[i]);
  links.sort((p, q) => p.cost - q.cost);
  for (const e of links) {
    const a = T(e.neg), b = T(e.pos), open = OPENP.has(a) && OPENP.has(b), same = find(e.neg) === find(e.pos), L = e.b - e.a;
    if (same && !(open && /living|family|kitchen|dining/.test(a) && /living|family|kitchen|dining/.test(b))) continue;
    root[find(e.neg)] = find(e.pos);
    if (open) { const w = Math.min(L - .8, 9), m = (e.a + e.b) / 2; put({ k: 'o', hz: e.hz, c: e.c, a: m - w / 2, b: m + w / 2 }); }
    else { const s = e.a + .5, into = (PRIV[a] || 0) >= (PRIV[b] || 0) ? -1 : 1; put({ k: 'd', hz: e.hz, c: e.c, a: s, b: s + 2.7, side: into, hinge: 0 }); }
  }
  // sliding doors to a patio, a garage door, the front door
  const outer = i => es.filter(e => (e.neg === i && bare(rooms[e.pos])) || (e.pos === i && bare(rooms[e.neg])));
  for (const e of es) { if (e.neg < 0 || e.pos < 0 || bare(rooms[e.neg]) === bare(rooms[e.pos]) || e.b - e.a < 5) continue; const m = (e.a + e.b) / 2, w = Math.min(6, e.b - e.a - 1); if (!out.some(o => o.k === 's' && o.p === rooms[e.neg])) put({ k: 's', hz: e.hz, c: e.c, a: m - w / 2, b: m + w / 2 }); }
  const house = boundsOf(rooms.filter(r => !isOut(r)));
  rooms.forEach((r, i) => {
    if (r.type !== 'garage') return;
    const far = outer(i).filter(e => e.b - e.a > 9).sort((p, q) => { const d = e => e.hz ? Math.abs(e.c - (house.z0 + house.z1) / 2) : Math.abs(e.c - (house.x0 + house.x1) / 2); return d(q) - d(p); })[0];
    if (far) { const w = Math.min(16.5, far.b - far.a - 2), m = (far.a + far.b) / 2; put({ k: 'g', hz: far.hz, c: far.c, a: m - w / 2, b: m + w / 2 }); }
  });
  for (const t of ['entry', 'hall', 'living', 'family', 'dining', 'kitchen', 'other', 'bedroom']) {
    const es2 = rooms.flatMap((r, i) => r.type === t ? outer(i) : []).filter(e => e.b - e.a > 3.4 && (e.neg < 0 || e.pos < 0));
    if (!es2.length) continue;
    // the lowest edge on the plan is usually the street side
    const e = es2.sort((p, q) => (q.hz ? q.c + 100 : 0) - (p.hz ? p.c + 100 : 0))[0], L = e.b - e.a, s = L < 8 ? (e.a + e.b) / 2 - 1.5 : e.a + 1;
    if (free(e.hz, e.c, s, s + 3)) { put({ k: 'd', hz: e.hz, c: e.c, a: s, b: s + 3, side: e.neg >= 0 ? -1 : 1, hinge: 0, front: 1 }); break; }
  }
  // windows on the longer outside walls of rooms people live in
  rooms.forEach((r, i) => {
    if (!/living|family|dining|kitchen|bedroom|primary|office|other/.test(r.type)) return;
    outer(i).filter(e => e.b - e.a > 5).sort((p, q) => (q.b - q.a) - (p.b - p.a)).slice(0, 2).forEach(e => {
      const L = e.b - e.a, n = L > 15 ? 2 : 1, w = Math.min(4, L * .4);
      for (let k = 0; k < n; k++) { const m = e.a + L * (k + 1) / (n + 1); if (free(e.hz, e.c, m - w / 2, m + w / 2)) put({ k: 'w', hz: e.hz, c: e.c, a: m - w / 2, b: m + w / 2 }); }
    });
  });
  return out;
}

/* ---------- everything the planner needs, worked out once per home ---------- */
const doorName = (home, o) => {
  if (o.front) return 'Front door'; if (o.k === 'g') return 'Car door'; if (o.k === 's') return 'Sliding door';
  const m = (o.a + o.b) / 2, at = s => home.rooms.find(r => o.hz ? m > r.x0 && m < r.x1 && (s < 0 ? Math.abs(r.z1 - o.c) < .3 : Math.abs(r.z0 - o.c) < .3) : m > r.z0 && m < r.z1 && (s < 0 ? Math.abs(r.x1 - o.c) < .3 : Math.abs(r.x0 - o.c) < .3));
  const a = at(-1), b = at(1), r = [a, b].filter(Boolean).sort((p, q) => (PRIV[q.type] || 0) - (PRIV[p.type] || 0))[0];
  return (r?.n || 'Room') + (o.k === 'd' ? ' door' : ' opening');
};
// { walls, segs: [x0,z0,x1,z1,t], solids: [x0,z0,x1,z1], doors: [{ n, x, z, hz, w, k, front }], windows: [same], rooms, bounds, floors: [{ x0,z0,x1,z1, face }] }
// face = which side of the floor you come in from: 'z1' bottom of the plan, 'z0' top, 'x0' left, 'x1' right.
const geoCache = new WeakMap();
export function geometry(home) {
  if (geoCache.has(home)) return geoCache.get(home);
  const walls = wallsOf(home), segs = [], solids = [];
  for (const [x1, z1, x2, z2, t, ops = []] of walls) {
    const hz = z1 === z2, a0 = hz ? Math.min(x1, x2) : Math.min(z1, z2), a1 = hz ? Math.max(x1, x2) : Math.max(z1, z2), c = hz ? z1 : x1; let cur = a0;
    const solid = (a, b) => { if (b - a > .01) solids.push(hz ? [a, c - t / 2, b, c + t / 2] : [c - t / 2, a, c + t / 2, b]); };
    const seg = (a, b) => { if (b - a > .01) { solid(a, b); segs.push(hz ? [a, c, b, c, t] : [c, a, c, b, t]); } };
    for (const [a, b, k] of ops.slice().sort((p, q) => p[0] - q[0])) { seg(cur, a); if (k === 'w') seg(a, b); if (k === 's' || k === 'g') solid(a, b); cur = b; }
    seg(cur, a1);
  }
  for (const b of home.blocks || []) solids.push(b);
  const op = o => ({ n: doorName(home, o), x: o.hz ? (o.a + o.b) / 2 : o.c, z: o.hz ? o.c : (o.a + o.b) / 2, hz: o.hz, w: o.b - o.a, k: o.k, front: !!o.front });
  const list = home.openings || [];
  const doors = home.doors ? home.doors.map(d => ({ w: 2.8, k: 'd', ...d })) : list.filter(o => 'dosg'.includes(o.k)).map(op), windows = home.windows || list.filter(o => o.k === 'w' || o.k === 's').map(op);
  // floors: groups of touching indoor rooms
  const inn = home.rooms.filter(r => !isOut(r)), seen = new Set(), floors = [];
  for (const r of inn) {
    if (seen.has(r)) continue; const grp = [r]; seen.add(r);
    for (let i = 0; i < grp.length; i++) for (const o of inn) if (!seen.has(o) && o.x0 < grp[i].x1 + .6 && o.x1 > grp[i].x0 - .6 && o.z0 < grp[i].z1 + .6 && o.z1 > grp[i].z0 - .6) { seen.add(o); grp.push(o); }
    const b = boundsOf(grp), inB = d => d.x > b.x0 - 1 && d.x < b.x1 + 1 && d.z > b.z0 - 1 && d.z < b.z1 + 1, d = doors.find(q => q.front && inB(q));
    b.face = home.face || (d ? (d.hz ? (Math.abs(d.z - b.z0) < Math.abs(d.z - b.z1) ? 'z0' : 'z1') : (Math.abs(d.x - b.x0) < Math.abs(d.x - b.x1) ? 'x0' : 'x1')) : floors[0]?.face || 'z1');
    b.area = grp.reduce((s, q) => s + roomW(q) * roomD(q), 0); floors.push(b);
  }
  const g = { home, walls, segs, solids, doors, windows, rooms: home.rooms, bounds: boundsOf(home.rooms), floors, front: doors.find(d => d.front) || doors[0] || null };
  geoCache.set(home, g); return g;
}

// A walk through every room you can reach from the front door: [x, z] passes through, [x, z, yaw] stops and looks around.
export function tourOf(home, spots) {
  if (home.tour) return home.tour;
  const near = (o, s) => { const m = (o.a + o.b) / 2; return roomAt(home, o.hz ? m : o.c + s, o.hz ? o.c + s : m); }, links = new Map(home.rooms.map(r => [r, []]));
  for (const o of home.openings || []) { if (!'don'.includes(o.k)) continue; const a = near(o, -.6), b = near(o, .6); if (!a || !b || a === b || isOut(a) || isOut(b)) continue; const p = o.hz ? [(o.a + o.b) / 2, o.c] : [o.c, (o.a + o.b) / 2]; links.get(a).push([p, b]); links.get(b).push([p, a]); }
  const f = geometry(home).front, first = (f && [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([x, z]) => roomAt(home, f.x + x, f.z + z)).find(r => r && !isOut(r))) || home.rooms.find(r => !isOut(r)); if (!first) return [];
  const out = [], seen = new Set(), at = r => { const s = spots[home.rooms.indexOf(r)]; return s.w || [s.x, s.z]; };
  (function visit(r) {
    seen.add(r); const s = at(r); out.push(s);
    for (const [p, n] of links.get(r)) if (!seen.has(n)) { out.push(p); visit(n); out.push(p, [s[0], s[1]]); }
  })(first);
  return out;
}

/* ---------- bagua ---------- */
export const ZONES = [['Wealth', 'Wood · purple', 0x7b4fa0], ['Fame', 'Fire · red', 0xc8402f], ['Relationships', 'Earth · pink', 0xe48aa0], ['Family', 'Wood · green', 0x3f8a4a], ['Health', 'Earth · yellow', 0xd4a73c], ['Children', 'Metal · white', 0xbfc3c9], ['Knowledge', 'Earth · blue', 0x3d6fb0], ['Career', 'Water · black', 0x20354a], ['Helpful people', 'Metal · grey', 0x8d8f95]];
// Zones are read standing at the entry looking in: 0-2 far left to far right, 3-5 middle, 6-8 near side. -1 = outside.
export function zoneOf(home, x, z) {
  for (const f of geometry(home).floors) {
    if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
    const X = (x - f.x0) / (f.x1 - f.x0), Z = (z - f.z0) / (f.z1 - f.z0);
    const [u, v] = { z1: [X, Z], z0: [1 - X, 1 - Z], x0: [Z, 1 - X], x1: [1 - Z, X] }[f.face];
    return Math.min(2, u * 3 | 0) + 3 * Math.min(2, v * 3 | 0);
  }
  return -1;
}
export function zoneRect(f, i) {
  const u = i % 3, v = i / 3 | 0, W = (f.x1 - f.x0) / 3, D = (f.z1 - f.z0) / 3;
  const [cx, cz] = { z1: [u, v], z0: [2 - u, 2 - v], x0: [2 - v, u], x1: [v, 2 - u] }[f.face];
  return { x0: f.x0 + cx * W, z0: f.z0 + cz * D, x1: f.x0 + (cx + 1) * W, z1: f.z0 + (cz + 1) * D };
}

/* ---------- items ---------- */
// An item is { t, x, z, r, f?, off?, w?, d?, h?, n?, fix? }: catalog type, centre in feet, degrees around the vertical, finish index, lamp off,
// its own real size if it differs from the catalog, its own name, and fix: 1 for things that belong to the home (kitchen, bath).
// r = 0 faces +z (down the plan), 90 faces +x (right), 180 faces -z, -90 faces -x.
export const sizeOf = (T, it) => ({ w: it.w || T[it.t].w, d: it.d || T[it.t].d });
export function footprint(T, it) { const s = sizeOf(T, it), a = it.r * Math.PI / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a)); return { hw: s.w / 2 * c + s.d / 2 * n, hd: s.w / 2 * n + s.d / 2 * c }; }
