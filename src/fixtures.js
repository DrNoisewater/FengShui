// Kitchen, bath, laundry and stairs for homes other than ours: catalog entries, and a sensible first layout.
import { rbox, box, cyl, sph, lathe, tube, torus, sub, mat, wood, lacquer, metal, chrome, ceramic, glass, mirror, THREE } from './kit.js';
import { geometry, roomW, roomD } from './home.js';
import { over, rectOf } from './fengshui.js';
import { doorRects, sidesOf } from './movein.js';

/* ---------- looks ---------- */
const fin = (...a) => a.map(([n, c]) => ({ n, c }));
const CAB = fin(['Espresso', 0x2b2622], ['White', 0xecebe6], ['Sage', 0x7f917a], ['Navy', 0x2f3f5c], ['Oak', 0xc39a63]);
const WHITE = fin(['White', 0xf7f6f2], ['Grey', 0xa9adb2], ['Black', 0x232325]);
const STEEL = fin(['Steel', 0xc4c8cc], ['Black steel', 0x3a3c40], ['White', 0xecebe6]);
const door = f => new THREE.Color(f).multiplyScalar(1.15).getHex();
const quartz = () => mat(0xe9e4dc, { roughness: .22 }), pull = () => metal(0xb7a98c, .3), dark = () => lacquer(0x141414, .3), white = () => ceramic(0xf7f6f2);

// base cabinets, front +z, countertop at 3.07
function base(g, w, d, f) {
  const n = Math.max(1, Math.round(w / 1.6)), D = door(f);
  box(g, w, .35, d - .25, 0, 0, -.1, dark());
  box(g, w, 2.6, d - .1, 0, .35, -.05, lacquer(f, .45));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + .5) * w / n, cw = w / n - .06;
    rbox(g, cw, .55, .06, x, 2.3, d / 2 - .07, lacquer(D, .4), .015);
    rbox(g, cw, 1.8, .06, x, .42, d / 2 - .07, lacquer(D, .4), .015);
    box(g, Math.min(.5, cw * .5), .05, .06, x, 2.55, d / 2 - .02, pull());
    box(g, .05, .5, .06, x + (i % 2 ? -1 : 1) * (cw / 2 - .2), 1.6, d / 2 - .02, pull());
  }
  rbox(g, w, .12, d, 0, 2.95, 0, quartz(), .02);
}
function washer(g, f, dryer) {
  rbox(g, 2.3, 3.2, 2.3, 0, 0, -.02, ceramic(f), .08);
  torus(g, .62, .08, 0, 1.5, 1.14, chrome()).rotation.x = 0;
  cyl(g, .58, .58, .04, 0, 1.48, 1.12, glass(dryer ? 0x8a8078 : 0x6a7c8c, .6)).rotation.x = Math.PI / 2;
  rbox(g, 2.3, .5, .08, 0, 2.7, 1.12, mat(0xe7e6e2, { roughness: .4 }), .03);
  cyl(g, .12, .12, .06, .7, 2.89, 1.17, chrome()).rotation.x = Math.PI / 2;
}

