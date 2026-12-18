// Home 3D planner: renderer, cameras and navigation, selection and editing, catalog, panels.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setSeed, setAniso, setDetail } from './kit.js';
import { buildHouse, ROOMS, H, LOW } from './house.js';
import { T, CATS } from './catalog.js';
import { LAYOUTS } from './layouts.js';
import { checks, fp } from './fengshui.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D2R = Math.PI / 180, EYE = 5.4;
const coarse = matchMedia('(pointer:coarse)').matches;
const hex = c => '#' + new THREE.Color(c).getHexString();

/* ======================= renderer & scene ======================= */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
setAniso(renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, .1, 900);
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environment = envTex;

// Equirectangular sky (a dome for the background and the light source for photo mode).
// stops: [v, colour] from zenith (0) through the horizon (.5) to nadir (1)
function skyTex(stops) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512); for (const [v, c] of stops) gr.addColorStop(v, c);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 512);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
// float copy of a sky texture: the path tracer needs raw data to importance-sample the sky
function skyData(t) {
  const cv = t.image, w = cv.width, h = cv.height, px = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const f = new Float32Array(w * h * 4), lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4; f[o] = lin(px[i]); f[o + 1] = lin(px[i + 1]); f[o + 2] = lin(px[i + 2]); f[o + 3] = 1; }
  const d = new THREE.DataTexture(f, w, h, THREE.RGBAFormat, THREE.FloatType); d.mapping = THREE.EquirectangularReflectionMapping;
  d.colorSpace = THREE.LinearSRGBColorSpace; d.minFilter = d.magFilter = THREE.LinearFilter; d.needsUpdate = true; return d;
}
const SKY = {
  day: skyTex([[0, '#5f93c6'], [.3, '#93b9da'], [.47, '#dbe7ee'], [.5, '#f1f2ec'], [.52, '#8b9a73'], [1, '#56633f']]),
  night: skyTex([[0, '#03050c'], [.35, '#0b1222'], [.49, '#1d2740'], [.5, '#232c42'], [.52, '#0d120c'], [1, '#050705']]),
};
scene.fog = new THREE.Fog(0xe4ebec, 180, 420);

const hemi = new THREE.HemisphereLight(0xdfeeff, 0x8a7a66, .5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.2);
sun.position.set(48, 70, -30); sun.target.position.set(12, 0, 28);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 10, far: 200 });
sun.shadow.bias = -.0003; sun.shadow.normalBias = .03; sun.shadow.radius = 3;
scene.add(sun, sun.target);
// lamp light pool (fixed count so shaders never recompile)
const pool = []; for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffc98a, 0, 26, 1.6); scene.add(l); pool.push(l); }
// overhead downlights at night (a few broad lights; recessed fixtures glow)
const over = []; for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xfff0dc, 0, 30, 1.4); scene.add(l); over.push(l); }

/* quality: fast (phones), high, ultra (default on desktop). Texture and curve detail apply at load. */
const QUALS = ['fast', 'high', 'ultra'];
let quality = localStorage.getItem('home3d.quality'); if (!QUALS.includes(quality)) quality = coarse ? 'fast' : 'ultra';
setDetail(quality === 'fast' ? 1 : 2, quality === 'ultra' ? 1.5 : quality === 'high' ? 1.25 : 1);
const loadedQuality = quality;
const house = buildHouse(scene);

/* ======================= post-processing ======================= */
let composer, gtao, bloom;
function setupPost() {
  const w = innerWidth, h = innerHeight;
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: quality === 'ultra' ? 8 : 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, w, h);
  gtao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.6, thickness: 1.5, scale: 1.1, samples: 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  gtao.blendIntensity = .9;
  composer.addPass(gtao);
  bloom = new UnrealBloomPass(new THREE.Vector2(w, h), .55, .5, .9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}
setupPost();
function applyQuality() {
  const q = quality, hi = q !== 'fast', ultra = q === 'ultra', dpr = devicePixelRatio || 1;
  // ultra supersamples low-density screens
  renderer.setPixelRatio(ultra ? Math.min(2, Math.max(dpr, 1.5)) : Math.min(dpr, hi ? 2 : 1.5));
  sun.shadow.mapSize.set(hi ? 4096 : 2048, hi ? 4096 : 2048); sun.shadow.radius = ultra ? 4 : 3;
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  gtao.enabled = hi;
  gtao.updateGtaoMaterial({ samples: ultra ? 24 : 16 }); gtao.updatePdMaterial({ samples: ultra ? 24 : 16, rings: ultra ? 3 : 2 });
  const ms = ultra ? 8 : 4;
  for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== ms) { t.samples = ms; t.dispose(); }
  // lamps cast shadows at night on ultra
  pool.forEach((l, i) => { l.castShadow = ultra && i < 4; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.002; l.shadow.radius = 3; l.shadow.camera.near = .3; });
  if ($('bQual')) $('bQual').textContent = 'Quality: ' + q;
  resize();
}

/* ======================= items ======================= */
const itemsG = new THREE.Group(); scene.add(itemsG);
let items = [], nextId = 1, sel = null, current = 'now', edited = false;
const finishOf = it => { const fs = T[it.t].finishes || [{ c: 0x888888 }]; return fs[Math.min(it.f || 0, fs.length - 1)].c; };
function build(def, f, idSeed) {
  const g = new THREE.Group(); setSeed(97 + idSeed * 13); def.b(g, f);
  g.traverse(o => { if (o.isMesh) { if (def.flat) o.castShadow = false; if (o.userData.glow) o.material = o.material.clone(); } });
  return g;
}
function makeMesh(it) {
  if (it.g) itemsG.remove(it.g);
  const g = build(T[it.t], finishOf(it), it.id);
  g.traverse(o => { if (o.isMesh) o.userData.item = it; });
  g.userData.item = it; it.g = g; itemsG.add(g); place(it);
}
function inside(o, x, z) { const d = T[o.t], a = o.r * D2R, dx = x - o.x, dz = z - o.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a); return Math.abs(lx) <= d.w / 2 && Math.abs(lz) <= d.d / 2; }
function surfaceY(it, list = items) {
  if (!T[it.t].stack) return 0; let y = 0;
  for (const o of list) if (o !== it && T[o.t].surf && inside(o, it.x, it.z)) y = Math.max(y, T[o.t].surf);
  if (y === 0 && it.x > 5 && it.x < 8.5 && it.z > 29.5 && it.z < 35) y = 3.04;
  if (y === 0 && it.x < 2.2 && it.z > 27.8 && it.z < 35) y = 3.07;
  if (y === 0 && it.x > 12.8 && it.x < 17.4 && it.z > 18.3 && it.z < 20.1) y = 2.82;
  return y;
}
function place(it) { it.g.position.set(it.x, surfaceY(it), it.z); it.g.rotation.set(0, it.r * D2R, 0); }
function addItem(o) { const it = { id: nextId++, t: o.t, x: o.x, z: o.z, r: o.r || 0, f: o.f || 0, off: !!o.off }; items.push(it); makeMesh(it); return it; }
function clearItems() { select(null); for (const it of items) itemsG.remove(it.g); items = []; }
const strip = () => items.map(({ t, x, z, r, f, off }) => ({ t, x: +x.toFixed(2), z: +z.toFixed(2), r: Math.round(r), ...(f ? { f } : {}), ...(off ? { off: 1 } : {}) }));
function loadItems(list) { clearItems(); list.filter(i => T[i.t]).forEach(addItem); items.forEach(place); edited = false; refresh(); }
const restack = () => items.forEach(o => T[o.t].stack && place(o));

