// FengShui home planner: homes, furniture, cameras and navigation, editing, panels.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { coarse, canvas, renderer, scene, camera, pool, over, fitSun, setNight, QUALS, getQuality, loadedQuality, applyQuality, resize, shiftView, stepShift, invalidate, draw, drawFull, warmNight, motionLevel } from './view.js';
import { startPhoto, stopPhoto, stepPhoto, photoOn } from './photo.js';
import { setSeed } from './kit.js';
import { bake } from './bake.js';
import { buildHouse, H, LOW } from './house.js';
import { T as CAT, CATS } from './catalog.js';
import { FIXED, autoFixtures } from './fixtures.js';
import { LAYOUTS } from './layouts.js';
import { OUR_HOME } from './ourhome.js';
import { checks, score } from './fengshui.js';
import { sizeOf, footprint, roomAt, areaOf, tourOf, isOut, TYPES } from './home.js';
import { pair, movesList } from './moves.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D2R = Math.PI / 180, EYE = 5.4, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const hex = c => '#' + new THREE.Color(c).getHexString(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => ((a % 360) + 540) % 360 - 180, isBig = () => innerWidth >= 900;
const T = { ...CAT, ...FIXED }, ALLCATS = [...CATS, 'Kitchen & bath'];
export const ftIn = v => { let n = Math.round(v * 12); const f = n / 12 | 0; n -= f * 12; return n ? `${f}′ ${n}″` : `${f}′`; };
const readFt = s => { const m = String(s).trim().replace(/[′’]/g, "'").replace(/[″”]/g, '"').match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/i); if (!m) return null; const v = +m[1] + (m[2] ? +m[2] / 12 : 0); return v > .2 && v < 40 ? v : null; };

/* ======================= saved in this browser ======================= */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('home3d.' + k)) ?? d; } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem('home3d.' + k, JSON.stringify(v)); return true; } catch (_) { if (!store.warned) { store.warned = 1; toast('This browser is out of space, so changes aren’t being saved'); } return false; } },
};
let homes = store.get('homes', []).filter(h => h && Array.isArray(h.rooms) && h.id); // homes you loaded; ours is built in
const work = store.get('work', {});   // the arrangement you left in each home: { items, cur, left }
let home = null, house = null, left = [];

/* ======================= furniture ======================= */
const itemsG = new THREE.Group(); scene.add(itemsG);
let items = [], nextId = 1, sel = null, current = 'now', edited = false, nightK = 0, night = false;
const finishOf = it => { const fs = T[it.t].finishes || [{ c: 0x888888 }]; return fs[Math.min(it.f || 0, fs.length - 1)].c; };
const nameOf = it => it.n || T[it.t].n;
const S = it => sizeOf(T, it), fp = it => footprint(T, it);
const loose = it => { const d = T[it.t]; return d.flat || d.stack || d.wall; }; // rugs, things on tables and things on walls don't bump into furniture

// One merged model per kind, colour and built-to-size measurement, shared by every copy of it.
const models = new Map();
function model(t, f, w, d) {
  const def = T[t], para = def.para, k = [t, f, para ? w : 0, para ? d : 0].join('|'); if (models.has(k)) return models.get(k);
  const g = new THREE.Group(); setSeed(97 + [...t].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) % 9973); def.b(g, f, { w, d });
  if (def.flat) g.traverse(o => { o.castShadow = false; });
  const m = bake(g); m.userData.tall = new THREE.Box3().setFromObject(m).max.y; models.set(k, m); return m;
}
const slot = new Map(); // mesh -> item, for picking
function makeMesh(it) {
  const old = it.g, s = S(it), d = T[it.t], m = model(it.t, finishOf(it), s.w, s.d), g = new THREE.Group(), k = it.h ? it.h / m.userData.tall : 1; it.glows = []; it.tall = m.userData.tall * k; it.ky = k;
  for (const src of m.children) {
    const o = new THREE.Mesh(src.geometry, src.userData.glow ? src.material.clone() : src.material); o.castShadow = src.castShadow; o.receiveShadow = src.receiveShadow; o.renderOrder = src.renderOrder;
    o.scale.set(d.para ? 1 : s.w / d.w, k, d.para ? 1 : s.d / d.d); if (src.userData.glow) { o.userData.glow = src.userData.glow; it.glows.push(o); } o.userData.item = it; g.add(o);
  }
  if (old) { g.position.copy(old.position); g.rotation.copy(old.rotation); itemsG.remove(old); } it.g = g; itemsG.add(g);
}
const local = (o, x, z) => { const a = o.r * D2R, dx = x - o.x, dz = z - o.z; return [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)]; };
function inside(o, x, z) { const s = S(o), [lx, lz] = local(o, x, z); return Math.abs(lx) <= s.w / 2 && Math.abs(lz) <= s.d / 2; }
function surfaceY(it) {
  if (!T[it.t].stack) return 0; let y = 0;
  for (const o of items) if (o !== it && T[o.t].surf && inside(o, it.x, it.z)) y = Math.max(y, T[o.t].surf * (o.ky || 1));
  if (!y) for (const [x0, z0, x1, z1, h] of home.tops || []) if (it.x > x0 && it.x < x1 && it.z > z0 && it.z < z1) y = h;
  return y;
}
// Put an item where its numbers say. It glides there unless now is set.
const gliding = new Set();
function place(it, now, rate = 14) {
  it.y = surfaceY(it); it.rate = rate;
  if (now || calm) { it.g.position.set(it.x, it.y, it.z); it.g.rotation.y = it.r * D2R; it.g.scale.setScalar(1); gliding.delete(it); invalidate(true); overlay = true; } else gliding.add(it);
}
function stepItems(dt) {
  if (!gliding.size) return false;
  for (const it of gliding) {
    const p = it.g.position, k = 1 - Math.exp(-dt * it.rate), dx = it.x - p.x, dy = it.y - p.y, dz = it.z - p.z, dr = Math.atan2(Math.sin(it.r * D2R - it.g.rotation.y), Math.cos(it.r * D2R - it.g.rotation.y)), ds = 1 - it.g.scale.x;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(dr) + Math.abs(ds) < .004) { place(it, true); continue; }
    p.x += dx * k; p.y += dy * k; p.z += dz * k; it.g.rotation.y += dr * k; it.g.scale.setScalar(1 - ds * (1 - k));
  }
  if (sel) followRing(ring); invalidate(true); overlay = true; return true;
}
const KEEP = ['f', 'w', 'd', 'h', 'n', 'fix'];
function addItem(o, now) {
  const it = { id: o.id || nextId, t: o.t, x: o.x, z: o.z, r: o.r || 0, off: !!o.off }; nextId = Math.max(nextId, it.id) + 1; for (const k of KEEP) if (o[k]) it[k] = o[k];
  items.push(it); makeMesh(it); place(it, true); if (!now && !calm) { it.g.scale.setScalar(.85); gliding.add(it); } return it;
}
const dropItem = it => { gliding.delete(it); itemsG.remove(it.g); items = items.filter(o => o !== it); };
const pack = (it, ids) => { const o = { t: it.t, x: +it.x.toFixed(2), z: +it.z.toFixed(2), r: Math.round(it.r) }; for (const k of KEEP) if (it[k]) o[k] = it[k]; if (it.off) o.off = 1; if (ids) o.id = it.id; return o; };
const strip = ids => items.map(it => pack(it, ids));
const mine = () => items.filter(i => !i.fix);
// Show an arrangement. Furniture that is already here glides to its new spot instead of being rebuilt.
function loadItems(list, now) {
  list = list.filter(i => T[i.t] && isFinite(i.x) && isFinite(i.z)); const [same, gone, added] = pair(items, list);
  for (const it of gone) { if (it === sel) select(null); dropItem(it); }
  for (const [it, o] of same) {
    const remake = KEEP.slice(0, 4).some(k => (it[k] || 0) !== (o[k] || 0)); it.x = o.x; it.z = o.z; it.r = o.r || 0; it.off = !!o.off; for (const k of KEEP) if (o[k]) it[k] = o[k]; else delete it[k]; if (remake) makeMesh(it);
  }
  for (const o of added) addItem({ ...o, id: 0 }, now);
  for (const it of items) if (!T[it.t].stack) place(it, now, 7); for (const it of items) if (T[it.t].stack) place(it, now, 7);
  if (sel) { setRing(ring, sel, ringM, ringFillM); updRing(); updInspector(); } refresh();
}
const restack = () => { for (const o of items) if (T[o.t].stack && o.y !== surfaceY(o)) place(o); };
// Lamps and TVs ride along with the table they stand on.
const ridersOf = it => T[it.t].surf ? items.filter(o => o !== it && T[o.t].stack && inside(it, o.x, o.z)).map(o => ({ o, at: local(it, o.x, o.z), dr: o.r - it.r })) : [];
function carry(it, riders, rate) { const a = it.r * D2R, c = Math.cos(a), s = Math.sin(a); for (const { o, at: [lx, lz], dr } of riders) { o.x = it.x + lx * c + lz * s; o.z = it.z - lx * s + lz * c; o.r = wrap(it.r + dr); place(o, false, rate); } }

/* ======================= history ======================= */
const hist = [], redoS = [];
const now = () => ({ items: strip(true), cur: current, edited, left: left.slice() });
function push(s = now()) { edited = true; hist.push(s); if (hist.length > 80) hist.shift(); redoS.length = 0; updUndo(); }
function step(from, to, none) { if (!from.length) return toast(none); to.push(now()); const s = from.pop(); current = s.cur; left = s.left; loadItems(s.items); edited = s.edited; refresh(); updUndo(); }
const undo = () => step(hist, redoS, 'Nothing to undo'), redo = () => step(redoS, hist, 'Nothing to redo');
function updUndo() { $('bUndo').disabled = !hist.length; $('bRedo').disabled = !redoS.length; }

