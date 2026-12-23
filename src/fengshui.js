// Feng shui checks that work in any home. Pure functions of the item list, the catalog and the home. Runs in Node.
import { geometry, zoneOf, roomAt, isOut, sizeOf, footprint } from './home.js';
export const fp = footprint;

/* ---------- shared geometry (movein.js uses these too) ---------- */
export const fwd = it => { const a = it.r * Math.PI / 180; return [Math.round(Math.sin(a) * 1e6) / 1e6, Math.round(Math.cos(a) * 1e6) / 1e6]; };
export const rectOf = (T, it) => { const f = footprint(T, it); return [it.x - f.hw, it.z - f.hd, it.x + f.hw, it.z + f.hd]; };
export const over = (a, b, t = .02) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > t && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > t;
const def = (T, it) => T[it.t] || {};
export const isSolid = (T, it) => { const d = def(T, it); return !d.flat && !d.stack && !d.wall; };
// chairs, stools and the like are meant to tuck into the thing they are used at
const TUCK = /chair|stool|ottoman|bench|pouf|^dog$/, HOSTS = /^desk|dining|island|counter|sink|piano|vanity|coffee/;
export const tucks = (a, b) => (TUCK.test(a.t) && HOSTS.test(b.t)) || (TUCK.test(b.t) && HOSTS.test(a.t));
// the home's own fixtures count as obstacles, whether or not the caller already put them in the list
export function withFixed(items, home) {
  const key = i => i.t + '|' + Math.round(i.x * 4) + '|' + Math.round(i.z * 4), have = new Set(items.filter(i => i.fix).map(key));
  return items.concat((home.fixed || []).filter(i => !have.has(key(i))));
}

/* ---------- can you still walk from the front door to every door? ---------- */
const CELL = .5, baseCache = new WeakMap();
function flood(g, rects) {
  const b = g.bounds, W = Math.ceil((b.x1 - b.x0) / CELL), D = Math.ceil((b.z1 - b.z0) / CELL), grid = new Uint8Array(W * D);
  const fill = ([x0, z0, x1, z1], pad) => {
    const i1 = Math.min(W - 1, Math.floor((x1 + pad - b.x0) / CELL - .5)), j1 = Math.min(D - 1, Math.floor((z1 + pad - b.z0) / CELL - .5));
    for (let j = Math.max(0, Math.ceil((z0 - pad - b.z0) / CELL - .5)); j <= j1; j++) for (let i = Math.max(0, Math.ceil((x0 - pad - b.x0) / CELL - .5)); i <= i1; i++) grid[j * W + i] = 1;
  };
  // stay indoors, so nothing sneaks round the outside of the house
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const x = b.x0 + (i + .5) * CELL, z = b.z0 + (j + .5) * CELL; if (!g.rooms.some(r => r.type !== 'patio' && x >= r.x0 - .1 && x <= r.x1 + .1 && z >= r.z0 - .1 && z <= r.z1 + .1)) grid[j * W + i] = 1; }
  for (const [x1, z1, x2, z2, t] of g.segs) fill([Math.min(x1, x2) - (x1 === x2 ? t / 2 : 0), Math.min(z1, z2) - (z1 === z2 ? t / 2 : 0), Math.max(x1, x2) + (x1 === x2 ? t / 2 : 0), Math.max(z1, z2) + (z1 === z2 ? t / 2 : 0)], .7);
  for (const r of rects) fill(r, .7);
  const near = (d, fn) => { for (let j = 0; j < D; j++) { const z = b.z0 + (j + .5) * CELL; if (Math.abs(z - d.z) > 1.6) continue; for (let i = 0; i < W; i++) if (Math.abs(b.x0 + (i + .5) * CELL - d.x) <= 1.6) fn(j * W + i); } };
  const todo = [], see = k => { if (!grid[k]) { grid[k] = 2; todo.push(k); } };
  near(g.front, see);
  while (todo.length) { const k = todo.pop(), i = k % W; if (i > 0) see(k - 1); if (i < W - 1) see(k + 1); if (k >= W) see(k - W); if (k < W * (D - 1)) see(k + W); }
  return g.doors.filter(d => d.k !== 'g' && d.k !== 's').filter(d => { let hit = false; near(d, k => { if (grid[k] === 2) hit = true; }); return !hit; });
}
// Doors that furniture cuts off from the front door (only ones you could reach in the empty home).
export function cutOff(items, T, home) {
  const g = geometry(home); if (!g.front) return [];
  let base = baseCache.get(g); if (!base) baseCache.set(g, base = new Set(flood(g, g.solids.filter(s => (home.blocks || []).includes(s)))));
  const rects = [...(home.blocks || [])];
  for (const i of withFixed(items, home)) if (isSolid(T, i) && !TUCK.test(i.t) && !/^(dog|cat)/.test(i.t) && !/^car_/.test(i.t) && (T[i.t] || i.w)) {
    // dining chairs push in, so only the table itself is in the way
    const [x0, z0, x1, z1] = rectOf(T, i), k = /^dining/.test(i.t) ? .8 : 0; rects.push([x0 + k, z0 + k, x1 - k, z1 - k]);
  }
  return flood(g, rects).filter(d => !base.has(d));
}

