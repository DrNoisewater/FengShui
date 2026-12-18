// Shared 3D kit: procedural textures, physically based materials and geometry helpers.
// Units are feet. Helpers take a parent group and a position where y is the BOTTOM of the shape.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { THREE };

/* ---------- random ---------- */
let seed = 7;
export const setSeed = s => { seed = (s | 0) || 1; };
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- textures ---------- */
export let maxAniso = 8;
// detail: texture resolution multiplier and curve segment multiplier (set before building anything)
export const detail = { tex: 1, seg: 1 };
export function setDetail(tex, seg) { detail.tex = tex; detail.seg = seg; }
const S = n => Math.max(6, Math.round(n * detail.seg));
export const setAniso = a => { maxAniso = a; };
function canvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return c; }
function toTex(cv, color = true) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}
// height canvas (grey) -> tangent-space normal map
function normalFrom(hc, strength = 2) {
  const s = hc.width, src = hc.getContext('2d').getImageData(0, 0, s, s).data;
  const out = canvas(s), g = out.getContext('2d'), id = g.createImageData(s, s), d = id.data;
  const h = (x, y) => src[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
    d[i] = (-dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
  }
  g.putImageData(id, 0, 0); return out;
}
// Build {map, normalMap, roughnessMap?} from draw callbacks. draw(gColor, gHeight, size)
function texSet(size, draw, { normal = 2, rough = null } = {}) {
  // draw at the base size, scaled up to the detail resolution (keeps the look, sharpens edges)
  const base = size, k = Math.min(4096, size * detail.tex) / size; size = base * k;
  const c = canvas(size), h = canvas(size), r = rough ? canvas(size) : null;
  const gc = c.getContext('2d'), gh = h.getContext('2d'), gr = r && r.getContext('2d');
  for (const g of [gc, gh, gr]) if (g) g.setTransform(k, 0, 0, k, 0, 0);
  gh.fillStyle = '#808080'; gh.fillRect(0, 0, base, base);
  draw(gc, gh, base, gr);
  const set = { map: toTex(c), normalMap: toTex(normalFrom(h, normal * k), false) };
  if (r) set.roughnessMap = toTex(r, false);
  return set;
}
function noise(g, s, n, a, sz = 2, light = true) {
  for (let i = 0; i < n; i++) { const v = light && rnd() > .5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${rnd() * a})`; g.fillRect(rnd() * s, rnd() * s, sz, sz); }
}

const T = {};
export const tex = {
  // Oak plank floor: 1 texture repeat = 8 ft. Planks 0.5 ft wide.
  oak() {
    return T.oak ||= texSet(1024, (g, gh, s, gr) => {
      const rows = 16, rh = s / rows; seed = 11;
      gr.fillStyle = '#8a8a8a'; gr.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        let x = -rnd() * s * .5; const y = r * rh;
        while (x < s) {
          const L = s * (.35 + rnd() * .4), hue = 28 + rnd() * 8, sat = 32 + rnd() * 14, lit = 42 + rnd() * 16;
          const grad = g.createLinearGradient(x, y, x + L, y);
          grad.addColorStop(0, `hsl(${hue},${sat}%,${lit}%)`); grad.addColorStop(.5, `hsl(${hue + 2},${sat + 4}%,${lit - 5}%)`); grad.addColorStop(1, `hsl(${hue},${sat}%,${lit + 3}%)`);
          g.fillStyle = grad; g.fillRect(x, y, L, rh);
          // grain
          for (let i = 0; i < 14; i++) {
            const yy = y + 2 + rnd() * (rh - 4), wob = rnd() * 3;
            g.strokeStyle = `rgba(60,30,10,${.06 + rnd() * .12})`; g.lineWidth = .6 + rnd() * 1.4;
            g.beginPath(); g.moveTo(x, yy); for (let k = 1; k <= 8; k++) g.lineTo(x + L * k / 8, yy + Math.sin(k * 1.3 + wob) * (1 + rnd() * 2)); g.stroke();
          }
          if (rnd() < .35) { const kx = x + rnd() * L, ky = y + rh / 2; const rg = g.createRadialGradient(kx, ky, 0, kx, ky, 6); rg.addColorStop(0, 'rgba(50,25,8,.55)'); rg.addColorStop(1, 'rgba(50,25,8,0)'); g.fillStyle = rg; g.fillRect(kx - 8, ky - 8, 16, 16); }
          const rv = 110 + rnd() * 50 | 0; gr.fillStyle = `rgb(${rv},${rv},${rv})`; gr.fillRect(x, y, L, rh);
          // seams
          g.fillStyle = 'rgba(25,12,4,.7)'; g.fillRect(x, y, 2, rh);
          gh.fillStyle = '#303030'; gh.fillRect(x, y, 2, rh);
          x += L;
        }
        g.fillStyle = 'rgba(25,12,4,.75)'; g.fillRect(0, y, s, 2);
        gh.fillStyle = '#303030'; gh.fillRect(0, y, s, 2);
      }
      noise(gh, s, 20000, .25, 2);
    }, { normal: 3, rough: true });
  },
  carpet() {
    return T.carpet ||= texSet(512, (g, gh, s) => {
      seed = 5; g.fillStyle = '#c9c1b5'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 60000; i++) { const v = rnd(); g.fillStyle = v > .5 ? `rgba(255,252,245,${rnd() * .18})` : `rgba(70,60,50,${rnd() * .14})`; g.fillRect(rnd() * s, rnd() * s, 1.5, 1.5); }
      noise(gh, s, 90000, .5, 1.5);
    }, { normal: 4 });
  },
  // 2ft porcelain tile, repeat = 4 ft
  tile() {
    return T.tile ||= texSet(512, (g, gh, s, gr) => {
      seed = 3; const n = 2, ts = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const l = 80 + rnd() * 4; g.fillStyle = `hsl(36,10%,${l}%)`; g.fillRect(i * ts, j * ts, ts, ts);
        for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(150,140,125,${rnd() * .08})`; g.beginPath(); g.ellipse(i * ts + rnd() * ts, j * ts + rnd() * ts, 4 + rnd() * 30, 2 + rnd() * 10, rnd() * 3, 0, 7); g.fill(); }
      }
      gr.fillStyle = '#3a3a3a'; gr.fillRect(0, 0, s, s);
      g.fillStyle = '#9d968b'; gh.fillStyle = '#202020'; gr.fillStyle = '#e0e0e0';
      for (let i = 0; i <= n; i++) { for (const c of [g, gh, gr]) { c.fillRect(i * ts - 3, 0, 6, s); c.fillRect(0, i * ts - 3, s, 6); } }
    }, { normal: 3, rough: true });
  },
  concrete() {
    return T.conc ||= texSet(512, (g, gh, s) => {
      seed = 9; g.fillStyle = '#a3a19c'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 300; i++) { const x = rnd() * s, y = rnd() * s, r = 10 + rnd() * 60; const rg = g.createRadialGradient(x, y, 0, x, y, r); const v = rnd() > .5 ? '255,255,250' : '60,58,55'; rg.addColorStop(0, `rgba(${v},${rnd() * .06})`); rg.addColorStop(1, `rgba(${v},0)`); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      noise(g, s, 30000, .08, 2); noise(gh, s, 40000, .35, 2);
    }, { normal: 1.5 });
  },
  grass() {
    return T.grass ||= texSet(512, (g, gh, s) => {
      seed = 21; g.fillStyle = '#6f8a4e'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 40000; i++) { g.strokeStyle = `hsla(${80 + rnd() * 30},${30 + rnd() * 25}%,${25 + rnd() * 25}%,.5)`; const x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 3 - 1.5, y - 3 - rnd() * 5); g.stroke(); }
      noise(gh, s, 60000, .6, 2);
    }, { normal: 2 });
  },
  // woven fabric, repeat = 2 ft
  fabric() {
    return T.fabric ||= texSet(256, (g, gh, s) => {
      seed = 13; g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) { g.fillStyle = `rgba(0,0,0,${.03 + rnd() * .05})`; g.fillRect(0, y, s, 1); }
      for (let x = 0; x < s; x += 2) { g.fillStyle = `rgba(0,0,0,${.02 + rnd() * .04})`; g.fillRect(x, 0, 1, s); }
      noise(g, s, 8000, .06, 1);
      for (let y = 0; y < s; y += 2) { gh.fillStyle = (y / 2) % 2 ? '#a0a0a0' : '#606060'; gh.fillRect(0, y, s, 1); }
      for (let x = 0; x < s; x += 2) { gh.fillStyle = 'rgba(0,0,0,.25)'; gh.fillRect(x, 0, 1, s); }
    }, { normal: 1.2 });
  },
  // light wood grain for furniture (grey-ish so it can be tinted), repeat = 3 ft
  grain() {
    return T.grain ||= texSet(512, (g, gh, s) => {
      seed = 17; g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 160; i++) {
        const y = rnd() * s, a = .03 + rnd() * .09, w = 1 + rnd() * 3, ph = rnd() * 6;
        g.strokeStyle = `rgba(90,55,25,${a})`; g.lineWidth = w; g.beginPath();
        for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * .012 + ph) * 6 + Math.sin(x * .05 + ph) * 1.5);
        g.stroke();
      }
      noise(gh, s, 15000, .2, 1);
    }, { normal: .8 });
  },
  // matte wall paint with very subtle roller texture
  paint() {
    return T.paint ||= texSet(256, (g, gh, s) => {
      seed = 23; g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); noise(g, s, 4000, .025, 3, false);
      noise(gh, s, 30000, .35, 1.5);
    }, { normal: .7 });
  },
  leather() {
    return T.leather ||= texSet(256, (g, gh, s) => {
      seed = 29; g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); noise(g, s, 6000, .05, 2, false);
      for (let i = 0; i < 2500; i++) { gh.strokeStyle = `rgba(0,0,0,${rnd() * .35})`; gh.beginPath(); const x = rnd() * s, y = rnd() * s; gh.moveTo(x, y); gh.lineTo(x + rnd() * 8 - 4, y + rnd() * 8 - 4); gh.stroke(); }
    }, { normal: 1.5 });
  },
};