/* ======================= cameras & navigation ======================= */
let mode = 'doll', wallsLow = true, overlay = true, kick = 0;
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.dampingFactor = .085; orbit.zoomToCursor = true; orbit.screenSpacePanning = false;
orbit.minDistance = 6; orbit.maxPolarAngle = 1.48; orbit.rotateSpeed = .7; orbit.zoomSpeed = 1.1; orbit.panSpeed = 1;
orbit.addEventListener('change', () => { invalidate(); clampTarget(); });
function clampTarget() { const t = orbit.target, b = house.bounds; t.x = clamp(t.x, b.x0 - 20, b.x1 + 20); t.z = clamp(t.z, b.z0 - 14, b.z1 + 14); t.y = clamp(t.y, 0, 6); }
const walk = { p: new THREE.Vector3(16, EYE, 40), yaw: 0, pitch: -.08, keys: {}, joy: [0, 0], v: [0, 0], turn: 0, bob: 0, goal: null, tour: null };
const saved = { doll: null, plan: null };
const V = (x, y, z) => new THREE.Vector3(x, y, z), portrait = () => innerWidth / innerHeight < .8;

function dollSetup() {
  orbit.enabled = true; orbit.enableRotate = true; orbit.minPolarAngle = .05; orbit.maxPolarAngle = 1.48; orbit.screenSpacePanning = false;
  orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }; orbit.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }; camera.fov = 40; camera.near = 1;
}
function planSetup() {
  orbit.enabled = true; orbit.enableRotate = false; orbit.minPolarAngle = orbit.maxPolarAngle = .0001; orbit.screenSpacePanning = true;
  orbit.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }; orbit.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }; camera.fov = 30; camera.near = 2;
}
const mid = () => { const b = house.bounds; return V((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2); };
// how far back the camera has to be to see the whole home
// the closest 3D distance that still shows the whole house from that angle, clear of the bars at the top and bottom
const farDoll = (polar = .85, az = .55) => {
  const b = house.bounds, d = V().setFromSphericalCoords(1, polar, az), right = V(Math.cos(az), 0, -Math.sin(az)), up = V().crossVectors(d, right), ty = Math.tan(20 * D2R), tx = ty * innerWidth / innerHeight, c = V(); let far = 26;
  for (const x of [b.x0 - b.x1, b.x1 - b.x0]) for (const z of [b.z0 - b.z1, b.z1 - b.z0]) for (const y of [0, 4]) { c.set(x / 2, y, z / 2); far = Math.max(far, c.dot(d) + Math.max(Math.abs(c.dot(right)) / tx / .95, Math.abs(c.dot(up)) / ty / .8)); }
  return Math.min(far, 230);
};
const farPlan = () => { const b = house.bounds; return clamp(Math.max((b.z1 - b.z0) * 1.18, (b.x1 - b.x0) * 1.1 / (innerWidth / innerHeight)) / 2 / Math.tan(15 * D2R), 30, 260); };

const poseLook = (pos, target) => ({ p: pos.clone(), q: camLook(pos, target) });
const tmpC = new THREE.PerspectiveCamera(); const camLook = (pos, t) => { tmpC.position.copy(pos); tmpC.up.set(0, 1, 0); tmpC.lookAt(t); return tmpC.quaternion.clone(); };
const dollPose = (t, dist, polar, az) => poseLook(V().setFromSphericalCoords(dist, polar, az).add(t), t), planPose = (t, h) => poseLook(V(t.x, h, t.z + .001), t);
const walkPose = () => ({ p: walk.p.clone(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ')) });

// smooth camera flights
let fly = null;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function flyTo(to, dur = .9, done, target) {
  if (calm) dur = .01;
  fly = { from: { p: camera.position.clone(), q: camera.quaternion.clone() }, to, t: 0, dur, done, tFrom: orbit.target.clone(), tTo: target }; orbit.enabled = false;
}
function stepFly(dt) {
  if (!fly) return false;
  fly.t = Math.min(1, fly.t + dt / fly.dur); const k = ease(fly.t);
  camera.position.lerpVectors(fly.from.p, fly.to.p, k); camera.quaternion.slerpQuaternions(fly.from.q, fly.to.q, k); if (fly.tTo) orbit.target.lerpVectors(fly.tFrom, fly.tTo, k);
  if (fly.t >= 1) { const d = fly.done; fly = null; if (mode !== 'walk') { orbit.enabled = true; orbit.update(); } d && d(); }
  invalidate(); return true;
}
const spherical = () => new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));

function applyCut() { house.setCut(mode === 'walk' || (mode === 'doll' && !wallsLow) ? null : LOW); house.ceiling.visible = mode === 'walk'; house.labels.visible = mode !== 'walk'; invalidate(true); }
function setMode(m, instant) {
  const prev = mode; if (prev === m && !instant) return;
  if (prev !== 'walk' && prev !== m) saved[prev] = { t: orbit.target.clone(), p: camera.position.clone() };
  mode = m; stopTour(); cancelPlacing();
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); document.body.dataset.mode = m;
  const isWalk = m === 'walk'; applyCut(); $('bWalls').disabled = m !== 'doll'; $('bTour').hidden = !isWalk;
  hint(isWalk ? (coarse ? 'Joystick to walk · drag to look · tap furniture to select it' : 'WASD to walk · drag to look · click furniture to select it · double-click the floor to walk there')
    : coarse ? (m === 'plan' ? 'Tap furniture, then drag it · two fingers to zoom' : 'Drag to look around · tap furniture, then drag it') : 'Click furniture to select it, then drag it · scroll to zoom · double-click to go there');
  let to; const stay = instant && prev === m && !isWalk; // only refresh the controls, the camera is already placed
  if (stay) { m === 'doll' ? dollSetup() : planSetup(); }
  else if (m === 'doll') {
    dollSetup(); const s = saved.doll, t = s && prev !== 'walk' ? s.t : prev === 'walk' ? V(walk.p.x, 0, walk.p.z) : orbit.target.clone();
    to = s && prev !== 'walk' ? poseLook(s.p, s.t) : dollPose(t, Math.min(42, farDoll()), .9, prev === 'walk' ? walk.yaw : .55); orbit.target.copy(t);
  } else if (m === 'plan') {
    planSetup(); const s = saved.plan, t = s ? s.t : mid(); to = planPose(t, s ? s.p.distanceTo(s.t) : farPlan()); orbit.target.copy(t);
  } else {
    orbit.enabled = false; if (prev !== 'walk') { const sp = nearestSpot(orbit.target.x, orbit.target.z); walk.p.set(sp[0], EYE, sp[1]); walk.yaw = (sp[2] || 0) * D2R; walk.pitch = -.08; collide(walk.p); }
    camera.fov = 70; camera.near = .1; to = walkPose();
  }
  camera.updateProjectionMatrix();
  if (stay) orbit.update(); else if (instant) { camera.position.copy(to.p); camera.quaternion.copy(to.q); if (m !== 'walk') orbit.update(); } else flyTo(to, isWalk || prev === 'walk' ? 1.1 : .8);
  assignLamps(); overlay = true; hot();
}
function nearestSpot(x, z) { let best = null, bd = 1e9; for (const s of house.spots) if (s.w) { const d = Math.hypot(s.f[0] - x, s.f[1] - z); if (d < bd) { bd = d; best = s.w; } } const c = mid(); return best || [c.x, c.z, 0]; }
function goRoom(r) {
  stopTour();
  if (mode === 'walk') { const [x, z, yaw = 180] = r.w || r.f; walk.goal = null; walk.p.set(x, EYE, z); collide(walk.p); walk.yaw = yaw * D2R; walk.pitch = -.08; return flyTo(walkPose(), 1.2); }
  const t = V(r.f[0], 0, r.f[1]); if (mode === 'plan') return flyTo(planPose(t, 48), .8, null, t);
  const s = spherical(); flyTo(dollPose(t, 24, Math.min(s.phi, 1), s.theta), .9, null, t);
}
function resetView() {
  saved.doll = saved.plan = null; const t = mid();
  if (mode === 'walk') { const f = house.geo.front, s = f ? nearestSpot(f.x, f.z) : nearestSpot(t.x, t.z); return goRoom({ w: s, f: s }); }
  if (mode === 'plan') flyTo(planPose(t, farPlan()), .8, null, t); else flyTo(dollPose(t, farDoll(), .85, .55), .9, null, t);
}
function focusItem(it) {
  if (!it) return;
  if (mode === 'walk') { walk.p.set(it.x + Math.sin(walk.yaw) * 9, EYE, it.z + Math.cos(walk.yaw) * 9); collide(walk.p); walk.yaw = Math.atan2(walk.p.x - it.x, walk.p.z - it.z); walk.pitch = -.25; return flyTo(walkPose(), .9); }
  const t = V(it.x, 1, it.z), s = spherical();
  if (mode === 'plan') flyTo(planPose(t, 30), .8, null, t); else flyTo(dollPose(t, clamp(s.radius, 14, 22), Math.min(s.phi, 1.05), s.theta), .8, null, t);
}

/* ---------- walk mode ---------- */
let boxes = null; // everything you can walk into; rebuilt after a change
function collide(p) {
  const R = .9; boxes ||= [...house.solids, ...items.filter(i => !loose(i)).map(i => { const f = fp(i); return [i.x - f.hw, i.z - f.hd, i.x + f.hw, i.z + f.hd]; })];
  for (let pass = 0; pass < 2; pass++) for (const [x0, z0, x1, z1] of boxes) {
    if (p.x < x0 - R || p.x > x1 + R || p.z < z0 - R || p.z > z1 + R) continue;
    const cx = clamp(p.x, x0, x1), cz = clamp(p.z, z0, z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < R) { if (d > 1e-4) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; } else p.x += R; }
  }
  const b = house.bounds; p.x = clamp(p.x, b.x0 - 28, b.x1 + 28); p.z = clamp(p.z, b.z0 - 24, b.z1 + 22);
}
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
function stepWalk(dt) {
  if (fly) return false; if (walk.tour) return stepTour(dt);
  const k = walk.keys; let f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0) - walk.joy[1], s = (k.d ? 1 : 0) - (k.a ? 1 : 0) + walk.joy[0]; const turn = (k.q || k.arrowleft ? 1 : 0) - (k.e || k.arrowright ? 1 : 0);
  if (walk.goal) {
    const dx = walk.goal.x - walk.p.x, dz = walk.goal.z - walk.p.z, d = Math.hypot(dx, dz), was = walk.p.x + walk.p.z;
    if (f || s || d < .3) walk.goal = null;
    else { const sp = Math.min(d, 8 * dt); walk.yaw += angDiff(Math.atan2(-dx, -dz), walk.yaw) * Math.min(1, dt * 4); walk.p.x += dx / d * sp; walk.p.z += dz / d * sp; collide(walk.p); if (Math.abs(walk.p.x + walk.p.z - was) < 1e-3) walk.goal = null; walk.bob += dt * 9; applyWalk(); return true; }
  }
  // ease in and out of walking and turning instead of starting and stopping dead
  const L = Math.hypot(f, s) || 1, run = k.shift ? 2 : 1, q = 1 - Math.exp(-dt * 11); if (L > 1) { f /= L; s /= L; }
  walk.v[0] += (f * 7 * run - walk.v[0]) * q; walk.v[1] += (s * 7 * run - walk.v[1]) * q; walk.turn += (turn * 1.9 - walk.turn) * q;
  const sp = Math.hypot(...walk.v); if (sp < .02 && Math.abs(walk.turn) < .005) { walk.v = [0, 0]; walk.turn = 0; if (walk.bob) { walk.bob = 0; applyWalk(); return true; } return false; }
  const sy = Math.sin(walk.yaw), cy = Math.cos(walk.yaw); walk.yaw += walk.turn * dt; walk.p.x += (-sy * walk.v[0] + cy * walk.v[1]) * dt; walk.p.z += (-cy * walk.v[0] - sy * walk.v[1]) * dt; collide(walk.p);
  walk.bob += dt * sp * 1.3; applyWalk(); return true;
}
function applyWalk() {
  camera.position.set(walk.p.x, EYE + (calm ? 0 : Math.sin(walk.bob) * .05), walk.p.z); camera.quaternion.setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ')); invalidate();
  if (night && Math.hypot(walk.p.x - lampAt[0], walk.p.z - lampAt[1]) > 5) assignLamps();
}
// guided tour: glide through the rooms
function startTour() {
  const pts = tourOf(home, house.spots); if (!pts.length) return; if (mode !== 'walk') setMode('walk');
  select(null); fly = null; walk.tour = { pts, i: 0, hold: 0 }; walk.p.set(pts[0][0], EYE, pts[0][1]); $('bTour').setAttribute('aria-pressed', true); $('bTour').textContent = 'Stop tour'; hint('Touring the home · move, drag or tap to stop');
}
function stopTour() { if (!walk.tour) return; walk.tour = null; $('bTour').setAttribute('aria-pressed', false); $('bTour').textContent = 'Tour'; }
function stepTour(dt) {
  const tr = walk.tour, pt = tr.pts[tr.i], [x, z] = pt, dx = x - walk.p.x, dz = z - walk.p.z, d = Math.hypot(dx, dz); let want = walk.yaw;
  if (d > .35) { want = Math.atan2(-dx, -dz); const sp = Math.min(d, 5 * dt); walk.p.x += dx / d * sp; walk.p.z += dz / d * sp; walk.bob += dt * 7; }
  else if (pt.length < 3) tr.i++;
  else { want = pt[2] * D2R; if (!tr.hold) tr.hold = 2.2; if ((tr.hold -= dt) <= 0) { tr.hold = 0; tr.i++; } }
  walk.yaw += angDiff(want, walk.yaw) * Math.min(1, dt * 2.6); walk.pitch += (-.08 - walk.pitch) * Math.min(1, dt * 2);
  if (tr.i >= tr.pts.length) { stopTour(); hint('That’s the whole home'); } applyWalk(); return true;
}

