// Builds a home in 3D from its data (home.js): shell, trim, doors, windows, floors, labels and the bagua overlay.
// Our own apartment (home.custom === 'ours') also gets its hand-made kitchen, baths, yard and trees. Units: feet.
import { THREE, rnd, setSeed, tex, repeated, mat, wood, lacquer, metal, chrome, ceramic, glass, mirror, plantLeaf,
  rbox, box, cyl, sph, lathe, tube, torus, leaf, sub } from './kit.js';

import { bake } from './bake.js';
import { geometry, boundsOf, zoneRect, roomW, roomD, isOut, TYPES, ZONES, CEIL } from './home.js';

export const H = CEIL;        // ceiling height
export const LOW = 3.4;       // cut height for the dollhouse "low walls" view

// Where the labels, camera stops and walking spots go.
export function spotsOf(home) {
  if (home.spots) return home.spots;
  return home.rooms.map(r => {
    const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2, w = roomW(r), d = roomD(r), wide = w > d, small = Math.min(w, d) < 5;
    // stand near one end of the room, looking down its length
    return { n: r.n, x, z, s: Math.max(2.2, Math.min(6, w * .8)), f: [x, z], w: small && w * d < 40 ? null : wide ? [r.x0 + Math.min(2.5, w / 2), z, -90] : [x, r.z1 - Math.min(2.5, d / 2), 0] };
  });
}

