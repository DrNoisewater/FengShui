// The fixed house: shell, trim, doors, windows, floors, built-in fixtures, labels and bagua overlay.
// Units: feet. x across the home (0 = left party wall, 25.5 = right wall); z from patio wall (0) to garage (42, garage to 63.5).
import { THREE, rnd, setSeed, tex, repeated, mat, wood, lacquer, metal, chrome, ceramic, glass, mirror, plantLeaf,
  rbox, box, cyl, sph, lathe, tube, torus, leaf, sub } from './kit.js';

export const H = 9;           // ceiling height
export const LOW = 3.4;       // cut height for the dollhouse "low walls" view

export const ROOMS = [
  // name, label x, label z, label width, camera focus [x, z], walk spot [x, z, yawDeg]
  { n: 'Den', x: 6.4, z: 6.4, f: [6.4, 5.2], w: [6.4, 9.5, 0] },
  { n: 'Living room', x: 6.4, z: 21, f: [6.4, 20], w: [8.5, 27, 10] },
  { n: 'Kitchen', x: 3.8, z: 38.4, s: 5, f: [5, 33], w: [10.5, 36.5, 40] },
  { n: 'Dining', x: 10.4, z: 27.7, s: 4, f: [7, 27], w: [10.8, 31, 15] },
  { n: 'Primary bedroom', x: 19, z: 8.4, f: [19, 5.5], w: [16.5, 9.6, -25] },
  { n: 'Closet', x: 17.3, z: 12.4, s: 3.4, f: [17.3, 13] },
  { n: 'Primary bath', x: 22, z: 13.6, s: 4.4, f: [22, 14], w: [21.3, 12.2, -130] },
  { n: 'Bath', x: 19.8, z: 24.8, s: 4.5, f: [19, 22], w: [14.6, 22.5, -90] },
  { n: 'Bedroom 2', x: 19, z: 33.8, f: [19, 32], w: [15.4, 35.4, -60] },
  { n: 'Entry', x: 16, z: 39.7, s: 3.4, f: [16, 39.6], w: [17.2, 39.8, 70] },
  { n: 'Pantry', x: 2.25, z: 40.9, s: 3.2, f: [2.25, 39.5] },
  { n: 'Laundry', x: 7.6, z: 39.1, s: 3.4, f: [7.6, 40.7] },
  { n: 'Garage', x: 9.5, z: 61, f: [9.5, 52], w: [9.5, 45, 180] },
  { n: 'Patio', x: 7.5, z: -4.5, s: 4.5, f: [7.5, -3] },
];