/* ======================= history ======================= */
const hist = [], redoS = [];
function push() { edited = true; hist.push(JSON.stringify(strip())); if (hist.length > 80) hist.shift(); redoS.length = 0; updUndo(); }
function undo() { if (!hist.length) return toast('Nothing to undo'); redoS.push(JSON.stringify(strip())); loadItems(JSON.parse(hist.pop())); edited = true; updUndo(); }
function redo() { if (!redoS.length) return toast('Nothing to redo'); hist.push(JSON.stringify(strip())); loadItems(JSON.parse(redoS.pop())); edited = true; updUndo(); }
function updUndo() { $('bUndo').disabled = !hist.length; $('bRedo').disabled = !redoS.length; }

/* ======================= cameras & navigation ======================= */
let mode = 'doll', wallsLow = true, night = false, dirty = true;
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.dampingFactor = .085;
orbit.zoomToCursor = true; orbit.screenSpacePanning = false;
orbit.minDistance = 6; orbit.maxDistance = 170; orbit.maxPolarAngle = 1.48;
orbit.rotateSpeed = .7; orbit.zoomSpeed = 1.1; orbit.panSpeed = 1;
orbit.target.set(12.5, 0, 25);
orbit.addEventListener('change', () => { dirty = true; clampTarget(); });
function clampTarget() { const t = orbit.target; t.x = Math.max(-20, Math.min(46, t.x)); t.z = Math.max(-20, Math.min(76, t.z)); t.y = Math.max(0, Math.min(6, t.y)); }

const walk = { p: new THREE.Vector3(16, EYE, 40), yaw: 0, pitch: -.08, keys: {}, joy: [0, 0], bob: 0, goal: null, tour: null };
const saved = { doll: null, plan: null };

function dollSetup() {
  orbit.enabled = true; orbit.enableRotate = true; orbit.minPolarAngle = 0.05; orbit.maxPolarAngle = 1.48;
  orbit.minAzimuthAngle = -Infinity; orbit.maxAzimuthAngle = Infinity; orbit.screenSpacePanning = false;
  orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  orbit.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  camera.fov = 40;
}
function planSetup() {
  orbit.enabled = true; orbit.enableRotate = false; orbit.minPolarAngle = orbit.maxPolarAngle = 0.0001;
  orbit.screenSpacePanning = true;
  orbit.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  orbit.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
  camera.fov = 30;
}
// pose helpers
const tmpO = new THREE.Object3D();
function poseLook(pos, target) { tmpO.position.copy(pos); tmpO.up.set(0, 1, 0); tmpO.lookAt(target); return { p: pos.clone(), q: tmpO.quaternion.clone() }; }
function dollPose(t, dist, polar, az) { const p = new THREE.Vector3().setFromSphericalCoords(dist, polar, az).add(t); return poseLook(p, t); }
function walkPose() { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ')); return { p: walk.p.clone(), q }; }

// smooth camera flights
let fly = null;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function flyTo(to, dur = .9, done, target) {
  fly = { from: { p: camera.position.clone(), q: camera.quaternion.clone() }, to, t: 0, dur, done, tFrom: orbit.target.clone(), tTo: target };
  orbit.enabled = false; dirty = true;
}
function stepFly(dt) {
  if (!fly) return false;
  fly.t = Math.min(1, fly.t + dt / fly.dur); const k = ease(fly.t);
  camera.position.lerpVectors(fly.from.p, fly.to.p, k); camera.quaternion.slerpQuaternions(fly.from.q, fly.to.q, k);
  if (fly.tTo) orbit.target.lerpVectors(fly.tFrom, fly.tTo, k);
  if (fly.t >= 1) { const d = fly.done; fly = null; if (mode !== 'walk') orbit.enabled = true; d && d(); }
  return true;
}
function spherical() { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target)); return s; }

function setMode(m, instant) {
  const prev = mode; if (prev === m && !instant) return;
  if (prev !== 'walk' && prev !== m) saved[prev] = { t: orbit.target.clone(), p: camera.position.clone() };
  mode = m; stopTour(); cancelPlacing();
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  document.body.dataset.mode = m;
  const isWalk = m === 'walk';
  house.setCut(!isWalk && wallsLow && m === 'doll' ? LOW : m === 'plan' ? LOW : null);
  house.ceiling.visible = isWalk; house.labels.visible = !isWalk;
  $('joy').style.display = isWalk && coarse ? 'block' : 'none';
  $('bWalls').style.display = m === 'doll' ? '' : 'none';
  $('bTour').style.display = isWalk ? '' : 'none';
  hint(isWalk ? (coarse ? 'Joystick to walk · drag to look · tap furniture to select it' : 'WASD or arrows to walk · drag to look · Shift to run · click furniture to select it · double-click the floor to walk there')
    : m === 'plan' ? 'Drag to pan · scroll or pinch to zoom · click furniture to select, then drag it'
      : (coarse ? 'Drag to orbit · two fingers to pan and zoom · tap furniture to select it' : 'Drag to orbit · right-drag to pan · scroll to zoom · click furniture to select it · double-click to fly there'));
  let to;
  if (m === 'doll') {
    dollSetup();
    const s = saved.doll; const t = s ? s.t : (prev === 'walk' ? new THREE.Vector3(walk.p.x, 0, walk.p.z) : orbit.target.clone());
    to = s && prev !== 'walk' ? poseLook(s.p, s.t) : dollPose(t, 42, .9, prev === 'walk' ? walk.yaw : .55);
    orbit.target.copy(t);
  } else if (m === 'plan') {
    planSetup();
    const t = saved.plan ? saved.plan.t : new THREE.Vector3(orbit.target.x, 0, orbit.target.z);
    const dist = saved.plan ? saved.plan.p.distanceTo(saved.plan.t) : (innerWidth / innerHeight < .8 ? 150 : 105);
    to = poseLook(new THREE.Vector3(t.x, dist, t.z + .001), t);
    orbit.target.copy(t);
  } else {
    orbit.enabled = false;
    if (prev !== 'walk') { const sp = nearestSpot(orbit.target.x, orbit.target.z); walk.p.set(sp[0], EYE, sp[1]); walk.yaw = sp[2] * D2R; walk.pitch = -.08; }
    camera.fov = 70; to = walkPose();
  }
  camera.updateProjectionMatrix();
  if (instant && prev === m) to = { p: camera.position.clone(), q: camera.quaternion.clone() };
  if (instant) { camera.position.copy(to.p); camera.quaternion.copy(to.q); if (m !== 'walk') orbit.update(); }
  else flyTo(to, isWalk || prev === 'walk' ? 1.1 : .8, () => { if (m !== 'walk') orbit.update(); });
  lights(); dirty = true; snap();
}
function nearestSpot(x, z) {
  let best = null, bd = 1e9;
  for (const r of ROOMS) if (r.w) { const d = Math.hypot(r.f[0] - x, r.f[1] - z); if (d < bd) { bd = d; best = r.w; } }
  return best;
}
function goRoom(r) {
  stopTour();
  if (mode === 'walk') { const [x, z, yaw] = r.w || [r.f[0], r.f[1], 180]; walk.goal = null; walk.p.set(x, EYE, z); collide(walk.p); walk.yaw = yaw * D2R; walk.pitch = -.08; flyTo(walkPose(), 1.2); return; }
  const t = new THREE.Vector3(r.f[0], 0, r.f[1]);
  if (mode === 'plan') { flyTo(poseLook(new THREE.Vector3(t.x, 48, t.z + .001), t), .8, null, t); return; }
  const s = spherical(); flyTo(dollPose(t, 24, Math.min(s.phi, 1), s.theta), .9, null, t);
}
function resetView() {
  saved.doll = saved.plan = null;
  if (mode === 'walk') return goRoom(ROOMS.find(r => r.n === 'Entry'));
  const t = new THREE.Vector3(12.5, 0, mode === 'plan' ? 28 : 25);
  if (mode === 'plan') flyTo(poseLook(new THREE.Vector3(t.x, innerWidth / innerHeight < .8 ? 150 : 105, t.z + .001), t), .8, null, t);
  else flyTo(dollPose(t, innerWidth / innerHeight < .8 ? 100 : 66, .85, .55), .9, null, t);
}
function focusItem(it) {
  if (!it) return;
  if (mode === 'walk') { const yaw = walk.yaw; const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); walk.p.set(it.x + back.x * 9, EYE, it.z + back.z * 9); collide(walk.p); const dx = it.x - walk.p.x, dz = it.z - walk.p.z; walk.yaw = Math.atan2(-dx, -dz); walk.pitch = -.25; flyTo(walkPose(), .9); return; }
  const t = new THREE.Vector3(it.x, 1, it.z); const s = spherical();
  if (mode === 'plan') flyTo(poseLook(new THREE.Vector3(t.x, 30, t.z + .001), t), .8, null, t);
  else flyTo(dollPose(t, Math.max(14, Math.min(s.radius, 22)), Math.min(s.phi, 1.05), s.theta), .8, null, t);
}