/* ======================= selection ======================= */
const flatM = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
const ringM = flatM(0xff3b5c, .95), ringFillM = flatM(0xff3b5c, .1), hoverM = flatM(0xffffff, .75);
const ring = new THREE.Group(), hoverRing = new THREE.Group(); ring.visible = hoverRing.visible = false; scene.add(ring, hoverRing);
function rrShape(w, d, r) { const s = new THREE.Shape(), x = -w / 2, y = -d / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d); s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function setRing(grp, it, m, fill) {
  grp.children.forEach(o => o.geometry.dispose()); grp.clear(); grp.userData.it = it; grp.visible = !!it; if (!it) return;
  const { w, d } = S(it), a = w + .3, b = d + .3, th = coarse ? .14 : .1, o = rrShape(a + th * 2, b + th * 2, Math.min(.5, (Math.min(a, b) + th * 2) / 3)); o.holes.push(rrShape(a, b, Math.min(.4, Math.min(a, b) / 3)));
  grp.add(new THREE.Mesh(new THREE.ShapeGeometry(o, 6).rotateX(-Math.PI / 2), m)); if (fill) { const f = new THREE.Mesh(new THREE.PlaneGeometry(a, b).rotateX(-Math.PI / 2), fill); f.position.y = -.005; grp.add(f); } followRing(grp);
}
function followRing(grp) { const it = grp.userData.it; if (it) { const p = it.g.position; grp.position.set(p.x, Math.max(.04, p.y + .03), p.z); grp.rotation.y = it.g.rotation.y; } }
function updRing() { if (!sel) return; const bad = overlaps(sel); ringM.color.set(bad ? 0xffa21a : 0xff3b5c); ringFillM.color.copy(ringM.color); sel.gaps = gapsOf(sel); overlay = true; }
function overlaps(it) {
  if (loose(it)) return false; const a = fp(it);
  for (const o of items) { if (o === it || loose(o)) continue; const b = fp(o); if (Math.abs(it.x - o.x) < a.hw + b.hw - .15 && Math.abs(it.z - o.z) < a.hd + b.hd - .15) return true; }
  return house.solids.some(([x0, z0, x1, z1]) => it.x + a.hw - .1 > x0 && it.x - a.hw + .1 < x1 && it.z + a.hd - .1 > z0 && it.z - a.hd + .1 < z1);
}
// Free floor on each side of an item, to the next wall or piece of furniture: [x0, z0, x1, z1, feet]
function gapsOf(it) {
  if (loose(it)) return []; const a = fp(it), out = [], rects = [...house.solids, ...items.filter(o => o !== it && !loose(o)).map(o => { const f = fp(o); return [o.x - f.hw, o.z - f.hd, o.x + f.hw, o.z + f.hd]; })];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let best = 16; const from = dx ? it.x + dx * a.hw : it.z + dz * a.hd;
    for (const [x0, z0, x1, z1] of rects) { if (dx ? z1 < it.z - a.hd + .1 || z0 > it.z + a.hd - .1 : x1 < it.x - a.hw + .1 || x0 > it.x + a.hw - .1) continue; const g = dx > 0 ? x0 - from : dx < 0 ? from - x1 : dz > 0 ? z0 - from : from - z1; if (g > -.3 && g < best) best = Math.max(0, g); }
    if (best < 15 && best > .3) out.push(dx ? [from, it.z, from + dx * best, it.z, best] : [it.x, from, it.x, from + dz * best, best]);
  }
  return out;
}
function select(it) {
  sel = it; if (it) { setRing(ring, it, ringM, ringFillM); updRing(); it.spots = null; } else setRing(ring, null);
  setRing(hoverRing, null); hoverIt = null; document.body.classList.toggle('sel', !!it); $('sizeRow').hidden = true; $('bSize').setAttribute('aria-pressed', false); updInspector(); invalidate(); overlay = true;
}
function updInspector() {
  const box = $('sel'); box.hidden = !sel; if (!sel) return; const d = T[sel.t], fs = d.finishes || [], s = S(sel);
  $('selName').textContent = nameOf(sel); updWhere();
  $('lit').hidden = !d.light; $('lit').textContent = sel.off ? 'Light on' : 'Light off';
  $('sw').innerHTML = fs.length > 1 ? fs.map((f, i) => `<button class="sw" data-f="${i}" title="${esc(f.n)}" aria-label="${esc(f.n)}" aria-pressed="${(sel.f || 0) === i}" style="--c:${hex(f.c)}"></button>`).join('') : ''; $('sw').hidden = fs.length < 2;
  $('szW').value = ftIn(s.w); $('szD').value = ftIn(s.d); $('szH').value = ftIn(sel.tall); $('szN').value = sel.n || ''; $('szN').placeholder = d.n;
}
function updWhere() { if (!sel) return; const s = S(sel), r = roomAt(home, sel.x, sel.z); $('selPos').textContent = `${ftIn(s.w)} × ${ftIn(s.d)}${r ? ' · ' + r.n : ''}${overlaps(sel) ? ' · bumping into something' : ''}`; }
function moved(it, riders, rate) { place(it, false, rate); carry(it, riders, rate); if (it === sel) updRing(); updWhere(); refreshSoon(); }
function rot(a) { if (!sel) return; push(); const rd = ridersOf(sel); sel.r = wrap(sel.r + a); moved(sel, rd); restack(); refresh(); }
function del() { if (!sel) return; push(); const it = sel; select(null); dropItem(it); restack(); refresh(); hint(`Removed ${nameOf(it)} · undo brings it back`); }
function dup() { if (!sel) return; push(); const it = addItem({ ...pack(sel), x: sel.x + 1.5, z: sel.z + 1.5 }); select(it); refresh(); }
$('rl').onclick = () => rot(15); $('rr').onclick = () => rot(-15); $('r90').onclick = () => rot(90); $('del').onclick = del; $('dup').onclick = dup; $('cls').onclick = () => select(null); $('foc').onclick = () => focusItem(sel);
$('lit').onclick = () => { if (!sel) return; push(); sel.off = !sel.off; updInspector(); refresh(); };
$('sw').onclick = e => { const b = e.target.closest('[data-f]'); if (!b || !sel) return; push(); sel.f = +b.dataset.f; makeMesh(sel); updInspector(); refresh(); invalidate(true); };
$('bSize').onclick = () => { const r = $('sizeRow'); r.hidden = !r.hidden; $('bSize').setAttribute('aria-pressed', !r.hidden); };
$('sizeRow').addEventListener('change', e => {
  if (!sel) return; const k = { szW: 'w', szD: 'd', szH: 'h' }[e.target.id];
  if (k) { const v = readFt(e.target.value); if (!v) { toast('Type a size like 6.5 or 6\' 6"'); return updInspector(); } push(); sel[k] = +v.toFixed(3); makeMesh(sel); }
  else { push(); const n = e.target.value.trim().slice(0, 40); if (n) sel.n = n; else delete sel.n; }
  setRing(ring, sel, ringM, ringFillM); place(sel, true); restack(); updRing(); updInspector(); refresh();
});
// Best spot: tries good places for this one piece, best first; press again for the next idea
$('bBest').onclick = async () => {
  if (!sel) return; const it = sel; const { suggest } = await import('./movein.js'); if (sel !== it) return;
  if (!it.spots?.length) it.spots = suggest(it, items, T, home, { max: 5 }).filter(s => Math.hypot(s.x - it.x, s.z - it.z) > .4 || Math.abs(wrap(s.r - it.r)) > 10);
  const s = it.spots.shift(); if (!s) return toast('Couldn’t find a better free spot in this room'); const rest = it.spots;
  push(); const rd = ridersOf(it); it.x = s.x; it.z = s.z; it.r = s.r; moved(it, rd, 7); restack(); refresh(); it.spots = rest; hint(`${s.why}${rest.length ? ' · press again for another idea' : ''}`);
};