/* ---------- checks ---------- */
const distSeg = (x, z, [x0, z0, x1, z1]) => Math.hypot(x - Math.max(Math.min(x0, x1), Math.min(x, Math.max(x0, x1))), z - Math.max(Math.min(z0, z1), Math.min(z, Math.max(z0, z1))));
const inRoom = (i, r) => i.x >= r.x0 && i.x <= r.x1 && i.z >= r.z0 && i.z <= r.z1;
// the door you would walk in through: not the closet, bath or patio one if there is another
export function roomDoor(home, room, x, z) {
  const on = geometry(home).doors.filter(d => d.k !== 'g' && d.x > room.x0 - .6 && d.x < room.x1 + .6 && d.z > room.z0 - .6 && d.z < room.z1 + .6 &&
    (Math.abs(d.hz ? d.z - room.z0 : d.x - room.x0) < .6 || Math.abs(d.hz ? d.z - room.z1 : d.x - room.x1) < .6));
  const side = d => [-.7, .7].map(s => roomAt(home, d.x + (d.hz ? 0 : s), d.z + (d.hz ? s : 0))).find(r => r !== room);
  const main = on.filter(d => { const o = side(d); return d.k !== 's' && !(o && /bath|closet|storage|patio/.test(o.type)); });
  return (main.length ? main : on).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || null;
}
const clip = n => n.length > 3 ? n.slice(0, 3).join(', ') + ' and ' + (n.length - 3) + ' more' : n.join(', ');
const name = (T, i) => i.n || def(T, i).n || i.t;

