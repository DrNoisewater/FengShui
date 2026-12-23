// Merge a group of many small meshes into one mesh per material. A couch goes from 25 draw calls to 3, the house from about 1,000 to 60.
import { THREE } from './kit.js';

const v = new THREE.Vector3(), nm = new THREE.Matrix3(), m4 = new THREE.Matrix4();
// tagOf(mesh) -> string: meshes with different tags stay apart (so they can be hidden or lit on their own); null skips the mesh.
export function bake(root, tagOf = () => '') {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), buckets = new Map();
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return; const tag = tagOf(o); if (tag === null) return;
    const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count;
    const parts = Array.isArray(o.material) ? g.groups.map(q => [o.material[q.materialIndex], q.start, Math.min(q.count, n - q.start)]) : [[o.material, 0, n]];
    for (const [mat, start, count] of parts) {
      const k = [mat.uuid, +o.castShadow, +o.receiveShadow, o.renderOrder, o.userData.glow || 0, tag].join('|');
      if (!buckets.has(k)) buckets.set(k, { mat, o, tag, list: [], verts: 0, count: 0 });
      const b = buckets.get(k), whole = !g.index || parts.length === 1;
      b.list.push({ g, start, count, whole, m: m4.clone().multiplyMatrices(inv, o.matrixWorld) }); b.verts += whole && g.index ? g.attributes.position.count : count; b.count += count;
    }
  });
  const out = new THREE.Group();
  for (const b of buckets.values()) {
    const P = new Float32Array(b.verts * 3), N = new Float32Array(b.verts * 3), U = new Float32Array(b.verts * 2), I = b.verts > 65535 ? new Uint32Array(b.count) : new Uint16Array(b.count); let vo = 0, io = 0;
    for (const { g, start, count, whole, m } of b.list) {
      const { position: p, normal: n, uv } = g.attributes, flip = m.determinant() < 0; nm.getNormalMatrix(m);
      const vert = (s, d) => {
        v.fromBufferAttribute(p, s).applyMatrix4(m).toArray(P, d * 3);
        if (n) v.fromBufferAttribute(n, s).applyMatrix3(nm).normalize().toArray(N, d * 3);
        if (uv) { U[d * 2] = uv.getX(s); U[d * 2 + 1] = uv.getY(s); }
      };
      const io0 = io;
      if (g.index && whole) { for (let i = 0; i < p.count; i++) vert(i, vo + i); for (let i = 0; i < count; i++) I[io++] = vo + g.index.getX(start + i); vo += p.count; }
      else for (let i = 0; i < count; i++) { vert(g.index ? g.index.getX(start + i) : start + i, vo); I[io++] = vo++; }
      if (flip) for (let i = io0; i < io; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, b.mat); mesh.castShadow = b.o.castShadow; mesh.receiveShadow = b.o.receiveShadow; mesh.renderOrder = b.o.renderOrder;
    if (b.o.userData.glow) mesh.userData.glow = b.o.userData.glow; mesh.userData.tag = b.tag; out.add(mesh);
  }
  return out;
}
