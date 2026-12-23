// Renderer, sky, lights and post-processing. Two pipelines share the canvas: a full one, and a light one for slow devices while things move.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setAniso, setDetail } from './kit.js';

export const coarse = matchMedia('(pointer:coarse)').matches;
export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // shadows are redrawn only when something moved: see invalidate(true)
setAniso(renderer.capabilities.getMaxAnisotropy());

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(40, 1, .1, 900);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;

/* ---------- sky ---------- */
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
const skyRaw = {}; export const skyFor = night => { const k = night ? 'night' : 'day'; return skyRaw[k] ||= skyData(SKY[k]); };
scene.fog = new THREE.Fog(0xe4ebec, 180, 420);

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x8a7a66, .5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.2); sun.castShadow = true; sun.shadow.bias = -.0003; sun.shadow.normalBias = .03; scene.add(sun, sun.target);
export const pool = []; for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffc98a, 0, 26, 1.6); l.visible = false; scene.add(l); pool.push(l); } // lamps
export const over = []; for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xfff0dc, 0, 30, 1.4); l.visible = false; scene.add(l); over.push(l); }  // ceiling lights
// aim the sun and fit its shadow map to the home, so small homes get sharper shadows
export function fitSun(b) {
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = Math.max(24, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 6);
  sun.target.position.set(cx, 0, cz); sun.position.set(cx + 36, 70, cz - 58);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 220 }); sun.shadow.camera.updateProjectionMatrix(); invalidate(true);
}
const lerp = (a, b, k) => a + (b - a) * k, C = (a, b) => { const p = new THREE.Color(a), q = new THREE.Color(b), o = new THREE.Color(); return k => o.copy(p).lerp(q, k); };
const fogC = C(0xe4ebec, 0x111827), hemiC = C(0xdfeeff, 0x9fb3ff), sunC = C(0xfff0dc, 0x8fa6ff);
let nightNow = -1;
// k: 0 day to 1 night. The point lights only exist at night: every one of them costs time on every pixel.
export function setNight(k, again) {
  if (k === nightNow && !again) return; const lit = k > 0, flip = lit !== nightNow > 0 || nightNow < 0; nightNow = k;
  scene.background = k > .5 ? SKY.night : SKY.day; scene.backgroundIntensity = k > .5 ? lerp(3, 1, k * 2 - 1) : lerp(1, .35, k * 2);
  scene.fog.color.copy(fogC(k)); scene.environmentIntensity = lerp(.55, .06, k);
  hemi.intensity = lerp(.55, .06, k); hemi.color.copy(hemiC(k)); sun.intensity = lerp(3.2, .25, k); sun.color.copy(sunC(k));
  renderer.toneMappingExposure = lerp(1, 1.15, k);
  for (const l of pool) { l.visible = lit; l.intensity = (l.userData.on || 0) * k; } for (const l of over) { l.visible = lit; l.intensity = 22 * k; }
  if (full) full.bloom.enabled = lit; if (lite) lite.bloom.enabled = lit; invalidate(flip || !!again);
}

/* ---------- quality ---------- */
// fast (phones), high, ultra (default on desktop). Texture and curve detail apply at load.
export const QUALS = ['fast', 'high', 'ultra'];
let quality = null; try { quality = localStorage.getItem('home3d.quality'); } catch (_) { } if (!QUALS.includes(quality)) quality = coarse ? 'fast' : 'ultra';
setDetail(quality === 'fast' ? 1 : 2, quality === 'ultra' ? 1.5 : quality === 'high' ? 1.25 : 1);
export const loadedQuality = quality, getQuality = () => quality;