/* ---------- snapping ---------- */
// Wall things cling to the nearest wall and face away from it.
function wallSnap(it, x, z) {
  let best = null, bd = 3;
  for (const [x0, z0, x1, z1, t] of house.segs) { const cx = clamp(x, Math.min(x0, x1), Math.max(x0, x1)), cz = clamp(z, Math.min(z0, z1), Math.max(z0, z1)), d = Math.hypot(x - cx, z - cz); if (d < bd) { bd = d; best = { cx, cz, t, hz: z0 === z1 }; } }
  if (!best) { it.x = x; it.z = z; return; }
  const n = best.hz ? [0, Math.sign(z - best.cz) || 1] : [Math.sign(x - best.cx) || 1, 0], off = best.t / 2 + S(it).d / 2 + .01;
  it.x = best.hz ? x : best.cx + n[0] * off; it.z = best.hz ? best.cz + n[1] * off : z; it.r = Math.round(Math.atan2(n[0], n[1]) / D2R);
}
// Furniture moves in 3 inch steps and clicks flush against walls and neighbours when it gets close.
function snapMove(it, x, z, free) {
  if (T[it.t].wall) wallSnap(it, x, z);
  else if (free || T[it.t].stack) { it.x = x; it.z = z; }
  else {
    const a = fp(it), near = [[], []], add = ([x0, z0, x1, z1], tol) => {
      if (z + a.hd > z0 + .2 && z - a.hd < z1 - .2) for (const c of [x1 + a.hw + .04, x0 - a.hw - .04]) if (Math.abs(c - x) < tol) near[0].push(c);
      if (x + a.hw > x0 + .2 && x - a.hw < x1 - .2) for (const c of [z1 + a.hd + .04, z0 - a.hd - .04]) if (Math.abs(c - z) < tol) near[1].push(c);
    };
    if (!T[it.t].flat) { for (const r of house.solids) add(r, .55); for (const o of items) if (o !== it && !loose(o)) { const f = fp(o); add([o.x - f.hw, o.z - f.hd, o.x + f.hw, o.z + f.hd], .3); } }
    const pickN = (l, v) => l.length ? l.sort((p, q) => Math.abs(p - v) - Math.abs(q - v))[0] : Math.round(v * 4) / 4; it.x = pickN(near[0], x); it.z = pickN(near[1], z);
  }
  const b = house.bounds; it.x = clamp(it.x, b.x0 - 8, b.x1 + 8); it.z = clamp(it.z, b.z0 - 8, b.z1 + 8);
}

/* ======================= picking & pointer input ======================= */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorP = new THREE.Plane(V(0, 1, 0), 0);
let bvh = null; // three-mesh-bvh, loaded after start on computers: makes hovering over detailed furniture cheap
function setRay(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); }
function pickAt(x, y) {
  setRay(x, y); if (bvh) for (const it of items) for (const o of it.g.children) if (!o.geometry.boundsTree) o.geometry.boundsTree = new bvh.MeshBVH(o.geometry);
  const h = ray.intersectObject(itemsG, true)[0]; if (!h) return null;
  if (house.full.visible) { const w = ray.intersectObject(house.full, true)[0]; if (w && w.distance < h.distance - .2) return null; } // hidden behind a wall
  return h.object.userData.item;
}
// fingers are wide: if the exact point misses, look just around it
function pick(e) { let it = pickAt(e.clientX, e.clientY); if (!it && e.pointerType === 'touch') for (const [dx, dy] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) if ((it = pickAt(e.clientX + dx, e.clientY + dy))) break; return it; }
function floorAt(e, y = 0) { setRay(e.clientX, e.clientY); floorP.constant = -y; return ray.ray.intersectPlane(floorP, V()); }

let down = null, drag = null, look = null, placing = null, lastPointer = coarse ? 'touch' : 'mouse', modal = false, hoverE = null;
const pts = new Map(), at = e => ({ clientX: e.clientX, clientY: e.clientY, altKey: e.altKey, shiftKey: e.shiftKey, pointerType: e.pointerType });
// capture phase on window so this runs before OrbitControls
addEventListener('pointerdown', e => {
  if (e.target !== canvas) return; lastPointer = e.pointerType; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!isBig()) closeSheet(); stopTour(); walk.goal = null; if (document.activeElement !== document.body) document.activeElement.blur?.();
  if (pts.size > 1) { if (drag) endDrag(); down = null; look = null; return; }
  down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: 0, btn: e.button };
  if (photoOn()) { if (mode === 'walk') { look = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } return; }
  if (placing || e.button !== 0) return;
  if (sel && !fly && pick(e) === sel) { // drag the selected item
    const y = sel.g.position.y, g = floorAt(e, y); if (!g) return;
    drag = { it: sel, ox: sel.x - g.x, oz: sel.z - g.z, x0: sel.x, z0: sel.z, y, start: now(), riders: ridersOf(sel), moved: false };
    orbit.enabled = false; canvas.style.cursor = 'grabbing'; e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId); return;
  }
  if (mode === 'walk') { look = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
}, { capture: true });
addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (down && p && e.pointerId === down.id) down.moved = Math.max(down.moved, Math.hypot(e.clientX - down.x, e.clientY - down.y)); if (p) { p.x = e.clientX; p.y = e.clientY; }
  if (drag) { if (e.pointerId === down?.id) drag.e = at(e); return; } // applied once per frame, however fast the mouse reports
  if (e.target !== canvas && !look) return;
  if (placing) { placing.e = at(e); return; }
  if (look && mode === 'walk' && pts.size === 1) {
    const k = e.pointerType === 'touch' ? .006 : .0042; walk.yaw -= (e.clientX - look.x) * k; walk.pitch = clamp(walk.pitch - (e.clientY - look.y) * k, -1.25, 1.25); look.x = e.clientX; look.y = e.clientY; kick = 1; if (!fly) applyWalk(); return;
  }
  if (!e.buttons && e.pointerType === 'mouse') hoverE = at(e);
});
function stepDrag() {
  if (placing?.e) { movePlacing(placing.e); placing.e = null; return true; }
  if (!drag?.e) return false; const e = drag.e, it = drag.it; drag.e = null; if (!drag.moved && (down?.moved || 0) < 4) return false;
  const g = floorAt(e, drag.y); if (!g) return false; if (!drag.moved) { drag.moved = true; document.body.classList.add('dragging'); }
  let x = g.x + drag.ox, z = g.z + drag.oz; if (e.shiftKey) { if (Math.abs(x - drag.x0) > Math.abs(z - drag.z0)) z = drag.z0; else x = drag.x0; } // Shift keeps it on one line
  const px = it.x, pz = it.z; snapMove(it, x, z, e.altKey); if (it.x !== px || it.z !== pz) moved(it, drag.riders, 30); return true;
}
let hoverIt = null, hoverT = 0;
function stepHover(t) {
  if (!hoverE || t - hoverT < 50 || drag || fly || photoOn()) return false; const e = hoverE; hoverE = null; hoverT = t; const it = pick(e);
  canvas.style.cursor = it ? (it === sel ? 'grab' : 'pointer') : mode === 'walk' ? 'crosshair' : mode === 'plan' ? 'move' : 'default';
  if (it === hoverIt) return false; hoverIt = it; setRing(hoverRing, it && it !== sel ? it : null, hoverM); invalidate(); return true;
}
function endDrag() {
  if (!drag) return; const d = drag; if (d.e) stepDrag(); drag = null; document.body.classList.remove('dragging');
  if (d.moved) { push(d.start); d.it.spots = null; restack(); refresh(); } if (mode !== 'walk') orbit.enabled = true; canvas.style.cursor = 'grab';
}
let lastClick = 0;
const up = e => {
  pts.delete(e.pointerId); const d = down; if (!d || e.pointerId !== d.id) return; down = null; const wasDrag = drag && drag.moved; endDrag(); look = null;
  if (e.type !== 'pointerup' || e.target !== canvas) return; const click = d.moved < 8 && performance.now() - d.t < 600 && d.btn === 0;
  if (placing) { if (click) commitPlacing(at(e)); return; }
  if (!click || wasDrag || photoOn() || fly) return; const t = performance.now(), dbl = t - lastClick < 320; lastClick = t; const it = pick(e);
  if (it) { if (it !== sel) { select(it); if (!seen.sel) { seen.sel = 1; hint(coarse ? 'Drag it to move it · the round button turns it' : 'Drag it to move it · the round button or R turns it · arrow keys nudge it'); } } else if (dbl) focusItem(it); return; }
  if (sel && !dbl) return select(null);
  if (dbl) { const g = floorAt(e); if (!g) return; if (mode === 'walk') walk.goal = V(g.x, 0, g.z); else if (mode === 'doll') { const s = spherical(), t2 = V(g.x, 0, g.z); flyTo(dollPose(t2, Math.min(s.radius, 30), s.phi, s.theta), .7, null, t2); } }
};
const seen = {};
addEventListener('pointerup', up); addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => { e.preventDefault(); if (placing) cancelPlacing(); });
canvas.addEventListener('wheel', e => { if (mode !== 'walk') return; e.preventDefault(); camera.fov = clamp(camera.fov + e.deltaY * .03, 35, 85); camera.updateProjectionMatrix(); invalidate(); kick = 1; overlay = true; }, { passive: false });

