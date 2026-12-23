// Finds good spots for furniture, and moves a whole home's worth into another. No three.js, so it also runs in Node.
import { geometry, zoneOf, roomAt, roomW, roomD, sizeOf, footprint } from './home.js';
import { fwd, rectOf, over, isSolid, tucks, withFixed, roomDoor, cutOff } from './fengshui.js';

const def = (T, it) => T[it.t] || {};
const KINDS = [['bed', /^bed_|futon/], ['sofa', /^(sectional|sofa|loveseat)$/], ['desk', /^desk/], ['chair', /office_chair/], ['tvstand', /tv_stand|tv_console/], ['tv', /^tv_(55|65)$/], ['walltv', /tv_wall/],
  ['night', /nightstand/], ['coffee', /coffee|ottoman|pouf/], ['dining', /^dining/], ['rug', /^rug/], ['pc', /pc_tower/], ['car', /^car_/], ['stool', /stool/], ['piano', /piano/],
  ['lamp', /lamp/], ['plant', /plant|xmas|vase/], ['store', /^bin$|wire_shelf|trash/]];
const kindOf = t => (KINDS.find(([, r]) => r.test(t)) || ['other'])[0];
const TALL = /bookshelf|wire_shelf|ladder_shelf|cat_tree|xmas|fridge|wardrobe|plant_tall/;
const isTall = it => (it.h || 0) > 4 || TALL.test(it.t);
const low = s => /^.[A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);   // leaves "TV stand" alone
const the = r => /\d/.test(r.n) ? r.n : 'the ' + low(r.n);   // "Bedroom 2", but "the office"

/* ---------- doorways ---------- */
// The floor that must stay empty at each door: the swing side as deep as the door is wide, a step on the other side.
export function doorRects(home) {
  const g = geometry(home), out = [];
  for (const d of g.doors) {
    if (d.k === 'g') continue;
    let side = 0;
    for (const [x1, z1, x2, z2, , ops = []] of g.walls) {
      if ((z1 === z2) !== d.hz || Math.abs((d.hz ? z1 : x1) - (d.hz ? d.z : d.x)) > .3) continue;
      const m = d.hz ? d.x : d.z, op = ops.find(o => m > o[0] && m < o[1]); if (op && op[2] === 'd') side = op[3];
    }
    const half = (d.k === 'd' ? d.w : d.k === 's' ? d.w : Math.min(d.w, 4)) / 2, deep = s => d.k !== 'd' ? 1.5 : side === s ? d.w : side ? 1.5 : 2.2;
    out.push(d.hz ? [d.x - half, d.z - deep(-1), d.x + half, d.z + deep(1)] : [d.x - deep(-1), d.z - half, d.x + deep(1), d.z + half]);
  }
  return out;
}

/* ---------- walls ---------- */
// half thickness of the wall at a point on the line z = c (hz) or x = c, or -1 if it is open there
function wallAt(g, hz, c, m) {
  for (const [x1, z1, x2, z2, t] of g.segs) if ((z1 === z2) === hz && Math.abs((hz ? z1 : x1) - c) < .3 && m >= Math.min(hz ? x1 : z1, hz ? x2 : z2) - .01 && m <= Math.max(hz ? x1 : z1, hz ? x2 : z2) + .01) return t / 2;
  return -1;
}
// The four sides of a room: r is the way something backed on that side faces.
export const sidesOf = (g, room) => [[true, room.z0, room.x0, room.x1, 0, 1], [true, room.z1, room.x0, room.x1, 180, -1], [false, room.x0, room.z0, room.z1, 90, 1], [false, room.x1, room.z0, room.z1, -90, -1]]
  .map(([hz, c, a, b, r, into]) => {
    let t = 0; for (const k of [.1, .3, .5, .7, .9]) t = Math.max(t, wallAt(g, hz, c, a + (b - a) * k));
    return { hz, c, a, b, r, into, inset: t, face: c + into * t };
  });
function inner(g, room) { const [n, s, w, e] = sidesOf(g, room); return [w.face, n.face, e.face, s.face]; }

function context(items, T, home) {
  const g = geometry(home);
  return { T, home, g, items: withFixed(items, home).filter(i => T[i.t] || i.w), doors: doorRects(home) };
}