export function checks(items, T, home) {
  const g = geometry(home), out = [], ok = (p, t, s, w = 1, ids = []) => out.push({ p: !!p, t, s, w, ids });
  const known = items.filter(i => T[i.t] || i.w), wallDist = (x, z) => { let m = 1e9; for (const s of g.segs) m = Math.min(m, distSeg(x, z, s)); return m; };
  const windowAt = (x, z) => g.windows.some(w => Math.abs(w.hz ? z - w.z : x - w.x) < .9 && Math.abs(w.hz ? x - w.x : z - w.z) < w.w / 2);

  // beds, primary bedroom first
  const beds = known.filter(i => /^bed_/.test(i.t)), area = r => (r.x1 - r.x0) * (r.z1 - r.z0);
  const rooms = home.rooms.filter(r => r.type === 'primary' || r.type === 'bedroom').sort((a, b) => (b.type === 'primary') - (a.type === 'primary') || area(b) - area(a));
  const sleep = rooms.map(r => [r, beds.find(b => inRoom(b, r))]);
  if (!rooms.length) for (const b of beds) sleep.push([roomAt(home, b.x, b.z), b]);
  if (rooms.length && !sleep[0][1]) ok(0, 'Primary bedroom has a bed', 'Put a bed in the main bedroom.', 4);
  sleep.forEach(([room, bed], n) => {
    if (!bed || !room) return;
    const f = fwd(bed), s = sizeOf(T, bed), tag = n ? ' (' + room.n + ')' : '', k = n ? .5 : 1, door = roomDoor(home, room, bed.x, bed.z);
    if (door) {
      const vx = door.x - bed.x, vz = door.z - bed.z, L = Math.hypot(vx, vz) || 1, ahead = (f[0] * vx + f[1] * vz) / L, side = Math.abs(f[0] * vz - f[1] * vx);
      ok(ahead > .15, 'Bed can see the bedroom door' + tag, 'Lie down and you should see who comes in without turning your head.', 3 * k, [bed]);
      ok(!(ahead > 0 && side < s.w / 2), 'Bed is not in line with the door' + tag, 'Try not to have your feet point straight out the door.', 3 * k, [bed]);
    }
    const bx = bed.x - f[0] * s.d / 2, bz = bed.z - f[1] * s.d / 2;
    ok(wallDist(bx, bz) < .9 && !windowAt(bx, bz), 'Headboard against a solid wall' + tag, 'A wall with no window behind your head feels safe and steady.', 3 * k, [bed]);
    const bad = known.filter(m => m.t === 'mirror' && inRoom(m, room)).filter(m => { const d = fwd(m), vx = bed.x - m.x, vz = bed.z - m.z; return (d[0] * vx + d[1] * vz) / (Math.hypot(vx, vz) || 1) > .5; });
    ok(!bad.length, 'No mirror facing the bed' + tag, 'Mirrors that face the bed are said to disturb sleep.', 2 * k, bad.length ? [...bad, bed] : [bed]);
  });

  const desks = known.filter(i => /^desk/.test(i.t));
  desks.forEach((desk, n) => {
    const room = roomAt(home, desk.x, desk.z), door = room && roomDoor(home, room, desk.x, desk.z); if (!door) return;
    const f = fwd(desk), vx = door.x - desk.x, vz = door.z - desk.z;
    ok((-f[0] * vx - f[1] * vz) / (Math.hypot(vx, vz) || 1) > .2, 'Desk faces the room’s entry' + (n ? ' (' + room.n + ')' : ''), 'Sit where you can see the door instead of having your back to it.', 2, [desk]);
  });
  known.filter(i => /^(sectional|sofa|loveseat)$/.test(i.t)).forEach((sofa, n) => {
    const f = fwd(sofa), d = sizeOf(T, sofa).d / 2, room = roomAt(home, sofa.x, sofa.z);
    ok(wallDist(sofa.x - f[0] * d, sofa.z - f[1] * d) < 1.3, 'Sofa has a wall behind it' + (n && room ? ' (' + room.n + ')' : ''), 'A sofa with a wall behind it feels secure. If it has to float, put a table or plant behind it.', n ? 1.5 : 3, [sofa]);
  });

  // doorways
  const low = i => isSolid(T, i) && !i.fix && i.t !== 'mirror', blockers = [], blocked = [];
  for (const d of g.doors) {
    if (d.k === 'g') continue;
    const hit = known.filter(i => { if (!low(i)) return false; const [x0, z0, x1, z1] = rectOf(T, i); return Math.hypot(d.x - Math.max(x0, Math.min(d.x, x1)), d.z - Math.max(z0, Math.min(d.z, z1))) < 1.3; });
    if (hit.length) { blocked.push(d.n); blockers.push(...hit); }
  }
  ok(!blocked.length, 'Doorways are clear', blocked.length ? 'Blocked: ' + clip(blocked) + '.' : 'Keep about 3 ft clear around every door.', 4, [...new Set(blockers)]);

  // bumping into each other or a wall
  const solid = withFixed(known, home).filter(i => isSolid(T, i) && (T[i.t] || i.w)), rects = solid.map(i => rectOf(T, i)), bump = new Set();
  solid.forEach((a, i) => {
    if (!a.fix && g.solids.some(s => over(rects[i], s, .25))) bump.add(a);
    for (let j = i + 1; j < solid.length; j++) { const b = solid[j]; if (!(a.fix && b.fix) && !tucks(a, b) && over(rects[i], rects[j], .25)) { bump.add(a); bump.add(b); } }
  });
  const bumped = [...bump].filter(i => !i.fix);
  ok(!bumped.length, 'Nothing is bumping', bumped.length ? 'Overlapping: ' + clip(bumped.map(i => name(T, i))) + '.' : 'Every piece has its own space.', 3, bumped);
  const cut = cutOff(known, T, home);
  ok(!cut.length, 'Clear path from the front door', cut.length ? 'Hard to get to: ' + clip(cut.map(d => d.n)) + '. Leave about 2.5 ft to walk.' : 'You can walk to every room.', 3);

  // bagua accents
  const zone = (z, f) => known.filter(i => zoneOf(home, i.x, i.z) === z && f(i));
  const wealth = zone(0, i => def(T, i).plant), fame = zone(1, i => def(T, i).light && !i.off), pair = zone(2, i => i.t === 'nightstand' || i.t === 'table_lamp'), fam = zone(3, i => def(T, i).plant);
  ok(wealth.length, 'Wood in the Wealth corner', 'Far left from the front door: add a healthy plant.', 1, wealth);
  ok(fame.length, 'Fire in the Fame area', 'Far middle from the front door: add a lamp or warm light.', 1, fame);
  ok(pair.length >= 2, 'Pairs in Relationships', 'Far right: two matching nightstands or lamps.', 1, pair);
  ok(fam.length, 'Wood in the Family area', 'Middle left: add a plant.', 1, fam);
  const bins = known.filter(i => { const r = roomAt(home, i.x, i.z); return i.t === 'bin' && r && !isOut(r); });
  ok(bins.length <= 2, 'Living spaces are uncluttered', bins.length + ' storage totes are inside. A garage or closet is a better place for them.', 1, bins);

  // kitchen
  const all = withFixed(known, home), ranges = all.filter(i => i.t === 'k_range'), near = (a, b, t) => { const p = rectOf(T, a), q = rectOf(T, b); return over([p[0] - t, p[1] - t, p[2] + t, p[3] + t], q, 0); };
  for (const range of ranges) {
    const fridge = all.filter(i => i.t === 'k_fridge' && (T[i.t] || i.w) && near(range, i, .5));
    if (all.some(i => i.t === 'k_fridge')) ok(!fridge.length, 'Stove is not beside the fridge', 'Fire and water clash. Put some counter between them.', 1, [range, ...fridge]);
    const sinks = all.filter(i => i.t === 'k_sink'), facing = sinks.filter(s => { const d = fwd(s), vx = range.x - s.x, vz = range.z - s.z, L = Math.hypot(vx, vz); return L < 9 && (d[0] * vx + d[1] * vz) / (L || 1) > .85; });
    if (sinks.length) ok(!facing.length, 'Stove does not face the sink', 'Water facing fire is said to stir up friction.', 1, [range, ...facing]);
  }
  return out;
}

// 0 to 100, weighted so beds, sofas and clear doors count most.
export function score(list) { const all = list.reduce((s, c) => s + c.w, 0); return all ? Math.round(100 * list.reduce((s, c) => s + (c.p ? c.w : 0), 0) / all) : 100; }