/* ---------- the turn button beside the selected item, and the gaps around it ---------- */
const rotB = $('rot'), meas = $('meas'), scr = V();
let turning = null;
function toScreen(x, y, z) { scr.set(x, y, z).project(camera); return scr.z < 1 && scr.z > -1 ? [(scr.x + 1) / 2 * innerWidth, (1 - scr.y) / 2 * innerHeight] : null; }
function updOverlay() {
  overlay = false; const on = sel && !photoOn() && !placing && !fly, g = on && sel.g, s = on && S(sel), a = on && g.rotation.y, reach = on && s.d / 2 + (mode === 'plan' ? 1.6 : 1.2), p = on && toScreen(g.position.x + Math.sin(a) * reach, g.position.y + .1, g.position.z + Math.cos(a) * reach);
  if (p) { // zoomed out, keep the button clear of the piece so it can still be grabbed
    const c = toScreen(g.position.x, g.position.y + sel.tall / 2, g.position.z), far = 56; let dx = p[0] - (c?.[0] ?? p[0]), dy = p[1] - (c?.[1] ?? p[1]); const l = Math.hypot(dx, dy); if (l < far) { if (l < 1) { dx = 0; dy = 1; } else { dx /= l; dy /= l; } if (c) { p[0] = c[0] + dx * far; p[1] = c[1] + dy * far; } }
  }
  rotB.hidden = !p || T[sel.t].wall || drag?.moved; if (!rotB.hidden) rotB.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
  let h = ''; if (on && mode !== 'walk') for (const [x0, z0, x1, z1, v] of sel.gaps || []) {
    const q = toScreen(x0, .1, z0), r = toScreen(x1, .1, z1); if (!q || !r || Math.hypot(q[0] - r[0], q[1] - r[1]) < 24) continue; const c = v < 2.5 ? 'tight' : 'ok', [ax, ay] = q.map(n => n.toFixed(1)), [bx, by] = r.map(n => n.toFixed(1));
    h += `<path class="${c}" d="M${ax} ${ay}L${bx} ${by}"/><text class="${c}" x="${((q[0] + r[0]) / 2).toFixed(1)}" y="${((q[1] + r[1]) / 2 + 4).toFixed(1)}">${ftIn(v)}</text>`;
  }
  if (meas.last !== h) meas.innerHTML = meas.last = h;
}
rotB.addEventListener('pointerdown', e => { if (!sel) return; e.preventDefault(); rotB.setPointerCapture(e.pointerId); turning = { start: now(), riders: ridersOf(sel), y: sel.g.position.y, moved: false, x: e.clientX, z: e.clientY }; });
rotB.addEventListener('pointermove', e => {
  if (!turning || !sel) return; if (!turning.moved && Math.hypot(e.clientX - turning.x, e.clientY - turning.z) < 5) return; turning.moved = true; const g = floorAt(e, turning.y); if (!g) return;
  const s = e.altKey ? 1 : 15, r = wrap(Math.round(Math.atan2(g.x - sel.x, g.z - sel.z) / D2R / s) * s); if (r !== sel.r) { sel.r = r; moved(sel, turning.riders, 24); }
});
const endTurn = e => { if (!turning) return; const t = turning; turning = null; if (t.moved) { push(t.start); restack(); refresh(); } else if (e.type === 'pointerup') rot(90); };
rotB.addEventListener('pointerup', endTurn); rotB.addEventListener('pointercancel', endTurn); rotB.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); rot(90); } });

/* ---------- keyboard ---------- */
let nudgeT = 0;
addEventListener('keydown', e => {
  if (modal || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
  if (photoOn()) { if (k === 'escape') endPhoto(); return; }
  if (cmd) { if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } if (k === 'y') { e.preventDefault(); redo(); } if (k === 'd' && sel) { e.preventDefault(); dup(); } return; }
  walk.keys[k] = 1; walk.keys.shift = e.shiftKey; if (mode === 'walk' && /^(w|a|s|d|q|e|arrow)/.test(k)) { stopTour(); walk.goal = null; }
  if (k === 'escape') { if (placing) cancelPlacing(); else if (panel) closeSheet(); else select(null); }
  if (placing) { if (k === 'r') { placing.it.r = wrap(placing.it.r + (e.shiftKey ? -15 : 15)); place(placing.it); } return; }
  if (sel) {
    if (k === 'r') rot(e.shiftKey ? -15 : 15); if (k === 'f') focusItem(sel); if (k === 'delete' || k === 'backspace') { e.preventDefault(); return del(); }
    const dir = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (dir && mode !== 'walk') { // nudge towards that side of the screen
      e.preventDefault(); const q = mode === 'plan' ? 0 : Math.round(spherical().theta / (Math.PI / 2)) * 90 * D2R, c = Math.round(Math.cos(q)), s = Math.round(Math.sin(q)), n = e.shiftKey ? 1 : .25; if (performance.now() - nudgeT > 700) push(); nudgeT = performance.now(); const rd = ridersOf(sel);
      sel.x += (dir[0] * c + dir[1] * s) * n; sel.z += (-dir[0] * s + dir[1] * c) * n; moved(sel, rd, 24); return;
    }
  }
  if (k === '1') setMode('doll'); if (k === '2') setMode('plan'); if (k === '3') setMode('walk');
});
addEventListener('keyup', e => { walk.keys[e.key.toLowerCase()] = 0; walk.keys.shift = e.shiftKey; }); addEventListener('blur', () => { walk.keys = {}; });
// WASD pans and Q/E spins in the dollhouse and plan views, easing in and out
const pan = [0, 0, 0];
function stepPan(dt) {
  if (fly || drag) return false; const k = walk.keys, want = [(k.w ? 1 : 0) - (k.s ? 1 : 0), (k.d ? 1 : 0) - (k.a ? 1 : 0), (k.q ? 1 : 0) - (k.e ? 1 : 0)], q = 1 - Math.exp(-dt * 10); let any = 0;
  for (let i = 0; i < 3; i++) { pan[i] += (want[i] - pan[i]) * q; if (Math.abs(pan[i]) < .01) pan[i] = 0; any += Math.abs(pan[i]); } if (!any) return false;
  const sp = spherical(), v = Math.max(10, sp.radius * .6) * dt, th = mode === 'plan' ? 0 : sp.theta, mv = V((-Math.sin(th) * pan[0] + Math.cos(th) * pan[1]) * v, 0, (-Math.cos(th) * pan[0] - Math.sin(th) * pan[1]) * v); orbit.target.add(mv); camera.position.add(mv);
  if (pan[2] && mode === 'doll') camera.position.copy(orbit.target).add(V().setFromSphericalCoords(sp.radius, sp.phi, sp.theta + pan[2] * dt * 1.4)); clampTarget(); orbit.update(); invalidate(); return true;
}
{ // joystick
  const j = $('joy'), k = j.firstElementChild; let id = null;
  const mv = e => { const r = j.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2 - 20), y = (e.clientY - r.top - r.height / 2) / (r.height / 2 - 20); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } walk.joy = [x, y]; k.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
  j.addEventListener('pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); stopTour(); walk.goal = null; mv(e); }); j.addEventListener('pointermove', e => e.pointerId === id && mv(e));
  const end = () => { id = null; walk.joy = [0, 0]; k.style.transform = ''; }; j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
}

/* ======================= adding items ======================= */
function viewCenter() { return mode === 'walk' ? V(walk.p.x - Math.sin(walk.yaw) * 5, 0, walk.p.z - Math.cos(walk.yaw) * 5) : orbit.target.clone(); }
// spec: a catalog item, or something still on the truck (truck = its place in the list)
function startPlacing(spec, truck = -1) {
  cancelPlacing(); closeSheet(); select(null); const c = viewCenter(), it = { ...spec, id: 0, x: Math.round(c.x * 2) / 2, z: Math.round(c.z * 2) / 2, r: mode === 'walk' ? wrap(Math.round(walk.yaw / D2R / 90) * 90) : 0 };
  if (lastPointer !== 'mouse') { // touch: drop it in the middle of the view, selected, ready to drag
    push(); const n = addItem(it); snapMove(n, n.x, n.z); place(n, true); if (truck >= 0) left.splice(truck, 1); select(n); refresh(); return hint(`Added ${nameOf(n)} · drag it into place`);
  }
  makeMesh(it); itemsG.remove(it.g); scene.add(it.g); place(it, true); placing = { it, truck, e: null }; setRing(hoverRing, it, hoverM); $('placing').hidden = false; $('placeName').textContent = nameOf(it); canvas.style.cursor = 'copy';
}
function movePlacing(e) { const g = floorAt(e); if (!g) return; const it = placing.it; snapMove(it, g.x, g.z, e.altKey); place(it, true); followRing(hoverRing); }
function commitPlacing(e) {
  const p = placing; if (!p) return; if (e) movePlacing(e); const spec = { ...pack(p.it) }; cancelPlacing(); push(); const n = addItem(spec); if (p.truck >= 0) left.splice(p.truck, 1); select(n); refresh(); hint(`Placed ${nameOf(n)}`);
}
function cancelPlacing() { if (!placing) return; scene.remove(placing.it.g); gliding.delete(placing.it); placing = null; $('placing').hidden = true; setRing(hoverRing, null); canvas.style.cursor = ''; invalidate(true); overlay = true; }
$('placeCancel').onclick = cancelPlacing;