/* ---------- walk mode ---------- */
function collide(p) {
  const R = .9, boxes = house.solids.slice();
  for (const it of items) { const d = T[it.t]; if (d.flat || d.stack || d.wall) continue; const f = fp(T, it); boxes.push([it.x - f.hw, it.z - f.hd, it.x + f.hw, it.z + f.hd]); }
  for (let pass = 0; pass < 2; pass++) for (const [x0, z0, x1, z1] of boxes) {
    const cx = Math.max(x0, Math.min(p.x, x1)), cz = Math.max(z0, Math.min(p.z, z1)); const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < R) { if (d > 1e-4) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; } else p.x += R; }
  }
  p.x = Math.max(-30, Math.min(55, p.x)); p.z = Math.max(-30, Math.min(85, p.z));
}
function stepWalk(dt) {
  if (fly) return false;
  const k = walk.keys; let f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0) - walk.joy[1], s = (k.d ? 1 : 0) - (k.a ? 1 : 0) + walk.joy[0];
  let turn = (k.q || k.arrowleft ? 1 : 0) - (k.e || k.arrowright ? 1 : 0);
  if (walk.tour) return stepTour(dt);
  if (walk.goal) {
    if (f || s) walk.goal = null;
    else { const dx = walk.goal.x - walk.p.x, dz = walk.goal.z - walk.p.z, d = Math.hypot(dx, dz); if (d < .3) walk.goal = null; else { const sp = Math.min(d, 8 * dt); const want = Math.atan2(-dx, -dz); walk.yaw += angDiff(want, walk.yaw) * Math.min(1, dt * 4); walk.p.x += dx / d * sp; walk.p.z += dz / d * sp; collide(walk.p); walk.bob += dt * 9; applyWalk(); return true; } }
  }
  if (!f && !s && !turn) { if (walk.bob) { walk.bob = 0; applyWalk(); return true; } return false; }
  const run = k.shift ? 2 : 1, sp = 7 * run * dt, sy = Math.sin(walk.yaw), cy = Math.cos(walk.yaw);
  const L = Math.hypot(f, s) || 1; if (L > 1) { f /= L; s /= L; }
  walk.yaw += turn * dt * 1.9;
  walk.p.x += (-sy * f + cy * s) * sp; walk.p.z += (-cy * f - sy * s) * sp; collide(walk.p);
  if (f || s) walk.bob += dt * 9 * run;
  applyWalk(); return true;
}
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
function applyWalk() {
  camera.position.set(walk.p.x, EYE + Math.sin(walk.bob) * .06, walk.p.z);
  camera.quaternion.setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, Math.sin(walk.bob * .5) * .004, 'YXZ'));
  dirty = true;
}
// guided tour: glide through rooms
// route through doorways: [x, z] passes through, [x, z, yawDeg] stops and looks
const TOUR = [[17.2, 39.8, 70], [12, 39], [10.5, 36.5, 40], [10.8, 31, 15], [8.5, 27, 10], [7, 14], [6.4, 9.5, 0], [7, 13], [11.5, 12.4], [14, 12.4], [14.15, 11], [16.5, 9.6, -25], [20.5, 9], [21.3, 12.2, -130], [21, 9], [14.15, 9.8], [14.15, 11.6], [14, 12.4], [11.5, 12.6], [10.8, 22.9], [14.6, 22.5, -90], [11, 23.5], [10.8, 34], [13, 38.5], [15, 38.4], [15.4, 35.4, -60], [15, 38.4], [17.2, 39.8, 70]];
function startTour() {
  if (mode !== 'walk') setMode('walk');
  select(null); walk.tour = { pts: TOUR, i: 0, hold: 0 }; walk.p.set(TOUR[0][0], EYE, TOUR[0][1]);
  $('bTour').setAttribute('aria-pressed', true); $('bTour').textContent = 'Stop tour';
  hint('Touring the home · move, drag or click to stop');
}
function stopTour() { if (!walk.tour) return; walk.tour = null; $('bTour').setAttribute('aria-pressed', false); $('bTour').textContent = 'Tour'; }
function stepTour(dt) {
  const tr = walk.tour, pt = tr.pts[tr.i], [x, z] = pt, stop = pt.length > 2;
  const dx = x - walk.p.x, dz = z - walk.p.z, d = Math.hypot(dx, dz);
  let wantYaw = walk.yaw;
  if (d > .35) {
    // look ahead to where we are heading
    wantYaw = Math.atan2(-dx, -dz);
    const sp = Math.min(d, 5 * dt); walk.p.x += dx / d * sp; walk.p.z += dz / d * sp; walk.bob += dt * 7;
  } else if (!stop) { tr.i++; }
  else { wantYaw = pt[2] * D2R; if (tr.hold === 0) tr.hold = 2.2; if ((tr.hold -= dt) <= 0) { tr.hold = 0; tr.i++; } }
  walk.yaw += angDiff(wantYaw, walk.yaw) * Math.min(1, dt * 2.6);
  walk.pitch += (-.08 - walk.pitch) * Math.min(1, dt * 2);
  if (tr.i >= tr.pts.length) { stopTour(); hint('Tour finished'); }
  applyWalk(); return true;
}

/* ======================= selection & editing ======================= */
const tc = new TransformControls(camera, canvas);
tc.setSpace('world'); tc.showY = false; tc.setTranslationSnap(.25); tc.setRotationSnap(15 * D2R); tc.size = coarse ? 1.15 : .9;
const tcHelper = tc.getHelper(); scene.add(tcHelper);
let tcStart = null, gizmoBusy = false;
tc.addEventListener('dragging-changed', e => {
  gizmoBusy = e.value; if (mode !== 'walk') orbit.enabled = !e.value;
  if (e.value) tcStart = JSON.stringify(strip());
  else { if (tcStart && tcStart !== JSON.stringify(strip())) { hist.push(tcStart); redoS.length = 0; edited = true; updUndo(); } tcStart = null; refresh(); }
});
tc.addEventListener('objectChange', () => {
  if (!sel) return; const g = sel.g;
  if (tc.mode === 'translate') { sel.x = g.position.x; sel.z = g.position.z; clampItem(sel); if (T[sel.t].wall) wallSnap(sel, sel.x, sel.z); }
  else { const v = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion); sel.r = Math.round(Math.atan2(v.x, v.z) / D2R); }
  place(sel); restack(); updRing(); dirty = true; refreshSoon(); updInspector(true);
});
tc.addEventListener('change', () => dirty = true);
function setTool(m) { tc.setMode(m); tc.showX = tc.showZ = m === 'translate'; tc.showY = m === 'rotate'; document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === m)); dirty = true; }