// Clone a texture set with a repeat (in world feet per tile).
export function repeated(set, rx, ry = rx) {
  const o = {};
  for (const k in set) { const t = set[k].clone(); t.repeat.set(rx, ry); t.needsUpdate = true; o[k] = t; }
  return o;
}

/* ---------- materials ---------- */
const MC = {};
const key = (...a) => a.join('|');
const col = c => new THREE.Color(c);
// Generic standard material, cached by colour + options
export function mat(c, o = {}) {
  const k = key('m', c, JSON.stringify(o));
  return MC[k] ||= new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .7, metalness: 0 }, o));
}
// Fabric: soft, with woven normal map and sheen
export function fabric(c) {
  const k = key('fab', c);
  if (MC[k]) return MC[k];
  const t = tex.fabric();
  return MC[k] = new THREE.MeshPhysicalMaterial({ color: c, roughness: .92, normalMap: t.normalMap, normalScale: new THREE.Vector2(.6, .6), sheen: 1, sheenRoughness: .8, sheenColor: col(c).lerp(col(0xffffff), .35) });
}
// Wood: tinted grain texture with a light satin finish
export function wood(c, gloss = .5) {
  const k = key('wood', c, gloss);
  if (MC[k]) return MC[k];
  const t = tex.grain();
  return MC[k] = new THREE.MeshStandardMaterial({ color: c, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(.4, .4), roughness: .75 - gloss * .4 });
}
// Painted / lacquered surface (cabinets, painted furniture)
export function lacquer(c, rough = .35) { return mat(c, { roughness: rough }); }
export function metal(c = 0xb8bcc2, rough = .3) { return mat(c, { metalness: 1, roughness: rough }); }
export const chrome = () => metal(0xe8eaec, .08);
export function plastic(c, rough = .45) { return mat(c, { roughness: rough }); }
export function leather(c) {
  const k = key('lea', c);
  if (MC[k]) return MC[k];
  const t = tex.leather();
  return MC[k] = new THREE.MeshPhysicalMaterial({ color: c, roughness: .55, normalMap: t.normalMap, normalScale: new THREE.Vector2(.5, .5), clearcoat: .2, clearcoatRoughness: .6 });
}
export function ceramic(c = 0xf7f6f2) { const k = key('cer', c); return MC[k] ||= new THREE.MeshPhysicalMaterial({ color: c, roughness: .15, clearcoat: 1, clearcoatRoughness: .08 }); }
export function glass(tint = 0xdfeef4, op = .22) {
  const k = key('gl', tint, op); if (MC[k]) return MC[k];
  const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: .03, metalness: 0, transparent: true, opacity: op, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide, ior: 1.5 });
  m.userData.glass = 1; return MC[k] = m;
}
export function mirror() { return MC.mirror ||= new THREE.MeshStandardMaterial({ color: 0xe8eef0, metalness: 1, roughness: .02, envMapIntensity: 1.4 }); }
// Screen: dark glossy glass with a faint glow
export function screen(glow = 0x14243a, i = .5) { const k = key('scr', glow, i); return MC[k] ||= new THREE.MeshPhysicalMaterial({ color: 0x05070a, roughness: .08, clearcoat: 1, emissive: glow, emissiveIntensity: i }); }
// Emissive material that the engine turns up at night (lamp shades, bulbs, fairy lights).
// Every mesh that uses it should be marked with glow(mesh).
export function glowMat(c = 0xfff1dc, emissive = 0xffc57a) {
  // not cached: intensity is driven per item
  return new THREE.MeshStandardMaterial({ color: c, roughness: .8, emissive, emissiveIntensity: 0, side: THREE.DoubleSide });
}
export function plantLeaf(c = 0x4f8f43) { const k = key('leaf', c); return MC[k] ||= new THREE.MeshStandardMaterial({ color: c, roughness: .6, side: THREE.DoubleSide }); }
const asMat = c => (c && c.isMaterial) ? c : mat(c);