// Catalog pictures: drawn on demand, only for cards you can see, one per frame.
const thumbs = {}, want = new Set(); let thumbR = null, pumping = false;
function thumbFor(key) {
  if (!thumbR) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 192; const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), l = new THREE.DirectionalLight(0xffffff, 2);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.setClearColor(0, 0); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; l.position.set(3, 6, 5); s.add(l, new THREE.HemisphereLight(0xffffff, 0x888888, .6)); thumbR = { r, s, c: new THREE.PerspectiveCamera(30, 1, .1, 200) };
  }
  const { r, s, c } = thumbR, d = T[key], g = model(key, (d.finishes || [{ c: 0x888888 }])[0].c, d.w, d.d); g.children.forEach(o => { if (o.userData.glow) o.material.emissiveIntensity = .6; });
  s.add(g); const b = new THREE.Box3().setFromObject(g), m = b.getCenter(V()), z = b.getSize(V()).length(); c.position.copy(m).add(V(.75, .6, 1).normalize().multiplyScalar(z * 1.75)); c.lookAt(m); r.render(s, c); s.remove(g); return thumbs[key] = r.domElement.toDataURL();
}
function pump() { const k = want.values().next().value; if (!k) { pumping = false; return; } want.delete(k); const u = thumbs[k] || thumbFor(k), img = document.querySelector(`img[data-th="${k}"]`); if (img) img.src = u; requestAnimationFrame(pump); }
const seer = new IntersectionObserver(es => { for (const e of es) { const k = e.target.dataset.th; if (e.isIntersecting) want.add(k); else want.delete(k); } if (want.size && !pumping) { pumping = true; requestAnimationFrame(pump); } }, { rootMargin: '120px' });
const watchThumbs = () => { seer.disconnect(); want.clear(); document.querySelectorAll('img[data-th]').forEach(i => i.getAttribute('src') || seer.observe(i)); };

/* ======================= lighting ======================= */
let lampAt = [0, 0];
function assignLamps() { // the lamps nearest to you get the real lights
  const c = mode === 'walk' ? walk.p : orbit.target; lampAt = [c.x, c.z]; const ls = items.filter(i => T[i.t].light && !i.off).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
  pool.forEach((l, i) => { const it = ls[i]; l.userData.on = it ? (T[it.t].warm || 1) * 30 : 0; if (it) { l.position.set(it.x, surfaceY(it) + T[it.t].light * (it.ky || 1), it.z); l.color.set(it.t === 'xmas_tree' ? 0xffb86a : 0xffc98a); } });
  const ov = home.over || home.rooms.filter(r => !isOut(r)).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0)).slice(0, 4).map(r => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]); over.forEach((l, i) => { if (ov[i]) l.position.set(ov[i][0], H - 1.2, ov[i][1]); l.distance = ov[i] ? 30 : .01; });
  if (nightK > 0) glowUp();
}
function glowUp() { const k = nightK; setNight(k, true); for (const it of items) for (const o of it.glows) o.material.emissiveIntensity = it.off ? 0 : o.userData.glow * 1.6 * k; for (const [m, a, b] of house.night) m.emissiveIntensity = a + (b - a) * k; }
function stepNight(dt) { const to = night ? 1 : 0; if (nightK === to) return false; nightK = calm ? to : clamp(nightK + (to ? 1 : -1) * dt / .6, 0, 1); glowUp(); return true; }

/* ======================= homes ======================= */
const isOurs = () => home.id === 'ours';
const homeById = id => id === 'ours' ? OUR_HOME : homes.find(h => h.id === id);
function openHome(h, list, first) {
  if (house) { saveWork(); cancelPlacing(); select(null); stopTour(); items.slice().forEach(dropItem); house.dispose(); }
  home = h; house = buildHouse(scene, h); boxes = null; const w = work[h.id]; left = w?.left || []; current = w?.cur || (isOurs() ? 'now' : 'moved'); hist.length = redoS.length = 0; updUndo(); saved.doll = saved.plan = null; orbit.maxDistance = 280;
  fitSun(house.bounds); house.bagua.visible = $('bBagua').getAttribute('aria-pressed') === 'true';
  $('rooms').innerHTML = '<option value="">Go to room…</option>' + house.spots.map((r, i) => `<option value="${i}">${esc(r.n)}</option>`).join('');
  loadItems(list || (w?.items?.length ? w.items : isOurs() ? LAYOUTS.now.items : h.fixed || []), true); edited = !!w?.edited; assignLamps(); if (nightK > 0) glowUp(); store.set('active', h.id);
  const t = mid(); orbit.target.copy(t); if (mode === 'walk') mode = 'doll'; const p = mode === 'plan' ? planPose(t, farPlan()) : dollPose(t, farDoll(), .85, .55); camera.position.copy(p.p); camera.quaternion.copy(p.q); setMode(mode, true);
  if (mode === 'doll' && !first && !calm) { const q = dollPose(t, farDoll() * 1.35, .6, .95); camera.position.copy(q.p); camera.quaternion.copy(q.q); flyTo(p, 1.5, null, t); }
  refresh();
}
// Open a home behind a short curtain so the build doesn't look like a freeze.
async function curtain(msg, fn) { const c = $('load'); $('loadT').textContent = msg; c.classList.remove('gone'); await new Promise(r => setTimeout(r, 220)); try { await fn(); } finally { requestAnimationFrame(() => c.classList.add('gone')); } }
const saveHomes = () => store.set('homes', homes);
// A home from a listing or the plan editor. New homes get fixtures and all your furniture; edited ones keep what is in them.
function takeHome(h, was) {
  if (!h?.rooms?.length) return toast('That plan has no rooms yet'); const fresh = !was; h.id = was || 'h' + Date.now().toString(36); h.name = String(h.name || 'New home').slice(0, 60); delete h.walls; h.fixed = autoFixtures(h);
  return curtain(fresh ? 'Moving your things in…' : 'Rebuilding…', async () => {
    const from = home, stuff = [...strip().filter(i => !i.fix), ...left.map(l => l.it)]; const i = homes.findIndex(o => o.id === h.id); if (i < 0) homes.unshift(h); else homes[i] = h; saveHomes();
    if (!fresh) { const keep = from.id === h.id ? strip().filter(o => !o.fix) : (work[h.id]?.items || []).filter(o => !o.fix); openHome(h, [...h.fixed, ...keep]); return hint('Plan updated · your furniture stayed where it was'); }
    const { moveIn, widthCheck } = await import('./movein.js'), res = moveIn(stuff, T, h, from); openHome(h, [...h.fixed, ...res.items]); left = res.left; current = 'moved'; notes = res.notes.filter(n => !/front door/.test(n)).slice(0, 5);
    const big = [...new Set(widthCheck(T, stuff, h).filter(n => T[n.it.t].c !== 'Garage').map(n => nameOf(n.it).toLowerCase()))].slice(0, 5); if (big.length) notes.push(`Measure the front door before moving day. It could be tight for: ${big.join(', ')}.`);
    refresh(); if (isBig()) openSheet('homes', true);
    hint(left.length ? `Moved in · ${left.length} ${left.length === 1 ? 'thing is' : 'things are'} still on the truck` : 'Moved in · everything fits. Tap a piece to try another spot');
  });
}
let notes = [];
async function loadHome(prefill) {
  closeSheet(); modal = true; const { openImport } = await import('./import.js');
  openImport({ prefill, onHome: h => takeHome(h), onPicture: p => editPlan({ name: p.name, source: p.source, rooms: [], openings: [] }, null, p.image, p.sqft), onClose: () => { modal = false; } });
}
async function editPlan(h, was, image, sqft) { closeSheet(); modal = true; const { openPlanEditor } = await import('./planedit.js'); openPlanEditor({ home: h, image, sqft, onSave: n => { modal = false; takeHome(n, was); }, onCancel: () => { modal = false; } }); }
// Put everything in this home where the planner thinks it works best.
async function arrange() {
  const { moveIn } = await import('./movein.js'), res = moveIn([...strip().filter(i => !i.fix), ...left.map(l => l.it)], T, home, home); push(); left = res.left; current = 'auto'; loadItems([...strip().filter(i => i.fix), ...res.items]); edited = false; refresh(); render();
  hint(left.length ? `Arranged for you · ${left.length} didn’t fit` : 'Arranged for you · undo goes back');
}