// selection ring on the floor
const ringM = new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: .95, depthWrite: false, toneMapped: false });
const ringFillM = new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: .1, depthWrite: false, toneMapped: false });
const ring = new THREE.Group(); ring.visible = false; scene.add(ring);
const hoverRing = new THREE.Group(); hoverRing.visible = false; scene.add(hoverRing);
function rrShape(w, d, r) { const s = new THREE.Shape(), x = -w / 2, y = -d / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d); s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function ringGeo(w, d, th) {
  const o = rrShape(w + th * 2, d + th * 2, Math.min(.5, (Math.min(w, d) + th * 2) / 3)); o.holes.push(rrShape(w, d, Math.min(.4, Math.min(w, d) / 3)));
  const g = new THREE.ShapeGeometry(o, 6); g.rotateX(-Math.PI / 2); return g;
}
function setRing(grp, it, color, fill) {
  grp.clear(); if (!it) { grp.visible = false; return; }
  const d = T[it.t], m = new THREE.Mesh(ringGeo(d.w + .3, d.d + .3, coarse ? .14 : .1), color);
  grp.add(m); if (fill) { const f = new THREE.Mesh(new THREE.PlaneGeometry(d.w + .3, d.d + .3).rotateX(-Math.PI / 2), fill); f.position.y = -.005; grp.add(f); }
  grp.userData.it = it; grp.visible = true; updRingPos(grp);
}
function updRingPos(grp) { const it = grp.userData.it; if (!it) return; grp.position.set(it.x, Math.max(.04, it.g.position.y + .03), it.z); grp.rotation.y = it.r * D2R; }
function updRing() { if (!sel) return; updRingPos(ring); const bad = overlaps(sel); ringM.color.set(bad ? 0xffa21a : 0xff3b5c); ringFillM.color.copy(ringM.color); }
function overlaps(it) {
  const d = T[it.t]; if (d.flat || d.stack || d.wall) return false; const a = fp(T, it);
  for (const o of items) { if (o === it) continue; const od = T[o.t]; if (od.flat || od.stack || od.wall) continue; const b = fp(T, o); if (Math.abs(it.x - o.x) < a.hw + b.hw - .15 && Math.abs(it.z - o.z) < a.hd + b.hd - .15) return true; }
  for (const [x0, z0, x1, z1] of house.solids) if (it.x + a.hw - .1 > x0 && it.x - a.hw + .1 < x1 && it.z + a.hd - .1 > z0 && it.z - a.hd + .1 < z1) return true;
  return false;
}
function clampItem(it) { it.x = Math.max(-6, Math.min(32, it.x)); it.z = Math.max(-8, Math.min(68, it.z)); }
// wall-mounted items cling to the nearest wall and face away from it
function wallSnap(it, x, z) {
  let best = null, bd = 3;
  for (const [x0, z0, x1, z1, t] of house.segs) {
    const cx = Math.max(Math.min(x0, x1), Math.min(x, Math.max(x0, x1))), cz = Math.max(Math.min(z0, z1), Math.min(z, Math.max(z0, z1)));
    const d = Math.hypot(x - cx, z - cz); if (d < bd) { bd = d; best = { cx, cz, t, hz: z0 === z1 }; }
  }
  if (!best) { it.x = x; it.z = z; return; }
  const n = best.hz ? [0, Math.sign(z - best.cz) || 1] : [Math.sign(x - best.cx) || 1, 0];
  const off = best.t / 2 + T[it.t].d / 2 + .01;
  it.x = best.hz ? x : best.cx + n[0] * off; it.z = best.hz ? best.cz + n[1] * off : z;
  it.r = Math.round(Math.atan2(n[0], n[1]) / D2R);
}

function select(it) {
  sel = it;
  if (it) { tc.attach(it.g); setRing(ring, it, ringM, ringFillM); updRing(); }
  else { tc.detach(); setRing(ring, null); }
  updInspector(); dirty = true;
}
function updInspector(light) {
  const box = $('sel'); box.hidden = !sel; if (!sel) return;
  const d = T[sel.t];
  $('selPos').textContent = `${sel.x.toFixed(1)}, ${sel.z.toFixed(1)} ft · ${((sel.r % 360) + 360) % 360}°`;
  if (light) return;
  $('selName').textContent = d.n;
  $('lit').hidden = !d.light; $('lit').textContent = sel.off ? 'Light on' : 'Light off';
  const fs = d.finishes || [];
  $('sw').innerHTML = fs.length > 1 ? fs.map((f, i) => `<button class="sw" data-f="${i}" title="${esc(f.n)}" aria-label="${esc(f.n)}" aria-pressed="${(sel.f || 0) === i}" style="--c:${hex(f.c)}"></button>`).join('') : '';
  $('swRow').hidden = fs.length < 2; $('swName').textContent = fs.length > 1 ? fs[Math.min(sel.f || 0, fs.length - 1)].n : '';
}
function rot(a) { if (!sel) return; push(); sel.r = ((sel.r + a) % 360 + 540) % 360 - 180; place(sel); restack(); updRing(); refresh(); updInspector(true); }
function del() { if (!sel) return; push(); itemsG.remove(sel.g); items = items.filter(i => i !== sel); select(null); refresh(); }
function dup() { if (!sel) return; push(); const it = addItem({ t: sel.t, x: sel.x + 1.5, z: sel.z + 1.5, r: sel.r, f: sel.f }); select(it); refresh(); }
$('rl').onclick = () => rot(15); $('rr').onclick = () => rot(-15); $('r90').onclick = () => rot(90);
$('del').onclick = del; $('dup').onclick = dup; $('cls').onclick = () => select(null); $('foc').onclick = () => focusItem(sel);
$('lit').onclick = () => { if (!sel) return; push(); sel.off = !sel.off; updInspector(); refresh(); };
$('sw').onclick = e => { const b = e.target.closest('[data-f]'); if (!b || !sel) return; push(); sel.f = +b.dataset.f; makeMesh(sel); tc.attach(sel.g); updInspector(); refresh(); };
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));

/* ======================= picking & pointer input ======================= */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function setRay(e) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); }
function pick(e) {
  setRay(e); const objs = [itemsG]; const h = ray.intersectObjects(objs, true);
  if (!h.length) return null;
  // ignore items hidden behind walls when walls are full height
  if (mode === 'walk' || !wallsLow) { const w = ray.intersectObject(house.walls, true)[0]; if (w && w.distance < h[0].distance - .2) return null; }
  for (const x of h) { let o = x.object; while (o && !o.userData.item) o = o.parent; if (o) return o.userData.item; }
  return null;
}
function floorAt(e, y = 0) { setRay(e); const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null; }

let down = null, drag = null, look = null, placing = null, lastPointer = 'mouse';
const pts = new Map();
// capture phase on window so we run before OrbitControls / TransformControls
addEventListener('pointerdown', e => {
  if (e.target !== canvas) return;
  lastPointer = e.pointerType; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  closeSheet(); stopTour(); walk.goal = null;
  down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: 0, btn: e.button };
  if (photo && mode !== 'walk') return;
  if (photo) { look = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); return; }
  if (placing || pts.size > 1 || e.button !== 0) { if (pts.size > 1 && drag) endDrag(); return; }
  if (gizmoHover()) return;
  const it = pick(e);
  if (it && it === sel) { // start dragging the selected item
    const base = sel.g.position.y; const g = floorAt(e, base); if (!g) return;
    drag = { it, ox: it.x - g.x, oz: it.z - g.z, y: base, start: JSON.stringify(strip()), moved: false };
    orbit.enabled = false; canvas.style.cursor = 'grabbing'; e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (mode === 'walk') { look = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
}, { capture: true });
function gizmoHover() { return sel && tc.axis !== null && !coarse; }

addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId);
  if (down && e.pointerId === down.id) down.moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) + (p ? Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) : 0);
  if (p) { p.x = e.clientX; p.y = e.clientY; }
  if (e.target !== canvas && !drag && !look) return;
  if (placing) { movePlacing(e); return; }
  if (drag) {
    const g = floorAt(e, drag.y); if (!g) return;
    if (!drag.moved && down && down.moved < 4) return;
    if (!drag.moved) { drag.moved = true; }
    const it = drag.it, snap = e.altKey ? 0 : 4;
    let x = g.x + drag.ox, z = g.z + drag.oz;
    if (snap) { x = Math.round(x * snap) / snap; z = Math.round(z * snap) / snap; }
    if (T[it.t].wall) wallSnap(it, x, z); else { it.x = x; it.z = z; }
    clampItem(it); place(it); restack(); updRing(); dirty = true; refreshSoon(); updInspector(true);
    return;
  }
  if (look && mode === 'walk' && pts.size === 1) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY;
    const k = e.pointerType === 'touch' ? .006 : .0042;
    walk.yaw -= dx * k; walk.pitch = Math.max(-1.25, Math.min(1.25, walk.pitch - dy * k)); applyWalk();
    return;
  }
  if (!e.buttons && e.target === canvas && !coarse) hover(e);
});
let hoverIt = null, hoverT = 0;
function hover(e) {
  const now = performance.now(); if (now - hoverT < 40) return; hoverT = now;
  if (gizmoHover()) { canvas.style.cursor = 'pointer'; return; }
  const it = pick(e);
  canvas.style.cursor = it ? (it === sel ? 'grab' : 'pointer') : (mode === 'walk' ? 'crosshair' : mode === 'plan' ? 'move' : 'default');
  if (it !== hoverIt) { hoverIt = it; setRing(hoverRing, it && it !== sel ? it : null, hoverM); dirty = true; }
}
const hoverM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75, depthWrite: false, toneMapped: false });

function endDrag() {
  if (!drag) return;
  if (drag.moved) { hist.push(drag.start); redoS.length = 0; edited = true; updUndo(); refresh(); }
  drag = null; if (mode !== 'walk') orbit.enabled = true; canvas.style.cursor = 'grab';
}
let lastClick = 0;
const up = e => {
  pts.delete(e.pointerId);
  const d = down; if (!d || e.pointerId !== d.id) return; down = null;
  const wasDrag = drag && drag.moved; endDrag(); look = null;
  if (e.type !== 'pointerup' || e.target !== canvas) return;
  const click = d.moved < 8 && performance.now() - d.t < 600 && d.btn === 0;
  if (placing) { if (click || e.pointerType !== 'mouse') commitPlacing(e); return; }
  if (!click || wasDrag || gizmoBusy || photo) return;
  const now = performance.now(), dbl = now - lastClick < 320; lastClick = now;
  const it = pick(e);
  if (it) { if (it !== sel) { select(it); hint(coarse ? 'Selected · drag it to move, or use the arrows' : 'Selected · drag it or the arrows to move · ring to rotate · R turns 15°'); } else if (dbl) focusItem(it); return; }
  if (sel && !dbl) { select(null); return; }
  if (dbl) { // fly / walk to the clicked floor point
    const g = floorAt(e); if (!g) return;
    if (mode === 'walk') walk.goal = new THREE.Vector3(g.x, 0, g.z);
    else if (mode === 'doll') { const s = spherical(); const t = new THREE.Vector3(g.x, 0, g.z); flyTo(dollPose(t, Math.min(s.radius, 30), s.phi, s.theta), .7, null, t); }
  }
};
addEventListener('pointerup', up); addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => { e.preventDefault(); if (placing) cancelPlacing(); });
canvas.addEventListener('wheel', e => { if (mode === 'walk') { e.preventDefault(); camera.fov = Math.max(35, Math.min(85, camera.fov + e.deltaY * .03)); camera.updateProjectionMatrix(); dirty = true; } }, { passive: false });

// keyboard
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(); walk.keys[k] = 1; walk.keys.shift = e.shiftKey;
  if (mode === 'walk' && /^(w|a|s|d|q|e|arrow)/.test(k)) { stopTour(); walk.goal = null; }
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'd' && sel) { e.preventDefault(); dup(); return; }
  if (k === 'escape') { if (placing) cancelPlacing(); else if (panel) closeSheet(); else select(null); }
  if (placing && k === 'r') { placing.it.r = (placing.it.r + (e.shiftKey ? -15 : 15) + 540) % 360 - 180; place(placing.it); dirty = true; return; }
  if (sel) {
    if (k === 'r' && !e.ctrlKey && !e.metaKey) rot(e.shiftKey ? -15 : 15);
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); del(); }
    if (k === 'f') focusItem(sel);
    if (k === 'g') setTool('translate'); if (k === 't') setTool('rotate');
  }
  if (mode !== 'walk' && !sel && /^(w|a|s|d|q|e)$/.test(k)) dollKeys = true;
  if (k === '1') setMode('doll'); if (k === '2') setMode('plan'); if (k === '3') setMode('walk');
});
addEventListener('keyup', e => { walk.keys[e.key.toLowerCase()] = 0; walk.keys.shift = e.shiftKey; });
addEventListener('blur', () => { walk.keys = {}; });
let dollKeys = false;
// WASD pans and Q/E orbits in the dollhouse and plan views
function stepDollKeys(dt) {
  if (!dollKeys || fly) return false; const k = walk.keys;
  const f = (k.w ? 1 : 0) - (k.s ? 1 : 0), s = (k.d ? 1 : 0) - (k.a ? 1 : 0), r = (k.q ? 1 : 0) - (k.e ? 1 : 0);
  if (!f && !s && !r) { dollKeys = false; return false; }
  const sp = spherical(), speed = Math.max(10, sp.radius * .6) * dt;
  const fwd = mode === 'plan' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-Math.sin(sp.theta), 0, -Math.cos(sp.theta));
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const mv = fwd.multiplyScalar(f * speed).add(right.multiplyScalar(s * speed));
  orbit.target.add(mv); camera.position.add(mv);
  if (r && mode === 'doll') { const off = camera.position.clone().sub(orbit.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), r * dt * 1.4); camera.position.copy(orbit.target).add(off); }
  clampTarget(); orbit.update(); return true;
}

// joystick
{
  const j = $('joy'), k = j.firstElementChild; let id = null;
  const mv = e => { const r = j.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2 - 20), y = (e.clientY - r.top - r.height / 2) / (r.height / 2 - 20); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } walk.joy = [x, y]; k.style.transform = `translate(${x * 38}px,${y * 38}px)`; };
  j.addEventListener('pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); stopTour(); walk.goal = null; mv(e); });
  j.addEventListener('pointermove', e => e.pointerId === id && mv(e));
  const end = () => { id = null; walk.joy = [0, 0]; k.style.transform = ''; };
  j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
}