/* ---------- geometry ---------- */
const GC = {};
const shadow = m => { m.castShadow = true; m.receiveShadow = true; return m; };
// Rounded box. r = corner radius (ft). y is the bottom.
export function rbox(p, w, h, d, x, y, z, m, r = .04) {
  r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001);
  let geo;
  if (r <= .005) geo = GC.box ||= new THREE.BoxGeometry(1, 1, 1);
  else { const k = key('rb', w.toFixed(3), h.toFixed(3), d.toFixed(3), r.toFixed(3)); geo = GC[k] ||= new RoundedBoxGeometry(w, h, d, detail.seg > 1 ? 4 : 3, r); }
  const mesh = shadow(new THREE.Mesh(geo, asMat(m)));
  if (r <= .005) mesh.scale.set(w, h, d);
  mesh.position.set(x, y + h / 2, z); p.add(mesh); return mesh;
}
// Sharp-edged box (cheap; for thin panels, shelves)
export function box(p, w, h, d, x, y, z, m) { return rbox(p, w, h, d, x, y, z, m, 0); }
export function cyl(p, rt, rb, h, x, y, z, m, seg = 32) {
  seg = S(seg);
  const k = key('cy', rt, rb, h, seg); const geo = GC[k] ||= new THREE.CylinderGeometry(rt, rb, h, seg);
  const mesh = shadow(new THREE.Mesh(geo, asMat(m))); mesh.position.set(x, y + h / 2, z); p.add(mesh); return mesh;
}
// Sphere centred at (x,y,z)
export function sph(p, r, x, y, z, m, seg = 24) {
  seg = S(seg);
  const k = key('sp', r, seg); const geo = GC[k] ||= new THREE.SphereGeometry(r, seg, Math.max(8, seg * .7 | 0));
  const mesh = shadow(new THREE.Mesh(geo, asMat(m))); mesh.position.set(x, y, z); p.add(mesh); return mesh;
}
export function cone(p, r, h, x, y, z, m, seg = 32) {
  seg = S(seg);
  const k = key('co', r, h, seg); const geo = GC[k] ||= new THREE.ConeGeometry(r, h, seg);
  const mesh = shadow(new THREE.Mesh(geo, asMat(m))); mesh.position.set(x, y + h / 2, z); p.add(mesh); return mesh;
}
// Torus lying flat (axis = Y) centred at (x,y,z)
export function torus(p, R, r, x, y, z, m, arc = Math.PI * 2) {
  const k = key('to', R, r, arc); const geo = GC[k] ||= new THREE.TorusGeometry(R, r, S(12), S(48), arc);
  const mesh = shadow(new THREE.Mesh(geo, asMat(m))); mesh.rotation.x = Math.PI / 2; mesh.position.set(x, y, z); p.add(mesh); return mesh;
}
// Lathe: pts = [[radius, height], ...] from bottom up. y is the bottom.
export function lathe(p, pts, x, y, z, m, seg = 40) {
  seg = S(seg);
  const k = key('la', JSON.stringify(pts), seg);
  const geo = GC[k] ||= new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg);
  const mesh = shadow(new THREE.Mesh(geo, asMat(m))); mesh.position.set(x, y, z); p.add(mesh); return mesh;
}
// Tube along points [[x,y,z],...] (pipes, bent metal legs, cables)
export function tube(p, pts, r, m, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a)), closed, 'catmullrom', .1);
  const mesh = shadow(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, pts.length * 8), r, 10, closed), asMat(m)));
  p.add(mesh); return mesh;
}
// Cushion: a soft pillowy rounded box (bigger radius)
export function cushion(p, w, h, d, x, y, z, m) { return rbox(p, w, h, d, x, y, z, m, Math.min(h, w, d) * .42); }
// Mark a mesh as a night glow (lamp shade, bulb). The engine raises its emissive intensity at night.
export function glow(mesh, strength = 1.4) { mesh.userData.glow = strength; mesh.castShadow = false; return mesh; }
// Leaf cluster (for plants): a squashed icosahedron, randomly rotated
export function leaf(p, r, x, y, z, m) {
  const geo = GC.leaf ||= (() => {
    // lumpy foliage clump: a subdivided icosahedron with layered noise, faceted for a leafy sparkle
    const g = new THREE.IcosahedronGeometry(1, detail.seg > 1 ? 3 : 2), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 5.1 + v.y * 2.3) * Math.cos(v.z * 4.7 - v.x * 1.9) * .13 + Math.sin(v.y * 11 + v.z * 9) * .06 + Math.sin(v.x * 17 - v.z * 13) * .03;
      v.multiplyScalar(1 + n); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); return g;
  })();
  const mesh = shadow(new THREE.Mesh(geo, asMat(m))); mesh.scale.set(r, r * .55, r * 1.3); mesh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); mesh.position.set(x, y, z); p.add(mesh); return mesh;
}
// A group helper: child group at (x,y,z) rotated ry
export function sub(p, x = 0, y = 0, z = 0, ry = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g); return g; }