/* ======================= panels ======================= */
const sheet = $('sheet'), sin = $('sheetIn'); let panel = null, catFilter = 'All', catQuery = '', lastChecks = [];
const roomForPanel = now => shiftView(panel && isBig() && !photoOn() ? 222 : 0, now || calm); // half the side panel's width
function closeSheet() { if (!panel) return; sheet.classList.remove('open'); panel = null; roomForPanel(); document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', false)); }
function openSheet(p, stay) { if (panel === p && !stay) return closeSheet(); panel = p; roomForPanel(); sin.scrollTop = 0; render(); sheet.classList.add('open'); sheet.scrollTop = 0; document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === p)); if (p === 'add' && !coarse) setTimeout(() => $('q')?.focus({ preventScroll: true }), 60); }
function catalogGrid() {
  const q = catQuery.trim().toLowerCase(), list = Object.entries(T).filter(([, d]) => (catFilter === 'All' || d.c === catFilter) && (!q || d.n.toLowerCase().includes(q) || d.c.toLowerCase().includes(q)));
  return list.length ? list.map(([k, d]) => `<button class="card" data-a="${k}"><img data-th="${k}" alt=""${thumbs[k] ? ` src="${thumbs[k]}"` : ''}><span>${esc(d.n)}</span><small>${d.w} × ${d.d} ft${d.wall ? ' · wall' : ''}</small></button>`).join('') : '<p>Nothing matches. Add something close, then type its real size.</p>';
}
const savedList = () => store.get('saves', []), hd = t => `<div class="hd"><h2>${t}</h2><button data-x aria-label="Close">✕</button></div>`;
const layName = () => LAYOUTS[current] && isOurs() ? LAYOUTS[current].n : { moved: 'Moved in for you', auto: 'Arranged for you' }[current] || (typeof current === 'string' && current.startsWith('=') ? current.slice(1) : 'Your layout');
const real = () => store.get('real', {})[home.id] || (isOurs() ? LAYOUTS.now.items : null);
const PANELS = {
  layouts() {
    const base = real(), mv = base ? movesList(base, items, T, home) : [];
    return hd('Layouts') + `<p>Try one. Furniture glides to its new spot, and undo brings everything back.</p><div class="lay">${isOurs() ? Object.entries(LAYOUTS).map(([k, l]) => `<button data-l="${k}" aria-pressed="${k === current && !edited}">${esc(l.n)}<span>${esc(l.d)}</span></button>`).join('') : ''}<button data-do="arrange">Arrange it for me<span>The planner puts every piece where it fits best in its room.</span></button>${savedList().map((s, i) => (s.home || 'ours') === home.id ? `<div class="two"><button data-s="${i}">${esc(s.n)}<span>Saved ${esc(s.when)}</span></button><button data-sd="${i}" aria-label="Delete ${esc(s.n)}">✕</button></div>` : '').join('')}</div>
    <div class="row"><button class="go" data-do="save">Save this layout</button><button data-do="share">Copy a link to it</button></div>
    ${base ? `<h3>What to move</h3>${mv.length ? `<p>To get from how your place is now to this layout, biggest first:</p><ol class="mv">${mv.map((m, i) => `<li><button data-mv="${i}"${m.it ? '' : ' disabled'}><b>${esc(m.n)}</b> ${esc(m.s)}</button></li>`).join('')}</ol><div class="row"><button data-do="moves">Copy the list</button><button data-do="real">My place looks like this now</button></div>` : '<p>Nothing. This is how your place is now.</p>'}` : ''}
    <details><summary>Paste a layout code</summary><textarea id="ta" placeholder="Paste a layout code here" aria-label="Layout code"></textarea><div class="row"><button data-do="paste">Load it</button><button data-do="code">Copy this layout’s code</button></div></details>`;
  },
  homes() {
    const row = h => { const on = h.id === home.id, a = Math.round(areaOf(h)), beds = h.rooms.filter(r => /bedroom|primary/.test(r.type)).length; return `<div class="hm${on ? ' on' : ''}"><button data-h="${h.id}" aria-pressed="${on}">${esc(h.name)}<span>${a.toLocaleString()} sq ft · ${beds} bed${h.id === 'ours' ? ' · your home now' : ''}</span></button>${h.id === 'ours' ? '' : `<div class="row"><button data-he="${h.id}">Fix the plan</button><button data-hr="${h.id}">Rename</button>${/^https?:/.test(h.source?.url || '') ? `<a href="${esc(h.source.url)}" target="_blank" rel="noopener noreferrer">Listing ↗</a>` : ''}<button data-hd="${h.id}">Delete</button></div>`}</div>`; };
    return hd('Homes') + `<p>Load a place you’re looking at and your furniture moves in, so you can see what fits before you pack.</p><div class="row"><button class="go" data-do="new">＋ Load a new home</button></div>
    ${left.length ? `<h3>Still on the truck</h3><p>These didn’t find a spot. Place them yourself, or leave them behind.</p><ul class="tr">${left.map((l, i) => `<li><div><b>${esc(nameOf(l.it))}</b><small>${esc(l.why || '')}</small></div><button data-tp="${i}">Place</button></li>`).join('')}</ul>` : ''}
    ${!isOurs() && notes.length ? `<ul class="notes">${notes.map(n => `<li>${esc(typeof n === 'string' ? n : n.why || n.t || '')}</li>`).join('')}</ul>` : ''}<div class="lay">${[OUR_HOME, ...homes].map(row).join('')}</div>`;
  },
  add: () => hd('Add furniture') + `<input id="q" type="search" placeholder="Search ${Object.keys(T).length} things" value="${esc(catQuery)}" aria-label="Search furniture"><div class="chips">${['All', ...ALLCATS].map(c => `<button data-c="${esc(c)}" aria-pressed="${c === catFilter}">${esc(c)}</button>`).join('')}</div><p class="note">${coarse ? 'Tap something to drop it in front of you, then drag it into place.' : 'Pick something, then click the floor. R turns it, Esc cancels.'} Own something close but not the same size? Add it, then press Size and type yours.</p><div class="cards" id="cards">${catalogGrid()}</div>`,
  fs() {
    const n = lastChecks.filter(c => c.p).length, pc = score(lastChecks), order = [...lastChecks.keys()].sort((a, b) => lastChecks[a].p - lastChecks[b].p || (lastChecks[b].w || 1) - (lastChecks[a].w || 1));
    return hd('Feng shui') + `<div class="score"><b>${pc}</b><div class="meter"><div style="width:${pc}%"></div></div><span>${n} of ${lastChecks.length}</span></div><p>It updates as you move things. Tap a line to see the piece it’s about.</p><ul class="chk">${order.map(i => { const c = lastChecks[i]; return `<li><button data-k="${i}"${c.ids?.length ? '' : ' disabled'}><i class="${c.p ? 'ok' : 'bad'}">${c.p ? '✓' : '!'}</i><span>${esc(c.t)}<small>${esc(c.s)}</small></span></button></li>`; }).join('')}</ul><div class="row"><button data-do="arrange">Arrange it for me</button>${isOurs() ? '<button data-l="elements">Try five elements</button>' : ''}</div>`;
  },
  more: () => hd('More') + `<div class="row big"><button data-t="bBagua" aria-pressed="${$('bBagua').getAttribute('aria-pressed')}">Bagua map</button><button data-t="bNight" aria-pressed="${night}">Night</button><button data-t="bWalls" aria-pressed="${!wallsLow}"${mode === 'doll' ? '' : ' disabled'}>Full walls</button><button data-t="bPhoto">Photo mode</button></div>` + PANELS.help(true),
  help: (inner) => (inner ? '<h3>Picture quality</h3>' : hd('Help')) + `<div class="row"><button data-do="quality">Quality: ${getQuality()}</button><span class="note" style="flex:1;align-self:center">If your device can’t keep up, the picture eases down while things move and sharpens when they stop.</span></div>
    <table class="keys">${(coarse ? [['Tap furniture', 'Select it'], ['Drag it', 'Move it. It clicks flush against walls'], ['Round button', 'Drag to turn, tap for a quarter turn'], ['Best spot', 'Moves it somewhere that works better'], ['Size', 'Type the real size of what you own'], ['Two fingers', 'Move around and zoom'], ['Double-tap the floor', 'Go there']]
      : [['Click furniture', 'Select it (it never moves until it’s selected)'], ['Drag it', 'Move it. Shift keeps a straight line, Alt turns snapping off'], ['Round button · R', 'Turn it'], ['Arrow keys', 'Nudge it 3 in (Shift: 1 ft)'], ['F · double-click', 'Look closer'], ['Delete · Ctrl+D', 'Remove · copy'], ['Ctrl+Z · Ctrl+Shift+Z', 'Undo · redo'], ['1 · 2 · 3', '3D · Plan · Walk'], ['Drag · right-drag · scroll', 'Look around · slide · zoom'], ['WASD · Q/E', 'Slide or walk · turn'], ['Double-click the floor', 'Go there']]).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table><p class="note">Everything saves by itself in this browser.</p>`,
};
function render() { if (!panel) return; const y = sheet.scrollTop; sin.innerHTML = PANELS[panel](); sheet.scrollTop = y; if (panel === 'add') watchThumbs(); }
sin.addEventListener('input', e => { if (e.target.id === 'q') { catQuery = e.target.value; $('cards').innerHTML = catalogGrid(); watchThumbs(); } });
const copy = (t, ok) => { const no = () => { const a = $('ta'); if (a) { a.closest('details').open = true; a.value = t; a.select(); } toast('Couldn’t copy it for you, so select it and copy'); }; navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast(ok), no) : no(); };
const DO = {
  arrange, new: () => loadHome(),
  save() { const s = savedList(); s.unshift({ n: `${edited ? 'My layout' : layName()} ${s.length + 1}`, when: new Date().toLocaleString(), home: home.id, items: strip() }); if (store.set('saves', s)) toast('Saved'); render(); },
  real() { const r = store.get('real', {}); r[home.id] = strip(); store.set('real', r); toast('Got it. The list now starts from here'); render(); },
  moves() { copy(movesList(real(), items, T, home).map((m, i) => `${i + 1}. ${m.n}: ${m.s}`).join('\n'), 'List copied'); },
  code() { copy(JSON.stringify(strip()), 'Layout code copied'); },
  paste() { try { const a = cleanItems(JSON.parse($('ta').value)); if (!a.length) throw 0; push(); current = '=Pasted layout'; loadItems(a); edited = false; refresh(); closeSheet(); } catch (_) { toast('That didn’t look like a layout code'); } },
  async share() { const { encodeListing } = await import('./listing.js'), h = isOurs() ? null : { name: home.name, rooms: home.rooms, openings: home.openings, source: home.source, fixed: home.fixed }, d = encodeListing({ v: 1, home: h, items: strip(), n: layName() }); if (!d) return toast('This home is too big for a link'); const u = location.href.split(/[?#]/)[0] + '#plan=' + d; if (coarse && navigator.share) navigator.share({ title: 'FengShui: ' + home.name, url: u }).catch(() => { }); else copy(u, 'Link copied. Open it on any device'); },
  quality() { applyQuality(QUALS[(QUALS.indexOf(getQuality()) + 1) % 3]); invalidate(true); if (getQuality() !== loadedQuality) toast('Textures and curves change the next time you open it'); render(); },
};
sin.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.x !== undefined) return closeSheet(); if (d.do) return DO[d.do](); if (d.t) { $(d.t).click(); return d.t === 'bPhoto' ? null : render(); }
  if (d.c) { catFilter = d.c; return render(); } if (d.a) return startPlacing({ t: d.a }); if (d.tp) return startPlacing(left[+d.tp].it, +d.tp);
  if (d.l) { push(); current = d.l; left = []; loadItems(LAYOUTS[d.l].items); edited = false; refresh(); render(); return toast(LAYOUTS[d.l].n); }
  if (d.s) { const s = savedList()[+d.s]; push(); current = '=' + s.n; loadItems(s.items); edited = false; refresh(); return render(); }
  if (d.sd || d.hd) { // second press really deletes
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; return setTimeout(() => { if (b.isConnected) render(); }, 2600); }
    if (d.sd) { const s = savedList(); s.splice(+d.sd, 1); store.set('saves', s); } else { homes = homes.filter(h => h.id !== d.hd); saveHomes(); const was = home.id === d.hd; if (was) openHome(OUR_HOME); delete work[d.hd]; store.set('work', work); } return render();
  }
  if (d.k) { const c = lastChecks[+d.k], it = c.ids.find(i => i !== sel) || c.ids[0]; if (!items.includes(it)) return; if (!isBig()) closeSheet(); select(it); return focusItem(it); }
  if (d.mv) { const m = movesList(real(), items, T, home)[+d.mv]; if (!isBig()) closeSheet(); select(m.it); return focusItem(m.it); }
  if (d.h) { if (d.h !== home.id) { notes = []; closeSheet(); curtain('Opening…', () => openHome(homeById(d.h))); } return; }
  if (d.he) return editPlan(structuredClone(homeById(d.he)), d.he);
  if (d.hr) { const h = homeById(d.hr), i = document.createElement('input'); i.value = h.name; i.maxLength = 60; i.setAttribute('aria-label', 'Name'); b.closest('.hm').firstElementChild.replaceWith(i); i.focus(); i.select(); let ok = 1; i.onkeydown = q => { if (q.key === 'Enter') i.blur(); if (q.key === 'Escape') { ok = 0; i.blur(); } }; i.onblur = () => { if (ok && i.value.trim()) { h.name = i.value.trim(); saveHomes(); refresh(); } render(); }; }
});
document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openSheet(b.dataset.p)); document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.m));
$('bBagua').onclick = () => { const v = !house.bagua.visible; house.bagua.visible = v; $('bBagua').setAttribute('aria-pressed', v); if (v && mode === 'walk') setMode('plan'); invalidate(); };
$('bNight').onclick = () => { night = !night; $('bNight').setAttribute('aria-pressed', night); assignLamps(); hot(); };
$('bWalls').onclick = () => { wallsLow = !wallsLow; $('bWalls').setAttribute('aria-pressed', !wallsLow); applyCut(); };
$('bUndo').onclick = undo; $('bRedo').onclick = redo; $('bTour').onclick = () => walk.tour ? stopTour() : startTour(); $('bReset').onclick = resetView;
$('rooms').onchange = e => { if (e.target.value !== '') goRoom(house.spots[+e.target.value]); e.target.value = ''; e.target.blur(); };
const endPhoto = () => { stopPhoto(); overlay = true; };
$('bPhoto').onclick = () => { if (photoOn()) return endPhoto(); select(null); cancelPlacing(); closeSheet(); roomForPanel(true); stopTour(); startPhoto({ hide: [ring, hoverRing, house.labels, house.bagua], night, toast }); }; $('photoExit').onclick = endPhoto; $('photoSave').onclick = () => { const p = photoOn(); if (p) p.save = true; };