/* ======================= adding items (catalog) ======================= */
function viewCenter() {
  if (mode === 'walk') return new THREE.Vector3(walk.p.x - Math.sin(walk.yaw) * 5, 0, walk.p.z - Math.cos(walk.yaw) * 5);
  return orbit.target.clone();
}
function startPlacing(key) {
  cancelPlacing(); closeSheet(); select(null);
  const c = viewCenter();
  const it = { id: nextId++, t: key, x: Math.round(c.x * 2) / 2, z: Math.round(c.z * 2) / 2, r: mode === 'walk' ? Math.round((walk.yaw / D2R) / 90) * 90 + 180 : 0, f: 0 };
  it.r = ((it.r % 360) + 540) % 360 - 180;
  if (lastPointer !== 'mouse') { // touch: drop straight at the centre of view, selected, ready to drag
    push(); const n = addItem(it); if (T[key].wall) { wallSnap(n, n.x, n.z); place(n); } select(n); refresh(); hint(`Added ${T[key].n} · drag it into place`); return;
  }
  it.g = build(T[key], finishOf(it), it.id); it.g.traverse(o => { if (o.isMesh) o.raycast = () => { }; });
  scene.add(it.g); placing = { it }; place(it); setRing(hoverRing, it, hoverM);
  $('placing').hidden = false; $('placeName').textContent = T[key].n; canvas.style.cursor = 'copy'; dirty = true;
}
function movePlacing(e) {
  const p = placing; if (!p) return; const g = floorAt(e); if (!g) return;
  const it = p.it, x = Math.round(g.x * 4) / 4, z = Math.round(g.z * 4) / 4;
  if (T[it.t].wall) wallSnap(it, x, z); else { it.x = x; it.z = z; }
  clampItem(it); it.g.position.set(it.x, surfaceY(it), it.z); it.g.rotation.y = it.r * D2R; updRingPos(hoverRing); dirty = true;
}
function commitPlacing(e) {
  const p = placing; if (!p) return; if (e) movePlacing(e);
  scene.remove(p.it.g); placing = null; $('placing').hidden = true; setRing(hoverRing, null); canvas.style.cursor = '';
  push(); const n = addItem({ t: p.it.t, x: p.it.x, z: p.it.z, r: p.it.r }); select(n); refresh(); hint(`Placed ${T[n.t].n}`);
}
function cancelPlacing() { if (!placing) return; scene.remove(placing.it.g); placing = null; $('placing').hidden = true; setRing(hoverRing, null); canvas.style.cursor = ''; dirty = true; }
$('placeCancel').onclick = cancelPlacing;

// thumbnails, rendered once with a small offscreen renderer
const thumbs = {}; let thumbR = null, thumbQ = [];
function thumbFor(key) {
  if (thumbs[key]) return thumbs[key];
  if (!thumbR) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 192;
    thumbR = { r: new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }), s: new THREE.Scene(), c: new THREE.PerspectiveCamera(30, 1, .1, 200) };
    thumbR.r.outputColorSpace = THREE.SRGBColorSpace; thumbR.r.toneMapping = THREE.ACESFilmicToneMapping; thumbR.r.setClearColor(0, 0);
    thumbR.s.environment = new THREE.PMREMGenerator(thumbR.r).fromScene(new RoomEnvironment(), .04).texture;
    const l = new THREE.DirectionalLight(0xffffff, 2); l.position.set(3, 6, 5); thumbR.s.add(l, new THREE.HemisphereLight(0xffffff, 0x888888, .6));
  }
  const { r, s, c } = thumbR, g = build(T[key], (T[key].finishes || [{ c: 0x888888 }])[0].c, 1);
  g.traverse(o => { if (o.userData.glow) o.material.emissiveIntensity = .6; });
  s.add(g); const b = new THREE.Box3().setFromObject(g), ctr = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()).length();
  c.position.copy(ctr).add(new THREE.Vector3(.75, .6, 1).normalize().multiplyScalar(size * 1.75)); c.lookAt(ctr); c.updateProjectionMatrix();
  r.render(s, c); s.remove(g); return thumbs[key] = r.domElement.toDataURL('image/png');
}
function pumpThumbs() {
  const t0 = performance.now();
  while (thumbQ.length && performance.now() - t0 < 30) { const k = thumbQ.shift(); const img = document.querySelector(`img[data-th="${k}"]`); const u = thumbFor(k); if (img) img.src = u; }
  if (thumbQ.length) requestAnimationFrame(pumpThumbs);
}

/* ======================= lighting ======================= */
function lights() {
  scene.background = night ? SKY.night : SKY.day;
  scene.fog.color.set(night ? 0x111827 : 0xe4ebec);
  scene.environmentIntensity = night ? .06 : .55;
  hemi.intensity = night ? .06 : .55; hemi.color.set(night ? 0x9fb3ff : 0xdfeeff);
  sun.intensity = night ? .25 : 3.2; sun.color.set(night ? 0x8fa6ff : 0xfff0dc);
  renderer.toneMappingExposure = night ? 1.15 : 1;
  bloom.enabled = night; bloom.strength = .6;
  const ls = items.filter(i => T[i.t].light && !i.off);
  const c = mode === 'walk' ? walk.p : orbit.target;
  ls.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
  pool.forEach((l, i) => { const it = ls[i]; if (night && it) { l.position.set(it.x, surfaceY(it) + T[it.t].light, it.z); l.intensity = (T[it.t].warm || 1) * 30; l.color.set(it.t === 'xmas_tree' ? 0xffb86a : 0xffc98a); } else l.intensity = 0; });
  const ov = [[6.4, 20], [5, 32], [19, 6], [19, 32]];
  over.forEach((l, i) => { l.position.set(ov[i][0], H - 1.2, ov[i][1]); l.intensity = night ? 22 : 0; });
  for (const it of items) if (T[it.t].light) it.g.traverse(o => { if (o.isMesh && o.userData.glow) o.material.emissiveIntensity = night && !it.off ? o.userData.glow * 1.6 : 0; });
  house.ceiling.traverse(o => { if (o.isMesh && o.userData.down) o.material.emissiveIntensity = night ? 2.5 : .15; });
  house.fixtures.traverse(o => { if (o.isMesh && o.userData.vanityLight) o.material.emissiveIntensity = night ? 2 : .25; });
  $('bNight').setAttribute('aria-pressed', night); dirty = true;
}