export function buildHouse(scene, home) {
  const geo = geometry(home), ours = home.custom === 'ours', { solids, segs, bounds: B } = geo, spots = spotsOf(home);
  const root = new THREE.Group(); scene.add(root);
  // everything is modelled into these groups first, then merged by material at the end
  const walls = new THREE.Group(), fixtures = new THREE.Group(), ceiling = new THREE.Group(), outdoor = new THREE.Group(); root.add(walls, fixtures, ceiling, outdoor);
  const pieces = [];   // wall pieces, built twice: full height and cut low
  const night = [];    // [material, day glow, night glow]

  /* ---------- wall materials ---------- */
  const paint = tex.paint();
  const own = [], unit = new THREE.BoxGeometry(1, 1, 1);
  const wallM = new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: .93, normalMap: paint.normalMap, normalScale: new THREE.Vector2(.25, .25) });
  const extM = new THREE.MeshStandardMaterial({ color: 0xd9cfc1, roughness: .95, normalMap: paint.normalMap, normalScale: new THREE.Vector2(.4, .4) });
  own.push(wallM, extM);
  const capM = mat(0x3b3430, { roughness: .9 });            // wall-top cut colour (architectural model look)
  const trimM = lacquer(0xfaf8f3, .4);
  const doorM = lacquer(0xf4f1ea, .38);
  const knobM = metal(0x9c8f7a, .25);
  const winGlass = glass(0xcfe6f2, .18);
  const wallMats = m => [m, m, capM, m, m, m];

  const deco = o => { o.traverse(k => { k.userData.high = 1; }); return o; }; // trim, doors and windows: hidden with low walls

  function piece(hz, a, b, c, t, y0, y1, m) { if (b - a >= .01) pieces.push({ hz, a, b, c, t, y0, y1, m }); }
  // Put an object along the wall: u = position along wall, v = offset across wall (normal), y.
  const along = (hz, u, c, v, o) => { if (hz) o.position.set(u, o.position.y, c + v); else { o.position.set(c + v, o.position.y, u); o.rotation.y -= Math.PI / 2; } return o; };

  function baseboard(hz, a, b, c, t) {
    if (b - a < .3) return;
    for (const s of [-1, 1]) {
      const m = box(walls, b - a, .38, .05, 0, 0, 0, trimM); m.castShadow = false;
      along(hz, (a + b) / 2, c, s * (t / 2 + .025), m);
    }
  }
  function casing(hz, a, b, c, t, top) {
    const g = new THREE.Group(); walls.add(g);
    for (const s of [-1, 1]) {
      const z = s * (t / 2 + .03);
      box(g, .3, top, .06, a - .15 - (a + b) / 2, 0, z, trimM);
      box(g, .3, top, .06, b + .15 - (a + b) / 2, 0, z, trimM);
      box(g, b - a + .6, .3, .06, 0, top, z, trimM);
    }
    along(hz, (a + b) / 2, c, 0, g); deco(g, top + .3);
  }
  function doorLeaf(hz, a, b, c, t, side = 1, hingeEnd = 0, open = 80) {
    const w = b - a - .06, hinge = hingeEnd ? b - .03 : a + .03;
    const pivot = new THREE.Group(); walls.add(pivot);
    const leafG = sub(pivot, hingeEnd ? -w / 2 : w / 2, 0, 0);
    rbox(leafG, w, 6.8, .14, 0, .02, 0, doorM, .02);
    // raised panels
    for (const [y, h] of [[.5, 2.7], [3.6, 2.8]]) for (const s of [-1, 1]) rbox(leafG, w - .7, h, .03, 0, y, s * .08, doorM, .01);
    for (const s of [-1, 1]) { const k = sph(leafG, .09, (hingeEnd ? -1 : 1) * (w / 2 - .25), 3.2, s * .13, knobM, 16); k.scale.z = .7; }
    const ang = (hingeEnd ? -1 : 1) * side * open * Math.PI / 180;
    pivot.position.y = 0;
    along(hz, hinge, c, side * (t / 2), pivot);
    pivot.rotation.y += -ang;
    deco(pivot, 6.85);
  }
  function windowUnit(hz, a, b, c, t, sill = 3, head = 7, slider = false) {
    const g = new THREE.Group(); walls.add(g);
    const w = b - a, cx = 0;
    const fr = slider ? metal(0x2d2d2f, .5) : trimM;
    // frame
    box(g, w, .18, t + .08, cx, head - .18, 0, fr);
    box(g, .18, head - sill, t + .08, -w / 2 + .09, sill, 0, fr);
    box(g, .18, head - sill, t + .08, w / 2 - .09, sill, 0, fr);
    if (!slider) { // sill + apron
      rbox(g, w + .5, .12, t + .45, cx, sill - .12, 0, trimM, .02);
      box(g, w + .2, .3, .05, cx, sill - .42, t / 2 + .05, trimM); box(g, w + .2, .3, .05, cx, sill - .42, -t / 2 - .05, trimM);
      box(g, w, .14, t + .08, cx, sill, 0, fr);
    }
    // sashes
    const mid = slider ? 0 : (sill + head) / 2;
    if (slider) {
      for (const s of [-1, 1]) {
        const sx = s * w / 4, sw = w / 2 + .05, z = s * .08;
        box(g, sw, .12, .1, sx, 0, z, fr); box(g, sw, .12, .1, sx, head - .3, z, fr);
        box(g, .12, head - .2, .1, sx - sw / 2 + .06, 0, z, fr); box(g, .12, head - .2, .1, sx + sw / 2 - .06, 0, z, fr);
        const p = box(g, sw - .2, head - .4, .02, sx, .1, z, winGlass); p.castShadow = false;
        box(g, .06, .9, .06, sx + s * (sw / 2 - .25), 3, z + s * .07, chrome());
      }
    } else {
      box(g, w - .3, .12, .12, cx, mid - .06, 0, fr);
      box(g, .08, head - sill - .3, .08, cx, sill + .14, .02, fr);
      const p = box(g, w - .3, head - sill - .3, .02, cx, sill + .14, 0, winGlass); p.castShadow = false;
    }
    along(hz, (a + b) / 2, c, 0, g); deco(g, slider ? head : head);
  }
  function garageDoor(hz, a, b, c, t) {
    const g = new THREE.Group(); walls.add(g);
    const w = b - a, gm = lacquer(0xefede8, .45);
    for (let i = 0; i < 4; i++) {
      const y = i * 1.9;
      rbox(g, w, 1.86, .18, 0, y + .02, 0, gm, .03);
      for (let k = 0; k < 6; k++) rbox(g, w / 6 - .35, 1.2, .04, -w / 2 + (k + .5) * w / 6, y + .35, .1, gm, .02);
    }
    for (let k = 0; k < 6; k++) { const p = box(g, w / 6 - .5, .7, .02, -w / 2 + (k + .5) * w / 6, 6.75, .11, winGlass); p.castShadow = false; }
    along(hz, (a + b) / 2, c, 0, g);
  }

  // ops: [a, b, kind, side(+1/-1 for door swing side), hingeEnd(0|1)]
  function wall(x1, z1, x2, z2, t, ops = [], ext) {
    const hz = z1 === z2, a0 = hz ? Math.min(x1, x2) : Math.min(z1, z2), a1 = hz ? Math.max(x1, x2) : Math.max(z1, z2), c = hz ? z1 : x1, m = ext ? extM : wallM;
    let cur = a0;
    for (const [a, b, k, side, hinge] of ops.slice().sort((p, q) => p[0] - q[0])) {
      piece(hz, cur, a, c, t, 0, H, m); baseboard(hz, cur, a, c, t);
      if (k === 'd') { piece(hz, a, b, c, t, 6.9, H, m); casing(hz, a, b, c, t, 6.9); doorLeaf(hz, a, b, c, t, side ?? 1, hinge ?? 0); }
      if (k === 'o') { piece(hz, a, b, c, t, 8, H, m); casing(hz, a, b, c, t, 8); }
      if (k === 'w') { piece(hz, a, b, c, t, 0, 3, m); piece(hz, a, b, c, t, 7, H, m); windowUnit(hz, a, b, c, t); baseboard(hz, a, b, c, t); }
      if (k === 's') { piece(hz, a, b, c, t, 7, H, m); windowUnit(hz, a, b, c, t, 0, 7, true); }
      if (k === 'g') { piece(hz, a, b, c, t, 7.6, H, m); garageDoor(hz, a, b, c, t); }
      cur = b;
    }
    piece(hz, cur, a1, c, t, 0, H, m); baseboard(hz, cur, a1, c, t);
  }

  for (const w of geo.walls) wall(...w);

  /* ---------- floors ---------- */
  // one material per surface, with the pattern laid out in world feet so it runs through from room to room
  const wide = v => new THREE.Vector2(v, v), base = new THREE.Group(); root.add(base);
  const surf = (set, rep, o) => { const m = new THREE.MeshStandardMaterial({ ...repeated(set, 1), ...o }); own.push(m); return { m, rep }; };
  const SURF = {
    oak: surf(tex.oak(), 8, { roughness: 1, normalScale: wide(.6) }), carpet: surf(tex.carpet(), 3, { roughness: 1, normalScale: wide(.5) }),
    tile: surf(tex.tile(), 4, { roughness: 1, normalScale: wide(.5) }), concrete: surf(tex.concrete(), 8, { color: 0xd8d6d0, roughness: .9 }),
  };
  function floor(x, z, w, d, kind, y = .01) {
    const { m, rep } = SURF[kind], k = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m), uv = k.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / rep, (uv.getY(i) * d - z - d) / rep);
    k.rotation.x = -Math.PI / 2; k.position.set(x + w / 2, y, z + d / 2); k.receiveShadow = true; base.add(k);
  }
  // slab edge / foundation so the dollhouse reads as a solid model
  const slabM = mat(0x8c857c, { roughness: 1 }), slab = (w, d, x, z) => { box(base, w, .55, d, x, -.6, z, slabM).castShadow = false; };
  if (ours) {
    floor(0, 0, 12.8, 42, 'oak'); floor(12.8, 37.2, 6.2, 4.8, 'oak');
    floor(12.8, 0, 12.7, 10.5, 'carpet'); floor(12.8, 10.5, 6.2, 5.5, 'carpet'); floor(12.8, 26.7, 12.7, 10.5, 'carpet');
    floor(19, 10.5, 6.5, 7.8, 'tile'); floor(12.8, 18.3, 12.7, 8.4, 'tile'); floor(12.8, 16, 6.2, 2.3, 'tile');
    floor(-.6, 42, 20.2, 21.5, 'concrete'); floor(3, -6, 9, 6, 'concrete'); floor(19, 37.2, 6.5, 4.8, 'concrete');
    slab(27, 65, 12.5, 31.2);
  } else for (const r of home.rooms) {
    const w = roomW(r), d = roomD(r); floor(r.x0, r.z0, w, d, TYPES[r.type]?.floor || 'oak'); slab(w + .9, d + .9, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
  }

  /* ---------- outdoors ---------- */
  const grass = repeated(tex.grass(), 30, 30);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(160, 64), new THREE.MeshStandardMaterial({ ...grass, color: 0xa3ad92, roughness: 1, normalScale: new THREE.Vector2(.8, .8) }));
  ground.rotation.x = -Math.PI / 2; ground.position.set((B.x0 + B.x1) / 2, -.62, (B.z0 + B.z1) / 2); ground.receiveShadow = true; outdoor.add(ground);
  const pathM = mat(0xb7b0a5, { roughness: .95 });
  const drive = mat(0x5d5c5a, { roughness: .9 });
  if (ours) { box(outdoor, 6.5, .06, 16, 19 + 3.25, -.6, 45, pathM).castShadow = false; box(outdoor, 17, .05, 18, 9.5, -.6, 72.5, drive).castShadow = false; }
  else for (const o of home.openings || []) { // a path from the front door, a driveway from the garage
    if (!o.front && o.k !== 'g') continue; const L = o.front ? 14 : 20, w = o.b - o.a + (o.front ? 1 : .5), m = (o.a + o.b) / 2, mid = o.hz ? (B.z0 + B.z1) / 2 : (B.x0 + B.x1) / 2, c = o.c + (o.c > mid ? 1 : -1) * L / 2;
    box(outdoor, o.hz ? w : L, .06, o.hz ? L : w, o.hz ? m : c, -.6, o.hz ? c : m, o.front ? pathM : drive).castShadow = false;
  }
  // trees and shrubs
  setSeed(41);
  const trunkM = wood(0x5b4330), leafMs = [plantLeaf(0x4d7a3a), plantLeaf(0x5d8a43), plantLeaf(0x3f6b34)];
  function tree(x, z, s = 1) {
    const g = sub(outdoor, x, -.6, z);
    cyl(g, .35 * s, .5 * s, 6 * s, 0, 0, 0, trunkM, 10);
    for (let i = 0; i < 22; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 3.2 * s, y = (6 + rnd() * 5.5) * s; leaf(g, (1.3 + rnd() * 1.1) * s * (1.2 - (y / s - 6) / 11), Math.cos(a) * r, y, Math.sin(a) * r, leafMs[i % 3]); }
    for (const [bx, bz] of [[1, .4], [-.8, .7], [.2, -1]]) tube(g, [[0, 4.5 * s, 0], [bx * 1.2 * s, 6.5 * s, bz * 1.2 * s], [bx * 2 * s, 8 * s, bz * 2 * s]], .12 * s, trunkM);
  }
  function shrub(x, z, s = 1) { const g = sub(outdoor, x, -.6, z); for (let i = 0; i < 7; i++) leaf(g, (.7 + rnd() * .45) * s, rnd() * 1.8 - .9, (.7 + rnd() * .6) * s, rnd() * 1.8 - .9, leafMs[i % 3]); }
  if (!ours) { // trees in a loose ring around the house, shrubs along the walls that have no door
    const cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, hw = (B.x1 - B.x0) / 2, hd = (B.z1 - B.z0) / 2;
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + rnd() * .3; tree(cx + Math.cos(a) * (hw * 1.2 + 14), cz + Math.sin(a) * (hd * 1.2 + 14), 1 + rnd() * .5); }
    for (const [x0, z0, x1, z1] of segs) { const hz = z0 === z1, c = hz ? z0 : x0, lo = hz ? B.z0 : B.x0, hi = hz ? B.z1 : B.x1, L = (x1 - x0) + (z1 - z0), out = Math.abs(c - lo) < .4 ? -2.2 : Math.abs(c - hi) < .4 ? 2.2 : 0; if (out && L > 5) shrub((x0 + x1) / 2 + (hz ? 0 : out), (z0 + z1) / 2 + (hz ? out : 0), .8); }
  }
  if (ours) for (const [x, z, s] of [[-14, 8, 1.3], [-12, 30, 1.1], [-16, 52, 1.4], [38, 6, 1.2], [40, 28, 1.5], [36, 56, 1.1], [4, -22, 1.2], [22, -20, 1.4], [-8, -14, 1], [33, -10, 1]]) tree(x, z, s);
  if (ours) for (const [x, z] of [[1.5, -2], [13.2, -1.6], [17, -1.4], [24, -1.6], [27, 4], [27, 14], [27, 24], [27, 34], [-2, 10], [-2, 24], [-2, 36], [23.5, 43.5]]) shrub(x, z);
  if (ours) {
  // fence around the patio
  const fenceM = wood(0x8a6d50, .2);
  for (let x = 0; x <= 25.5; x += .55) box(outdoor, .45, 5, .12, x, -.6, -8, fenceM).castShadow = true;
  for (const x of [-.2, 25.7]) box(outdoor, .12, 5, 8, x, -.6, -4, fenceM);
  // patio chairs & table so the slider looks out onto something
  const patM = metal(0x2b2b2b, .5);
  { const g = sub(outdoor, 7.5, 0, -3.2); cyl(g, 1.3, 1.3, .08, 0, 2.3, 0, patM); cyl(g, .07, .07, 2.3, 0, 0, 0, patM);
    for (const a of [0, 2.1, 4.2]) { const c = sub(g, Math.cos(a) * 2.1, 0, Math.sin(a) * 2.1, -a - Math.PI / 2); rbox(c, 1.5, .15, 1.4, 0, 1.4, 0, patM, .03); rbox(c, 1.5, 1.4, .12, 0, 1.5, -.65, patM, .03); for (const [lx, lz] of [[-.65, -.6], [.65, -.6], [-.65, .6], [.65, .6]]) box(c, .08, 1.4, .08, lx, 0, lz, patM); }
    sph(g, .9, 0, 7.6, 0, mat(0xe7dcc8, { roughness: .9, side: THREE.DoubleSide })).scale.set(2.6, .35, 2.6); cyl(g, .04, .04, 5.4, 0, 2.3, 0, patM); }
  }

  /* ---------- ceiling ---------- */
  const ceilM = mat(0xf7f4ee, { roughness: .95, side: THREE.BackSide, emissive: 0x4a4744 });
  const ceil = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilM); m.rotation.x = -Math.PI / 2; m.position.set(x, H, z); ceiling.add(m); };
  if (ours) ceil(26.5, 64.5, 12.4, 31); else for (const r of home.rooms) if (!TYPES[r.type]?.bare) ceil(roomW(r) + .4, roomD(r) + .4, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
  // recessed lights
  const downM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: .15 }); own.push(downM); night.push([downM, .15, 2.5]);
  const down = (x, z) => { cyl(ceiling, .3, .3, .03, x, H - .03, z, downM, 24).castShadow = false; };
  if (ours) for (const [x, z] of [[3, 29], [9, 29], [3, 34], [9, 34], [3, 22], [9, 22], [6, 4], [16, 39.5], [19, 32], [22, 14], [19, 22]]) down(x, z);
  else for (const r of home.rooms) if (!TYPES[r.type]?.bare) { const nx = Math.max(1, Math.round(roomW(r) / 8)), nz = Math.max(1, Math.round(roomD(r) / 8)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) down(r.x0 + (i + .5) * roomW(r) / nx, r.z0 + (j + .5) * roomD(r) / nz); }

  /* ---------- our own fixtures ---------- */
  if (ours) ourFixtures(fixtures, ceiling, night);

  /* ---------- labels ---------- */
  const labels = new THREE.Group(); root.add(labels);
  const text = (w, h, draw, y, order) => {
    const cv = document.createElement('canvas'); cv.width = 768; cv.height = Math.round(768 * h / w); draw(cv.getContext('2d'), cv.width, cv.height);
    const tt = new THREE.CanvasTexture(cv); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 8; own.push(tt);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = order; return m;
  };
  const ft = v => `${Math.round(v)} ft`;
  spots.forEach((r, i) => {
    const w = r.s || 6, room = ours ? null : home.rooms[i];
    const m = text(w, w * (room ? .3 : .1875), (g, W, h) => {
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(35,26,21,.62)';
      let px = 69; g.font = `600 ${px}px "DM Sans", system-ui, sans-serif`; const tw = g.measureText(r.n).width; if (tw > W * .94) { px *= W * .94 / tw; g.font = `600 ${px}px "DM Sans", system-ui, sans-serif`; }
      g.fillText(r.n, W / 2, room ? h * .34 : h * .52);
      if (room) { g.font = '500 50px "DM Sans", system-ui, sans-serif'; g.fillStyle = 'rgba(35,26,21,.5)'; g.fillText(`${ft(roomW(room))} × ${ft(roomD(room))}`, W / 2, h * .76); }
    }, .06, 2);
    m.position.x = r.x; m.position.z = r.z; labels.add(m);
  });

  /* ---------- bagua overlay ---------- */
  const bagua = new THREE.Group(); bagua.visible = false; root.add(bagua);
  for (const f of geo.floors) if (f.area > 80) ZONES.forEach(([n, e, c], i) => {
    const q = zoneRect(f, i), w = q.x1 - q.x0, d = q.z1 - q.z0, x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, tw = Math.min(6, w * .92);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w - .15, d - .15), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .32, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, .08, z); m.renderOrder = 1; bagua.add(m);
    const l = text(tw, tw * .3125, (g, W, h) => {
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 10;
      g.font = '700 81px "DM Sans", sans-serif'; g.strokeText(n, W / 2, h * .44); g.fillText(n, W / 2, h * .44); g.font = '500 57px "DM Sans", sans-serif'; g.strokeText(e, W / 2, h * .8); g.fillText(e, W / 2, h * .8);
    }, .1, 3);
    l.position.x = x; l.position.z = z; bagua.add(l);
  });

  /* ---------- merge, and the low-walls version ---------- */
  const build = cut => {
    const g = new THREE.Group();
    for (const p of pieces) {
      const y1 = Math.min(p.y1, cut), L = p.b - p.a, mid = (p.a + p.b) / 2; if (y1 <= p.y0 + .01) continue;
      const m = new THREE.Mesh(unit, wallMats(p.m)); m.castShadow = m.receiveShadow = true;
      m.scale.set(p.hz ? L : p.t, y1 - p.y0, p.hz ? p.t : L); m.position.set(p.hz ? mid : p.c, (p.y0 + y1) / 2, p.hz ? p.c : mid); g.add(m);
    }
    return bake(g);
  };
  const full = build(H), low = build(LOW); low.visible = false; root.add(full, low);
  // cabinets, shelves and hanging clothes that sit wholly above the cut go with the high parts
  fixtures.updateMatrixWorld(true); const bb = new THREE.Box3();
  fixtures.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (!o.userData.pendant && bb.setFromObject(o).min.y >= LOW) o.userData.high = 1; });
  const swap = g => { const b = bake(g, o => o.userData.high ? 'high' : ''); root.remove(g); root.add(b); return b; };
  const trim = swap(walls), fix = swap(fixtures), roof = swap(ceiling), yard = swap(outdoor), floors = swap(base);
  const high = [...trim.children, ...fix.children].filter(o => o.userData.tag === 'high');
  function setCut(cut) { full.visible = !cut; low.visible = !!cut; for (const o of high) o.visible = !cut; }
  function dispose() {
    scene.remove(root); root.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); own.forEach(o => o.dispose());
  }
  return { home, geo, spots, root, full, low, ceiling: roof, outdoor: yard, fixtures: fix, floors, labels, bagua, solids, segs, setCut, night, dispose, bounds: B };
}