export function buildHouse(scene) {
  const walls = new THREE.Group(); walls.name = 'walls'; scene.add(walls);
  const fixtures = new THREE.Group(); fixtures.name = 'fixtures'; scene.add(fixtures);
  const ceiling = new THREE.Group(); ceiling.name = 'ceiling'; scene.add(ceiling);
  const outdoor = new THREE.Group(); outdoor.name = 'outdoor'; scene.add(outdoor);
  const solids = [];   // 2D rects for walk collision
  const segs = [];     // 2D wall segments for feng shui distance
  const pieces = [];   // wall pieces {m, y0, y1} for the low-walls cut
  const decor = [];    // trim, door leaves, windows: hidden when their top is above the cut
  const downlights = []; // recessed light positions [x, z]

  /* ---------- wall materials ---------- */
  const paint = tex.paint();
  const wallM = new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: .93, normalMap: paint.normalMap, normalScale: new THREE.Vector2(.25, .25) });
  const extM = new THREE.MeshStandardMaterial({ color: 0xd9cfc1, roughness: .95, normalMap: paint.normalMap, normalScale: new THREE.Vector2(.4, .4) });
  const capM = mat(0x3b3430, { roughness: .9 });            // wall-top cut colour (architectural model look)
  const trimM = lacquer(0xfaf8f3, .4);
  const doorM = lacquer(0xf4f1ea, .38);
  const knobM = metal(0x9c8f7a, .25);
  const winGlass = glass(0xcfe6f2, .18);
  const wallMats = m => [m, m, capM, m, m, m];

  const deco = (o, top) => { o.userData.top = top; decor.push(o); return o; };

  function piece(hz, a, b, c, t, y0, y1, m, solid) {
    if (b - a < .01) return;
    const L = b - a, mid = (a + b) / 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), wallMats(m));
    mesh.castShadow = mesh.receiveShadow = true;
    if (hz) { mesh.scale.set(L, y1 - y0, t); mesh.position.set(mid, (y0 + y1) / 2, c); }
    else { mesh.scale.set(t, y1 - y0, L); mesh.position.set(c, (y0 + y1) / 2, mid); }
    walls.add(mesh); pieces.push({ m: mesh, y0, y1 });
    if (solid) solids.push(hz ? [a, c - t / 2, b, c + t / 2] : [c - t / 2, a, c + t / 2, b]);
    if (solid && y0 === 0) segs.push(hz ? [a, c, b, c, t] : [c, a, c, b, t]);
  }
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
    solids.push(hz ? [a, c - t / 2, b, c + t / 2] : [c - t / 2, a, c + t / 2, b]);
  }

  // ops: [a, b, kind, side(+1/-1 for door swing side), hingeEnd(0|1)]
  function wall(x1, z1, x2, z2, t, ops = [], ext) {
    const hz = z1 === z2, a0 = hz ? Math.min(x1, x2) : Math.min(z1, z2), a1 = hz ? Math.max(x1, x2) : Math.max(z1, z2), c = hz ? z1 : x1, m = ext ? extM : wallM;
    let cur = a0;
    for (const [a, b, k, side, hinge] of ops.slice().sort((p, q) => p[0] - q[0])) {
      piece(hz, cur, a, c, t, 0, H, m, true); baseboard(hz, cur, a, c, t);
      if (k === 'd') { piece(hz, a, b, c, t, 6.9, H, m, false); casing(hz, a, b, c, t, 6.9); doorLeaf(hz, a, b, c, t, side ?? 1, hinge ?? 0); }
      if (k === 'o') { piece(hz, a, b, c, t, 8, H, m, false); casing(hz, a, b, c, t, 8); }
      if (k === 'w') { piece(hz, a, b, c, t, 0, 3, m, true); piece(hz, a, b, c, t, 7, H, m, false); windowUnit(hz, a, b, c, t); baseboard(hz, a, b, c, t); }
      if (k === 's') { piece(hz, a, b, c, t, 7, H, m, false); windowUnit(hz, a, b, c, t, 0, 7, true); solids.push(hz ? [a, c - t / 2, b, c + t / 2] : [c - t / 2, a, c + t / 2, b]); }
      if (k === 'g') { piece(hz, a, b, c, t, 7.6, H, m, false); garageDoor(hz, a, b, c, t); }
      cur = b;
    }
    piece(hz, cur, a1, c, t, 0, H, m, true); baseboard(hz, cur, a1, c, t);
  }

  // exterior
  wall(0, 0, 25.5, 0, .5, [[5.5, 10.5, 's'], [13.4, 15.8, 'w'], [21.6, 24, 'w']], 1);
  wall(0, 0, 0, 42, .5, [], 1);
  wall(25.5, 0, 25.5, 37.2, .5, [[30, 33, 'w']], 1);
  wall(19, 37.2, 25.5, 37.2, .5, [], 1);
  wall(19, 37.2, 19, 42, .5, [[38.6, 41.4, 'd', -1, 1]], 1);
  wall(0, 42, 19, 42, .5, [[11, 13.8, 'd', -1, 0]], 1);
  // interior
  wall(12.8, 0, 12.8, 10.5, .35);
  wall(0, 10.5, 12.8, 10.5, .35, [[2.5, 9.5, 'o']]);
  wall(12.8, 10.5, 12.8, 37.2, .35, [[11, 13.8, 'd', 1, 1], [21.5, 24.3, 'd', 1, 0]]);
  wall(12.8, 10.5, 25.5, 10.5, .35, [[13, 15.3, 'o'], [20, 22.6, 'd', 1, 0]]);
  wall(15.5, 10.5, 15.5, 16, .35, [[12.5, 14.8, 'd', 1, 1]]);
  wall(12.8, 16, 19, 16, .35, [[16, 18, 'd', -1, 0]]);
  wall(19, 10.5, 19, 18.3, .35);
  wall(12.8, 18.3, 25.5, 18.3, .35);
  wall(12.8, 26.7, 25.5, 26.7, .35);
  wall(22.6, 26.7, 22.6, 29.2, .3); wall(22.6, 29.2, 25.5, 29.2, .3, [[22.9, 25.2, 'd', 1, 1]]);
  wall(12.8, 37.2, 19, 37.2, .35, [[13.6, 16.4, 'd', -1, 0]]);
  wall(0, 37, 4.5, 37, .35, [[1.1, 3.4, 'd', -1, 0]]); wall(4.5, 37, 4.5, 42, .35);
  wall(5, 39.5, 10.2, 39.5, .3, [[5.3, 9.9, 'o']]); wall(10.2, 39.5, 10.2, 42, .3);
  // garage
  wall(-0.6, 42, -0.6, 63.5, .5, [], 1); wall(19.6, 42, 19.6, 63.5, .5, [], 1); wall(-0.6, 42, 0, 42, .5, [], 1); wall(19, 42, 19.6, 42, .5, [], 1);
  wall(-0.6, 63.5, 19.6, 63.5, .5, [[1.2, 17.8, 'g']], 1);

  /* ---------- floors ---------- */
  const oak = tex.oak(), carpet = tex.carpet(), tile = tex.tile(), conc = tex.concrete();
  function floor(x, z, w, d, set, rep, o = {}) {
    const t = repeated(set, w / rep, d / rep);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial(Object.assign({ ...t, roughness: .8 }, o)));
    // world-aligned UVs so textures line up between rooms
    const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / w, (uv.getY(i) * d - z - d) / d);
    m.rotation.x = -Math.PI / 2; m.position.set(x + w / 2, .01, z + d / 2); m.receiveShadow = true; scene.add(m); return m;
  }
  const woodO = { roughness: 1, color: 0xffffff, normalScale: new THREE.Vector2(.6, .6) };
  floor(0, 0, 12.8, 42, oak, 8, woodO);
  floor(12.8, 37.2, 6.2, 4.8, oak, 8, woodO);
  const carpO = { roughness: 1, normalScale: new THREE.Vector2(.5, .5) };
  floor(12.8, 0, 12.7, 10.5, carpet, 3, carpO); floor(12.8, 10.5, 6.2, 5.5, carpet, 3, carpO); floor(12.8, 26.7, 12.7, 10.5, carpet, 3, carpO);
  const tileO = { roughness: 1, normalScale: new THREE.Vector2(.5, .5) };
  floor(19, 10.5, 6.5, 7.8, tile, 4, tileO); floor(12.8, 18.3, 12.7, 8.4, tile, 4, tileO); floor(12.8, 16, 6.2, 2.3, tile, 4, tileO);
  floor(-0.6, 42, 20.2, 21.5, conc, 8, { color: 0xd8d6d0, roughness: .9 }); floor(3, -6, 9, 6, conc, 6, { roughness: .95 }); floor(19, 37.2, 6.5, 4.8, conc, 6, { roughness: .95 });

  // slab edge / foundation so the dollhouse reads as a solid model
  const slab = box(scene, 27, .6, 65, 12.5, -.6, 31.2, mat(0x8c857c, { roughness: 1 })); slab.castShadow = false;

  /* ---------- outdoors ---------- */
  const grass = repeated(tex.grass(), 30, 30);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(160, 64), new THREE.MeshStandardMaterial({ ...grass, color: 0xa3ad92, roughness: 1, normalScale: new THREE.Vector2(.8, .8) }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(12, -.62, 30); ground.receiveShadow = true; outdoor.add(ground);
  const pathM = mat(0xb7b0a5, { roughness: .95 });
  box(outdoor, 6.5, .06, 16, 19 + 3.25, -.6, 45, pathM).castShadow = false;    // front walk
  box(outdoor, 17, .05, 18, 9.5, -.6, 72.5, mat(0x5d5c5a, { roughness: .9 })).castShadow = false; // driveway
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
  for (const [x, z, s] of [[-14, 8, 1.3], [-12, 30, 1.1], [-16, 52, 1.4], [38, 6, 1.2], [40, 28, 1.5], [36, 56, 1.1], [4, -22, 1.2], [22, -20, 1.4], [-8, -14, 1], [33, -10, 1]]) tree(x, z, s);
  for (const [x, z] of [[1.5, -2], [13.2, -1.6], [17, -1.4], [24, -1.6], [27, 4], [27, 14], [27, 24], [27, 34], [-2, 10], [-2, 24], [-2, 36], [23.5, 43.5]]) shrub(x, z);
  // fence around the patio
  const fenceM = wood(0x8a6d50, .2);
  for (let x = 0; x <= 25.5; x += .55) box(outdoor, .45, 5, .12, x, -.6, -8, fenceM).castShadow = true;
  for (const x of [-.2, 25.7]) box(outdoor, .12, 5, 8, x, -.6, -4, fenceM);
  // patio chairs & table so the slider looks out onto something
  const patM = metal(0x2b2b2b, .5);
  { const g = sub(outdoor, 7.5, 0, -3.2); cyl(g, 1.3, 1.3, .08, 0, 2.3, 0, patM); cyl(g, .07, .07, 2.3, 0, 0, 0, patM);
    for (const a of [0, 2.1, 4.2]) { const c = sub(g, Math.cos(a) * 2.1, 0, Math.sin(a) * 2.1, -a - Math.PI / 2); rbox(c, 1.5, .15, 1.4, 0, 1.4, 0, patM, .03); rbox(c, 1.5, 1.4, .12, 0, 1.5, -.65, patM, .03); for (const [lx, lz] of [[-.65, -.6], [.65, -.6], [-.65, .6], [.65, .6]]) box(c, .08, 1.4, .08, lx, 0, lz, patM); }
    sph(g, .9, 0, 7.6, 0, mat(0xe7dcc8, { roughness: .9, side: THREE.DoubleSide })).scale.set(2.6, .35, 2.6); cyl(g, .04, .04, 5.4, 0, 2.3, 0, patM); }

  /* ---------- ceiling ---------- */
  const ceilM = mat(0xf7f4ee, { roughness: .95, side: THREE.BackSide, emissive: 0x4a4744 });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(26.5, 64.5), ceilM); ceil.rotation.x = -Math.PI / 2; ceil.position.set(12.4, H, 31); ceiling.add(ceil);

  /* ---------- fixtures ---------- */
  const f = fixtures;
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
    const lb = rbox(g, w * .6, .25, .25, 0, 6.85, -.8, mat(0xfff8ec, { emissive: 0xfff0d6, emissiveIntensity: .25 }), .08); lb.userData.vanityLight = 1;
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
    const bowl = sph(g, .32, 0, -1.25, 0, mat(0xfff7e8, { emissive: 0xfff0d6, emissiveIntensity: .1 })); bowl.scale.y = .5; bowl.userData.down = 1;
  }
  // recessed lights
  for (const [x, z] of [[3, 29], [9, 29], [3, 34], [9, 34], [3, 22], [9, 22], [6, 4], [16, 39.5], [19, 32], [22, 14], [19, 22]]) {
    const m = cyl(ceiling, .3, .3, .03, x, H - .03, z, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: .2 }), 24);
    m.userData.down = 1; downlights.push([x, z]);
  }
  fixtures.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  solids.push([0, 27.8, 2.2, 37], [5, 29.5, 8.5, 35], [5.3, 39.6, 10, 42], [22.9, 18.5, 25.5, 23.5], [12.8, 18.3, 17.4, 20.1], [13, 16.2, 18.7, 18.3]);

  /* ---------- labels ---------- */
  const labels = new THREE.Group(); scene.add(labels);
  for (const r of ROOMS) {
    const w = r.s || 6, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
    const g = cv.getContext('2d'); g.font = '600 92px "DM Sans", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(35,26,21,.62)'; g.fillText(r.n, 512, 100);
    const tt = new THREE.CanvasTexture(cv); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 192 / 1024), new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(r.x, .06, r.z); m.renderOrder = 2; labels.add(m);
  }

  /* ---------- bagua overlay ---------- */
  const bagua = new THREE.Group(); bagua.visible = false; scene.add(bagua);
  const ZW = 25.5 / 3, ZD = 42 / 3;
  ZONES.forEach(([n, e, c], i) => {
    const col = i % 3, row = i / 3 | 0;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ZW - .15, ZD - .15), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .32, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(col * ZW + ZW / 2, .08, row * ZD + ZD / 2); m.renderOrder = 1; bagua.add(m);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 320; const g = cv.getContext('2d'); g.textAlign = 'center';
    g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 14; g.font = '700 108px "DM Sans", sans-serif'; g.strokeText(n, 512, 140); g.fillText(n, 512, 140);
    g.font = '500 76px "DM Sans", sans-serif'; g.strokeText(e, 512, 256); g.fillText(e, 512, 256);
    const tt = new THREE.CanvasTexture(cv); tt.colorSpace = THREE.SRGBColorSpace;
    const l = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.9), new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false, toneMapped: false }));
    l.rotation.x = -Math.PI / 2; l.position.set(col * ZW + ZW / 2, .1, row * ZD + ZD / 2); l.renderOrder = 3; bagua.add(l);
  });

  /* ---------- low walls ---------- */
  function setCut(cut) {
    for (const p of pieces) {
      const y1 = Math.min(p.y1, cut ?? H);
      p.m.visible = y1 > p.y0 + .01;
      if (p.m.visible) { p.m.scale.y = y1 - p.y0; p.m.position.y = (p.y0 + y1) / 2; }
    }
    for (const d of decor) d.visible = !cut || d.userData.top <= cut + .01;
    // fixtures that sit wholly above the cut (wall cabinets, high shelves, hanging clothes) are hidden too
    if (!fixtures.userData.minY) { fixtures.updateMatrixWorld(true); fixtures.traverse(o => { if (o.isMesh) o.userData.minY = new THREE.Box3().setFromObject(o).min.y; }); fixtures.userData.minY = 1; }
    fixtures.traverse(o => { if (o.isMesh) o.visible = !cut || o.userData.minY < cut || o.userData.pendant; });
  }

  return { walls, fixtures, ceiling, outdoor, labels, bagua, solids, segs, ground, setCut, downlights };
}

export const ZONES = [['Wealth', 'Wood · purple', 0x7b4fa0], ['Fame', 'Fire · red', 0xc8402f], ['Relationships', 'Earth · pink', 0xe48aa0], ['Family', 'Wood · green', 0x3f8a4a], ['Health', 'Earth · yellow', 0xd4a73c], ['Children', 'Metal · white', 0xbfc3c9], ['Knowledge', 'Earth · blue', 0x3d6fb0], ['Career', 'Water · black', 0x20354a], ['Helpful people', 'Metal · grey', 0x8d8f95]];
export const zoneOf = (x, z) => x < 0 || x > 25.5 || z < 0 || z > 42 ? -1 : Math.min(2, x / (25.5 / 3) | 0) + 3 * Math.min(2, z / 14 | 0);