/* ======================= panels ======================= */
const sheet = $('sheet'), sin = $('sheetIn'); let panel = null, catFilter = 'All', catQuery = '';
function closeSheet() { sheet.classList.remove('open'); panel = null; document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', false)); }
function openSheet(p) { if (panel === p) return closeSheet(); panel = p; render(); sheet.classList.add('open'); document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === p)); if (p === 'add') setTimeout(() => $('q')?.focus({ preventScroll: true }), 50); }
function catalogGrid() {
  const q = catQuery.trim().toLowerCase();
  const list = Object.entries(T).filter(([, d]) => (catFilter === 'All' || d.c === catFilter) && (!q || d.n.toLowerCase().includes(q) || d.c.toLowerCase().includes(q)));
  thumbQ = list.map(([k]) => k).filter(k => !thumbs[k]); requestAnimationFrame(pumpThumbs);
  return list.length ? list.map(([k, d]) => `<button class="card" data-a="${k}"><img data-th="${k}" alt="" src="${thumbs[k] || ''}"><span>${esc(d.n)}</span><small>${d.w}×${d.d} ft${d.wall ? ' · wall' : ''}</small></button>`).join('') : '<p>No items match.</p>';
}
function render() {
  if (!panel) return; let h = '';
  if (panel === 'layouts') h = `<div class="hd"><h2>Layouts</h2><button data-x aria-label="Close">✕</button></div><p>Pick a starting arrangement, then fine-tune it. Changes stay until you pick another layout.</p><div class="lay">${Object.entries(LAYOUTS).map(([k, l]) => `<button data-l="${k}" aria-pressed="${k === current}">${esc(l.n)}<span>${esc(l.d)}</span></button>`).join('')}${savedList().map((s, i) => `<button data-s="${i}">${esc(s.n)}<span>Saved ${esc(s.when)}</span></button>`).join('')}</div>`;
  if (panel === 'add') h = `<div class="hd"><h2>Add furniture</h2><button data-x aria-label="Close">✕</button></div><input id="q" type="search" placeholder="Search ${Object.keys(T).length} items" value="${esc(catQuery)}" aria-label="Search items"><div class="chips">${['All', ...CATS].map(c => `<button data-c="${esc(c)}" aria-pressed="${c === catFilter}">${esc(c)}</button>`).join('')}</div><p class="note">${coarse ? 'Tap an item to drop it in front of you, then drag it into place.' : 'Pick an item, then click the floor to place it. R turns it, Esc cancels. Lamps, TVs and small plants sit on tables automatically.'}</p><div class="cards" id="cards">${catalogGrid()}</div>`;
  if (panel === 'fs') { const cs = checks(items, T, house.segs), n = cs.filter(c => c.p).length, pc = Math.round(n / cs.length * 100); h = `<div class="hd"><h2>Feng shui check</h2><button data-x aria-label="Close">✕</button></div><div class="score"><b>${pc}%</b><div class="meter"><div style="width:${pc}%"></div></div><span>${n} of ${cs.length}</span></div><p>${esc(LAYOUTS[current]?.d || 'Your own arrangement.')} The bagua is laid over the home with the entry side (garage and front door) at the bottom.</p><ul class="chk">${cs.map(c => `<li><i class="${c.p ? 'ok' : 'bad'}">${c.p ? '✓' : '!'}</i><div>${esc(c.t)}<small>${esc(c.s)}</small></div></li>`).join('')}</ul><div class="row"><button data-l="command">Try command position</button><button data-l="elements">Try five elements</button></div>`; }
  if (panel === 'save') h = `<div class="hd"><h2>Save &amp; share</h2><button data-x aria-label="Close">✕</button></div><p>Saves stay in this browser. To move a layout to another device, copy the code and paste it there.</p><div class="row"><button id="svB">Save this layout</button><button id="cpB">Copy layout code</button></div><textarea id="ta" placeholder="Paste a layout code here" aria-label="Layout code"></textarea><div class="row"><button id="ldB">Load pasted code</button></div><p class="note">Model built from the community floor plan with approximate dimensions in feet; furniture placed from the walkthrough video.</p>`;
  if (panel === 'help') h = `<div class="hd"><h2>Controls</h2><button data-x aria-label="Close">✕</button></div><div class="row"><button id="bQual">Quality: ${quality}</button><span class="note" style="align-self:center">Ultra: sharper textures, smoother curves, 8× antialiasing and lamp shadows. Fast suits older phones. For a photo-real still, use Photo.</span></div>
    <table class="keys"><tr><th colspan="2">Everywhere</th></tr><tr><td>Click / tap</td><td>Select furniture (it won't move until it's selected)</td></tr><tr><td>Drag selected item</td><td>Move it along the floor (hold Alt for no snapping)</td></tr><tr><td>Arrows / ring on item</td><td>Move along one axis / rotate</td></tr><tr><td>R / Shift+R</td><td>Turn 15°</td></tr><tr><td>F or double-click</td><td>Focus on the selected item</td></tr><tr><td>Delete · Ctrl+D</td><td>Remove · duplicate</td></tr><tr><td>Ctrl+Z · Ctrl+Shift+Z</td><td>Undo · redo</td></tr><tr><td>1 · 2 · 3</td><td>3D · Plan · Walk</td></tr>
    <tr><th colspan="2">3D and Plan</th></tr><tr><td>Drag</td><td>Orbit (3D) or pan (Plan)</td></tr><tr><td>Right-drag · two fingers</td><td>Pan</td></tr><tr><td>Scroll · pinch</td><td>Zoom towards the cursor</td></tr><tr><td>WASD · Q/E</td><td>Pan · spin around</td></tr><tr><td>Double-click floor</td><td>Fly there</td></tr>
    <tr><th colspan="2">Walk</th></tr><tr><td>WASD / arrows · joystick</td><td>Walk (Shift to run), Q/E to turn</td></tr><tr><td>Drag</td><td>Look around</td></tr><tr><td>Double-click floor</td><td>Walk there</td></tr><tr><td>Scroll</td><td>Field of view</td></tr><tr><td>Tour</td><td>Glide through every room</td></tr></table>`;
  sin.innerHTML = h;
}
sin.addEventListener('input', e => { if (e.target.id === 'q') { catQuery = e.target.value; $('cards').innerHTML = catalogGrid(); } });
sin.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.x !== undefined) return closeSheet();
  if (b.dataset.c) { catFilter = b.dataset.c; render(); return; }
  if (b.dataset.l) { push(); current = b.dataset.l; loadItems(LAYOUTS[current].items); render(); toast(LAYOUTS[current].n); }
  if (b.dataset.s) { const s = savedList()[+b.dataset.s]; push(); current = 'custom'; loadItems(s.items); $('sub').textContent = s.n; render(); }
  if (b.dataset.a) startPlacing(b.dataset.a);
  if (b.id === 'bQual') { quality = QUALS[(QUALS.indexOf(quality) + 1) % 3]; try { localStorage.setItem('home3d.quality', quality); } catch (_) { } applyQuality(); if (quality !== loadedQuality) toast('Texture and curve detail change on the next reload'); }
  if (b.id === 'svB') { const s = savedList(); s.unshift({ n: 'My layout ' + (s.length + 1), when: new Date().toLocaleString(), items: strip() }); try { localStorage.setItem('home3d.saves', JSON.stringify(s.slice(0, 12))); } catch (_) { } toast('Saved in this browser'); render(); }
  if (b.id === 'cpB') { const t = JSON.stringify(strip()); navigator.clipboard?.writeText(t).then(() => toast('Layout code copied'), () => { $('ta').value = t; toast('Select the code and copy it'); }); }
  if (b.id === 'ldB') { try { const a = JSON.parse($('ta').value); if (!Array.isArray(a) || !a.every(i => T[i.t] && isFinite(i.x) && isFinite(i.z))) throw 0; push(); current = 'custom'; loadItems(a); $('sub').textContent = 'Pasted layout'; closeSheet(); } catch (_) { toast('That code didn’t look like a layout'); } }
});
function savedList() { try { return JSON.parse(localStorage.getItem('home3d.saves') || '[]'); } catch (_) { return []; } }
document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openSheet(b.dataset.p));
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.m));
$('bBagua').onclick = () => { house.bagua.visible = !house.bagua.visible; $('bBagua').setAttribute('aria-pressed', house.bagua.visible); if (house.bagua.visible && mode === 'walk') setMode('plan'); dirty = true; };
$('bNight').onclick = () => { night = !night; lights(); snap(); };
$('bWalls').onclick = () => { wallsLow = !wallsLow; $('bWalls').setAttribute('aria-pressed', !wallsLow); house.setCut(wallsLow ? LOW : null); dirty = true; };
$('bUndo').onclick = undo; $('bRedo').onclick = redo;
$('bTour').onclick = () => walk.tour ? stopTour() : startTour();
$('bReset').onclick = resetView;
$('rooms').innerHTML = '<option value="">Go to room…</option>' + ROOMS.map((r, i) => `<option value="${i}">${esc(r.n)}</option>`).join('');
$('rooms').onchange = e => { if (e.target.value !== '') goRoom(ROOMS[+e.target.value]); e.target.value = ''; e.target.blur(); };