function hint(t) { const h = $('hint'); h.textContent = t; h.classList.add('on'); clearTimeout(hint.t); hint.t = setTimeout(() => h.classList.remove('on'), Math.max(3200, t.length * 65)); }
function toast(t) { hint(t); }

/* ======================= after every change ======================= */
let rt = 0, st = 0; function refreshSoon() { if (!rt) rt = setTimeout(refresh, 160); }
function refresh() {
  clearTimeout(rt); rt = 0; boxes = null; assignLamps(); lastChecks = checks(items, T, home); $('fsN').textContent = score(lastChecks); if (panel === 'fs' || (panel === 'layouts' && !drag)) render();
  $('hName').textContent = home.name; $('sub').textContent = layName() + (edited ? ' · edited' : ''); $('truck').hidden = !left.length; $('truck').textContent = `${left.length} on the truck`; invalidate(true); overlay = true; clearTimeout(st); st = setTimeout(saveWork, 400); hot();
}
function saveWork() { clearTimeout(st); if (!home) return; work[home.id] = { items: strip(), cur: current, edited, left }; store.set('work', work); }
addEventListener('pagehide', saveWork); document.addEventListener('visibilitychange', () => { if (document.hidden) saveWork(); });
$('truck').onclick = () => openSheet('homes', true);
function hot() { window.claude?.hot?.snapshot?.(() => ({ items: strip(), current, mode, night })); }

/* ---------- things that arrive by link are rebuilt field by field ---------- */
const num = (v, a, b) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : null;
function cleanItems(a) {
  return (Array.isArray(a) ? a : []).slice(0, 400).map(i => { if (!i || !Object.hasOwn(T, i.t)) return null; const x = num(i.x, -200, 400), z = num(i.z, -200, 400); if (x === null || z === null) return null; const o = { t: i.t, x, z, r: num(i.r, -360, 360) || 0 }; for (const k of ['w', 'd', 'h']) { const v = num(i[k], .2, 60); if (v) o[k] = v; } if (i.f) o.f = Math.round(num(i.f, 0, 20) || 0); if (i.off) o.off = 1; if (i.fix) o.fix = 1; if (typeof i.n === 'string') o.n = i.n.slice(0, 40); return o; }).filter(Boolean);
}
function cleanHome(h) {
  const box = r => { const v = ['x0', 'z0', 'x1', 'z1'].map(k => num(r?.[k], -200, 400)); return v.includes(null) || v[2] - v[0] < 1 || v[3] - v[1] < 1 ? null : { n: String(r.n || 'Room').slice(0, 40), type: Object.hasOwn(TYPES, r.type) ? r.type : 'other', x0: v[0], z0: v[1], x1: v[2], z1: v[3] }; };
  const op = o => { const c = num(o?.c, -200, 400), a = num(o?.a, -200, 400), b = num(o?.b, -200, 400); return c === null || a === null || b === null || b <= a || !['d', 'o', 'n', 'w', 's', 'g'].includes(o.k) ? null : { k: o.k, hz: !!o.hz, c, a, b, side: o.side === -1 ? -1 : 1, hinge: o.hinge ? 1 : 0, ...(o.front ? { front: 1 } : {}) }; };
  const rooms = (Array.isArray(h?.rooms) ? h.rooms : []).slice(0, 80).map(box).filter(Boolean); if (!rooms.length) return null; const url = String(h.source?.url || '');
  return { name: String(h.name || 'Shared home').slice(0, 60), rooms, openings: (Array.isArray(h.openings) ? h.openings : []).slice(0, 300).map(op).filter(Boolean), fixed: cleanItems(h.fixed), ...(/^https?:\/\//.test(url) ? { source: { url: url.slice(0, 500) } } : {}) };
}
async function arrive() {
  const m = location.hash.match(/^#plan=(.+)/);
  if (m) {
    const { decodeListing } = await import('./listing.js'); let d = null; try { d = decodeListing(m[1]); } catch (_) { } history.replaceState(null, '', location.pathname); const list = cleanItems(d?.items); if (!list.length) return toast('That link didn’t have a layout in it');
    if (d.home) { const h = cleanHome(d.home); if (!h) return toast('That link didn’t have a home in it'); h.id = 'h' + Date.now().toString(36); homes.unshift(h); saveHomes(); openHome(h); push(); loadItems(list); } else { if (!isOurs()) openHome(OUR_HOME); push(); loadItems(list); }
    current = '=' + String(d.n || 'Shared layout').slice(0, 40); edited = false; refresh(); return toast('Opened the shared layout · undo goes back to yours');
  }
  if (/^#listing=/.test(location.hash) || /[?&](url|text|title)=/.test(location.search)) { const { readIncoming } = await import('./import.js'), p = readIncoming(); if (p) loadHome(p); }
}

/* ======================= loop ======================= */
addEventListener('resize', () => { roomForPanel(true); resize(); overlay = true; const p = photoOn(); if (p) p.key = ''; });
let last = performance.now();
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000, dt = clamp(raw, .001, .05); last = t; let busy = !!kick; kick = 0;
  if (stepFly(Math.min(raw, .2))) busy = true; if (stepDrag()) busy = true; if (stepItems(Math.min(raw, .1))) busy = true; if (stepNight(Math.min(raw, .1))) busy = true; if (stepShift(Math.min(raw, .2))) busy = true; if (stepHover(t)) busy = true;
  if (mode === 'walk') { if (stepWalk(dt)) busy = true; } else { if (stepPan(dt)) busy = true; if (!fly && orbit.enabled && orbit.update()) busy = true; }
  if (busy) overlay = true; if (photoOn()) return stepPhoto(toast); draw(raw, busy); if (overlay) updOverlay();
}
function start(d) {
  const s = d || {}, first = homeById(store.get('active', 'ours')) || OUR_HOME; applyQuality(); setNight(0); setMode0();
  try { openHome(s.items?.length ? OUR_HOME : first, s.items?.length ? s.items : null, true); } catch (e) { console.error(e); house?.dispose(); house = null; items = []; itemsG.clear(); openHome(OUR_HOME, null, true); }
  if (s.current) current = s.current; if (s.night) $('bNight').click(); if (s.mode && s.mode !== 'doll') setMode(s.mode, true); updUndo(); refresh();
  requestAnimationFrame(loop); requestAnimationFrame(() => $('load').classList.add('gone')); arrive();
  const idle = window.requestIdleCallback || (f => setTimeout(f, 400)); setTimeout(() => idle(() => { warmNight(); if (!coarse) import('three-mesh-bvh').then(m => { bvh = m; THREE.Mesh.prototype.raycast = m.acceleratedRaycast; }).catch(() => { }); }), 1500);
  window.__home = { scene, camera, renderer, T, LAYOUTS, orbit, walk, items: () => items, home: () => home, homes: () => homes, left: () => left, checks: () => lastChecks, score: () => score(lastChecks), setMode, select: i => select(items[i]), sel: () => sel, takeHome, loadHome, openHome: id => openHome(homeById(id)), startPlacing, startPhoto: () => $('bPhoto').click(), undo, arrange, render: drawFull, get fly() { return fly; }, motionLevel, toScreen };
}
function setMode0() { dollSetup(); $('bWalls').setAttribute('aria-pressed', !wallsLow); }
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