/* ---------- can it go there? ---------- */
const within = (a, b, t = .02) => a[0] >= b[0] - t && a[1] >= b[1] - t && a[2] <= b[2] + t && a[3] <= b[3] + t;
function fits(it, c, ctx, room, rc) {
  const { T, g, items } = ctx, d = def(T, it), r = rectOf(T, c);
  if (d.flat) return within(r, room.box) && !items.some(o => def(T, o).flat && over(r, rectOf(T, o)));
  if (!within(r, room.box)) return false;
  if (d.wall) {
    if (g.windows.some(w => over(r, w.hz ? [w.x - w.w / 2, w.z - .6, w.x + w.w / 2, w.z + .6] : [w.x - .6, w.z - w.w / 2, w.x + .6, w.z + w.w / 2], .05))) return false;
    if (ctx.doors.some(k => over(r, k, .05))) return false;
    // no mirror looking at a bed
    if (it.t === 'mirror' && items.some(o => /^bed_/.test(o.t) && within([o.x, o.z, o.x, o.z], room.box, .3) && aim(c, o) > .5)) return false;
    return !items.some(o => (def(T, o).wall || (isTall(o) && isSolid(T, o))) && over(r, rectOf(T, o)));
  }
  if (d.stack && c.host) return within(r, rectOf(T, c.host), .25) && !items.some(o => def(T, o).stack && over(r, rectOf(T, o), .1));
  if (ctx.doors.some(k => over(r, k))) return false;
  if (g.solids.some(s => over(r, s))) return false;
  if (isTall(it) && g.windows.some(w => over(r, w.hz ? [w.x - w.w / 2, w.z - 1, w.x + w.w / 2, w.z + 1] : [w.x - 1, w.z - w.w / 2, w.x + 1, w.z + w.w / 2], .1))) return false;
  return !rc.some(([o, q]) => !(c.tuck === o || tucks(it, o)) && over(r, q));
}

/* ---------- how good is it? ---------- */
// what is right behind (dir -1) or in front (dir 1) of something, as a strip of the given depth
function strip(T, it, dir, depth) {
  const f = fwd(it), s = sizeOf(T, it), e = dir * (s.d / 2 + depth / 2), cx = it.x + f[0] * e, cz = it.z + f[1] * e;
  const hw = Math.abs(f[1]) * s.w / 2 + Math.abs(f[0]) * depth / 2, hd = Math.abs(f[0]) * s.w / 2 + Math.abs(f[1]) * depth / 2;
  return [cx - hw, cz - hd, cx + hw, cz + hd];
}
function backed(ctx, c) {
  const { T, g } = ctx, f = fwd(c), s = sizeOf(T, c), hz = Math.abs(f[1]) > .5, bx = c.x - f[0] * s.d / 2, bz = c.z - f[1] * s.d / 2;
  return [-.4, 0, .4].every(k => { const x = bx + (hz ? k * s.w : 0), z = bz + (hz ? 0 : k * s.w); return [.2, .4, .6].some(e => wallAt(g, hz, hz ? z - Math.sign(f[1]) * e : x - Math.sign(f[0]) * e, hz ? x : z) >= 0); });
}
const windowBehind = (ctx, c) => { const r = strip(ctx.T, c, -1, .8); return ctx.g.windows.some(w => over(r, w.hz ? [w.x - w.w / 2, w.z - .2, w.x + w.w / 2, w.z + .2] : [w.x - .2, w.z - w.w / 2, w.x + .2, w.z + w.w / 2], .05)); };
const clearance = (rect, box, rc) => within(rect, box, .05) && !rc.some(([, q]) => over(rect, q, .05));
// how squarely a looks at b: 1 = dead ahead
const aim = (a, b) => { const f = fwd(a), vx = b.x - a.x, vz = b.z - a.z; return (f[0] * vx + f[1] * vz) / (Math.hypot(vx, vz) || 1); };
const across = (a, b) => { const f = fwd(a); return Math.abs(f[0] * (b.z - a.z) - f[1] * (b.x - a.x)); };