function hint(t) { const h = $('hint'); h.textContent = t; h.style.opacity = 1; clearTimeout(hint.t); hint.t = setTimeout(() => h.style.opacity = 0, 4800); }
const toast = hint;
let rt = null; function refreshSoon() { clearTimeout(rt); rt = setTimeout(refresh, 250); }
function refresh() { lights(); if (panel === 'fs') render(); if (LAYOUTS[current]) $('sub').textContent = LAYOUTS[current].n + (edited ? ' (edited)' : ''); snap(); }
function snap() { window.claude?.hot?.snapshot?.(() => ({ items: strip(), current, mode, night })); }

/* ======================= photo mode (progressive path tracing) ======================= */
let photo = null, photoBusy = false;
async function startPhoto() {
  if (photo || photoBusy) return; photoBusy = true;
  select(null); cancelPlacing(); closeSheet(); stopTour();
  document.body.classList.add('photo'); $('photo').hidden = false; $('photoStat').textContent = 'Preparing the path tracer…';
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  let mod;
  try { mod = await import('three-gpu-pathtracer'); }
  catch (e) { console.error(e); photoBusy = false; document.body.classList.remove('photo'); $('photo').hidden = true; toast('Photo mode isn’t available in this browser'); return; }
  const st = { vis: [], mats: [], env: scene.environment, envI: scene.environmentIntensity, bg: scene.background };
  // hide editing helpers and overlays; switch off unused lights so they don't cost samples
  for (const o of [tcHelper, ring, hoverRing, house.labels, house.bagua]) { st.vis.push([o, o.visible]); o.visible = false; }
  scene.traverse(o => { if (o.isLight && !o.isHemisphereLight && o.intensity <= 0) { st.vis.push([o, o.visible]); o.visible = false; } });
  // the path tracer writes material ids into each geometry, so meshes that share one need their own copy
  const uses = new Map(); st.geos = [];
  scene.traverseVisible(o => { if (o.isMesh) uses.set(o.geometry, (uses.get(o.geometry) || 0) + 1); });
  scene.traverseVisible(o => { if (o.isMesh && uses.get(o.geometry) > 1) { st.geos.push([o, o.geometry]); o.geometry = o.geometry.clone(); } });
  // objects with several materials (walls with a coloured cap) confuse its material ids: use the main one
  st.arr = []; scene.traverseVisible(o => { if (o.isMesh && Array.isArray(o.material)) { st.arr.push([o, o.material]); o.material = o.material[0]; } });
  // real refraction for glass
  scene.traverse(o => { const m = o.material; if (m && m.userData && m.userData.glass && !st.mats.some(x => x[0] === m)) { st.mats.push([m, m.transparent, m.opacity, m.transmission]); m.transmission = 1; m.opacity = 1; m.transparent = false; } });
  // the sky dome lights the scene (hemisphere lights aren't path traced)
  scene.environment = (SKY[night ? 'nightData' : 'dayData'] ||= skyData(night ? SKY.night : SKY.day)); scene.environmentIntensity = night ? .4 : 1.1;
  const pt = new mod.WebGLPathTracer(renderer);
  pt.bounces = quality === 'ultra' ? 8 : 5; pt.transmissiveBounces = 6; pt.filterGlossyFactor = .5;
  pt.minSamples = 2; pt.renderDelay = 0; pt.fadeDuration = 250; pt.tiles.set(2, 2);
  pt.rasterizeSceneCallback = () => composer.render();
  try { pt.setScene(scene, camera); }
  catch (e) { console.error(e); photo = { pt, st }; stopPhoto(); photoBusy = false; toast('Photo mode couldn’t prepare this scene'); return; }
  photo = { pt, st, key: '', max: quality === 'fast' ? 400 : 2000, save: false };
  photoBusy = false; hint('Photo mode · the image sharpens while the camera is still · move to reframe');
}
function stopPhoto() {
  if (!photo) return; const { pt, st } = photo;
  for (const [o, v] of st.vis) o.visible = v;
  for (const [m, t, op, tr] of st.mats) { m.transparent = t; m.opacity = op; m.transmission = tr; }
  for (const [o, g] of st.geos || []) { o.geometry.dispose(); o.geometry = g; }
  for (const [o, m] of st.arr || []) o.material = m;
  scene.environment = st.env; scene.environmentIntensity = st.envI;
  pt.dispose(); photo = null; document.body.classList.remove('photo'); $('photo').hidden = true; lights(); dirty = true;
}
function stepPhoto() {
  const p = photo; if (!p) { if (dirty) { composer.render(); dirty = false; } return; }
  const key = camera.position.toArray().concat(camera.quaternion.toArray(), [camera.fov, camera.aspect]).map(v => v.toFixed(4)).join();
  if (key !== p.key) { p.key = key; camera.updateMatrixWorld(); p.pt.updateCamera(); }
  if (p.pt.samples < p.max || p.save || dirty) { p.pt.renderSample(); dirty = false; }
  if (p.save) { p.save = false; canvas.toBlob(b => { if (!b) return toast('Couldn’t save the image'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `home-${mode}-${new Date().toISOString().slice(0, 10)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Image saved'); }, 'image/png'); }
  const n = Math.floor(p.pt.samples);
  $('photoStat').textContent = p.pt.isCompiling ? 'Compiling shaders…' : n >= p.max ? `Done · ${n} samples` : `Rendering · ${n} samples`;
}
$('bPhoto').onclick = () => photo ? stopPhoto() : startPhoto();
$('photoExit').onclick = stopPhoto;
$('photoSave').onclick = () => { if (photo) photo.save = true; };
addEventListener('keydown', e => { if (e.key === 'Escape' && photo) stopPhoto(); });

/* ======================= loop ======================= */
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; }
addEventListener('resize', () => { resize(); if (photo) photo.key = ''; });
let last = performance.now(), ringPulse = 0;
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (stepFly(dt)) dirty = true;
  if (mode === 'walk' && stepWalk(dt)) { dirty = true; if (night && !photo && Math.random() < .1) lights(); }
  if (mode !== 'walk' && stepDollKeys(dt)) dirty = true;
  if (!fly && mode !== 'walk' && orbit.enabled && orbit.update()) dirty = true;
  if (sel) { ringPulse += dt; ringM.opacity = .7 + Math.sin(ringPulse * 4) * .25; dirty = true; }
  if (photo) stepPhoto();
  else if (dirty) { composer.render(); dirty = false; }
  requestAnimationFrame(loop);
}
function start(d) {
  const st = d || {};
  resize(); applyQuality();
  loadItems(st.items && st.items.length ? st.items : LAYOUTS.now.items);
  current = st.current || 'now'; night = !!st.night;
  $('sub').textContent = LAYOUTS[current]?.n || 'Your layout';
  dollSetup();
  const t = new THREE.Vector3(12.5, 0, 25); orbit.target.copy(t);
  const p = dollPose(t, innerWidth / innerHeight < .8 ? 100 : 66, .85, .55); camera.position.copy(p.p); camera.quaternion.copy(p.q); orbit.update();
  setMode(st.mode || 'doll', true); lights(); updUndo(); setTool('translate');
  $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 600);
  requestAnimationFrame(loop);
  window.__home = { scene, camera, renderer, items: () => items, checks: () => checks(items, T, house.segs), setMode, LAYOUTS, T, load: k => { current = k; loadItems(LAYOUTS[k].items); }, select: i => select(items[i]), orbit, walk, goRoom: n => goRoom(ROOMS.find(r => r.n === n)), night: v => { night = v; lights(); }, startPlacing, focusItem, render: () => composer.render(), get fly() { return fly; }, startPhoto, stopPhoto, get photo() { return photo; }, quality: q => { quality = q; applyQuality(); } };
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