/* ---------- our kitchen, baths, laundry, closets and fans ---------- */
function ourFixtures(f, ceiling, night) {
  const cabM = lacquer(0x2b2622, .45), cabDoorM = lacquer(0x332d28, .4);
  const quartz = new THREE.MeshPhysicalMaterial({ color: 0xe9e4dc, roughness: .22, clearcoat: .6, clearcoatRoughness: .2 });
  const ss = metal(0xc4c8cc, .28), pull = metal(0xb7a98c, .3), blackM = lacquer(0x141414, .3);
  const white = ceramic(0xf7f6f2);

  // run of base cabinets along x or z. dir: 'z' run along z at fixed x, facing +x
  function baseRun(x, z0, z1, depth = 2, faceX = 1) {
    const L = z1 - z0, n = Math.max(1, Math.round(L / 1.6));
    const g = sub(f, x, 0, (z0 + z1) / 2, faceX > 0 ? Math.PI / 2 : -Math.PI / 2);
    // in local frame: run along x, front +z
    box(g, L, .35, depth - .25, 0, 0, -.1, blackM);
    box(g, L, 2.6, depth - .05, 0, .35, -.02, cabM);
    for (let i = 0; i < n; i++) {
      const cx = -L / 2 + (i + .5) * L / n, w = L / n - .06;
      rbox(g, w, .55, .06, cx, 2.3, depth / 2 - .02, cabDoorM, .015);
      rbox(g, w, 1.8, .06, cx, .42, depth / 2 - .02, cabDoorM, .015);
      box(g, .5, .05, .06, cx, 2.55, depth / 2 + .03, pull);
      box(g, .05, .5, .06, cx + (i % 2 ? -1 : 1) * (w / 2 - .2), 1.6, depth / 2 + .03, pull);
    }
    rbox(g, L + .05, .12, depth + .1, 0, 2.95, .02, quartz, .02);
    return g;
  }
  // Kitchen: base run along left wall facing +x (x 0..2), z 27.8..35 with range at 32.2
  baseRun(1, 27.8, 30.9); baseRun(1, 33.5, 35);
  { // range
    const g = sub(f, 1.15, 0, 32.2, Math.PI / 2);
    rbox(g, 2.5, 3, 2.2, 0, 0, 0, ss, .03);
    rbox(g, 2.1, 1.5, .05, 0, .5, 1.1, blackM, .02); box(g, 1.7, .05, .08, 0, 2.15, 1.15, chrome());
    rbox(g, 2.5, .08, 2.2, 0, 3, 0, blackM, .02);
    for (const [x, z] of [[-.6, -.5], [.6, -.5], [-.6, .45], [.6, .45]]) { torus(g, .28, .03, x, 3.1, z, metal(0x2a2a2a, .4)); }
    rbox(g, 2.5, .6, .25, 0, 3.05, -1, ss, .02);
    for (let i = 0; i < 4; i++) cyl(g, .06, .06, .08, -.9 + i * .6, 2.7, 1.13, blackM).rotation.x = Math.PI / 2;
  }
  { // uppers + microwave
    const g = sub(f, .6, 0, 31.4, Math.PI / 2);
    for (const [x, w] of [[-2.55, 2.1], [2.55, 2.1]]) { rbox(g, w, 2.4, 1.15, x, 4.6, 0, cabM, .02); for (const s of [-1, 1]) { rbox(g, w / 2 - .06, 2.3, .05, x + s * w / 4, 4.65, .58, cabDoorM, .015); box(g, .04, .45, .05, x + s * .1, 4.8, .62, pull); } }
    rbox(g, 2.9, 1.5, 1.25, 0, 4.4, 0, ss, .03); rbox(g, 1.9, 1, .04, -.3, 4.65, .63, blackM, .01);
    rbox(g, 2.9, 1.5, 1.15, 0, 5.9, 0, cabM, .02);
  }
  { // fridge
    const g = sub(f, 1.4, 0, 35.6, Math.PI / 2);
    rbox(g, 3, 6, 2.6, 0, 0, 0, ss, .06);
    box(g, .03, 3.5, .03, 0, 2.4, 1.31, blackM);
    box(g, 2.9, .03, .03, 0, 2.4, 1.31, blackM);
    for (const x of [-.18, .18]) tube(g, [[x, 2.9, 1.3], [x, 3, 1.45], [x, 4.8, 1.45], [x, 4.9, 1.3]], .04, chrome());
    tube(g, [[-.8, 2.2, 1.3], [-.8, 2.2, 1.43], [.8, 2.2, 1.43], [.8, 2.2, 1.3]], .04, chrome());
    rbox(g, .9, 1.2, .03, -.6, 3.8, 1.31, blackM, .02);
  }
  { // island with sink, waterfall top
    const g = sub(f, 6.75, 0, 32.25);
    rbox(g, 3.2, 2.9, 5.2, 0, 0, 0, cabM, .03);
    for (let i = 0; i < 3; i++) { rbox(g, .06, 2.3, 1.6, -1.62, .35, -1.75 + i * 1.75, cabDoorM, .015); box(g, .06, .05, .55, -1.67, 2.4, -1.75 + i * 1.75, pull); }
    rbox(g, 3.8, .14, 5.8, 0, 2.9, 0, quartz, .03);
    for (const z of [-2.83, 2.83]) rbox(g, 3.8, 2.9, .14, 0, 0, z, quartz, .03);
    // sink
    rbox(g, 1.6, .04, 1.1, 0, 3.03, 0, metal(0x8a8e93, .25), .02);
    rbox(g, 1.4, .02, .9, 0, 3.06, 0, metal(0x4a4d51, .35), .01);
    tube(g, [[-.75, 3.04, 0], [-.75, 3.9, 0], [-.6, 4.1, 0], [-.35, 3.9, 0], [-.35, 3.7, 0]], .05, chrome());
    // pendants above
    for (const z of [-1.6, 1.6]) { cyl(g, .01, .01, 2.8, 0, 6.2, z, blackM, 6); const sh = lathe(g, [[0, 0], [.45, 0], [.42, .15], [.2, .55], [.06, .65], [0, .65]], 0, 5.6, z, mat(0x1e1e1e, { roughness: .4, metalness: .6, side: THREE.DoubleSide })); sh.userData.pendant = 1; }
  }
  // laundry: washer / dryer with round doors facing -z
  for (const x of [6.5, 8.9]) {
    const g = sub(f, x, 0, 40.8, Math.PI);
    rbox(g, 2.3, 3.2, 2.3, 0, 0, 0, white, .08);
    torus(g, .62, .08, 0, 1.5, 1.16, chrome()).rotation.x = 0;
    const d = cyl(g, .58, .58, .04, 0, 1.5, 1.14, glass(0x6a7c8c, .6)); d.rotation.x = Math.PI / 2; d.position.y = 1.5;
    rbox(g, 2.3, .5, .1, 0, 2.7, 1.13, mat(0xe7e6e2, { roughness: .4 }), .03);
    cyl(g, .12, .12, .06, .7, 2.82, 1.2, chrome()).rotation.x = Math.PI / 2;
  }
  // hall bath: vanity along wall z=18.3 facing +z
  function vanity(x, z, w, ry, mirrorOnWall = true) {
    const g = sub(f, x, 0, z, ry);
    rbox(g, w, 2.7, 1.8, 0, 0, 0, cabM, .03);
    for (let i = 0; i < Math.round(w / 1.6); i++) { const n = Math.round(w / 1.6), cw = w / n; rbox(g, cw - .08, 2.1, .05, -w / 2 + (i + .5) * cw, .35, .9, cabDoorM, .015); box(g, .4, .05, .05, -w / 2 + (i + .5) * cw, 2.2, .95, pull); }
    rbox(g, w + .1, .12, 1.9, 0, 2.7, .02, quartz, .02);
    const basin = lathe(g, [[0, 0], [.55, .02], [.62, .3], [.6, .32], [.52, .06], [0, .06]], 0, 2.82, .1, white); basin.scale.set(1, 1, .8);
    tube(g, [[0, 2.82, -.65], [0, 3.4, -.65], [0, 3.5, -.45], [0, 3.35, -.3]], .04, chrome());
    if (mirrorOnWall) { rbox(g, w - .4, 2.8, .06, 0, 3.8, -.88, mirror(), .03); rbox(g, w - .2, 3, .04, 0, 3.7, -.91, mat(0x2a2522), .03); }
    // vanity light bar
    const lb = rbox(g, w * .6, .25, .25, 0, 6.85, -.8, mat(0xfff8ec, { emissive: 0xfff0d6, emissiveIntensity: .25 }), .08); night.push([lb.material, .25, 2]);
  }
  vanity(15.1, 19.2, 4.6, 0);
  vanity(24.5, 13.2, 4.4, -Math.PI / 2);
  function toilet(x, z, ry) {
    const g = sub(f, x, 0, z, ry);
    rbox(g, 1.5, 1.35, .6, 0, 1.25, -.85, white, .12); rbox(g, 1.6, .1, .7, 0, 2.6, -.85, white, .04);
    lathe(g, [[0, 0], [.42, 0], [.38, .6], [.58, 1.2], [.6, 1.3], [0, 1.3]], 0, 0, .05, white).scale.set(1, 1, 1.3);
    rbox(g, 1.2, .08, 1.6, 0, 1.32, .05, white, .04);
  }
  toilet(19.6, 19.25, 0); toilet(20.3, 17.6, Math.PI);
  { // tub with tile surround
    const g = sub(f, 24.2, 0, 21);
    rbox(g, 2.5, 1.7, 5, 0, 0, 0, white, .1);
    rbox(g, 2.1, .3, 4.5, 0, 1.45, 0, mat(0xdfe9ef, { roughness: .05, metalness: 0, transparent: true, opacity: .8 }), .1);
    const wt = mat(0xf2f0eb, { roughness: .3 });
    box(g, .05, 5.3, 5, 1.22, 1.7, 0, wt);
    tube(g, [[1.1, 5.8, -2.1], [.8, 6.1, -2.1]], .05, chrome()); sph(g, .14, .8, 6.05, -2.1, chrome());
    tube(g, [[-1.2, 7, -2.5], [-1.2, 7, 2.5]], .03, chrome());
    const cur = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5, 24, 1), mat(0xe8e2d6, { roughness: .9, side: THREE.DoubleSide }));
    const pos = cur.geometry.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 7) * .08);
    cur.geometry.computeVertexNormals(); cur.rotation.y = Math.PI / 2; cur.position.set(-1.2, 4.5, .1); cur.castShadow = true; g.add(cur);
  }
  { // primary shower
    const g = sub(f, 24, 0, 16.8);
    rbox(g, 3, .3, 3, 0, 0, 0, white, .05);
    const p = box(g, .06, 6.8, 3, -1.5, .3, 0, glass(0xe4f1f5, .15)); p.castShadow = false;
    box(g, .08, 6.8, .08, -1.5, .3, -1.46, chrome()); box(g, .08, .08, 3, -1.5, 7.06, 0, chrome());
    tube(g, [[1.3, 6, 0], [1, 6.4, 0]], .05, chrome()); cyl(g, .25, .25, .05, .95, 6.35, 0, chrome());
  }
  // water heater / furnace
  { const g = sub(f, 14, 0, 17.2); cyl(g, 1, 1, 5, 0, 0, 0, mat(0xe2e2de, { roughness: .4 })); cyl(g, .95, 1, .2, 0, 5, 0, mat(0xd5d5d0)); tube(g, [[0, 5.2, 0], [0, 7.5, 0], [0, 7.8, -.5], [0, 9, -.5]], .15, metal(0xa0a4a8, .5)); }
  { const g = sub(f, 17.5, 0, 17.2); rbox(g, 2.4, 5, 2, 0, 0, 0, mat(0x9a9fa3, { roughness: .5, metalness: .3 }), .04); for (let i = 0; i < 6; i++) box(g, 1.8, .04, .04, 0, 1 + i * .25, 1.01, blackM); }
  // pantry & closet shelves
  const shelfM = lacquer(0xf6f6f2, .5);
  setSeed(61);
  const cans = [0xc23b22, 0xe0b23a, 0x3a6fb0, 0x5b8a3c, 0xf1ece0, 0x8a4a2a];
  for (let y = 1.5; y < 7; y += 1.3) {
    box(f, 4.2, .06, 1.3, 2.25, y, 41.3, shelfM); box(f, 1.3, .06, 4.4, .75, y, 39.4, shelfM);
    for (let i = 0; i < 6; i++) { const x = .4 + i * .65; if (rnd() < .25) continue; if (rnd() < .5) cyl(f, .14, .14, .45, x, y + .06, 41.3 + rnd() * .3 - .15, cans[rnd() * 6 | 0], 12); else rbox(f, .45, .7, .3, x, y + .06, 41.3, cans[rnd() * 6 | 0], .02); }
  }
  { // closets: shelf + rod + hanging clothes
    const clothes = [0x2f3b52, 0xe8e2d6, 0x7a2e3a, 0x4d5a3a, 0x1d1d1f, 0xc9b38a, 0x5e7fa3];
    for (const [x, z, w, d] of [[17.25, 10.9, 3.2, .06], [15.9, 13.3, .06, 4.6], [24, 27.2, 2.8, .06]]) {
      box(f, w, .06, d || 1, x, 5.6, z, shelfM);
      const alongX = w > d, L = alongX ? w : d;
      for (let i = 0; i < L / .32 - 1; i++) {
        const u = -L / 2 + .3 + i * .32, h = 2.4 + rnd() * .9;
        const px = alongX ? x + u : x + .7, pz = alongX ? z + .7 : z + u;
        rbox(f, alongX ? .12 : 1.4, h, alongX ? 1.4 : .12, px, 5.4 - h, pz, mat(clothes[rnd() * clothes.length | 0], { roughness: .95 }), .05);
      }
    }
  }
  // ceiling fans
  for (const [x, z] of [[6.4, 17.5], [19.2, 5.2]]) {
    const g = sub(ceiling, x, H, z), fm = metal(0x2c2c2c, .45), bm = wood(0x5a4535, .4);
    cyl(g, .05, .05, .8, 0, -.8, 0, fm, 8); lathe(g, [[0, 0], [.4, .02], [.42, .2], [.3, .4], [0, .4]], 0, -1.2, 0, fm);
    for (let i = 0; i < 5; i++) { const b = rbox(g, 2.1, .04, .45, 0, -1, 0, bm, .02); b.position.set(Math.cos(i * 1.2566) * 1.25, -.97, Math.sin(i * 1.2566) * 1.25); b.rotation.y = -i * 1.2566; }
    const bowl = sph(g, .32, 0, -1.25, 0, mat(0xfff7e8, { emissive: 0xfff0d6, emissiveIntensity: .1 })); bowl.scale.y = .5; night.push([bowl.material, .15, 2.5]);
  }
}