function rate(it, c, ctx, room, rc) {
  const { T, home } = ctx, kind = kindOf(it.t), s = sizeOf(T, c), box = room.box, here = room.here;
  const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2, hz = Math.abs(fwd(c)[1]) > .5;
  const off = Math.abs(hz ? c.x - cx : c.z - cz) / Math.max(1, (hz ? box[2] - box[0] : box[3] - box[1]) / 2);
  const q = rectOf(T, c), corner = 1 - (Math.min(q[0] - box[0], box[2] - q[2]) + Math.min(q[1] - box[1], box[3] - q[3])) / 8;
  const wall = backed(ctx, c), find = k => here.find(o => kindOf(o.t) === k), zone = zoneOf(home, c.x, c.z);
  const door = roomDoor(home, room.room, c.x, c.z);
  let p = c.bonus || 0, why = c.why;
  switch (kind) {
    case 'bed': {
      const win = windowBehind(ctx, c), side = [-1, 1].map(k => { const f = fwd(c), e = k * (s.w / 2 + .9); return clearance(strip(T, { ...c, x: c.x + f[1] * e, z: c.z - f[0] * e, w: 1.8, d: s.d }, 1, -s.d + .01), box, rc); }).filter(Boolean).length;
      const see = door && aim(c, door) > .15, line = door && aim(c, door) > 0 && across(c, door) < s.w / 2;
      p += (wall ? 45 : 0) + (win ? -18 : 8) + (see ? 32 : 0) + (line ? -20 : 10) + (1 - off) * 12 + side * 9;
      why = win && see ? 'You can see the door, though there is a window behind your head.' : wall && see && !line ? 'Headboard on a solid wall, and you can see the door from bed.' : wall ? 'Headboard backed by a wall.' : 'Fits, but the head of the bed is not on a wall.';
      break;
    }
    case 'sofa': {
      const tv = find('tvstand') || find('walltv'), dist = tv && Math.hypot(tv.x - c.x, tv.z - c.z);
      p += (wall ? 30 : 0) + (windowBehind(ctx, c) ? -6 : 0) + (1 - off) * 8 + (door && aim(c, door) > 0 ? 8 : 0) - (clearance(strip(T, c, 1, 2), box, rc) ? 0 : 25);
      if (tv) p += aim(c, tv) * 30 + (across(c, tv) < 1.5 ? 12 : 0) - Math.abs(dist - 9) * 2;
      // with no TV yet, face the long way so there is room for one opposite
      else p += Math.min(12, (hz ? box[3] - box[1] : box[2] - box[0]) - s.d) + (wall ? 6 : 0);
      why = tv && aim(c, tv) > .8 ? 'Faces the TV' + (wall ? ' with a wall behind it.' : '.') : wall ? 'A wall behind it feels secure.' : 'Open spot with room to sit.';
      break;
    }
    case 'tvstand': case 'walltv': {
      const sofa = find('sofa') || find('bed');
      p += (wall ? 30 : -40) + (windowBehind(ctx, c) ? -8 : 0) + (clearance(strip(T, c, 1, 1.5), box, rc) ? 8 : -10);
      if (sofa) p += aim(sofa, c) * 30 + aim(c, sofa) * 15 - across(sofa, c) * 6;
      else p += (1 - off) * 10;
      why = sofa && aim(sofa, c) > .8 ? 'Right across from the ' + (kindOf(sofa.t) === 'bed' ? 'bed' : 'sofa') + '.' : 'Flat against a wall.';
      break;
    }
    case 'desk': {
      // the sitter is on the front side looking back over the desk
      const sees = door && aim(c, door) < -.2, behind = [box[0] - .1, box[1] - .1, box[2] + .1, box[3] + .1], seat = within(strip(T, c, 1, .3), behind) ? false : true;
      p += (sees ? 40 : 0) + (wall || seat ? 8 : 0) + (seat ? 12 : 0) + corner * 6 + (door && across(c, door) > 2 ? 4 : 0);
      why = sees ? 'You can see the door from the chair.' : 'Tucked out of the way.';
      break;
    }
    case 'dining': {
      const gap = Math.min(q[0] - box[0], q[1] - box[1], box[2] - q[2], box[3] - q[3]);
      p += Math.min(gap, 3) * 12 - Math.hypot(c.x - cx, c.z - cz) * 3;
      why = gap >= 2 ? 'Central, with room to pull out chairs.' : 'Fits, though the chairs are a bit tight.';
      break;
    }
    case 'rug': {
      const sofa = find('sofa'), bed = find('bed'), table = find('dining');
      let t = sofa ? { x: sofa.x + fwd(sofa)[0] * 3, z: sofa.z + fwd(sofa)[1] * 3 } : bed ? { x: bed.x + fwd(bed)[0] * 2, z: bed.z + fwd(bed)[1] * 2 } : table || { x: cx, z: cz };
      p += 30 - Math.hypot(c.x - t.x, c.z - t.z) * 5 - (sofa && Math.abs(fwd(sofa)[0] * fwd(c)[0] + fwd(sofa)[1] * fwd(c)[1]) < .5 ? 4 : 0);
      why = sofa ? 'Ties the seating area together.' : bed ? 'Soft landing by the bed.' : 'Centred in the room.';
      break;
    }
    case 'plant': case 'lamp': {
      const feng = (def(T, it).plant && (zone === 0 || zone === 3)) || (def(T, it).light && zone === 1), seat = find('sofa') || find('bed') || find('desk');
      p += corner * 18 + (wall ? 6 : 0) + (feng ? 10 : 0) + (seat && kind === 'lamp' ? Math.max(0, 8 - Math.hypot(seat.x - c.x, seat.z - c.z)) : 0);
      why = feng ? 'A good feng shui spot for ' + (def(T, it).plant ? 'a plant.' : 'a light.') : 'Out of the way in a corner.';
      break;
    }
    case 'car': {
      const gdoor = ctx.g.doors.concat(ctx.g.windows).find(d => d.k === 'g') || geometry(home).walls.flatMap(([x1, z1, x2, z2, , ops = []]) => ops.filter(o => o[2] === 'g').map(o => z1 === z2 ? { x: (o[0] + o[1]) / 2, z: z1 } : { x: x1, z: (o[0] + o[1]) / 2 }))[0];
      p += (gdoor ? aim(c, gdoor) * -10 : 0) + Math.abs(c.x - cx) + (gdoor ? -Math.hypot(c.x - gdoor.x, c.z - gdoor.z) * .2 : 0);
      why = 'Parked with room to get out.';
      break;
    }
    default: {
      const front = clearance(strip(T, c, 1, 1.5), box, rc);
      if (def(T, it).wall) why = why || 'On a clear stretch of wall.';
      p += (wall ? 22 : 0) + (front ? 10 : -8) + corner * 8 - (windowBehind(ctx, c) ? 5 : 0);
      if (kind === 'piano' && door) p += aim(c, door) > 0 ? 3 : 0;
      why = why || (wall && front ? 'Against a wall with space in front.' : wall ? 'Along a wall.' : 'Open floor space.');
    }
  }
  // leave room to use what is already there
  if (isSolid(T, it)) { const mine = rectOf(T, c); for (const o of here) if (/^(dresser|bookshelf|desk|sofa|sectional|piano|k_|b_|l_)/.test(o.t) && o !== c.tuck && !tucks(it, o) && !c.near && over(mine, strip(T, o, 1, 1.5), .1)) p -= 14; }
  return { score: p, why: c.host ? c.why : why };
}

