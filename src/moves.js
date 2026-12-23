// Compare two arrangements of the same furniture. Used to glide between layouts and to write the "what to move" list. Pure, runs in Node.
import { roomAt } from './home.js';

// Pair items up: same id first, then the same kind (and name), nearest first. Returns [pairs, only in a, only in b].
export function pair(a, b) {
  const A = new Set(a), B = new Set(b), out = [], take = (p, q) => { out.push([p, q]); A.delete(p); B.delete(q); };
  const ids = new Map(a.filter(i => i.id).map(i => [i.id, i])); for (const q of b) { const p = q.id && ids.get(q.id); if (p && p.t === q.t && A.has(p)) take(p, q); }
  const cand = []; for (const p of A) for (const q of B) if (p.t === q.t) cand.push([p, q, Math.hypot(p.x - q.x, p.z - q.z) + ((p.n || '') === (q.n || '') ? 0 : 50) + ((p.f || 0) === (q.f || 0) ? 0 : 5)]);
  cand.sort((x, y) => x[2] - y[2]); for (const [p, q] of cand) if (A.has(p) && B.has(q)) take(p, q);
  return [out, [...A], [...B]];
}
const turn = (a, b) => Math.abs(((b - a) % 360 + 540) % 360 - 180);
// Plain list of what has to move in real life to get from one arrangement to the other, biggest first.
export function movesList(from, to, T, home) {
  const [pairs, gone, added] = pair(from.filter(i => !i.fix), to.filter(i => !i.fix)), room = i => roomAt(home, i.x, i.z)?.n, name = i => i.n || T[i.t].n, size = i => (i.w || T[i.t].w) * (i.d || T[i.t].d), out = [];
  for (const [p, q] of pairs) {
    const d = Math.hypot(p.x - q.x, p.z - q.z), a = turn(p.r || 0, q.r || 0), r0 = room(p), r1 = room(q); if (d < .4 && a < 10) continue;
    const dir = Math.abs(q.x - p.x) > Math.abs(q.z - p.z) ? (q.x > p.x ? 'right' : 'left') : (q.z > p.z ? 'down' : 'up');
    out.push({ n: name(q), s: [r0 !== r1 && r1 ? `${r0 || 'outside'} → ${r1}` : d >= .4 ? `${d < 1.5 ? 'nudge ' + Math.round(d * 12) + ' in' : Math.round(d) + ' ft'} ${dir} on the plan` : '', a >= 10 ? `turn ${Math.round(a)}°` : ''].filter(Boolean).join(', '), z: size(q), it: q });
  }
  for (const q of added) out.push({ n: name(q), s: `new, goes in ${room(q) || 'the yard'}`, z: size(q), it: q });
  for (const p of gone) out.push({ n: name(p), s: 'not in this layout', z: size(p) });
  return out.sort((x, y) => y.z - x.z);
}