const K = 'Kitchen & bath';
export const FIXED = {
  k_counter: { n: 'Kitchen counter', c: K, w: 3, d: 2, surf: 3.07, fix: 1, para: 1, finishes: CAB, b(g, f, it) { base(g, it?.w || 3, it?.d || 2, f); } },
  k_sink: { n: 'Counter with sink', c: K, w: 3, d: 2, fix: 1, finishes: CAB,
    b(g, f) {
      base(g, 3, 2, f);
      rbox(g, 1.6, .04, 1.2, 0, 3.05, .1, metal(0x8a8e93, .25), .02); rbox(g, 1.4, .02, 1, 0, 3.09, .1, metal(0x4a4d51, .35), .01);
      tube(g, [[0, 3.07, -.7], [0, 3.9, -.7], [0, 4.1, -.5], [0, 3.9, -.3], [0, 3.7, -.3]], .05, chrome());
    } },
  k_range: { n: 'Stove and oven', c: K, w: 2.5, d: 2.2, fix: 1, finishes: STEEL,
    b(g, f) {
      const s = metal(f, .28);
      rbox(g, 2.5, 3, 2.1, 0, 0, -.05, s, .03);
      rbox(g, 2.1, 1.5, .05, 0, .5, 1.02, dark(), .02); box(g, 1.7, .05, .08, 0, 2.15, 1.06, chrome());
      rbox(g, 2.5, .08, 2.1, 0, 3, -.05, dark(), .02);
      for (const [x, z] of [[-.6, -.5], [.6, -.5], [-.6, .45], [.6, .45]]) torus(g, .28, .03, x, 3.1, z, metal(0x2a2a2a, .4));
      rbox(g, 2.5, .6, .25, 0, 3.05, -.97, s, .02);
      for (let i = 0; i < 4; i++) cyl(g, .06, .06, .08, -.9 + i * .6, 2.7, 1.04, dark()).rotation.x = Math.PI / 2;
    } },
  k_fridge: { n: 'Fridge', c: K, w: 3, d: 2.6, fix: 1, finishes: STEEL,
    b(g, f) {
      rbox(g, 3, 6, 2.4, 0, 0, -.1, metal(f, .28), .06);
      box(g, .03, 3.5, .03, 0, 2.4, 1.11, dark()); box(g, 2.9, .03, .03, 0, 2.4, 1.11, dark());
      for (const x of [-.18, .18]) tube(g, [[x, 2.9, 1.1], [x, 3, 1.25], [x, 4.8, 1.25], [x, 4.9, 1.1]], .04, chrome());
      tube(g, [[-.8, 2.2, 1.1], [-.8, 2.2, 1.23], [.8, 2.2, 1.23], [.8, 2.2, 1.1]], .04, chrome());
      rbox(g, .9, 1.2, .03, -.6, 3.8, 1.11, dark(), .02);
    } },
  k_uppers: { n: 'Wall cabinets', c: K, w: 3, d: 1.15, wall: 1, fix: 1, para: 1, finishes: CAB,
    b(g, f, it) {
      const w = it?.w || 3, d = it?.d || 1.15, n = Math.max(1, Math.round(w / 1.2)), cw = w / n;
      rbox(g, w, 2.4, d - .08, 0, 4.6, -.04, lacquer(f, .45), .02);
      for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * cw; rbox(g, cw - .06, 2.3, .05, x, 4.65, d / 2 - .06, lacquer(door(f), .4), .015); box(g, .04, .45, .05, x + (i % 2 ? -1 : 1) * (cw / 2 - .16), 4.8, d / 2 - .02, pull()); }
    } },
  k_island: { n: 'Kitchen island', c: K, w: 5.5, d: 3.2, surf: 3.04, fix: 1, para: 1, finishes: CAB,
    b(g, f, it) {
      const w = it?.w || 5.5, d = it?.d || 3.2, n = Math.max(1, Math.round((w - .6) / 1.7)), cw = (w - .6) / n;
      rbox(g, w - .6, 2.9, d - .6, 0, 0, 0, lacquer(f, .45), .03);
      for (let i = 0; i < n; i++) { const x = -(w - .6) / 2 + (i + .5) * cw; rbox(g, cw - .1, 2.3, .06, x, .35, -(d - .6) / 2 - .02, lacquer(door(f), .4), .015); box(g, .55, .05, .05, x, 2.4, -(d - .6) / 2 - .07, pull()); }
      rbox(g, w, .14, d, 0, 2.9, 0, quartz(), .03);
      for (const s of [-1, 1]) rbox(g, .14, 2.9, d, s * (w / 2 - .07), 0, 0, quartz(), .03);
    } },
  b_vanity: { n: 'Bathroom vanity and mirror', c: K, w: 4, d: 1.9, surf: 2.82, fix: 1, para: 1, finishes: CAB,
    b(g, f, it) {
      const w = it?.w || 4, d = it?.d || 1.9, n = Math.max(1, Math.round(w / 1.6)), cw = (w - .1) / n;
      rbox(g, w - .1, 2.7, d - .15, 0, 0, -.05, lacquer(f, .45), .03);
      for (let i = 0; i < n; i++) { const x = -(w - .1) / 2 + (i + .5) * cw; rbox(g, cw - .08, 2.1, .05, x, .35, d / 2 - .1, lacquer(door(f), .4), .015); box(g, .4, .05, .05, x, 2.2, d / 2 - .05, pull()); }
      rbox(g, w, .12, d, 0, 2.7, 0, quartz(), .02);
      lathe(g, [[0, 0], [.55, .02], [.62, .3], [.6, .32], [.52, .06], [0, .06]], 0, 2.82, .1, white()).scale.set(1, 1, .8);
      tube(g, [[0, 2.82, -.65], [0, 3.4, -.65], [0, 3.5, -.45], [0, 3.35, -.3]], .04, chrome());
      rbox(g, w - .2, 3, .04, 0, 3.7, -d / 2 + .03, mat(0x2a2522), .02); rbox(g, w - .4, 2.8, .04, 0, 3.8, -d / 2 + .06, mirror(), .02);
      rbox(g, w * .6, .25, .25, 0, 6.85, -d / 2 + .15, mat(0xfff8ec, { emissive: 0xfff0d6, emissiveIntensity: .25 }), .08).userData.vanityLight = 1;
    } },
  b_toilet: { n: 'Toilet', c: K, w: 1.6, d: 2.2, fix: 1, finishes: WHITE,
    b(g, f) {
      const c = ceramic(f);
      rbox(g, 1.5, 1.35, .6, 0, 1.25, -.75, c, .12); rbox(g, 1.6, .1, .7, 0, 2.6, -.75, c, .04);
      lathe(g, [[0, 0], [.42, 0], [.38, .6], [.58, 1.2], [.6, 1.3], [0, 1.3]], 0, 0, .15, c).scale.set(1, 1, 1.3);
      rbox(g, 1.2, .08, 1.6, 0, 1.32, .15, c, .04);
    } },
  b_tub: { n: 'Bathtub', c: K, w: 5, d: 2.5, fix: 1, para: 1, finishes: WHITE,
    b(g, f, it) {
      const w = it?.w || 5, d = it?.d || 2.5;
      rbox(g, w, 1.7, d, 0, 0, 0, ceramic(f), .1);
      rbox(g, w - .5, .3, d - .4, 0, 1.45, 0, mat(0xdfe9ef, { roughness: .05, transparent: true, opacity: .8 }), .1);
      tube(g, [[-w / 2 + .1, 2.6, 0], [-w / 2 + .45, 2.6, 0], [-w / 2 + .6, 2.4, 0]], .05, chrome()); sph(g, .08, -w / 2 + .2, 2.2, .4, chrome());
      tube(g, [[-w / 2, 7, d / 2 - .1], [w / 2, 7, d / 2 - .1]], .03, chrome());
    } },
  b_shower: { n: 'Shower', c: K, w: 3, d: 3, fix: 1, finishes: WHITE,
    b(g, f) {
      rbox(g, 3, .3, 3, 0, 0, 0, ceramic(f), .05);
      box(g, 3, 6.8, .06, 0, .3, 1.46, glass(0xe4f1f5, .15)).castShadow = false;
      box(g, .08, 6.8, .08, -1.46, .3, 1.46, chrome()); box(g, 3, .08, .08, 0, 7.06, 1.46, chrome());
      tube(g, [[0, 6, -1.45], [0, 6.4, -1.1]], .05, chrome()); cyl(g, .25, .25, .05, 0, 6.35, -1.05, chrome());
    } },
  l_washer: { n: 'Washer', c: K, w: 2.3, d: 2.4, fix: 1, finishes: WHITE, b(g, f) { washer(g, f, false); } },
  l_dryer: { n: 'Dryer', c: K, w: 2.3, d: 2.4, fix: 1, finishes: WHITE, b(g, f) { washer(g, f, true); } },
  // climbs from the front (+z) to the back
  stairs: { n: 'Stairs', c: K, w: 3.5, d: 9, fix: 1, para: 1, finishes: fin(['Oak', 0xc39a63], ['Walnut', 0x5a3d2b], ['White', 0xe8e6e0]),
    b(g, f, it) {
      const w = it?.w || 3.5, d = it?.d || 9, n = Math.max(3, Math.round(d / .9)), run = d / n, rise = Math.min(.7, 8 / n);
      for (let i = 0; i < n; i++) {
        const z = d / 2 - (i + .5) * run;
        box(g, w - .2, rise * (i + 1) - .1, run, 0, 0, z, mat(0xece6dc, { roughness: .9 })); box(g, w - .1, .1, run + .05, 0, rise * (i + 1) - .1, z + .02, wood(f, .5));
      }
      tube(g, [[w / 2 - .1, 3, d / 2], [w / 2 - .1, rise * n + 3, -d / 2]], .08, wood(f, .5));
    } },
};