/* ---------- places worth trying ---------- */
function candidates(it, ctx, room) {
  const { T, home } = ctx, kind = kindOf(it.t), d = def(T, it), [x0, z0, x1, z1] = room.box, out = [], here = room.here;
  const add = (x, z, r, extra) => out.push({ ...it, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, r: r > 180 ? r - 360 : r, ...extra });
  // a spot given in another item's own frame: u to its right, v to its front
  const beside = (host, u, v, turn, extra) => { const f = fwd(host); add(host.x + f[1] * u + f[0] * v, host.z - f[0] * u + f[1] * v, host.r + turn, extra); };
  if (d.wall) {
    for (const s of room.sides) if (s.inset > 0) { const sz = sizeOf(T, it); for (let m = s.a + sz.w / 2; m <= s.b - sz.w / 2; m += .5) { const n = s.face + s.into * sz.d / 2; add(s.hz ? m : n, s.hz ? n : m, s.r, { bonus: wallBonus(it, s.hz ? m : n, s.hz ? n : m, s.r, here) }); } }
    return out;
  }
  if (d.stack) {
    const hosts = here.filter(o => def(T, o).surf), s = sizeOf(T, it);
    for (const h of hosts) {
      const hk = kindOf(h.t), hs = sizeOf(T, h), bonus = kind === 'tv' ? (hk === 'tvstand' ? 60 : /dresser|console/.test(h.t) ? 30 : 0) : it.t === 'table_lamp' ? (hk === 'night' ? 50 : /side|console|dresser/.test(h.t) ? 30 : 0) : kind === 'pc' ? (hk === 'desk' ? 60 : 0) : /console|side|coffee|dresser|cube|night/.test(h.t) ? 20 : 0;
      const why = 'Sits on top of the ' + low(def(T, h).n || h.t) + '.', room4 = (hs.w - s.w) / 2;
      if (kind === 'pc' && hk === 'desk') { beside(h, 2.1, -1.3, 0, { host: h, bonus: 70, why }); continue; }
      if (hk === 'desk') continue;
      beside(h, 0, kind === 'tv' ? -.1 : 0, 0, { host: h, bonus, why }); for (const u of [-room4 * .8, room4 * .8]) if (room4 > .4) beside(h, u, 0, 0, { host: h, bonus: bonus - 6 - (kind === 'tv' ? 30 : 0), why });
    }
    if (hosts.length && out.length && !/pc_tower|fountain|^cat$|table_lamp|plant/.test(it.t)) return out;
    if (kind === 'tv' || it.t === 'table_lamp') return out;
  }
  if (kind === 'chair') for (const h of here) if (kindOf(h.t) === 'desk') beside(h, .5, 1.15, 180, { tuck: h, bonus: 90, why: 'Pulled up to the desk.' });
  if (kind === 'stool') for (const h of here) if (/island/.test(h.t)) { const hs = sizeOf(T, h); for (let u = -hs.w / 2 + .8; u <= hs.w / 2 - .7; u += 1.6) beside(h, u, hs.d / 2 + .5, 180, { tuck: h, bonus: 60, why: 'At the island.' }); }
  if (kind === 'night') for (const h of here) if (kindOf(h.t) === 'bed') { const hs = sizeOf(T, h), s = sizeOf(T, it); for (const k of [-1, 1]) for (const gap of [.1, .3]) beside(h, k * (hs.w / 2 + s.w / 2 + gap), -hs.d / 2 + s.d / 2, 0, { near: 1, bonus: 80 - gap, why: 'Right beside the head of the bed.' }); }
  if (kind === 'coffee') for (const h of here) if (kindOf(h.t) === 'sofa') { const hs = sizeOf(T, h), s = sizeOf(T, it); for (const u of [0, -1, 1, -2.2]) for (const gap of [1.2, .8]) beside(h, u, hs.d / 2 + s.d / 2 + gap - (h.t === 'sectional' && u <= 0 ? 2 : 0), 0, { near: 1, bonus: (it.t === 'coffee' ? 70 : 50) - Math.abs(u) * 6, why: 'An easy reach from the sofa.' }); }
  if (kind === 'rug') for (const h of here) if (['sofa', 'bed', 'dining'].includes(kindOf(h.t))) { const k = kindOf(h.t); for (const v of k === 'sofa' ? [3, 3.6, 2.4] : k === 'bed' ? [2, 1] : [0]) beside(h, 0, v, 0, {}); }
  if (kind === 'car') { for (let x = x0; x <= x1; x += .5) for (let z = z0; z <= z1; z += 1) for (const r of [0, 180, 90, -90]) add(x, z, r); return out; }
  for (const r of [0, 90, 180, -90]) {
    const { hw, hd } = footprint(T, { ...it, r }), ax = x0 + hw, bx = x1 - hw, az = z0 + hd, bz = z1 - hd; if (ax > bx + .02 || az > bz + .02) continue;
    const xs = steps(ax, bx, .5), zs = steps(az, bz, .5);
    for (const x of xs) { add(x, az, r); add(x, bz, r); }
    for (const z of zs) { add(ax, z, r); add(bx, z, r); }
    if (/^(sofa|desk|dining|rug|coffee|other)$/.test(kind)) for (const x of steps(ax, bx, 1)) for (const z of steps(az, bz, 1)) add(x, z, r);
  }
  return out;
}
const steps = (a, b, k) => { const n = Math.max(0, Math.ceil((b - a) / k - .01)), out = []; for (let i = 0; i <= n; i++) out.push(n ? a + (b - a) * i / n : (a + b) / 2); if (n > 1) out.push((a + b) / 2); return out; };
function wallBonus(it, x, z, r, here) {
  const sofa = here.find(o => kindOf(o.t) === 'sofa'), bed = here.find(o => kindOf(o.t) === 'bed'), c = { x, z, r };
  if (it.t === 'tv_wall') return 0;
  if (it.t === 'mirror') return 20;
  const h = sofa || bed; return h && aim(c, h) > .8 && across(c, h) < 1.5 ? 40 - across(c, h) * 10 : 0;
}

