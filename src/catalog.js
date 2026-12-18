// Furniture catalog: high quality procedural models built from the shared kit (units = feet).
// Local frame: origin = centre of footprint on the floor, +y up, item FRONT faces +z.
import {
  THREE, rnd, rbox, box, cyl, sph, cone, torus, lathe, tube, cushion, leaf, sub, glow,
  fabric, wood, lacquer, metal, chrome, plastic, leather, ceramic, glass, mirror, screen, glowMat, plantLeaf, mat,
} from './kit.js';

export const CATS = ['Living', 'Bedroom', 'Office', 'Dining', 'Storage', 'Lighting', 'Decor', 'Feng shui', 'Pets', 'Garage'];

/* ---------- helpers ---------- */
const PI = Math.PI;
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
const fin = (...a) => a.map(([n, c]) => ({ n, c }));
const BLK = 0x1f1f21, DW = 0x2e231d, LW = 0xc39a63;

// disc facing +z, centred at (x,y,z)
function disc(g, r, x, y, z, m, t = .02, seg = 40) { const k = cyl(g, r, r, t, x, y - t / 2, z, m, seg); k.rotation.x = PI / 2; return k; }
// cylinder lying along x, centred at (x,y,z)
function cylX(g, r, len, x, y, z, m, seg = 24) { const k = cyl(g, r, r, len, x, y - len / 2, z, m, seg); k.rotation.z = PI / 2; return k; }
// cylinder lying along z, centred at (x,y,z)
function cylZ(g, r, len, x, y, z, m, seg = 12) { const k = cyl(g, r, r, len, x, y - len / 2, z, m, seg); k.rotation.x = PI / 2; return k; }
const tilt = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
const handle = (g, x, y, z, w = .4, m = metal(0xb8bcc2, .3)) => rbox(g, w, .05, .06, x, y - .025, z, m, .02);
// leaf with explicit direction: az = heading (y rot), up = pitch upward
function lf(g, r, x, y, z, az, up, m) { const k = leaf(g, r, x, y, z, m); k.rotation.order = 'YXZ'; k.rotation.set(-up, az, 0); return k; }
// drawer front with inset panel and handle
function drawer(g, x, y, w, h, z, W, Wd, hm) {
  rbox(g, w, h, .05, x, y, z, W, .02);
  rbox(g, w - .28, h - .2, .02, x, y + .1, z + .03, Wd, .01);
  handle(g, x, y + h / 2 + .02, z + .08, Math.min(.5, w * .3), hm);
}

/* ---------- upholstery ---------- */
function sofa(g, w, d, f, { arm = .7, pillows = 2 } = {}) {
  const F = fabric(f), FD = fabric(shade(f, .94)), lm = wood(0x3a2a1e, .4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .075, .045, .35, sx * (w / 2 - .3), 0, sz * (d / 2 - .3), lm, 12);
  rbox(g, w, .8, d, 0, .3, 0, FD, .1);
  rbox(g, w, 2.6, .75, 0, .3, -d / 2 + .375, F, .18);
  for (const s of [-1, 1]) rbox(g, arm, 1.4, d, s * (w / 2 - arm / 2), .3, 0, F, .18);
  const iw = w - arm * 2, n = Math.max(1, Math.round(iw / 2.2)), cw = iw / n;
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + cw * (i + .5);
    cushion(g, cw - .04, .55, d - .7, x, 1.1, .4, F);
    tilt(rbox(g, cw - .06, 1.2, .5, x, 1.6, -d / 2 + 1.0, F, .2), -.14);
  }
  const p1 = mix(f, 0xffffff, .45), p2 = mix(f, 0x000000, .4);
  if (pillows >= 1) tilt(cushion(g, .95, .95, .3, -(iw / 2 - .55), 1.7, -d / 2 + 1.35, fabric(p1)), -.35, .35, .08);
  if (pillows >= 2) tilt(cushion(g, .85, .85, .28, iw / 2 - .5, 1.7, -d / 2 + 1.35, fabric(p2)), -.3, -.4, -.08);
}

function dChair(g, x, z, ry, W, fab) {
  const c = sub(g, x, 0, z, ry), M = wood(W, .5);
  for (const sx of [-1, 1]) {
    cyl(c, .065, .04, 1.2, sx * .52, 0, .5, M, 10);
    rbox(c, .09, 2.8, .09, sx * .52, 0, -.52, M, .03);
  }
  rbox(c, 1.2, .14, 1.15, 0, 1.2, 0, M, .03);
  rbox(c, 1.12, .2, 1.05, 0, 1.34, .02, fabric(fab), .07);
  rbox(c, 1.08, .06, .06, 0, .55, .5, M, .02); rbox(c, 1.08, .06, .06, 0, .55, -.52, M, .02);
  rbox(c, 1.15, .22, .07, 0, 2.5, -.52, M, .03);
  tilt(rbox(c, 1.0, .85, .08, 0, 1.6, -.5, fabric(fab), .05), -.08);
  return c;
}

function bedBuild(g, w, f) {
  const W = wood(0x2a2420, .4), F = fabric(f), FH = fabric(shade(f, .8));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .12, .08, .5, sx * (w / 2 - .2), 0, sz * 3.3, W, 12);
  rbox(g, w, .7, 6.9, 0, .5, .1, W, .05);
  rbox(g, w, 3.9, .4, 0, 0, -3.4, FH, .1);
  for (let i = -2; i <= 2; i++) rbox(g, .04, 3.0, .03, i * (w / 6), .6, -3.18, fabric(shade(f, .65)), .01);
  rbox(g, w + .02, .5, .5, 0, 3.4, -3.4, W, .08);
  rbox(g, w - .2, .75, 6.5, 0, 1.15, .25, fabric(0xf2efe9), .15);
  rbox(g, w - .15, .32, 4.7, 0, 1.78, 1.15, F, .14);
  for (const s of [-1, 1]) rbox(g, .14, 1.05, 4.6, s * (w / 2 - .07), 1.0, 1.1, F, .06);
  rbox(g, w - .1, .28, 1.0, 0, 1.85, -1.1, fabric(shade(f, 1.12)), .1);
  rbox(g, w - .9, .16, 1.5, 0, 2.05, 2.5, fabric(mix(f, 0xd9b36a, .55)), .06);
  const n = w > 6 ? 3 : 2, pw = (w - .6) / n;
  for (let i = 0; i < n; i++) tilt(cushion(g, pw - .1, .5, 1.4, -w / 2 + .3 + pw * (i + .5), 2.0, -2.5, fabric(0xf6f3ee)), -.3);
  tilt(cushion(g, 1.0, 1.0, .3, -w / 4, 2.1, -1.55, fabric(mix(f, 0x000000, .35))), -.5, .2, .1);
  tilt(cushion(g, 1.0, 1.0, .3, w / 4, 2.1, -1.55, fabric(mix(f, 0xd9b36a, .5))), -.5, -.2, -.1);
}

function carBuild(g, c) {
  const P = mat(c, { metalness: .45, roughness: .28 }), DK = plastic(0x15171a, .6), GL = mat(0x1b2229, { metalness: .3, roughness: .1 });
  const light = mat(0xfff6d8, { emissive: 0xc9bd96, emissiveIntensity: .6, roughness: .2 }), red = mat(0xb01020, { emissive: 0x7a0610, emissiveIntensity: .6, roughness: .3 });
  rbox(g, 5.9, 1.9, 14.3, 0, .55, 0, P, .45);
  rbox(g, 5.5, .32, 4.2, 0, 2.3, 5.0, P, .16);
  rbox(g, 5.4, .32, 3.4, 0, 2.3, -5.6, P, .16);
  rbox(g, 5.3, 1.45, 7.3, 0, 2.4, -.9, GL, .55);
  rbox(g, 5.2, .2, 5.6, 0, 3.8, -.9, P, .08);
  for (const s of [-1, 1]) for (const z of [-3.9, 1.9]) rbox(g, .14, 1.5, .24, s * 2.52, 2.35, z, P, .05);
  for (const s of [-1, 1]) for (const z of [-1.2, 1.4]) rbox(g, .03, 1.35, .05, s * 2.95, 1.0, z, DK, .01);
  rbox(g, 5.6, .55, .35, 0, .5, 7.2, DK, .1); rbox(g, 5.6, .55, .35, 0, .5, -7.2, DK, .1);
  rbox(g, 2.4, .5, .12, 0, 1.3, 7.2, DK, .06);
  rbox(g, 1.3, .4, .06, 0, .55, 7.38, 0xe8e8e8, .03); rbox(g, 1.3, .4, .06, 0, .55, -7.38, 0xe8e8e8, .03);
  for (const s of [-1, 1]) {
    rbox(g, 1.2, .4, .16, s * 2.1, 1.85, 7.15, light, .12);
    rbox(g, 1.3, .35, .14, s * 2.05, 1.9, -7.15, red, .1);
    rbox(g, .5, .3, .28, s * 2.95, 2.7, 1.9, P, .1);
    for (const z of [-4.6, 4.4]) {
      cylX(g, 1.05, .8, s * 2.7, 1.05, z, plastic(0x111214, .8), 28);
      cylX(g, .66, .82, s * 2.7, 1.05, z, chrome(), 24);
      cylX(g, .14, .86, s * 2.7, 1.05, z, DK, 12);
      for (let i = 0; i < 5; i++) { const sp = rbox(g, .84, .09, .5, s * 2.7, 1.05, z, DK, .02); sp.rotation.x = i * PI * 2 / 5; sp.position.set(s * 2.7, 1.05, z); }
    }
  }
}