/* ---------- a first layout ---------- */
export function autoFixtures(home) {
  const g = geometry(home), doors = doorRects(home), out = [];
  const T = FIXED, taken = () => out.filter(i => !T[i.t].wall).map(i => rectOf(T, i));
  const window = r => g.windows.some(w => over(r, w.hz ? [w.x - w.w / 2, w.z - .5, w.x + w.w / 2, w.z + .5] : [w.x - .5, w.z - w.w / 2, w.x + .5, w.z + w.w / 2], .1));
  // a piece w wide with its back on side s, its near end u feet along; null if it would not be clean
  function at(room, s, t, w, d, u, front = 0) {
    const m = s.a + u + w / 2, n = s.face + s.into * d / 2;
    const it = { t, x: +(s.hz ? m : n).toFixed(3), z: +(s.hz ? n : m).toFixed(3), r: s.r, w, d, fix: 1 }, r = rectOf(T, it);
    if (r[0] < room.x0 - .01 || r[1] < room.z0 - .01 || r[2] > room.x1 + .01 || r[3] > room.z1 + .01) return null;
    // the whole back has to be on real wall
    for (let k = .05; k <= w - .04; k += (w - .1) / 6) { const p = s.a + u + k; if (!g.segs.some(([x1, z1, x2, z2]) => (z1 === z2) === s.hz && Math.abs((s.hz ? z1 : x1) - s.c) < .3 && p >= Math.min(s.hz ? x1 : z1, s.hz ? x2 : z2) - .01 && p <= Math.max(s.hz ? x1 : z1, s.hz ? x2 : z2) + .01)) return null; }
    if (doors.some(q => over(r, q)) || g.solids.some(q => over(r, q)) || taken().some(q => over(r, q))) return null;
    if (front) { const e = s.into * front, fr = s.hz ? [r[0], Math.min(r[1] + e, r[1]), r[2], Math.max(r[3] + e, r[3])] : [Math.min(r[0] + e, r[0]), r[1], Math.max(r[2] + e, r[2]), r[3]]; if (taken().some(q => over(fr, q))) return null; }
    return it;
  }
  // first clean spot on any side, trying the listed sides in order, corners first
  function find(room, sides, t, w, d, front, ok = () => true) {
    for (const s of sides) {
      const L = s.b - s.a - w, us = []; for (let u = 0; u <= L + .01; u += .25) us.push(u);
      us.sort((p, q) => Math.min(p, L - p) - Math.min(q, L - q));
      for (const u of [...us]) { const it = at(room, s, t, w, d, u, front); if (it && ok(it)) { out.push(it); return it; } }
    }
    return null;
  }
  const clearLen = (room, s) => { let best = 0, run = 0; for (let u = 0; u + .5 <= s.b - s.a; u += .25) { run = at(room, s, 'k_counter', .5, 2, u) ? run + .25 : 0; best = Math.max(best, run); } return best; };
  const beside = (a, t) => out.some(o => o.t === t && over([a.x - a.w / 2 - .9, a.z - a.w / 2 - .9, a.x + a.w / 2 + .9, a.z + a.w / 2 + .9], rectOf(T, o), 0));

  function kitchen(room) {
    const sides = sidesOf(g, room).map(s => ({ s, len: clearLen(room, s) })).sort((a, b) => b.len - a.len).map(q => q.s);
    const run = [['k_fridge', 3, 2.6], ['k_counter', 2, 2], ['k_range', 2.5, 2.2], ['k_counter', 2.5, 2], ['k_sink', 3, 2], ['k_counter', 2, 2]];
    let i = 0;
    for (const s of sides.slice(0, 3)) {
      for (let u = 0; i < run.length && u < s.b - s.a - .9;) {
        const [t, w, d] = run[i];
        let it = null, ww = w;
        // counters shrink to fill what is left, appliances do not
        do it = at(room, s, t, ww, d, u); while (!it && t === 'k_counter' && (ww -= .5) >= 1);
        if (it && !(t === 'k_fridge' && window(rectOf(T, it))) && !(t === 'k_range' && beside(it, 'k_fridge'))) { out.push(it); u += ww; i++; } else u += .25;
      }
    }
    // anything essential that did not make the run
    for (const [t, w, d] of [['k_fridge', 3, 2.6], ['k_range', 2.5, 2.2], ['k_sink', 3, 2]]) if (!out.some(o => o.t === t && inside(o, room))) find(room, sides, t, w, d, 0, it => !(t === 'k_range' && beside(it, 'k_fridge')));
    for (const c of out.filter(o => o.t === 'k_counter' && inside(o, room))) {
      const s = sides.find(q => q.r === c.r), up = { t: 'k_uppers', w: c.w, d: 1.15, x: c.x - (s.hz ? 0 : s.into * .425), z: c.z - (s.hz ? s.into * .425 : 0), r: c.r, fix: 1 };
      if (!window(rectOf(T, up))) out.push(up);
    }
    if (Math.min(roomW(room), roomD(room)) >= 12) island(room);
  }
  const inside = (o, r) => o.x > r.x0 && o.x < r.x1 && o.z > r.z0 && o.z < r.z1;
  function island(room) {
    const cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2;
    for (const [w, d] of [[5.5, 3.2], [4, 2.6]]) for (const r of roomW(room) >= roomD(room) ? [0, 90] : [90, 0]) {
      const spots = [];
      for (let x = room.x0 + 3; x <= room.x1 - 3; x += .5) for (let z = room.z0 + 3; z <= room.z1 - 3; z += .5) spots.push([x, z]);
      spots.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz));
      for (const [x, z] of spots) {
        const it = { t: 'k_island', x, z, r, w, d, fix: 1 }, q = rectOf(T, it), aisle = [q[0] - 3, q[1] - 3, q[2] + 3, q[3] + 3];
        if (aisle[0] < room.x0 || aisle[1] < room.z0 || aisle[2] > room.x1 || aisle[3] > room.z1 || taken().some(k => over(aisle, k)) || doors.some(k => over(q, [k[0] - 1, k[1] - 1, k[2] + 1, k[3] + 1]))) continue;
        out.push(it); return;
      }
    }
  }
  let baths = 0;
  function bath(room) {
    const sides = sidesOf(g, room), short = sides.slice().sort((a, b) => (a.b - a.a) - (b.b - b.a)), long = [...short].reverse();
    let tub = null;
    if (!baths++) for (const w of [5, 4.5]) if (!tub) tub = find(room, short, 'b_tub', w, 2.5, 0);
    if (!tub) for (const w of [3, 2.6]) if (find(room, short, 'b_shower', w, w, 1)) break;
    // toilet and vanity, with space to stand
    const toilet = () => find(room, long, 'b_toilet', 1.6, 2.2, 1.5) || find(room, long, 'b_toilet', 1.6, 2.2, 0);
    let v = null; for (const w of [4, 3, 2.5]) if (!v) v = find(room, long, 'b_vanity', w, 1.9, 1.5);
    const t = toilet(); if (!v) v = find(room, long, 'b_vanity', 2, 1.6, 0);
    if (!t) { if (v) out.splice(out.indexOf(v), 1); toilet(); find(room, long, 'b_vanity', 2, 1.5, 0); }
  }
  function laundry(room) {
    const sides = sidesOf(g, room).sort((a, b) => (b.b - b.a) - (a.b - a.a));
    const a = find(room, sides, 'l_washer', 2.3, 2.4, 0); if (!a) return;
    find(room, sides.filter(s => s.r === a.r).concat(sides), 'l_dryer', 2.3, 2.4, 0);
  }
  function stairs(room) {
    const alongX = roomW(room) >= roomD(room), sides = sidesOf(g, room).filter(s => s.hz !== alongX), L = alongX ? roomW(room) : roomD(room), W = alongX ? roomD(room) : roomW(room);
    // the flight runs along a long wall, so its own width faces the end of the room
    const ends = sidesOf(g, room).filter(s => s.hz === alongX);
    for (let d = Math.min(12, L - .5); d >= 4; d -= .5) { const w = Math.min(3.5, W - .5); if (find(room, ends, 'stairs', w, d, 0)) return; }
    for (let d = Math.min(12, L - 1); d >= 4; d -= .5) for (const s of sides) {
      const it = { t: 'stairs', w: Math.min(3.5, W - .5), d, r: alongX ? 90 : 0, fix: 1, x: s.hz ? 0 : s.face + s.into * Math.min(3.5, W - .5) / 2, z: s.hz ? s.face + s.into * Math.min(3.5, W - .5) / 2 : 0 };
      if (alongX) it.x = (room.x0 + room.x1) / 2; else it.z = (room.z0 + room.z1) / 2;
      if (!doors.some(q => over(rectOf(T, it), q))) { out.push(it); return; }
    }
  }
  const area = r => roomW(r) * roomD(r), by = t => home.rooms.filter(r => r.type === t).sort((a, b) => area(b) - area(a));
  by('kitchen').forEach(kitchen); by('bath').forEach(bath); by('laundry').forEach(laundry); by('stairs').forEach(stairs);
  return out;
}