let full = null, lite = null, dirty = true;
function pipeline(ao, samples) {
  const w = innerWidth, h = innerHeight, c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }));
  c.addPass(new RenderPass(scene, camera));
  if (ao) { c.ao = new GTAOPass(scene, camera, w, h); c.addPass(c.ao); }
  c.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), .6, .5, .9); c.bloom.enabled = nightNow > 0; c.addPass(c.bloom); c.addPass(new OutputPass()); return c;
}
const drop = c => { if (!c) return; c.passes.forEach(p => p.dispose?.()); c.dispose(); };
export function applyQuality(q = quality) {
  quality = q; try { localStorage.setItem('home3d.quality', q); } catch (_) { }
  const hi = q !== 'fast', ultra = q === 'ultra', dpr = devicePixelRatio || 1;
  renderer.setPixelRatio(ultra ? Math.min(2, Math.max(dpr, 1.5)) : Math.min(dpr, hi ? 2 : 1.5)); // ultra supersamples low-density screens
  const s = hi ? 4096 : 2048; sun.shadow.mapSize.set(s, s); sun.shadow.radius = ultra ? 4 : 3; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  pool.forEach((l, i) => { l.castShadow = ultra && i < 4; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.002; l.shadow.radius = 3; l.shadow.camera.near = .3; });
  drop(full); drop(lite); lite = null; level = 0; slow = 0;
  full = pipeline(hi, ultra ? 8 : 4);
  if (full.ao) {
    full.ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.6, thickness: 1.5, scale: 1.1, samples: ultra ? 24 : 16 });
    full.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: ultra ? 3 : 2, samples: ultra ? 24 : 16 }); full.ao.blendIntensity = AO;
  }
  resize();
}
export function resize() {
  const w = innerWidth, h = innerHeight, dpr = renderer.getPixelRatio(); renderer.setSize(w, h, false);
  full.setPixelRatio(dpr); full.setSize(w, h); if (lite) { lite.setPixelRatio(dpr * steps()[level]); lite.setSize(w, h); }
  camera.aspect = w / h; applyShift(); dirty = true;
}
// Slide the picture sideways so a side panel doesn't cover the house. Clicks and labels follow, because it is part of the projection.
let shift = 0, shiftTo = 0;
function applyShift() { if (shift) camera.setViewOffset(innerWidth, innerHeight, -Math.round(shift), 0, innerWidth, innerHeight); else { camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); } }
export const shiftView = (px, now) => { shiftTo = px; if (now) { shift = px; applyShift(); dirty = true; } };
export function stepShift(dt) { if (shift === shiftTo) return false; shift += (shiftTo - shift) * (1 - Math.exp(-dt * 11)); if (Math.abs(shift - shiftTo) < .6) shift = shiftTo; applyShift(); dirty = true; return true; }

/* ---------- drawing ---------- */
export function invalidate(shadows) { dirty = true; if (shadows) renderer.shadowMap.needsUpdate = true; }
// Fast devices draw at full quality all the time. If frames come out slow while something moves, step down to the light pipeline
// (no ambient occlusion, then fewer pixels) for the movement only, and fade the full picture back in when it stops.
const AO = .9, steps = () => quality === 'fast' ? [1, .8, .6] : [1, 1, .75, .55];
let level = 0, slow = 0, run = 0, still = 1, wasLite = false, ramp = 1;
export function draw(dt, busy) {
  if (busy) { still = 0; run++; if (run > 4 && dt < .25) { slow += dt > .024 ? 1 : dt < .019 ? -1 : 0; slow = Math.max(0, slow); if (slow > 9 && level < steps().length - 1) { level++; slow = 0; run = 0; setLite(); } } }
  else { still += dt; if (still > .3) run = 0; }
  const useLite = level > 0 && still < .14;
  if (wasLite && !useLite) { ramp = 0; dirty = true; } if (ramp < 1 && !useLite) { ramp = Math.min(1, ramp + dt / .22); dirty = true; }
  if (level > 0 && still < .14) dirty = true; // keep going until the full picture is back
  if (!dirty) return false; dirty = false; wasLite = useLite;
  if (full.ao && !useLite) full.ao.blendIntensity = AO * ramp;
  (useLite ? lite : full).render(); return true;
}
function setLite() { if (!lite) lite = pipeline(false, 4); lite.setPixelRatio(renderer.getPixelRatio() * steps()[level]); lite.setSize(innerWidth, innerHeight); }
export const drawFull = () => full.render();
export const motionLevel = () => level;
// Compile the night shaders in the background so the first switch to night doesn't stall.
export function warmNight() {
  if (nightNow !== 0) return; const all = [...pool, ...over]; all.forEach(l => l.visible = true); renderer.compile(scene, camera); all.forEach(l => l.visible = nightNow > 0);
}