function tv(g, w, h, y, zc, t) {
  rbox(g, w, h, t, 0, y, zc, plastic(0x111214, .5), .03);
  rbox(g, w - .14, h - .14, .02, 0, y + .07, zc + t / 2, screen(), .01);
  rbox(g, .3, .02, .02, 0, y + .035, zc + t / 2 + .01, mat(0xaaaaaa), .005);
}

function wireShelf(g, W, M) {
  for (let y = .4, i = 0; i < 5; y += 1.35, i++) {
    rbox(g, 3, .05, .05, 0, y, .65, M, .015); rbox(g, 3, .05, .05, 0, y, -.65, M, .015);
    for (let k = 0; k < 6; k++) { const x = -1.3 + k * .52; cylZ(g, .015, 1.3, x, y + .02, 0, M, 6); }
  }
}

/* ---------- catalog ---------- */
export const T = {
  sectional: { n: 'Sectional with chaise', c: 'Living', w: 9.5, d: 5.5, finishes: fin(['Grey', 0x86888c], ['Oatmeal', 0xcfc4b0], ['Navy', 0x2f3f5c], ['Sage', 0x8a9c85]),
    b(g, f) {
      const F = fabric(f), FD = fabric(shade(f, .94)), lm = wood(0x3a2a1e, .4);
      for (const [x, z] of [[-4.5, -2.5], [4.5, -2.5], [-4.5, .1], [1.8, 2.5], [4.5, 2.5], [0, -2.5]]) cyl(g, .08, .05, .35, x, 0, z, lm, 12);
      rbox(g, 9.5, .8, 3, 0, .3, -1.25, FD, .1); rbox(g, 3.2, .8, 2.5, 3.15, .3, 1.5, FD, .1);
      rbox(g, 9.5, 2.6, .75, 0, .3, -2.375, F, .18);
      rbox(g, .7, 1.4, 3, -4.4, .3, -1.25, F, .18);
      const cw = 8.8 / 3;
      for (let i = 0; i < 3; i++) cushion(g, cw - .05, .55, 2.3, -4.05 + cw * (i + .5), 1.1, -.8, F);
      cushion(g, 3.1, .55, 2.4, 3.15, 1.1, 1.5, F);
      for (let i = 0; i < 4; i++) tilt(rbox(g, 2.1, 1.2, .5, -4.05 + 2.2 * (i + .5), 1.6, -1.95, F, .2), -.14);
      tilt(cushion(g, 1.0, 1.0, .3, -3.6, 1.7, -1.5, fabric(mix(f, 0xffffff, .45))), -.35, .35, .08);
      tilt(cushion(g, .9, .9, .3, -1.9, 1.7, -1.5, fabric(0x9fbfa0)), -.35, -.2, .1);
      tilt(cushion(g, .95, .95, .3, 3.6, 1.7, -1.5, fabric(0x6b88b4)), -.35, -.3, -.08);
      tilt(cushion(g, .9, .9, .3, 4.1, 1.72, 1.9, fabric(mix(f, 0x000000, .4))), -.5, -.4, .2);
      tilt(rbox(g, 1.5, .1, 1.7, 3.0, 1.62, 1.4, fabric(0xc9a15a), .05), 0, .15, 0);
    } },
  sofa: { n: 'Sofa', c: 'Living', w: 7, d: 3, finishes: fin(['Grey', 0x86888c], ['Oatmeal', 0xcfc4b0], ['Navy', 0x2f3f5c], ['Moss', 0x6e7f5a], ['Terracotta', 0xb2674a]), b(g, f) { sofa(g, 7, 3, f); } },
  loveseat: { n: 'Loveseat', c: 'Living', w: 5, d: 3, finishes: fin(['Grey', 0x86888c], ['Oatmeal', 0xcfc4b0], ['Navy', 0x2f3f5c], ['Moss', 0x6e7f5a]), b(g, f) { sofa(g, 5, 3, f); } },
  futon: { n: 'Futon', c: 'Bedroom', w: 6.5, d: 3, finishes: fin(['Charcoal', 0x707276], ['Beige', 0xc9bfae], ['Blue', 0x4a6a8f]),
    b(g, f) {
      const W = wood(BLK, .4), F = fabric(f);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .07, .05, .3, sx * 3.0, 0, sz * 1.3, W, 10);
      rbox(g, 6.5, .35, 3, 0, .3, 0, W, .05);
      for (const s of [-1, 1]) rbox(g, .3, 1.35, 3, s * 3.1, .3, 0, W, .06);
      rbox(g, 6.0, .65, 2.8, 0, .65, .05, F, .2);
      tilt(rbox(g, 5.9, 1.7, .6, 0, 1.0, -1.1, F, .22), -.18);
      rbox(g, 5.95, .04, 2.78, 0, 1.2, .05, fabric(shade(f, .85)), .01);
      tilt(cushion(g, 1.0, 1.0, .3, -2.2, 1.6, -.6, fabric(mix(f, 0xffffff, .5))), -.5, .3, .05);
    } },
  armchair: { n: 'Armchair', c: 'Living', w: 3, d: 3, finishes: fin(['Taupe', 0x9b8f80], ['Grey', 0x86888c], ['Navy', 0x2f3f5c], ['Moss', 0x6e7f5a]), b(g, f) { sofa(g, 3, 3, f, { arm: .6, pillows: 1 }); } },
  ottoman: { n: 'Ottoman', c: 'Living', w: 4, d: 3, surf: 1.45, finishes: fin(['Grey', 0x86888c], ['Oatmeal', 0xcfc4b0], ['Navy', 0x2f3f5c]),
    b(g, f) {
      const F = fabric(f);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .08, .05, .25, sx * 1.7, 0, sz * 1.2, wood(0x3a2a1e, .4), 10);
      rbox(g, 4, 1.2, 3, 0, .25, 0, F, .22);
      rbox(g, 4.02, .05, 3.02, 0, .8, 0, fabric(shade(f, .8)), .02);
      for (const x of [-1.2, 0, 1.2]) for (const z of [-.7, .7]) sph(g, .06, x, 1.45, z, fabric(shade(f, .75)), 10);
    } },
  coffee: { n: 'Coffee table', c: 'Living', w: 4, d: 2, surf: 1.5, finishes: fin(['Oak', LW], ['Walnut', 0x5a3d2b], ['White oak', 0xd9c7a6], ['Black', 0x2a2a2c]),
    b(g, f) {
      const W = wood(f), L = metal(0x1f1f21, .4);
      rbox(g, 4, .12, 2, 0, 1.38, 0, W, .05);
      rbox(g, 3.5, .14, 1.5, 0, 1.2, 0, wood(shade(f, .8)), .02);
      rbox(g, 3.6, .06, 1.7, 0, .42, 0, W, .03);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .07, .045, 1.38, sx * 1.8, 0, sz * .85, L, 12);
      for (const s of [-1, 1]) rbox(g, .05, .5, 1.7, s * 1.8, .4, 0, L, .015);
      rbox(g, .9, .06, .6, -.9, 1.5, .1, ceramic(0xf2efe8), .02);
      rbox(g, .7, .1, .5, 1.1, 1.5, -.1, fabric(0x9a6a50), .02);
    } },
  tv_stand: { n: 'TV stand (light wood)', c: 'Living', w: 5.5, d: 1.5, surf: 2, finishes: fin(['Light oak', LW], ['Walnut', 0x5a3d2b], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), Wd = wood(shade(f, .62)), M = metal(0xb8bcc2, .3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .07, .045, .3, sx * 2.5, 0, sz * .6, wood(0x2a2018, .4), 10);
      rbox(g, 5.3, 1.6, 1.45, 0, .3, 0, W, .04);
      rbox(g, 5.5, .12, 1.5, 0, 1.88, 0, W, .05);
      for (const x of [-1.78, 0, 1.78]) { rbox(g, 1.65, 1.35, .05, x, .42, .74, Wd, .03); rbox(g, 1.4, 1.1, .02, x, .55, .78, W, .015); sph(g, .05, x + (x > 0 ? -.6 : .6), 1.05, .82, M, 10); }
    } },
  tv_65: { n: 'TV 65"', c: 'Living', w: 4.8, d: .9, stack: 1, finishes: fin(['Black', 0x111214]),
    b(g) { tv(g, 4.8, 2.75, .28, 0, .14); rbox(g, 1.4, .06, .8, 0, 0, 0, plastic(0x111214, .4), .03); rbox(g, .3, .4, .1, 0, .06, -.04, plastic(0x111214, .4), .03); } },
  tv_55: { n: 'TV 55"', c: 'Bedroom', w: 4.1, d: .8, stack: 1, finishes: fin(['Black', 0x111214]),
    b(g) { tv(g, 4.1, 2.35, .28, 0, .14); rbox(g, 1.2, .06, .7, 0, 0, 0, plastic(0x111214, .4), .03); rbox(g, .3, .4, .1, 0, .06, -.04, plastic(0x111214, .4), .03); } },
  bookshelf: { n: 'Bookshelf', c: 'Living', w: 2.6, d: 1.1, finishes: fin(['Light oak', LW], ['Walnut', 0x5a3d2b], ['White', 0xe8e6e0], ['Black', 0x2a2a2c]),
    b(g, f) {
      const W = wood(f), cols = [0x8c2f2f, 0x2f4f8c, 0xd8c7a0, 0x3c6b47, 0x222222, 0xb57a2c, 0x6a3d7a, 0xa04a30].map(c => mat(c, { roughness: .7 }));
      rbox(g, 2.5, 5.3, .05, 0, .1, -.5, wood(shade(f, .8)), .01);
      for (const s of [-1, 1]) rbox(g, .09, 5.4, 1.1, s * 1.255, 0, 0, W, .015);
      rbox(g, 2.62, .1, 1.1, 0, 5.3, 0, W, .03); rbox(g, 2.5, .2, 1.0, 0, .0, 0, W, .01);
      for (const y of [.2, 1.3, 2.4, 3.5, 4.6]) {
        rbox(g, 2.5, .08, 1.05, 0, y, 0, W, .01);
        let x = -1.15; const end = y === 3.5 ? .3 : 1.05;
        while (x < end) {
          const w = .1 + (rnd() * 4 | 0) * .03, h = .65 + (rnd() * 6 | 0) * .06;
          box(g, w, h, .7, x + w / 2, y + .08, .05, cols[rnd() * cols.length | 0]); x += w + .008;
        }
        if (y === 3.5) { tilt(box(g, .11, .75, .7, x + .2, y + .08, .05, cols[2]), 0, 0, -.25); lathe(g, [[0, 0], [.16, 0], [.22, .25], [.1, .6], [.09, .7], [0, .7]], .75, y + .08, .05, ceramic(0x4a6a8f)); }
      }
    } },
  cube_shelf: { n: 'Cube shelf', c: 'Living', w: 2.5, d: 1.1, surf: 2.6, finishes: fin(['Light oak', LW], ['White', 0xe8e6e0], ['Walnut', 0x5a3d2b]),
    b(g, f) {
      const W = wood(f);
      rbox(g, 2.4, 2.5, .05, 0, .1, -.52, wood(shade(f, .8)), .01);
      for (const s of [-1, 1]) rbox(g, .1, 2.6, 1.1, s * 1.2, 0, 0, W, .02);
      rbox(g, 2.5, .1, 1.1, 0, 2.5, 0, W, .03); rbox(g, 2.3, .1, 1.05, 0, .1, 0, W, .01); rbox(g, 2.3, .1, 1.05, 0, 1.25, 0, W, .01); rbox(g, .1, 2.5, 1.05, 0, .1, 0, W, .01);
      rbox(g, 2.5, .1, 1.0, 0, 0, 0, wood(shade(f, .7)), .01);
      rbox(g, .95, .8, .85, -.58, .2, .05, fabric(0xa88c5e), .12); rbox(g, .9, .06, .8, -.58, 1.0, .05, fabric(0x8a7048), .03);
      for (let i = 0; i < 4; i++) box(g, .7, .12, .6, .58 + (i % 2 ? .04 : 0), .2 + i * .13, .05, mat([0x2f4f8c, 0x8c2f2f, 0xd8c7a0, 0x3c6b47][i], { roughness: .7 }));
      lathe(g, [[0, 0], [.18, 0], [.26, .3], [.12, .7], [.1, .8], [0, .8]], -.58, 1.35, .05, ceramic(0xe9e2d4));
      rbox(g, .8, .55, .7, .58, 1.35, .05, fabric(0xd9d2c5), .05);
    } },
  cat_tree: { n: 'Cat tree', c: 'Pets', w: 2, d: 1.7, finishes: fin(['Grey', 0x8a8a8e], ['Beige', 0xc9b99a], ['Brown', 0x7a5a42]),
    b(g, f) {
      const C = fabric(f), D = fabric(shade(f, .72)), S = mat(0xd4bb88, { roughness: .95 });
      rbox(g, 2, .25, 1.7, 0, 0, 0, C, .06);
      rbox(g, 1.2, 1.2, 1.1, -.35, .25, 0, C, .1);
      disc(g, .3, -.35, .85, .56, 0x15110f, .03);
      rbox(g, 1.5, .15, 1.3, -.3, 1.45, 0, D, .05);
      cyl(g, .18, .18, 3.2, .6, .25, .4, S); cyl(g, .18, .18, 4.6, .6, .25, -.45, S);
      cyl(g, .16, .16, 1.45, -.55, 1.6, .2, S);
      rbox(g, 1.4, .15, 1.2, .25, 3.4, .2, C, .05);
      rbox(g, 1.1, .15, 1.0, -.45, 3.05, .2, D, .05);
      cyl(g, .55, .55, .18, .5, 4.85, -.4, C, 24); torus(g, .52, .07, .5, 5.03, -.4, D);
      tube(g, [[-.9, 3.0, .6], [-.9, 2.5, .6]], .01, 0x333333); sph(g, .12, -.9, 2.4, .6, mat(0xd85a3a), 12);
      for (const z of [.2, -.25, .65]) cylX(g, .02, .6, 0, .15, z, S, 6);
    } },
  floor_lamp: { n: 'Floor lamp', c: 'Lighting', w: 1.3, d: 1.3, light: 5.7, finishes: fin(['Black', BLK], ['Brass', 0xb08d4a], ['White', 0xe8e6e0], ['Nickel', 0xb8bcc2]),
    b(g, f) {
      const M = metal(f, .35);
      lathe(g, [[0, 0], [.5, 0], [.55, .04], [.5, .1], [.1, .15], [0, .15]], 0, 0, 0, M);
      cyl(g, .035, .04, 4.7, 0, .12, 0, M, 12);
      for (const [s, y, t] of [[1, 4.55, .3], [-1, 3.95, .3]]) {
        tube(g, [[0, y - .5, 0], [s * .08, y - .2, 0], [s * .18, y, 0]], .028, M);
        const sh = lathe(g, [[.1, 0], [.14, .06], [.27, .6], [.27, .62], [.26, .62]], s * .18, y, 0, glowMat(0xf4ead8, 0xffc57a), 36);
        sh.rotation.z = -s * t; glow(sh);
        sph(g, .05, s * .18, y, 0, M, 8);
      }
    } },
  table_lamp: { n: 'Table lamp', c: 'Lighting', w: .9, d: .9, stack: 1, light: 1.6, finishes: fin(['Cream', 0xe9e2d4], ['Sage', 0x8fa38a], ['Navy', 0x2f4468], ['Black', BLK]),
    b(g, f) {
      lathe(g, [[0, 0], [.22, 0], [.3, .1], [.34, .35], [.24, .6], [.08, .76], [.07, .9], [0, .9]], 0, 0, 0, ceramic(f));
      cyl(g, .06, .06, .12, 0, .88, 0, metal(0xb08d4a, .3), 12);
      glow(lathe(g, [[.42, 0], [.3, .62]], 0, .95, 0, glowMat(0xf3e6cc, 0xffc57a), 40));
      sph(g, .05, 0, 1.6, 0, metal(0xb08d4a, .3), 10);
    } },
  xmas_tree: { n: 'Christmas tree', c: 'Decor', w: 3.5, d: 3.5, light: 4, warm: .55, finishes: fin(['Evergreen', 0x1f5a2c], ['Frosted', 0x4a7a63], ['Dark pine', 0x17402a]),
    b(g, f) {
      const N1 = mat(f, { roughness: .95 }), N2 = mat(shade(f, .8), { roughness: .95 });
      cyl(g, .35, .4, .3, 0, 0, 0, metal(0xa01c24, .4), 20); cyl(g, .15, .15, .9, 0, .3, 0, wood(0x5a3a20, .2), 10);
      const tiers = [];
      for (let i = 0; i < 5; i++) { const y0 = .7 + i * 1.1, h = 1.9 + (i < 2 ? .1 : 0), r = 1.7 - i * .28; tiers.push([y0, h, r]); cone(g, r, h, 0, y0, 0, i % 2 ? N2 : N1, 40); }
      const cols = [0xc0242b, 0xe9e6dc, 0xd8b04a, 0x2f6fb3];
      for (let i = 0; i < 30; i++) {
        const [y0, h, r] = tiers[i % 5], u = .12 + rnd() * .55, a = rnd() * 6.283, rr = r * (1 - u) + .02;
        sph(g, .1, Math.cos(a) * rr, y0 + u * h, Math.sin(a) * rr, mat(cols[i % 4], { metalness: .7, roughness: .2 }), 12);
      }
      const gm = [glowMat(0xfff4d6, 0xffc870), glowMat(0xffd9d9, 0xff4a3a), glowMat(0xd9ecff, 0x4aa0ff), glowMat(0xfff4d6, 0xffc870)];
      for (let i = 0; i < 44; i++) {
        const [y0, h, r] = tiers[i % 5], u = .08 + rnd() * .7, a = rnd() * 6.283, rr = r * (1 - u) + .03;
        glow(sph(g, .05, Math.cos(a) * rr, y0 + u * h, Math.sin(a) * rr, gm[i % 4], 8), 1.6);
      }
      const st = glow(sph(g, .22, 0, 7.1, 0, glowMat(0xf5e6a0, 0xffe08a), 12), 1.8); st.scale.set(1, 1.3, .4);
      for (const [x, z, w, h, c, rc] of [[1.1, 1.15, .5, .4, 0xb02a30, 0xe9e6dc], [-1.15, 1.0, .45, .35, 0x2f6fb3, 0xd8b04a], [.1, 1.4, .35, .3, 0xe9e6dc, 0xb02a30]]) {
        rbox(g, w, h, w, x, 0, z, mat(c, { roughness: .5 }), .02); rbox(g, w + .02, h + .02, .07, x, 0, z, mat(rc), .01); rbox(g, .07, h + .02, w + .02, x, 0, z, mat(rc), .01);
      }
    } },
  plant_tall: { n: 'Tall plant', c: 'Feng shui', w: 1.5, d: 1.5, plant: 1, finishes: fin(['Cream pot', 0xd9d2c5], ['Terracotta', 0xb9563d], ['Charcoal', 0x3a3d42]),
    b(g, f) {
      lathe(g, [[0, 0], [.3, 0], [.42, .1], [.52, 1.1], [.56, 1.15], [.5, 1.15], [.46, 1.0], [0, 1.0]], 0, 0, 0, ceramic(f));
      cyl(g, .46, .46, .03, 0, .98, 0, mat(0x2a1f17, { roughness: 1 }), 20);
      const S = wood(0x6b4a2e, .2), L = [plantLeaf(0x4f8f43), plantLeaf(0x3c7a3e), plantLeaf(0x5f9c4f)];
      tube(g, [[0, 1.0, 0], [.06, 2.0, .03], [-.05, 3.1, -.03], [0, 4.3, 0]], .05, S);
      for (let i = 0; i < 26; i++) {
        const t = i / 26, y = 1.9 + t * 2.7, a = i * 2.4, r = .1 + Math.sin(t * 3.1) * .25 + rnd() * .05;
        tube(g, [[0, y - .15, 0], [Math.cos(a) * r * .6, y - .05, Math.sin(a) * r * .6], [Math.cos(a) * r, y, Math.sin(a) * r]], .014, S);
        lf(g, .24 + rnd() * .08, Math.cos(a) * r, y + .02, Math.sin(a) * r, a, -.1 + rnd() * .6, L[i % 3]);
      }
      lf(g, .26, 0, 4.4, 0, .5, 1.1, L[0]);
    } },
  plant_small: { n: 'Small plant', c: 'Feng shui', w: .9, d: .9, stack: 1, plant: 1, finishes: fin(['Terracotta', 0xb9563d], ['White', 0xe9e6e0], ['Slate', 0x5a6068]),
    b(g, f) {
      lathe(g, [[0, 0], [.2, 0], [.27, .06], [.32, .55], [.34, .6], [.29, .6], [.27, .5], [0, .5]], 0, 0, 0, ceramic(f));
      const L = [plantLeaf(0x4f8f43), plantLeaf(0x3c7a3e), plantLeaf(0x6aa857)];
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4, r = .05 + (i % 4) * .05, up = .2 + (i % 3) * .3;
        lf(g, .17 + rnd() * .05, Math.cos(a) * r, .62 + (i % 5) * .07, Math.sin(a) * r, a, up, L[i % 3]);
      }
    } },
  mirror: { n: 'Round mirror (wall)', c: 'Feng shui', w: 2.6, d: .2, wall: 1, finishes: fin(['Brass', 0xb08d4a], ['Black', BLK], ['Walnut', 0x5a3d2b], ['White', 0xe8e6e0]),
    b(g, f) {
      const fm = mat(f, { metalness: .8, roughness: .3 });
      const ring = torus(g, 1.2, .08, 0, 5, -.04, fm); ring.rotation.set(0, 0, 0);
      disc(g, 1.2, 0, 5, -.07, plastic(0x2a2a2c, .8), .06);
      disc(g, 1.16, 0, 5, -.02, mirror(), .03, 64);
      disc(g, 1.22, 0, 5, -.09, fm, .02, 48);
      cyl(g, .04, .04, .12, 0, 6.18, -.06, fm, 8);
    } },
  fountain: { n: 'Tabletop fountain', c: 'Feng shui', w: 1.2, d: 1.2, stack: 1, finishes: fin(['Slate', 0x5d6670], ['Sand', 0xb9ab92], ['Charcoal', 0x3a3d42]),
    b(g, f) {
      const S = mat(f, { roughness: .85 });
      lathe(g, [[0, 0], [.46, 0], [.58, .18], [.58, .36], [.5, .36], [0, .3]], 0, 0, 0, S);
      cyl(g, .5, .5, .03, 0, .31, 0, mat(0x6fa8c8, { metalness: .2, roughness: .05, transparent: true, opacity: .8 }), 32);
      for (let i = 0; i < 7; i++) { const a = i * .9 + .3, k = sph(g, .08 + (i % 3) * .02, Math.cos(a) * .4, .34, Math.sin(a) * .4, mat(shade(f, 1.3 - i * .06), { roughness: .7 }), 10); k.scale.y = .6; }
      for (const [r, y, x, z] of [[.28, .5, 0, 0], [.2, .8, .02, 0], [.14, 1.05, 0, .02]]) { const k = sph(g, r, x, y, z, S, 16); k.scale.set(1, .75, 1); }
      cyl(g, .018, .018, .5, 0, .7, .0, mat(0x9fd0e8, { transparent: true, opacity: .55, roughness: .05 }), 8);
      const v = mat(0x8fc4de, { transparent: true, opacity: .45, roughness: .05 });
      for (const a of [0, 2.1, 4.2]) tube(g, [[0, 1.12, 0], [Math.cos(a) * .12, 1.05, Math.sin(a) * .12], [Math.cos(a) * .2, .85, Math.sin(a) * .2]], .012, v);
    } },
  rug: { n: 'Area rug 8×5', c: 'Decor', w: 8, d: 5, flat: 1, finishes: fin(['Cream', 0xd8cfc0], ['Grey', 0xb4b4b0], ['Blue', 0x7a93ae], ['Rust', 0xb5755a]),
    b(g, f) {
      rbox(g, 8, .04, 5, 0, 0, 0, fabric(f), .015).castShadow = false;
      rbox(g, 7.4, .045, 4.4, 0, 0, 0, fabric(shade(f, .8)), .012).castShadow = false;
      rbox(g, 7.0, .05, 4.0, 0, 0, 0, fabric(mix(f, 0xffffff, .2)), .01).castShadow = false;
      rbox(g, 6.2, .055, 3.2, 0, 0, 0, fabric(shade(f, .9)), .01).castShadow = false;
      for (const s of [-1, 1]) { rbox(g, .12, .035, 5, s * 4.0, 0, 0, fabric(shade(f, 1.15)), .01).castShadow = false; }
    } },
  rug_round: { n: 'Round rug', c: 'Decor', w: 5, d: 5, flat: 1, finishes: fin(['Blush', 0xe3b9c0], ['Cream', 0xd8cfc0], ['Sage', 0xa9b8a0], ['Charcoal', 0x55585c]),
    b(g, f) {
      cyl(g, 2.5, 2.5, .04, 0, 0, 0, fabric(f), 64).castShadow = false;
      cyl(g, 2.15, 2.15, .045, 0, 0, 0, fabric(shade(f, .82)), 64).castShadow = false;
      cyl(g, 1.8, 1.8, .05, 0, 0, 0, fabric(mix(f, 0xffffff, .25)), 64).castShadow = false;
      cyl(g, 1.0, 1.0, .055, 0, 0, 0, fabric(shade(f, .88)), 48).castShadow = false;
    } },
  desk_L: { n: 'L-desk with monitors', c: 'Office', w: 5.5, d: 4.5, surf: 2.5, finishes: fin(['Charcoal', 0x4a4a4c], ['Oak', LW], ['Walnut', 0x5a3d2b], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), M = metal(0x2a2a2c, .4), BKP = plastic(0x151618, .4);
      rbox(g, 5.5, .1, 2.2, 0, 2.4, -1.15, W, .04); rbox(g, 1.9, .1, 2.2, -1.8, 2.4, 1.05, W, .04);
      for (const [x, z] of [[-2.65, -2.15], [-2.65, .1], [-.95, .1], [-2.65, 2.1], [-.95, 2.1]]) cyl(g, .05, .05, 2.4, x, 0, z, M, 10);
      rbox(g, 1.5, .05, 2.1, -1.8, 2.2, 1.05, W, .02); rbox(g, 3.9, .12, .05, -.7, 1.4, -2.1, wood(shade(f, .8)), .01);
      rbox(g, 1.4, 2.4, 1.9, 2.0, 0, -1.15, wood(shade(f, .9)), .03);
      for (let i = 0; i < 3; i++) { rbox(g, 1.3, .7, .04, 2.0, .1 + i * .76, -.19, W, .02); handle(g, 2.0, .6 + i * .76, -.14, .5, metal(0xb8bcc2, .3)); }
      rbox(g, 3.2, .01, 1.1, -.2, 2.5, -.5, mat(0x1a1b1d, { roughness: .9 }), .005);
      for (const [x, ry] of [[-1.05, .18], [.95, -.18]]) {
        const m = sub(g, x, 2.5, -1.8, ry);
        rbox(m, .9, .05, .5, 0, 0, 0, M, .02); rbox(m, .14, .65, .08, 0, .05, -.12, M, .03);
        rbox(m, 1.95, 1.1, .08, 0, .55, 0, BKP, .04); rbox(m, 1.85, 1.0, .02, 0, .6, .045, screen(0x2b5fae, .6), .01);
      }
      rbox(g, 1.3, .05, .45, -.2, 2.5, -.5, mat(0x222224, { roughness: .5 }), .03);
      rbox(g, 1.2, .01, .35, -.2, 2.555, -.5, mat(0x18c6c0, { emissive: 0x18c6c0, emissiveIntensity: .6 }), .004);
      rbox(g, .14, .06, .22, 1.0, 2.5, -.5, mat(0x222224, { roughness: .4 }), .03);
      lathe(g, [[0, 0], [.12, 0], [.14, .3], [.12, .32], [0, .3]], 2.3, 2.5, -1.9, ceramic(0xe9e2d4));
      lathe(g, [[0, 0], [.2, 0], [.2, .04], [0, .04]], -2.3, 2.5, -2.0, metal(0x2a2a2c), 24);
      rbox(g, .06, .8, .06, -2.3, 2.54, -2.0, M, .02); rbox(g, .6, .12, .22, -2.2, 3.3, -2.0, M, .05);
    } },
  pc_tower: { n: 'Gaming PC', c: 'Office', w: .8, d: 1.6, stack: 1, finishes: fin(['Black', 0x1c1c20], ['White', 0xe8e6e0]),
    b(g, f) {
      const C = lacquer(f, .35), rgb = [0xff3a7a, 0x3b8bff, 0x3bffa0];
      rbox(g, .8, 1.6, 1.6, 0, 0, 0, C, .05);
      rbox(g, .02, 1.4, 1.4, .41, .1, 0, glass(0x101018, .55), .01);
      rbox(g, .5, .08, 1.2, .1, .15, 0, mat(0x2a2c30, { metalness: .6, roughness: .4 }), .02);
      for (let i = 0; i < 3; i++) {
        const ring = torus(g, .26, .035, .38, .45 + i * .45 + .1, .52, mat(rgb[i], { emissive: rgb[i], emissiveIntensity: .9 })); ring.rotation.set(0, PI / 2, 0);
        const hub = cylX(g, .06, .03, .38, .55 + i * .45, .52, plastic(0x111114), 12);
      }
      rbox(g, .5, .12, 1.0, .1, 1.35, -.15, mat(0x3b2bd6, { emissive: 0x3b2bd6, emissiveIntensity: .5 }), .03);
      rbox(g, .02, .08, 1.3, .43, 1.45, 0, mat(0xff3a7a, { emissive: 0xff3a7a, emissiveIntensity: 1 }), .01);
      sph(g, .04, -.2, .0, .78, mat(0x3bffa0, { emissive: 0x3bffa0, emissiveIntensity: 1 }), 8);
      for (const z of [-.6, .6]) cyl(g, .05, .07, .04, 0, -.0, z, plastic(0x111114), 8);
    } },
  office_chair: { n: 'Office chair', c: 'Office', w: 2.1, d: 2.1, finishes: fin(['Charcoal', 0x2a2a2c], ['Grey', 0x6d7075], ['Blue', 0x3a5a86]),
    b(g, f) {
      const F = fabric(f), B = plastic(0x151618, .5), M = metal(0x555a60, .3);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.2566, leg = rbox(g, 1.0, .1, .14, Math.cos(a) * .5, .3, Math.sin(a) * .5, B, .04); leg.rotation.y = -a;
        sph(g, .1, Math.cos(a) * .95, .14, Math.sin(a) * .95, B, 10);
      }
      cyl(g, .07, .07, 1.0, 0, .38, 0, chrome(), 12); cyl(g, .12, .08, .3, 0, 1.15, 0, B, 12);
      rbox(g, 1.5, .18, 1.4, 0, 1.4, 0, B, .06);
      cushion(g, 1.7, .35, 1.65, 0, 1.5, .02, F);
      tube(g, [[0, 1.4, -.2], [0, 1.6, -.7], [0, 2.2, -.8]], .05, B);
      tilt(rbox(g, 1.55, 2.1, .25, 0, 1.9, -.8, F, .12), -.1);
      tilt(rbox(g, 1.2, .6, .12, 0, 2.2, -.65, fabric(shade(f, .8)), .05), -.1);
      tilt(rbox(g, .9, .5, .2, 0, 3.8, -.9, F, .1), -.1);
      for (const s of [-1, 1]) { rbox(g, .08, .8, .08, s * .88, 1.6, -.3, B, .02); rbox(g, .2, .1, .9, s * .88, 2.4, -.1, plastic(0x0e0e10, .7), .04); }
    } },
  piano: { n: 'Digital piano + bench', c: 'Office', w: 4.6, d: 2.4, finishes: fin(['Black', 0x151518], ['White', 0xe8e6e0], ['Walnut', 0x5a3d2b]),
    b(g, f) {
      const B = lacquer(f, .3), K = lacquer(0xf4f1ea, .25), BK = lacquer(0x0e0e10, .3), M = metal(0xb8bcc2, .3);
      for (const s of [-1, 1]) rbox(g, .14, 2.35, 1.15, s * 2.23, 0, -.62, B, .03);
      rbox(g, 4.3, .3, 1.0, 0, 2.2, -.55, B, .03);
      rbox(g, 4.5, .5, .4, 0, 2.5, -.9, B, .05);
      rbox(g, 4.3, .06, 1.0, 0, 1.0, -.62, wood(shade(f, .7), .3), .02);
      for (let i = 0; i < 21; i++) rbox(g, .17, .08, .65, -1.9 + i * .19, 2.5, -.4, K, .015);
      for (let i = 0; i < 20; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) rbox(g, .1, .1, .4, -1.9 + i * .19 + .095, 2.56, -.52, BK, .015);
      rbox(g, .9, .3, .02, -1.5, 2.65, -.69, screen(0x2a6aaa, .8), .01);
      for (let i = 0; i < 3; i++) cyl(g, .07, .07, .06, -.7 + i * .25, 2.99, -.8, M, 12);
      for (let i = 0; i < 6; i++) rbox(g, .02, .22, .02, 1.2 + i * .12, 2.6, -.69, plastic(0x050505), .005);
      tilt(rbox(g, 2.6, .85, .04, 0, 3.0, -1.0, B, .02), -.22);
      rbox(g, 2.6, .05, .14, 0, 3.0, -.92, B, .02);
      for (const x of [-.4, 0, .4]) rbox(g, .22, .06, .45, x, .05, -.2, M, .02);
      cylZ(g, .03, .6, 0, .6, -.5, M, 8);
      for (const s of [-1, 1]) cyl(g, .07, .05, 1.5, s * 1.35, 0, .7, wood(0x1a1816, .3), 10);
      rbox(g, 3.0, .14, 1.0, 0, 1.45, .68, B, .04);
      cushion(g, 2.9, .28, .95, 0, 1.55, .68, leather(0x2a2a2d));
    } },
  guitar: { n: 'Guitar on stand', c: 'Office', w: 1.2, d: .8, finishes: fin(['Black', 0x222226], ['Natural', 0xc89850], ['Sunburst', 0x8a2e1c]),
    b(g, f) {
      const GB = lacquer(f, .25), D = wood(0x2a1f18, .3), M = metal(0xb8bcc2, .3);
      cyl(g, .03, .03, .55, 0, 0, 0, metal(0x222), 8);
      for (const a of [0, 2.1, 4.2]) { const l = rbox(g, .75, .05, .08, Math.cos(a) * .3, 0, Math.sin(a) * .3, plastic(0x151515), .02); l.rotation.y = -a; }
      rbox(g, .5, .05, .1, 0, .55, 0, plastic(0x151515), .02);
      const lo = sph(g, .5, 0, 1.05, 0, GB, 32); lo.scale.set(1, 1.0, .28);
      const up = sph(g, .38, 0, 1.75, 0, GB, 32); up.scale.set(1, 1, .28);
      const wa = sph(g, .3, 0, 1.45, 0, GB, 24); wa.scale.set(1, 1.2, .28);
      disc(g, .15, 0, 1.4, .142, 0x0a0a0a, .01, 24);
      rbox(g, .26, .06, .04, 0, .85, .145, D, .01);
      rbox(g, .15, 2.1, .08, 0, 1.9, 0, wood(0x4a3220, .3), .02);
      rbox(g, .13, 1.5, .02, 0, 2.1, .045, D, .005);
      for (const x of [-.03, 0, .03]) box(g, .006, 2.6, .006, x, .85, .15, M);
      rbox(g, .24, .55, .06, 0, 3.55, -.01, GB, .04);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cylX(g, .02, .06, s * .14, 3.4 + i * .15, -.01, M, 6);
    } },
  bed_queen: { n: 'Queen bed', c: 'Bedroom', w: 5.3, d: 7.2, finishes: fin(['Grey', 0x7c8088], ['Navy', 0x2f4468], ['Sage', 0x8fa38a], ['Blush', 0xd6b3ae], ['Cream', 0xe3dccd]), b(g, f) { bedBuild(g, 5.3, f); } },
  bed_king: { n: 'King bed', c: 'Bedroom', w: 6.7, d: 7.2, finishes: fin(['Grey', 0x7c8088], ['Navy', 0x2f4468], ['Sage', 0x8fa38a], ['Blush', 0xd6b3ae], ['Cream', 0xe3dccd]), b(g, f) { bedBuild(g, 6.7, f); } },
  nightstand: { n: 'Nightstand', c: 'Bedroom', w: 1.8, d: 1.5, surf: 2.1, finishes: fin(['Black', BLK], ['Walnut', 0x5a3d2b], ['Oak', LW], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), Wd = wood(shade(f, .85)), M = metal(0xb8bcc2, .3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .07, .04, .45, sx * .75, 0, sz * .6, W, 10);
      rbox(g, 1.7, 1.55, 1.4, 0, .45, 0, W, .04);
      rbox(g, 1.8, .1, 1.5, 0, 2.0, 0, W, .04);
      rbox(g, 1.5, .7, .05, 0, 1.2, .72, Wd, .02); rbox(g, 1.3, .5, .02, 0, 1.3, .76, W, .01); handle(g, 0, 1.6, .8, .45, M);
      rbox(g, 1.5, .6, .05, 0, .55, .72, Wd, .02); rbox(g, 1.3, .4, .02, 0, .65, .76, W, .01); handle(g, 0, 1.1, .8, .45, M);
    } },
  dresser: { n: 'Dresser', c: 'Bedroom', w: 5, d: 1.6, surf: 2.8, finishes: fin(['Dark brown', DW], ['Walnut', 0x5a3d2b], ['Oak', LW], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), Wd = wood(shade(f, .8)), M = metal(0xb8bcc2, .3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .1, .06, .35, sx * 2.3, 0, sz * .65, W, 10);
      rbox(g, 4.9, 2.35, 1.55, 0, .35, 0, W, .04);
      rbox(g, 5, .12, 1.6, 0, 2.68, 0, W, .05);
      for (let r = 0; r < 3; r++) for (const x of [-1.2, 1.2]) drawer(g, x, .45 + r * .74, 2.25, .68, .78, Wd, W, M);
    } },
  tv_console: { n: 'TV console (dark)', c: 'Bedroom', w: 5, d: 1.6, surf: 2.4, finishes: fin(['Dark brown', DW], ['Walnut', 0x5a3d2b], ['Black', 0x1f1f21]),
    b(g, f) {
      const W = wood(f), M = metal(0x222226, .35);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .07, .04, .3, sx * 2.25, 0, sz * .65, W, 10);
      rbox(g, 4.9, .08, 1.5, 0, .3, 0, W, .02); rbox(g, 4.9, 2.0, .06, 0, .3, -.72, W, .01);
      for (const s of [-1, 0, 1]) rbox(g, .08, 2.0, 1.5, s * 2.4, .3, 0, W, .02);
      rbox(g, 5, .1, 1.6, 0, 2.3, 0, W, .04); rbox(g, 4.7, .06, 1.4, 0, 1.3, 0, W, .01);
      for (const x of [-1.2, 1.2]) {
        rbox(g, 2.3, 1.9, .03, x, .35, .78, glass(0x9fb4c0, .3), .01);
        for (const dx of [-1.15, 1.15]) rbox(g, .06, 1.9, .06, x + dx, .35, .78, M, .02);
        rbox(g, 2.3, .06, .06, x, 2.2, .78, M, .02); rbox(g, 2.3, .06, .06, x, .3, .78, M, .02);
        handle(g, x + (x > 0 ? -1.0 : 1.0), 1.25, .84, .3, M).rotation.z = PI / 2;
      }
      rbox(g, 1.2, .18, .9, -1.2, .38, 0, plastic(0x18181a), .03); rbox(g, .9, .1, .8, 1.2, .38, 0, plastic(0x2a2a2c), .03);
      for (let i = 0; i < 4; i++) rbox(g, .9, .1, .7, -1.2, 1.36 + i * .1, 0, fabric([0x8c2f2f, 0x2f4f8c, 0xd8c7a0, 0x3c6b47][i]), .02);
      sph(g, .03, -.95, .5, .5, mat(0x3bff7a, { emissive: 0x3bff7a, emissiveIntensity: 1 }), 6);
    } },
  ladder_shelf: { n: 'Ladder shelf', c: 'Bedroom', w: 2, d: 1.3, finishes: fin(['Black', BLK], ['Walnut', 0x5a3d2b], ['Oak', LW], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), ang = -.089;
      for (const s of [-1, 1]) tilt(rbox(g, .09, 6.05, .1, s * .95, 0, -.003, W, .02), ang).position.set(s * .95, 3.02, -.003);
      for (let i = 0; i < 5; i++) {
        const y = .5 + i * 1.1, dd = .8 - i * .1, zc = .264 - .089 * y;
        rbox(g, 1.8, .07, dd, 0, y, zc, W, .02);
        if (i == 0) { for (let k = 0; k < 3; k++) box(g, .8 - k * .06, .13, .6, -.2, y + .07 + k * .13, zc, mat([0x8c2f2f, 0x2f4f8c, 0xd8c7a0][k], { roughness: .7 })); lathe(g, [[0, 0], [.16, 0], [.2, .3], [.1, .5], [0, .5]], .6, y + .07, zc, ceramic(0xe9e2d4)); }
        if (i == 1) { rbox(g, .5, .5, .45, -.4, y + .07, zc, fabric(0xa88c5e), .08); lathe(g, [[0, 0], [.15, 0], [.2, .22], [0, .22]], .4, y + .07, zc, ceramic(0xb9563d)); for (let k = 0; k < 5; k++) lf(g, .12, .4 + Math.cos(k) * .05, y + .38 + k * .02, zc + Math.sin(k) * .05, k * 1.3, .5, plantLeaf(0x4f8f43)); }
        if (i == 2) { rbox(g, .6, .4, .5, .3, y + .07, zc, ceramic(0x2f6fb3), .05); rbox(g, .7, .45, .04, -.4, y + .07, zc - .1, wood(0xc39a63), .01); }
        if (i == 3) { cyl(g, .1, .1, .35, -.4, y + .07, zc, ceramic(0xd9d2c5), 14); cyl(g, .13, .13, .25, .3, y + .07, zc, ceramic(0xe86aa0), 14); }
      }
    } },
  dog_crate: { n: 'Dog crate', c: 'Pets', w: 3, d: 2, finishes: fin(['Black', 0x1c1c1e], ['White', 0xe8e6e0], ['Silver', 0xa8acb0]),
    b(g, f) {
      const M = mat(f, { metalness: .5, roughness: .4 });
      rbox(g, 2.9, .12, 1.9, 0, .05, 0, plastic(0x2a2a2c), .04);
      cushion(g, 2.6, .25, 1.6, 0, .17, 0, fabric(0x35507a));
      for (const y of [.1, 2.15]) for (const z of [-.97, .97]) rbox(g, 3, .05, .05, 0, y, z, M, .02);
      for (const y of [.1, 2.15]) for (const x of [-1.47, 1.47]) rbox(g, .05, .05, 1.95, x, y, 0, M, .02);
      rbox(g, 3, .05, .05, 0, 1.2, .97, M, .02);
      for (let i = 0; i < 11; i++) { const x = -1.4 + i * .28; for (const z of [-.97, .97]) cyl(g, .014, .014, 2.1, x, .1, z, M, 6); }
      for (let i = 0; i < 6; i++) { const z = -.8 + i * .32; for (const x of [-1.47, 1.47]) cyl(g, .014, .014, 2.1, x, .1, z, M, 6); }
      for (let i = 0; i < 6; i++) cylX(g, .014, 2.9, 0, 2.17, -.9 + i * .36, M, 6);
      rbox(g, .08, .35, .08, 1.2, 1.1, 1.02, plastic(0x555), .02);
    } },
  dog_bed: { n: 'Dog bed', c: 'Pets', w: 3, d: 2.3, finishes: fin(['Taupe', 0x7a6f68], ['Grey', 0x6e7176], ['Navy', 0x34445e], ['Rust', 0xa05a3c]),
    b(g, f) {
      const F = fabric(f);
      const base = cyl(g, 1, 1, .2, 0, 0, 0, F, 48); base.scale.set(1.5, 1, 1.15);
      const pad = cyl(g, .78, .78, .22, 0, .12, 0, fabric(0xcfc3b8), 48); pad.scale.set(1.5, 1, 1.15);
      const rim = torus(g, .74, .26, 0, .3, 0, F); rim.scale.set(1.5, 1.15, 1.0);
    } },
  dining: { n: 'Round dining set', c: 'Dining', w: 5.5, d: 5.5, finishes: fin(['Oak', LW], ['Walnut', 0x5a3d2b], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), Wd = wood(DW, .4);
      cyl(g, 1.75, 1.75, .1, 0, 2.4, 0, W, 64); cyl(g, 1.5, 1.72, .12, 0, 2.28, 0, wood(shade(f, .8)), 64);
      lathe(g, [[0, 0], [.75, 0], [.8, .06], [.5, .15], [.16, .45], [.16, 1.9], [.45, 2.15], [0, 2.15]], 0, .15, 0, Wd);
      cyl(g, .3, .3, .04, 0, .12, 0, Wd, 24);
      lathe(g, [[0, 0], [.35, 0], [.4, .05], [.3, .1], [0, .1]], 0, 2.5, 0, ceramic(0xe9e2d4));
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .78; dChair(g, Math.cos(a) * 2.1, Math.sin(a) * 2.1, -a - PI / 2, DW, 0x8a8d90); }
    } },
  stool: { n: 'Bar stool', c: 'Dining', w: 1.4, d: 1.4, finishes: fin(['Dark leather', 0x3a2e26], ['Black', 0x1c1c1e], ['Tan', 0xb07a4a], ['Grey', 0x7a7d82]),
    b(g, f) {
      const L = leather(f), C = chrome();
      lathe(g, [[0, 0], [.4, 0], [.46, .03], [.4, .08], [.1, .12], [0, .12]], 0, 0, 0, plastic(0x151515, .4));
      cyl(g, .05, .06, 2.1, 0, .1, 0, C, 12);
      torus(g, .42, .025, 0, .9, 0, C);
      for (const a of [0, 2.09, 4.19]) { const s = rbox(g, .42, .04, .04, Math.cos(a) * .21, .9, Math.sin(a) * .21, C, .01); s.rotation.y = -a; }
      lathe(g, [[0, 0], [.4, 0], [.58, .05], [.62, .2], [.5, .28], [0, .3]], 0, 2.2, 0, L, 40);
      tilt(rbox(g, 1.0, .65, .12, 0, 2.55, -.5, L, .05), -.12);
      for (const s of [-1, 1]) cyl(g, .025, .025, .4, s * .4, 2.35, -.5, C, 8);
    } },
  bin: { n: 'Storage tote', c: 'Storage', w: 2, d: 1.5, surf: 1.4, finishes: fin(['Grey', 0x52555a], ['Navy', 0x2f3f5c], ['Green', 0x3c6b47]),
    b(g, f) {
      const B = plastic(f, .4);
      rbox(g, 1.95, 1.22, 1.45, 0, 0, 0, B, .08);
      for (const y of [.3, .65, .95]) rbox(g, 2.0, .05, 1.5, 0, y, 0, plastic(shade(f, .85), .5), .02);
      rbox(g, 2.05, .15, 1.55, 0, 1.25, 0, plastic(0xf2c318, .35), .06);
      for (const x of [-.55, .55]) rbox(g, .3, .22, .06, x, 1.05, .76, plastic(0x1a1a1c), .02);
      for (const s of [-1, 1]) rbox(g, .04, .1, .6, s * 1.03, 1.0, 0, plastic(0x1a1a1c), .02);
    } },
  wire_shelf: { n: 'Wire shelf unit', c: 'Storage', w: 3, d: 1.4, finishes: fin(['Silver', 0xb8bcc2], ['Black', 0x2a2a2c], ['White', 0xe8e6e0]),
    b(g, f) {
      const M = mat(f, { metalness: .75, roughness: .3 });
      for (const x of [-1.45, 1.45]) for (const z of [-.65, .65]) cyl(g, .035, .035, 6, x, 0, z, M, 8);
      wireShelf(g, null, M);
      const cols = [0xb08a5a, 0x6b88b4, 0xd8d2c5];
      for (let i = 0; i < 4; i++) rbox(g, .9 + rnd() * .5, .5 + rnd() * .2, 1.0, -.7 + rnd() * 1.2, .47 + i * 1.35 + .02, 0, fabric(cols[i % 3]), .06);
      for (const x of [-1.45, 1.45]) for (const z of [-.65, .65]) cyl(g, .05, .05, .08, x, 0, z, plastic(0x151515), 8);
    } },
  console: { n: 'Entry console', c: 'Storage', w: 3.5, d: 1.2, surf: 2.6, finishes: fin(['Black', BLK], ['Walnut', 0x5a3d2b], ['Oak', LW], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), M = metal(0xb8bcc2, .3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .07, .04, 2.35, sx * 1.6, 0, sz * .45, W, 12);
      rbox(g, 3.5, .1, 1.2, 0, 2.5, 0, W, .04);
      rbox(g, 3.3, .45, 1.0, 0, 2.05, 0, wood(shade(f, .9)), .03);
      for (const x of [-.8, .8]) { rbox(g, 1.4, .35, .04, x, 2.1, .52, W, .02); sph(g, .05, x, 2.27, .56, M, 8); }
      rbox(g, 3.2, .06, 1.0, 0, .6, 0, W, .03);
      rbox(g, .8, .2, .5, -1.0, .66, 0, fabric(0xa88c5e), .05);
    } },
  trash: { n: 'Trash cart', c: 'Garage', w: 2.2, d: 2.5, finishes: fin(['Dark grey', 0x23272b], ['Green', 0x2f5d3a], ['Blue', 0x24508a]),
    b(g, f) {
      const B = plastic(f, .5), D = plastic(shade(f, .7), .5);
      rbox(g, 2.0, 3.2, 2.2, 0, .2, .02, B, .12);
      rbox(g, 2.2, .2, 2.5, 0, 3.4, 0, D, .08);
      rbox(g, 2.1, .08, .15, 0, 3.58, .95, D, .03);
      for (const y of [1.2, 2.0, 2.8]) rbox(g, 2.05, .06, 2.25, 0, y, .02, D, .03);
      tilt(rbox(g, 1.2, .1, .3, 0, 3.3, -1.18, D, .04), .0);
      for (const s of [-1, 1]) { cylX(g, .3, .2, s * .85, .3, -.95, plastic(0x0c0c0d, .8), 16); cylX(g, .14, .22, s * .85, .3, -.95, metal(0x888, .4), 10); }
      rbox(g, 1.0, .4, .06, 0, 1.7, 1.13, plastic(shade(f, 1.4), .5), .03);
    } },
  car_red: { n: 'Red car', c: 'Garage', w: 6.2, d: 15, finishes: fin(['Red', 0xa21d24], ['Blue', 0x244a8a], ['Black', 0x1b1c1e], ['Silver', 0xaab0b6]), b(g, f) { carBuild(g, f); } },
  car_white: { n: 'White car', c: 'Garage', w: 6.2, d: 15, finishes: fin(['White', 0xf0f0ee], ['Silver', 0xaab0b6], ['Black', 0x1b1c1e], ['Green', 0x2f5d4a]), b(g, f) { carBuild(g, f); } },

  /* ---------- new items ---------- */
  side_table: { n: 'Side table', c: 'Living', w: 1.6, d: 1.6, surf: 1.8, finishes: fin(['Walnut', 0x5a3d2b], ['Oak', LW], ['White', 0xe8e6e0], ['Black', 0x2a2a2c]),
    b(g, f) {
      const W = wood(f), M = metal(0x1f1f21, .4);
      cyl(g, .75, .75, .08, 0, 1.72, 0, W, 48);
      cyl(g, .68, .72, .1, 0, 1.62, 0, wood(shade(f, .8)), 48);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .05, .03, 1.62, sx * .42, 0, sz * .42, M, 10);
      cyl(g, .55, .55, .05, 0, .5, 0, W, 40);
      cyl(g, .22, .22, .06, 0, 1.8, 0, ceramic(0xe9e2d4), 20);
    } },
  accent_chair: { n: 'Accent chair', c: 'Living', w: 2.6, d: 2.6, finishes: fin(['Mustard', 0xc89a3a], ['Teal', 0x2f6f73], ['Blush', 0xd6a9a4], ['Grey', 0x86888c]),
    b(g, f) {
      const F = fabric(f), W = wood(0x6b4a2e, .5);
      for (const [x, z] of [[-.85, .85], [.85, .85], [-.85, -.75], [.85, -.75]]) cyl(g, .07, .04, 1.0, x, 0, z, W, 10);
      rbox(g, 2.1, .35, 2.1, 0, 1.0, .05, fabric(shade(f, .9)), .06);
      cushion(g, 1.95, .5, 1.95, 0, 1.35, .1, F);
      tilt(rbox(g, 2.1, 1.7, .5, 0, 1.4, -.95, F, .22), -.2);
      for (const s of [-1, 1]) { rbox(g, .12, .12, 1.9, s * 1.08, 1.7, .05, W, .04); cyl(g, .05, .04, .75, s * 1.08, 1.0, .85, W, 10); rbox(g, .1, 1.2, .1, s * 1.08, 1.0, -.7, W, .03); }
      tilt(cushion(g, 1.1, .7, .3, .2, 1.85, -.55, fabric(mix(f, 0xffffff, .5))), -.4, .3, .05);
    } },
  bench: { n: 'Upholstered bench', c: 'Bedroom', w: 4, d: 1.5, surf: 1.65, finishes: fin(['Oatmeal', 0xcfc4b0], ['Grey', 0x86888c], ['Navy', 0x2f3f5c], ['Blush', 0xd6b3ae]),
    b(g, f) {
      const W = wood(0x3a2a1e, .4);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .08, .05, 1.0, sx * 1.7, 0, sz * .55, W, 10);
      rbox(g, 3.8, .2, 1.4, 0, .95, 0, W, .03);
      cushion(g, 4, .55, 1.5, 0, 1.1, 0, fabric(f));
      for (let i = -1; i <= 1; i++) sph(g, .045, i * 1.0, 1.65, 0, fabric(shade(f, .7)), 8);
    } },
  pouf: { n: 'Knit pouf', c: 'Living', w: 1.6, d: 1.6, surf: 1.1, finishes: fin(['Cream', 0xe3dccd], ['Grey', 0x86888c], ['Mustard', 0xc89a3a], ['Blush', 0xd6b3ae]),
    b(g, f) {
      const F = fabric(f), R = fabric(shade(f, .88));
      lathe(g, [[0, 0], [.6, 0], [.72, .1], [.74, .45], [.7, .9], [.5, 1.08], [0, 1.1]], 0, 0, 0, F, 40);
      for (const [y, r] of [[.25, .735], [.45, .745], [.65, .735], [.85, .7]]) torus(g, r, .035, 0, y, 0, R);
      sph(g, .06, 0, 1.1, 0, R, 8);
    } },
  dining_rect: { n: 'Dining table + 6 chairs', c: 'Dining', w: 7.2, d: 5.4, finishes: fin(['Oak', LW], ['Walnut', 0x5a3d2b], ['White', 0xe8e6e0]),
    b(g, f) {
      const W = wood(f), Wd = wood(shade(f, .75));
      rbox(g, 6.6, .12, 3.0, 0, 2.38, 0, W, .05);
      rbox(g, 6.2, .2, 2.6, 0, 2.18, 0, Wd, .03);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, .13, .08, 2.2, sx * 2.9, 0, sz * 1.2, W, 14);
      rbox(g, 5.8, .1, .1, 0, .7, 0, Wd, .02);
      rbox(g, 3.2, .02, 1.0, 0, 2.5, 0, fabric(0xd9d2c5), .005);
      lathe(g, [[0, 0], [.2, 0], [.4, .12], [.45, .3], [.0, .3]], 0, 2.52, 0, ceramic(0xe9e2d4));
      for (const x of [-1.7, 1.7]) { cyl(g, .05, .05, .35, x, 2.52, 0, ceramic(0xe9e2d4), 10); }
      for (let i = 0; i < 3; i++) {
        const x = -1.9 + i * 1.9;
        dChair(g, x, 1.95, PI, DW, 0x8a8d90); dChair(g, x, -1.95, 0, DW, 0x8a8d90);
      }
    } },
  wall_art: { n: 'Wall art', c: 'Decor', w: 3, d: .15, wall: 1, finishes: fin(['Black frame', BLK], ['Oak frame', LW], ['White frame', 0xe8e6e0], ['Gold frame', 0xb08d4a]),
    b(g, f) {
      const W = f === BLK || f === 0xb08d4a ? mat(f, { metalness: f === 0xb08d4a ? .8 : 0, roughness: .4 }) : wood(f), z = -.075;
      rbox(g, 3, 2.2, .1, 0, 3.9, z, W, .03);
      rbox(g, 2.76, 1.96, .02, 0, 4.02, z + .06, mat(0xf4f0e6, { roughness: .9 }), .005);
      rbox(g, 2.2, 1.4, .015, 0, 4.3, z + .075, mat(0xe9dcc4, { roughness: .9 }), .005);
      disc(g, .38, .2, 5.0, z + .09, mat(0xd9633b, { roughness: .8 }), .01);
      rbox(g, 2.2, .35, .02, 0, 4.0, z + .09, mat(0x8a9c85, { roughness: .8 }), .004);
      rbox(g, 2.2, .35, .02, 0, 3.65, z + .095, mat(0x3f5a73, { roughness: .8 }), .004);
      rbox(g, 1.5, .08, .02, -.35, 4.4, z + .1, mat(0xc89a3a, { roughness: .6 }), .004);
    } },
  tv_wall: { n: 'TV 65" wall-mounted', c: 'Living', w: 4.8, d: .2, wall: 1, finishes: fin(['Black', 0x111214]),
    b(g) {
      rbox(g, 1.2, 1.0, .04, 0, 4.0, -.08, metal(0x2a2a2c, .5), .01);
      tv(g, 4.8, 2.75, 3.0, -.01, .12);
    } },
  plant_monstera: { n: 'Monstera', c: 'Feng shui', w: 2.2, d: 2.2, plant: 1, finishes: fin(['White pot', 0xe9e6e0], ['Terracotta', 0xb9563d], ['Charcoal', 0x3a3d42]),
    b(g, f) {
      lathe(g, [[0, 0], [.35, 0], [.5, .1], [.62, 1.0], [.66, 1.05], [.6, 1.05], [.56, .92], [0, .92]], 0, 0, 0, ceramic(f));
      cyl(g, .56, .56, .03, 0, .9, 0, mat(0x2a1f17, { roughness: 1 }), 20);
      const S = mat(0x5f8a45, { roughness: .6 }), L = [plantLeaf(0x2f7a3a), plantLeaf(0x3c8a43), plantLeaf(0x266b33)];
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4 + rnd() * .4, rho = .12 + rnd() * .3, y = 1.8 + (i % 7) * .32 + rnd() * .3, rb = .18;
        const ex = Math.cos(a) * rho, ez = Math.sin(a) * rho;
        tube(g, [[Math.cos(a) * .1, .95, Math.sin(a) * .1], [Math.cos(a) * rb, y * .6, Math.sin(a) * rb], [ex, y, ez]], .025, S);
        lf(g, .38 + rnd() * .1, ex + Math.cos(a) * .2, y + .02, ez + Math.sin(a) * .2, PI / 2 - a + (rnd() - .5) * .6, -.1 + rnd() * .5, L[i % 3]);
      }
    } },
  vase_branches: { n: 'Vase with branches', c: 'Decor', w: .8, d: .8, stack: 1, finishes: fin(['White', 0xe9e6e0], ['Terracotta', 0xb9563d], ['Blue', 0x4a6a8f], ['Black', 0x2a2a2c]),
    b(g, f) {
      lathe(g, [[0, 0], [.2, 0], [.3, .3], [.28, .55], [.14, .95], [.12, 1.1], [.17, 1.2], [.14, 1.2], [.1, 1.12], [0, 1.1]], 0, 0, 0, ceramic(f));
      const B = wood(0x4a3220, .2), bl = [mat(0xf3b6c4, { roughness: .7 }), mat(0xffffff, { roughness: .7 }), plantLeaf(0x6aa857)];
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3, tx = Math.cos(a) * (.1 + (i % 3) * .08), tz = Math.sin(a) * (.1 + (i % 3) * .08), ty = 2.6 + (i % 3) * .5;
        tube(g, [[0, 1.1, 0], [tx * .4, 1.8, tz * .4], [tx, ty, tz]], .013, B);
        for (let k = 0; k < 5; k++) sph(g, .055 + rnd() * .03, tx + (rnd() - .5) * .25, ty - k * .12 + rnd() * .1, tz + (rnd() - .5) * .25, bl[(i + k) % 3], 8);
      }
    } },
  lo_pan: { n: 'Lo pan compass', c: 'Feng shui', w: .9, d: .9, stack: 1, finishes: fin(['Dark wood', 0x4a3220], ['Red lacquer', 0x8a1f1a], ['Gold', 0xb08d4a]),
    b(g, f) {
      const W = f === 0xb08d4a ? metal(f, .3) : lacquer(f, .3);
      rbox(g, .86, .08, .86, 0, 0, 0, W, .03);
      cyl(g, .4, .42, .03, 0, .08, 0, W, 48);
      cyl(g, .38, .38, .015, 0, .11, 0, mat(0xe9dcc4, { roughness: .6 }), 48);
      cyl(g, .3, .3, .015, 0, .125, 0, mat(0xd9a441, { roughness: .4, metalness: .3 }), 48);
      cyl(g, .22, .22, .015, 0, .14, 0, mat(0xb02a30, { roughness: .6 }), 48);
      cyl(g, .15, .15, .015, 0, .155, 0, mat(0xe9dcc4, { roughness: .6 }), 40);
      for (let i = 0; i < 24; i++) { const a = i * PI / 12, t = rbox(g, .015, .012, .06, Math.cos(a) * .34, .125, Math.sin(a) * .34, mat(0x2a1f17), .003); t.rotation.y = -a + PI / 2; }
      cyl(g, .1, .1, .03, 0, .17, 0, glass(0xdfeef4, .35), 24);
      const n = rbox(g, .015, .01, .18, 0, .2, 0, mat(0xb02a30), .003); n.rotation.y = .6;
      cyl(g, .012, .012, .04, 0, .17, 0, metal(0xb08d4a, .3), 6);
    } },
  dog: { n: 'Dog (sitting)', c: 'Pets', w: 1.5, d: 1.9, finishes: fin(['Golden', 0xc8955a], ['Black', 0x2a2a2c], ['Cream', 0xe8dfcc], ['Chocolate', 0x5a3b28]),
    b(g, f) {
      const C = fabric(f), D = fabric(shade(f, .7)), K = mat(0x111111, { roughness: .3 }), PK = mat(0xd98b94, { roughness: .5 });
      for (const s of [-1, 1]) {
        const h = sph(g, .46, s * .3, .48, -.4, C, 20); h.scale.set(.7, 1, 1.1);
        const p = sph(g, .15, s * .3, .1, .15, C, 12); p.scale.set(.8, .5, 1.5);
        cyl(g, .13, .11, 1.3, s * .24, .05, .35, C, 14);
        const pw = sph(g, .15, s * .24, .09, .45, C, 12); pw.scale.set(.95, .5, 1.3);
        const ear = sph(g, .17, s * .3, 2.3, .22, D, 12); ear.scale.set(.35, 1, .6); ear.rotation.z = -s * .3;
        sph(g, .05, s * .15, 2.33, .62, K, 8);
      }
      const body = sph(g, .52, 0, 1.1, -.4, C, 24); body.scale.set(.8, 1.35, .9);
      const chest = sph(g, .42, 0, 1.45, .05, C, 20); chest.scale.set(.95, 1.1, .85);
      const neck = sph(g, .28, 0, 1.9, .15, C, 14); neck.scale.set(1, 1.1, 1);
      const head = sph(g, .36, 0, 2.2, .3, C, 20); head.scale.set(.95, .9, 1);
      const sn = sph(g, .19, 0, 2.1, .65, C, 14); sn.scale.set(.8, .7, 1.3);
      sph(g, .065, 0, 2.17, .87, K, 8);
      const tg = sph(g, .05, 0, 1.97, .8, PK, 8); tg.scale.set(.8, .4, 1.2);
      for (const [x, z, r] of [[.25, -.82, .1], [.45, -.7, .1], [.58, -.5, .08]]) { const t = sph(g, r, x, .1, z, C, 8); t.scale.y = .8; }
    } },
  cat: { n: 'Cat (curled)', c: 'Pets', w: 1.3, d: 1.2, stack: 1, finishes: fin(['Orange', 0xd9893c], ['Grey', 0x8a8d92], ['Black', 0x2a2a2c], ['Cream', 0xe9dcc4]),
    b(g, f) {
      const C = fabric(f), D = fabric(shade(f, .65)), PK = mat(0xd98b94, { roughness: .5 }), K = mat(0x111111);
      const body = sph(g, .5, -.05, .3, -.05, C, 20); body.scale.set(1.15, .6, .95);
      for (let i = 0; i < 4; i++) { const s = sph(g, .12, -.4 + i * .22, .55, -.1 + (i % 2) * .05, D, 8); s.scale.set(.4, .25, 1.4); }
      const head = sph(g, .22, .38, .26, .3, C, 16); head.scale.set(1, .85, 1);
      for (const s of [-1, 1]) { cone(g, .07, .15, .35 + s * .11, .38, .26, C, 4).rotation.z = -s * .15; }
      sph(g, .04, .38, .22, .5, PK, 8);
      for (const s of [-1, 1]) rbox(g, .07, .012, .012, .38 + s * .1, .3, .45, K, .004);
      const tail = torus(g, .5, .08, 0, .08, 0, C, 3.6); tail.rotation.set(PI / 2, 0, .5);
      const paw = sph(g, .09, .5, .1, .4, fabric(0xf2efe8), 8); paw.scale.set(1, .6, 1.3);
    } },
};