/* ---------- best spots ---------- */
function best(it, ctx, r, max, path = true) {
  const { T, home } = ctx, sides = sidesOf(ctx.g, r), box = inner(ctx.g, r);
  const here = ctx.items.filter(o => o.x > r.x0 - .2 && o.x < r.x1 + .2 && o.z > r.z0 - .2 && o.z < r.z1 + .2);
  const room = { room: r, sides, box, here }, rc = ctx.items.filter(o => isSolid(T, o)).map(o => [o, rectOf(T, o)]);
  const scored = [];
  for (const c of candidates(it, ctx, room)) if (fits(it, c, ctx, room, rc)) { const s = rate(it, c, ctx, room, rc); scored.push({ c, ...s }); }
  scored.sort((a, b) => b.score - a.score);
  const out = [], solid = path && isSolid(T, it) && !/chair|stool|^car_|^dog|^cat/.test(it.t), before = solid ? cutOff(ctx.items, T, home).length : 0;
  let tries = 0;
  for (const s of scored) {
    if (out.length >= max) break;
    const { x, z, r: rot } = s.c;
    if (out.some(o => Math.hypot(o.x - x, o.z - z) < (o.r === rot ? 2.5 : 1.5))) continue;
    // never cut a room off from the front door
    if (solid && cutOff(ctx.items.concat(s.c), T, home).length > before) { if (++tries > 25) break; continue; }
    out.push({ x, z, r: rot, score: Math.round(s.score), why: s.why, host: s.c.host });
  }
  return out;
}
export function suggest(it, items, T, home, { room, max = 5 } = {}) {
  const ctx = context(items.filter(o => o !== it), T, home);
  const r = typeof room === 'string' ? home.rooms.find(q => q.n === room) : room || roomAt(home, it.x, it.z) || roomsFor(home, it, null)[0];
  return r ? best(it, ctx, r, max).map(({ host, ...s }) => s) : [];
}

/* ---------- moving a whole home ---------- */
const WANT = {
  bed: ['primary', 'bedroom', 'office', 'other', 'living', 'family'], night: ['primary', 'bedroom'], sofa: ['living', 'family', 'other', 'office', 'bedroom', 'primary'],
  tvstand: ['living', 'family', 'primary', 'bedroom', 'other'], walltv: ['living', 'family', 'primary', 'bedroom'], coffee: ['living', 'family', 'other'],
  desk: ['office', 'family', 'other', 'bedroom', 'living', 'primary', 'dining'], chair: ['office', 'family', 'other', 'bedroom', 'living', 'primary'], piano: ['office', 'living', 'family', 'other', 'dining', 'bedroom', 'primary'],
  dining: ['dining', 'kitchen', 'family', 'living'], stool: ['kitchen', 'dining'], car: ['garage'], store: ['garage', 'storage', 'closet', 'laundry', 'other', 'office', 'bedroom', 'primary'],
  rug: ['living', 'family', 'primary', 'bedroom', 'dining', 'office', 'entry'], lamp: ['living', 'primary', 'bedroom', 'office', 'family'], plant: ['living', 'family', 'entry', 'dining', 'office', 'primary', 'bedroom'],
  other: ['living', 'family', 'office', 'primary', 'bedroom', 'other', 'dining', 'entry', 'hall', 'storage'],
};
const OWN = { dresser: ['primary', 'bedroom', 'closet', 'other'], console: ['entry', 'hall', 'living', 'dining'], trash: ['garage', 'patio', 'storage', 'laundry'], guitar: ['office', 'living', 'family', 'bedroom', 'primary'], dog_crate: ['laundry', 'living', 'family', 'primary', 'bedroom', 'entry'], bench: ['primary', 'entry', 'bedroom', 'hall'] };
const area = r => roomW(r) * roomD(r);
// rooms to try, best first: the same kind as where it was, then the usual ones
function roomsFor(home, it, from) {
  const want = OWN[it.t] || WANT[kindOf(it.t)] || WANT.other, same = from && from.type !== 'other' && !(kindOf(it.t) === 'store' && from.type !== 'garage') ? [from.type] : [];
  if (from?.type === 'primary') same.push('bedroom');
  if (from?.type === 'bedroom') same.push('primary');
  const types = [...new Set([...same, ...want])];
  return types.flatMap(t => home.rooms.filter(r => r.type === t).sort((a, b) => area(b) - area(a)));
}
const ORDER = { bed: 0, sofa: 1, desk: 2, dining: 3, car: 4, tvstand: 5, piano: 6, night: 8, chair: 8, coffee: 9, tv: 12, pc: 12, stool: 9, rug: 10, lamp: 13, plant: 13, walltv: 6 };
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// what each thing went with in the old home: the surface under it, or the bed, desk or sofa beside it
function hostOf(it, list, T, from) {
  const kind = kindOf(it.t), pick = (f, reach) => list.filter(o => o !== it && f(o) && near(o, it) < reach && (!from || roomAt(from, o.x, o.z) === roomAt(from, it.x, it.z))).sort((a, b) => near(a, it) - near(b, it))[0];
  if (def(T, it).stack) return pick(o => def(T, o).surf && within([it.x, it.z, it.x, it.z], rectOf(T, o), .3), 5);
  if (kind === 'night') return pick(o => kindOf(o.t) === 'bed', 8);
  if (kind === 'chair') return pick(o => kindOf(o.t) === 'desk', 6);
  if (kind === 'coffee') return pick(o => kindOf(o.t) === 'sofa', 9);
  if (kind === 'tvstand') return pick(o => ['sofa', 'bed'].includes(kindOf(o.t)), 14);
  if (kind === 'rug') return pick(o => ['sofa', 'bed', 'dining'].includes(kindOf(o.t)), 9);
  return null;
}
function longestWall(ctx, room) {
  let max = 0;
  for (const s of sidesOf(ctx.g, room)) {
    let run = 0;
    for (let m = s.a + .25; m < s.b; m += .25) {
      const p = s.face + s.into * .5, x = s.hz ? m : p, z = s.hz ? p : m;
      run = s.inset > 0 && wallAt(ctx.g, s.hz, s.c, m) >= 0 && !ctx.doors.some(d => x > d[0] && x < d[2] && z > d[1] && z < d[3]) ? run + .25 : 0; max = Math.max(max, run);
    }
  }
  return max;
}
const ft = v => +v.toFixed(1);
function whyLeft(it, ctx, rooms) {
  const kind = kindOf(it.t);
  if (!rooms.length) return kind === 'car' ? 'This home has no garage.' : it.t === 'trash' ? 'This home has no garage or patio for it.' : 'This home has no good room for it.';
  const r = rooms[0], w = sizeOf(ctx.T, it).w, L = Math.max(...rooms.map(q => longestWall(ctx, q)));
  if (kind !== 'car' && !def(ctx.T, it).stack && w > L + .1) return ft(w) + ' ft wide, longest free wall in the ' + low(r.n) + ' is ' + ft(longestWall(ctx, r)) + ' ft';
  if (def(ctx.T, it).stack) return 'No table or shelf had room for it.';
  return 'No spot in the ' + low(r.n) + ' or other rooms that keeps doors and walkways clear.';
}

export function moveIn(items, T, home, fromHome) {
  const list = items.filter(i => !i.fix && T[i.t]), ctx = context([], T, home), placed = new Map(), out = [], left = [];
  const hosts = new Map(list.map(i => [i, hostOf(i, list, T, fromHome)]));
  const rank = i => def(T, i).wall ? 14 : ORDER[kindOf(i.t)] ?? (def(T, i).stack ? 12 : 7), size = i => sizeOf(T, i).w * sizeOf(T, i).d;
  for (const it of list.slice().sort((a, b) => rank(a) - rank(b) || size(b) - size(a))) {
    const from = fromHome && roomAt(fromHome, it.x, it.z), host = hosts.get(it), at = host && placed.get(host);
    let rooms = roomsFor(home, it, from);
    // keep groups together: follow the piece it belongs with, then others from the same old room
    const mate = list.find(o => o !== it && placed.has(o) && from && roomAt(fromHome, o.x, o.z) === from && rank(o) < 6);
    const follow = at ? placed.get(host).room : /other|lamp|plant|piano/.test(kindOf(it.t)) && mate && rooms.includes(placed.get(mate).room) && placed.get(mate).room.type === from.type ? placed.get(mate).room : null;
    // one bed per bedroom before doubling up
    if (kindOf(it.t) === 'bed') rooms = rooms.slice().sort((a, b) => [...placed.values()].some(p => p.room === a && kindOf(p.it.t) === 'bed') - [...placed.values()].some(p => p.room === b && kindOf(p.it.t) === 'bed'));
    if (follow) rooms = [follow, ...rooms.filter(r => r !== follow)];
    let got = null, room = null;
    for (const r of rooms) { const s = best(it, ctx, r, 1)[0]; if (s) { got = s; room = r; break; } }
    if (!got) { left.push({ it, why: whyLeft(it, ctx, rooms) }); continue; }
    const n = { ...it, x: got.x, z: got.z, r: got.r };
    ctx.items.push(n); out.push(n); placed.set(it, { it: n, room });
  }
  const notes = [], rooms = [...placed.values()];
  notes.push(!left.length ? 'Everything found a spot.' : left.length === 1 ? 'One piece still needs a spot.' : left.length + ' pieces still need a spot.');
  if (rooms.some(p => p.it.t === 'bin' && p.room.type === 'garage')) notes.push('Your storage totes went to the garage.');
  const desk = rooms.find(p => kindOf(p.it.t) === 'desk');
  if (desk && !home.rooms.some(r => r.type === 'office')) notes.push('There is no office here, so the desk is in ' + the(desk.room) + '.');
  const bare = home.rooms.filter(r => (r.type === 'primary' || r.type === 'bedroom') && !rooms.some(p => p.room === r && kindOf(p.it.t) === 'bed'));
  if (bare.length) notes.push(bare.length === 1 ? the(bare[0]).replace(/^t/, 'T') + ' has no bed yet.' : bare.length + ' bedrooms have no bed yet.');
  if (widthCheck(T, list, home).length) notes.push('Measure the front door before moving day. Some big pieces may be tight.');
  return { items: out, left, notes };
}

/* ---------- will it fit through the door? ---------- */
const HIGH = [[/sofa|sectional|loveseat|futon|armchair/, 2.9], [/dresser|console/, 2.8], [/bookshelf|wire_shelf|ladder/, 6], [/piano/, 3.2], [/desk|dining|coffee|stand/, 2.5]];
export function widthCheck(T, items, home) {
  const front = geometry(home).front; if (!front) return [];
  const door = front.w - .15, out = [];
  for (const it of items) {
    // beds, cars and rugs come apart, drive in or roll up
    if (it.fix || !T[it.t] || /^(bed_|car_|rug|dining|desk)/.test(it.t) || def(T, it).stack) continue;
    const s = sizeOf(T, it), h = it.h || (HIGH.find(([r]) => r.test(it.t)) || [0, 3])[1], small = Math.min(s.w, s.d, h);
    if (small > door && Math.max(s.w, s.d) >= 3) out.push({ it, why: (it.n || T[it.t].n) + ' is at least ' + ft(small) + ' ft any way you turn it, and the front door is ' + ft(front.w) + ' ft. Check if it comes apart.' });
  }
  return out;
}
