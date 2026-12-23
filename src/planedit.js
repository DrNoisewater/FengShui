// 2D floor plan editor: trace a picture into rooms, or fix up a guessed plan. The plan is kept in feet the whole time;
// the picture is placed under it by { k: feet per picture pixel, ox, oz }, so setting the size just rescales everything.
import { TYPES, guessType, tidy, edgesOf, autoOpenings, scaleHome, areaOf, boundsOf } from './home.js';
import { wallMask, findRooms, growRoom } from './planscan.js';

const NS = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const r2 = v => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ftin = v => { const i = Math.round(v * 12); return `${i / 12 | 0}' ${i % 12}"`; };
function parseFeet(s) {
  const m = String(s).trim().match(/^(\d+(?:\.\d*)?|\.\d+)(?:(?:\s*(?:'|’|′|ft\.?|feet)\s*|\s+|\s*-\s*)(\d+(?:\.\d+)?)?)?\s*(?:"|”|″|in\.?)?$/i);
  return m ? +m[1] + (+m[2] || 0) / 12 : NaN;
}
const KINDS = [['d', 'Door', 2.7], ['o', 'Wide opening', 5], ['n', 'No wall', 0], ['w', 'Window', 4], ['s', 'Sliding door', 6]];
const HINTS = { rooms: 'Tap inside a room, or drag to draw one. Two fingers move the view.', doors: 'Tap a wall to add a door. Tap a door to change it, drag to slide it.' };

// Runs of wall (edge pieces on the same line joined up), for placing doors.
function wallRuns(rooms) {
  const out = [];
  for (const e of edgesOf(rooms).sort((p, q) => p.hz - q.hz || p.c - q.c || p.a - q.a)) {
    const l = out[out.length - 1];
    if (l && l.hz === e.hz && Math.abs(l.c - e.c) < .1 && e.a - l.b < .1) l.b = Math.max(l.b, e.b); else out.push({ hz: e.hz, c: e.c, a: e.a, b: e.b });
  }
  return out;
}

function loadImage(src, cross) {
  return new Promise((ok, no) => { const i = new Image(); if (cross) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
}
function pixelsOf(img) {
  const f = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * f)); c.height = Math.max(1, Math.round(img.naturalHeight * f));
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return { mask: wallMask(g.getImageData(0, 0, c.width, c.height)), f }; // throws if the site will not let us read it
}

export function openPlanEditor({ home, image, sqft, onSave, onCancel } = {}) {
  if (!document.querySelector('link[data-pe]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./planedit.css', import.meta.url).href; l.dataset.pe = 1; document.head.append(l);
  }
  const src = home || {};
  sqft = +sqft || +src.source?.sqft || 0;
  let nextId = 1;
  let st = { rooms: (src.rooms || []).map(r => ({ ...r, id: nextId++ })), openings: (src.openings || []).map(o => ({ ...o })),
    hand: !!src.openings?.length, sized: !!src.rooms?.length && !src.guessed, k: .05, ox: 0, oz: 0, F: 1, dx: 0, dz: 0 }; // F, dx, dz carry fixtures through rescales
  if (!st.hand) st.openings = autoOpenings(st.rooms);

  const root = document.createElement('div'); root.className = 'pe-root'; root.tabIndex = -1;
  root.innerHTML = `<div class="pe-bar"><button data-a="cancel">Cancel</button><span class="pe-gap"></span>
    <button data-a="undo" aria-label="Undo">↶</button><button data-a="redo" aria-label="Redo">↷</button><button class="pe-go" data-a="save">Build in 3D</button></div>
    <div class="pe-banner" hidden></div>
    <div class="pe-stage"><svg class="pe-svg" xmlns="${NS}"><g class="pe-world"><image class="pe-img" preserveAspectRatio="none"/><g></g><g></g><g></g><g></g></g></svg>
      <div class="pe-hint"></div><div class="pe-toast" hidden></div>
      <div class="pe-panel" hidden><label class="pe-nm" style="grid-column:1/-1">Name<input data-f="n" autocomplete="off"></label>
        <label>Type<select data-f="type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${esc(t.n)}</option>`).join('')}</select></label>
        <button data-a="del" style="align-self:end">Delete</button>
        <label>Width (feet)<input data-f="w" inputmode="text" autocomplete="off"></label><label>Depth (feet)<input data-f="d" autocomplete="off"></label></div>
      <div class="pe-menu" hidden></div>
      <div class="pe-ask" hidden><b>Throw away your changes?</b><button data-a="keep">Keep working</button><button class="pe-go" data-a="quit">Throw away</button></div></div>
    <div class="pe-bar pe-tools"><button data-t="rooms">Rooms</button><button data-t="doors">Doors &amp; windows</button><button data-a="find" hidden>Find rooms for me</button>
      <button data-a="fit">Fit</button><label class="pe-fade" hidden><span>Picture</span><input type="range" min="0" max="1" step=".05" value=".65" aria-label="Fade picture"></label></div>`;
  document.body.append(root);
  const $ = s => root.querySelector(s);
  const svg = $('.pe-svg'), world = $('.pe-world'), [imgEl, roomG, opG, labelG, topG] = world.children;
  const panel = $('.pe-panel'), menu = $('.pe-menu'), ask = $('.pe-ask'), toastEl = $('.pe-toast'), field = k => panel.querySelector(`[data-f=${k}]`);

  let tool = 'rooms', sel = null, selOp = null, pic = null, mask = null, maskF = 1, objURL = null, closed = false;
  const undo = [], redo = [], view = { s: 10, x: 0, y: 0 };
  let raf = 0, zoomed = true, job = null, toastT = 0, userMoved = false;

  /* ---------- drawing ---------- */
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const roomById = id => st.rooms.find(r => r.id === id);
  const frame = fn => { if (fn) job = fn; if (!raf) raf = requestAnimationFrame(flush); };
  function flush() {
    raf = 0; const j = job; job = null; j?.();
    world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.s})`);
    if (zoomed) { zoomed = false; for (const g of root.querySelectorAll('[data-at]')) place(g); drawHandles(); }
  }
  const place = g => { const [x, z] = g.dataset.at.split(','); g.setAttribute('transform', `translate(${x} ${z}) scale(${1 / view.s})`); };
  const setRect = (e, r) => { e.setAttribute('x', r.x0); e.setAttribute('y', r.z0); e.setAttribute('width', r.x1 - r.x0); e.setAttribute('height', r.z1 - r.z0); };
  const setLine = (e, o) => { const p = o.hz ? [o.a, o.c, o.b, o.c] : [o.c, o.a, o.c, o.b]; ['x1', 'y1', 'x2', 'y2'].forEach((k, i) => e.setAttribute(k, p[i])); };
  function labelFor(r) {
    const g = labelG.querySelector(`[data-l="${r.id}"]`); if (!g) return;
    g.dataset.at = `${(r.x0 + r.x1) / 2},${(r.z0 + r.z1) / 2}`; place(g);
    const size = `${ftin(r.x1 - r.x0)} × ${ftin(r.z1 - r.z0)}`, small = (r.x1 - r.x0) * view.s < 96;
    g.innerHTML = `<text class="pe-label"><tspan class="pe-name" x="0" dy="-.2em">${esc(r.n)}</tspan><tspan x="0" dy="1.3em" ${small ? 'font-size="10"' : ''}>${size}</tspan></text>`;
  }
  function drawOpenings() {
    opG.textContent = '';
    st.openings.forEach((o, i) => {
      const line = el('line', { class: `pe-op pe-${o.k}${o === selOp ? ' pe-on' : ''}` }); setLine(line, o); opG.append(line);
      if (tool === 'doors') { const hit = el('line', { class: 'pe-ophit', 'data-o': i }); setLine(hit, o); opG.append(hit); }
      if (o.front) { const g = el('g', { 'data-at': o.hz ? `${(o.a + o.b) / 2},${o.c}` : `${o.c},${(o.a + o.b) / 2}` }); g.innerHTML = '<text class="pe-label pe-name" y="-9">Front door</text>'; place(g); opG.append(g); }
    });
  }
  function drawHandles() {
    topG.querySelector('.pe-handles')?.remove();
    const r = roomById(sel); if (!r || tool !== 'rooms') return;
    const g = el('g', { class: 'pe-handles' });
    // small rooms get their knobs pushed outward, so there is still room to grab the middle
    const s = view.s, px = Math.max(0, 100 - (r.x1 - r.x0) * s) / 2 / s, pz = Math.max(0, 100 - (r.z1 - r.z0) * s) / 2 / s;
    const b = { x0: r.x0 - px, x1: r.x1 + px, z0: r.z0 - pz, z1: r.z1 + pz };
    for (const h of ['x0', 'x1', 'z0', 'z1']) { const l = el('line', { class: 'pe-edge', 'data-h': h }); setLine(l, h[0] === 'z' ? { hz: true, c: b[h], a: r.x0, b: r.x1 } : { hz: false, c: b[h], a: r.z0, b: r.z1 }); g.append(l); }
    for (const [hx, hz] of [['x0', 'z0'], ['x1', 'z0'], ['x0', 'z1'], ['x1', 'z1'], ['x0', ''], ['x1', ''], ['', 'z0'], ['', 'z1']]) {
      const k = el('g', { 'data-at': `${hx ? b[hx] : (r.x0 + r.x1) / 2},${hz ? b[hz] : (r.z0 + r.z1) / 2}`, 'data-h': hx + hz });
      k.innerHTML = `<circle class="pe-hit" r="${hx && hz ? 22 : 18}"/><circle class="pe-knob" r="${hx && hz ? 7 : 5}"/>`; place(k); g.append(k);
    }
    topG.append(g);
  }
  function render() {
    if (sel && !roomById(sel)) sel = null;
    if (selOp && !st.openings.includes(selOp)) selOp = null;
    roomG.textContent = ''; labelG.textContent = '';
    for (const r of st.rooms) {
      const e = el('rect', { class: 'pe-room' + (r.id === sel ? ' pe-sel' : ''), 'data-r': r.id }); setRect(e, r); roomG.append(e);
      labelG.append(el('g', { 'data-l': r.id })); labelFor(r);
    }
    drawOpenings(); drawHandles(); drawPicture(); ui(); frame();
  }
  function drawPicture() {
    if (!pic) return;
    for (const [k, v] of Object.entries({ x: st.ox, y: st.oz, width: pic.naturalWidth * st.k, height: pic.naturalHeight * st.k })) imgEl.setAttribute(k, v);
  }
  function ui() {
    for (const b of root.querySelectorAll('[data-t]')) b.setAttribute('aria-pressed', b.dataset.t === tool);
    $('[data-a=undo]').disabled = !undo.length; $('[data-a=redo]').disabled = !redo.length; $('[data-a=save]').disabled = !st.rooms.length;
    const banner = $('.pe-banner');
    banner.hidden = st.sized || !st.rooms.length;
    banner.textContent = 'Set the size: pick a room and type its real width.' + (sqft ? ' For now it is guessed from the listing.' : '');
    $('.pe-hint').textContent = HINTS[tool];
    const r = roomById(sel);
    panel.hidden = !r || tool !== 'rooms';
    if (r) for (const [k, v] of [['n', r.n], ['type', r.type], ['w', ftin(r.x1 - r.x0)], ['d', ftin(r.z1 - r.z0)]]) if (document.activeElement !== field(k)) field(k).value = v;
    drawMenu();
  }
  function drawMenu() {
    menu.hidden = !selOp || tool !== 'doors'; if (menu.hidden) return;
    menu.innerHTML = KINDS.map(([k, n]) => `<button data-k="${k}" aria-pressed="${selOp.k === k}">${n}</button>`).join('') +
      `<button data-a="front" aria-pressed="${!!selOp.front}" ${'ds'.includes(selOp.k) ? '' : 'hidden'}>Front door</button><button data-a="del">Remove</button>`;
  }
  function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => toastEl.hidden = true, 4000); }

  /* ---------- view ---------- */
  function fit() {
    const w = svg.clientWidth, h = svg.clientHeight;
    let b = st.rooms.length ? boundsOf(st.rooms) : null;
    if (pic) { const p = { x0: st.ox, z0: st.oz, x1: st.ox + pic.naturalWidth * st.k, z1: st.oz + pic.naturalHeight * st.k }; b = b ? boundsOf([b, p]) : p; }
    b ||= { x0: 0, z0: 0, x1: 40, z1: 30 };
    view.s = Math.max(.5, Math.min((w - 24) / (b.x1 - b.x0), (h - 60) / (b.z1 - b.z0)));
    view.x = w / 2 - (b.x0 + b.x1) / 2 * view.s; view.y = h / 2 + 18 - (b.z0 + b.z1) / 2 * view.s;
    zoomed = true; frame();
  }
  function zoomAt(px, py, f) {
    const s = clamp(view.s * f, 1, 300); f = s / view.s;
    view.x = px - (px - view.x) * f; view.y = py - (py - view.y) * f; view.s = s; zoomed = true; userMoved = true; frame();
  }
  const local = e => { const b = svg.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const toWorld = p => ({ x: (p.x - view.x) / view.s, z: (p.y - view.y) / view.s });

  /* ---------- changes, history, scale ---------- */
  const snap = () => JSON.stringify(st);
  function push(before = snap()) { undo.push(before); if (undo.length > 100) undo.shift(); redo.length = 0; }
  function step(from, to) {
    if (!from.length) return;
    const i = selOp ? st.openings.indexOf(selOp) : -1, s = view.s, k = st.F;
    to.push(snap()); st = JSON.parse(from.pop()); selOp = st.openings[i] || null;
    view.s = s * k / st.F; zoomed = true; render();
  }
  function rescale(f) { // the view shrinks as the plan grows, so nothing jumps on screen
    const h = scaleHome({ rooms: st.rooms, openings: st.openings }, f);
    st.rooms = h.rooms; st.openings = h.openings; st.k *= f; st.ox *= f; st.oz *= f; st.F *= f; st.dx *= f; st.dz *= f;
    view.s /= f; zoomed = true;
  }
  function guessScale() { // before any real measurement: the listing's area, or a typical room size
    const a = areaOf(st); if (st.sized || !a) return;
    const typical = st.rooms.length * 150, want = sqft ? (st.rooms.length >= 3 ? sqft : Math.min(sqft, typical)) : typical;
    rescale(Math.sqrt(want / a));
  }
  // Doors follow their room's edge when the person has taken them over.
  function anchors() {
    return st.openings.map(o => {
      const m = (o.a + o.b) / 2;
      for (const r of st.rooms) for (const e of o.hz ? ['z0', 'z1'] : ['x0', 'x1']) {
        const lo = o.hz ? r.x0 : r.z0, hi = o.hz ? r.x1 : r.z1;
        if (Math.abs(r[e] - o.c) < .3 && m > lo && m < hi) return { o, id: r.id, e, off: m - lo, w: o.b - o.a };
      }
      return { o };
    });
  }
  function follow(list) {
    st.openings = list.filter(a => !a.id || roomById(a.id)).map(a => {
      if (a.id) {
        const r = roomById(a.id), lo = a.o.hz ? r.x0 : r.z0, hi = a.o.hz ? r.x1 : r.z1, w = Math.min(a.w, hi - lo);
        const m = clamp(lo + a.off, lo + w / 2, hi - w / 2); a.o.c = r[a.e]; a.o.a = r2(m - w / 2); a.o.b = r2(m + w / 2);
      }
      return a.o;
    });
  }
  function addOpeningsFor(ids) {
    for (const o of autoOpenings(st.rooms)) {
      const m = (o.a + o.b) / 2;
      const mine = st.rooms.some(r => ids.includes(r.id) && (o.hz ? m > r.x0 && m < r.x1 && (Math.abs(r.z0 - o.c) < .3 || Math.abs(r.z1 - o.c) < .3) : m > r.z0 && m < r.z1 && (Math.abs(r.x0 - o.c) < .3 || Math.abs(r.x1 - o.c) < .3)));
      if (mine && !st.openings.some(q => q.hz === o.hz && Math.abs(q.c - o.c) < .3 && q.a < o.b + .3 && q.b > o.a - .3)) { if (st.openings.some(q => q.front)) delete o.front; st.openings.push(o); }
    }
  }
  // call after rooms change: keeps doors right, then redraws
  function settle(at, added) {
    if (!st.hand) st.openings = autoOpenings(st.rooms);
    else { if (at) follow(at); if (added) addOpeningsFor(added); }
    if (added) { guessScale(); if (!st.hand) st.openings = autoOpenings(st.rooms); }
    render();
  }
  const newRoom = b => { const id = nextId++; return { n: 'Room ' + id, type: 'other', x0: r2(b.x0), z0: r2(b.z0), x1: r2(b.x1), z1: r2(b.z1), id }; };
  const boxOf = p => ({ x0: st.ox + p.x0 / maskF * st.k, z0: st.oz + p.y0 / maskF * st.k, x1: st.ox + p.x1 / maskF * st.k, z1: st.oz + p.y1 / maskF * st.k });
  function addRoom(b, at = anchors()) {
    push(); const r = newRoom(b); st.rooms.push(r); sel = r.id; settle(at, [r.id]);
  }
  function deleteSel() {
    if (tool === 'doors' && selOp) { push(); st.hand = true; st.openings = st.openings.filter(o => o !== selOp); selOp = null; render(); }
    else if (tool === 'rooms' && roomById(sel)) {
      push(); const at = anchors(); st.rooms = st.rooms.filter(r => r.id !== sel); sel = null;
      settle(at.filter(a => !a.id || roomById(a.id) || wallRuns(st.rooms).some(w => w.hz === a.o.hz && Math.abs(w.c - a.o.c) < .3 && w.a < a.o.b && w.b > a.o.a)).map(a => a.id && !roomById(a.id) ? { o: a.o } : a));
    }
  }

  // Lines an edge can snap to, from every room not being moved.
  function snapTo(v, axis, skip) {
    let best = null, d = 10 / view.s;
    for (const r of st.rooms) for (const e of [axis + '0', axis + '1']) if (!skip.has(r.id + e) && Math.abs(r[e] - v) < d) { d = Math.abs(r[e] - v); best = r[e]; }
    return best;
  }
  // Edges sharing the dragged wall: same line, spans touching (and whatever touches those).
  function linked(r, e) {
    const axis = e[0], o = axis === 'x' ? 'z' : 'x', set = [{ r, e }];
    for (let i = 0; i < set.length; i++) for (const q of st.rooms) for (const k of [axis + '0', axis + '1']) {
      const a = set[i];
      if (!set.some(s => s.r === q && s.e === k) && !set.some(s => s.r === q) && Math.abs(q[k] - r[e]) < .2 && q[o + '0'] < a.r[o + '1'] - .2 && q[o + '1'] > a.r[o + '0'] + .2) set.push({ r: q, e: k });
    }
    return set;
  }
  const moveEdges = (set, v) => {
    for (const { r, e } of set) v = e[1] === '0' ? Math.min(v, r[e[0] + '1'] - 2) : Math.max(v, r[e[0] + '0'] + 2);
    for (const { r, e } of set) r[e] = r2(v);
    return v;
  };
  const showSnaps = lines => {
    topG.querySelectorAll('.pe-snap').forEach(l => l.remove());
    for (const [axis, v] of lines) { const l = el('line', { class: 'pe-snap' }); setLine(l, { hz: axis === 'z', c: v, a: -2000, b: 2000 }); topG.append(l); }
  };
  const redrawRooms = rooms => { for (const r of rooms) { const e = roomG.querySelector(`[data-r="${r.id}"]`); if (e) setRect(e, r); labelFor(r); } drawHandles(); };

  /* ---------- pointers ---------- */
  const pointers = new Map(); let drag = null, pinch = null, spacing = false;
  function begin(e, p) {
    const t = e.target.closest('[data-h],[data-r],[data-o]'), w = toWorld(p);
    const d = { p, w, last: p, moved: false, mode: 'pan', before: snap() };
    if (e.button === 1 || e.button === 2 || spacing) return d;
    if (t?.dataset.h !== undefined && roomById(sel)) {
      const r = roomById(sel), h = t.dataset.h;
      d.mode = 'size'; d.at = anchors(); d.sets = [h.match(/x./)?.[0], h.match(/z./)?.[0]].filter(Boolean).map(k => ({ k, set: linked(r, k), from: r[k] }));
    } else if (tool === 'doors') {
      if (t?.dataset.o !== undefined) { const o = st.openings[t.dataset.o]; d.mode = 'slide'; d.o = o; d.a = o.a; d.w = o.b - o.a; d.run = wallRuns(st.rooms).find(q => q.hz === o.hz && Math.abs(q.c - o.c) < .3 && q.a < o.b && q.b > o.a); }
    } else if (t?.dataset.r !== undefined) {
      d.id = +t.dataset.r;
      if (d.id === sel) { d.mode = 'move'; d.at = anchors(); d.from = { ...roomById(sel) }; }
    } else d.mode = 'draw';
    return d;
  }
  function move(p) {
    const d = drag; if (!d) return;
    if (!d.moved && Math.hypot(p.x - d.p.x, p.y - d.p.y) < 8) return;
    const first = !d.moved; d.moved = true; const w = toWorld(p);
    if (d.mode === 'pan') { view.x += p.x - d.last.x; view.y += p.y - d.last.y; d.last = p; userMoved = true; return frame(); }
    if (d.mode === 'draw') {
      const axis = (v, a) => snapTo(v, a, new Set()) ?? v;
      const x = [axis(d.w.x, 'x'), axis(w.x, 'x')], z = [axis(d.w.z, 'z'), axis(w.z, 'z')];
      d.box = { x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) };
      return frame(() => { let r = topG.querySelector('.pe-draft'); if (!r) topG.append(r = el('rect', { class: 'pe-draft' })); setRect(r, d.box); });
    }
    if (d.mode === 'size') return frame(() => {
      const lines = [], touched = new Set();
      for (const s of d.sets) {
        const skip = new Set(s.set.map(q => q.r.id + q.e));
        let v = s.from + (s.k[0] === 'x' ? w.x - d.w.x : w.z - d.w.z);
        const to = snapTo(v, s.k[0], skip); v = moveEdges(s.set, to ?? v); if (to === v) lines.push([s.k[0], v]);
        s.set.forEach(q => touched.add(q.r));
      }
      showSnaps(lines); redrawRooms(touched);
    });
    if (d.mode === 'move') return frame(() => {
      const r = roomById(sel), f = d.from, lines = [], skip = new Set(['x0', 'x1', 'z0', 'z1'].map(k => r.id + k));
      for (const [a, delta] of [['x', w.x - d.w.x], ['z', w.z - d.w.z]]) {
        let shift = delta;
        for (const k of [a + '0', a + '1']) { const to = snapTo(f[k] + delta, a, skip); if (to !== null) { shift = to - f[k]; lines.push([a, to]); break; } }
        r[a + '0'] = r2(f[a + '0'] + shift); r[a + '1'] = r2(f[a + '1'] + shift);
      }
      showSnaps(lines); redrawRooms([r]);
    });
    if (d.mode === 'slide' && d.run) {
      if (first) { selOp = null; menu.hidden = true; }
      const a = clamp(d.a + (d.o.hz ? w.x - d.w.x : w.z - d.w.z), d.run.a, Math.max(d.run.a, d.run.b - d.w));
      d.o.a = r2(a); d.o.b = r2(a + d.w);
      return frame(drawOpenings);
    }
  }
  function end(cancelled) {
    const d = drag; drag = null; if (!d) return;
    if (raf) { cancelAnimationFrame(raf); flush(); }
    topG.querySelectorAll('.pe-snap,.pe-draft').forEach(l => l.remove());
    if (cancelled) { if (d.moved && ['size', 'move', 'slide'].includes(d.mode)) { st = JSON.parse(d.before); selOp = null; render(); } return; }
    if (!d.moved) return tap(d);
    if (d.mode === 'size' || d.mode === 'move') { if (snap() !== d.before) { push(d.before); settle(d.at); } }
    else if (d.mode === 'slide') { if (snap() !== d.before) { push(d.before); st.hand = true; } render(); }
    else if (d.mode === 'draw' && d.box && Math.min(d.box.x1 - d.box.x0, d.box.z1 - d.box.z0) * view.s > 24) addRoom(d.box);
  }
  function tap(d) {
    const w = d.w;
    if (tool === 'doors') {
      if (d.o) { selOp = d.o; return render(); }
      if (selOp) { selOp = null; return render(); }
      let best = null, bd = 24 / view.s;
      for (const q of wallRuns(st.rooms)) { const u = q.hz ? w.x : w.z, v = q.hz ? w.z : w.x, dist = Math.hypot(Math.max(q.a - u, 0, u - q.b), v - q.c); if (dist < bd) { bd = dist; best = q; } }
      if (!best) return toast(st.rooms.length ? 'Tap right on a wall.' : 'Add some rooms first.');
      const width = Math.min(2.7, best.b - best.a), m = clamp(best.hz ? w.x : w.z, best.a + width / 2, best.b - width / 2);
      push(); st.hand = true;
      selOp = { k: 'd', hz: best.hz, c: best.c, a: r2(m - width / 2), b: r2(m + width / 2), side: st.rooms.some(r => Math.abs((best.hz ? r.z0 : r.x0) - best.c) < .3 && m > (best.hz ? r.x0 : r.z0) && m < (best.hz ? r.x1 : r.z1)) ? 1 : -1, hinge: 0 };
      st.openings.push(selOp); return render();
    }
    if (d.id !== undefined) { sel = d.id; root.focus(); return render(); }
    if (sel) { sel = null; root.focus(); return render(); }
    if (d.mode !== 'draw') return;
    if (!mask) return toast('Drag to draw a room.');
    const px = (w.x - st.ox) / st.k * maskF, py = (w.z - st.oz) / st.k * maskF, got = growRoom(mask, px, py);
    if (!got) return toast("Couldn't find walls there. Drag to draw the room.");
    addRoom(boxOf(got));
    if (!got.sure) toast('Check this one. Drag its edges if it is off.');
  }

  svg.addEventListener('pointerdown', e => {
    e.preventDefault(); document.activeElement?.blur?.(); root.focus();
    try { svg.setPointerCapture(e.pointerId); } catch {}
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 1) drag = begin(e, local(e));
    else if (pointers.size === 2) { end(true); const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  });
  svg.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const p = local(e); pointers.set(e.pointerId, p);
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()], n = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      view.x += n.x - pinch.x; view.y += n.y - pinch.y; zoomAt(n.x, n.y, n.d / pinch.d); pinch = n;
    } else move(p);
  });
  const up = (e, cancelled) => { if (!pointers.delete(e.pointerId)) return; if (pinch) { if (pointers.size < 2) pinch = null; } else end(cancelled); };
  svg.addEventListener('pointerup', e => up(e));
  svg.addEventListener('pointercancel', e => up(e, true));
  svg.addEventListener('contextmenu', e => e.preventDefault());
  svg.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0015))); }, { passive: false });

  /* ---------- panel, buttons, keys ---------- */
  let typed = null; // one undo step per visit to the name box
  field('n').addEventListener('input', () => {
    const r = roomById(sel); if (!r) return;
    if (typed !== r.id) { push(); typed = r.id; }
    r.n = field('n').value; const g = guessType(r.n); if (g !== 'other') r.type = field('type').value = g;
    labelFor(r); ui();
  });
  field('n').addEventListener('change', () => { typed = null; const r = roomById(sel); if (r) { r.n = r.n.trim() || TYPES[r.type].n; settle(anchors()); } });
  field('type').addEventListener('change', () => {
    const r = roomById(sel); if (!r) return; push();
    if (/^Room \d+$/.test(r.n) || Object.values(TYPES).some(t => t.n === r.n)) r.n = TYPES[field('type').value].n;
    r.type = field('type').value; settle(anchors());
  });
  for (const [k, axis] of [['w', 'x'], ['d', 'z']]) field(k).addEventListener('change', () => {
    const r = roomById(sel); if (!r) return;
    const v = parseFeet(field(k).value), now = r[axis + '1'] - r[axis + '0'];
    if (field(k).value === ftin(now)) return;
    if (!(v >= 2 && v <= 200)) { field(k).value = ftin(now); return toast('Type a size like 12.5 or 12\'6"'); }
    push();
    if (!st.sized) { rescale(v / now); st.sized = true; if (!st.hand) st.openings = autoOpenings(st.rooms); toast('Size set for the whole plan.'); field(k).value = ftin(v); render(); }
    else { const at = anchors(); moveEdges(linked(r, axis + '1'), r[axis + '0'] + v); field(k).value = ftin(r[axis + '1'] - r[axis + '0']); settle(at); }
  });
  for (const f of panel.querySelectorAll('input')) f.addEventListener('keydown', e => { if (e.key === 'Enter') f.blur(); });
  $('.pe-fade input').addEventListener('input', e => { imgEl.style.opacity = e.target.value; });

  function find() {
    const found = findRooms(mask);
    if (!found.length) return toast("Couldn't find rooms. Tap inside one, or drag to draw.");
    const had = st.rooms.length; push(); nextId = 1; st.rooms = found.map(p => newRoom(boxOf(p))); st.openings = []; st.hand = false; sel = selOp = null;
    settle(null, st.rooms.map(r => r.id)); fit();
    toast(`Found ${found.length} room${found.length > 1 ? 's' : ''}. ${had ? 'Undo brings the old ones back.' : 'Tap one to name it.'}`);
  }
  function close() {
    closed = true; removeEventListener('keydown', key, true); removeEventListener('keyup', keyUp, true); sizer.disconnect(); cancelAnimationFrame(raf); clearTimeout(toastT);
    if (objURL) URL.revokeObjectURL(objURL); root.remove();
  }
  const cancel = () => { if (undo.length) ask.hidden = false; else { close(); onCancel?.(); } };
  function save() {
    const rooms = tidy(st.rooms.map(({ id, ...r }) => ({ ...r, n: r.n.trim() || TYPES[r.type].n }))); if (!rooms.length) return;
    const runs = wallRuns(rooms), openings = [];
    for (const o of st.openings) {
      const run = runs.find(q => q.hz === o.hz && Math.abs(q.c - o.c) < .9 && q.a < o.b && q.b > o.a); if (!run) continue;
      const w = Math.min(o.b - o.a, run.b - run.a), m = clamp((o.a + o.b) / 2, run.a + w / 2, run.b - w / 2);
      if (w > .6) openings.push({ ...o, c: run.c, a: r2(m - w / 2), b: r2(m + w / 2) });
    }
    const b = boundsOf(rooms), out = { ...src, id: src.id ?? 'plan-' + Date.now().toString(36), name: src.name || 'My new home', ...scaleHome({ rooms, openings }, 1, -b.x0, -b.z0) };
    for (const k of ['walls', 'doors', 'windows', 'blocks', 'face', 'guessed']) delete out[k];
    if (!st.sized) out.guessed = true;
    if (src.fixed) out.fixed = src.fixed.map(i => ({ ...i, x: r2(i.x * st.F + st.dx - b.x0), z: r2(i.z * st.F + st.dz - b.z0) }));
    close(); onSave?.(out);
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (b.dataset.t) { tool = b.dataset.t; sel = selOp = null; render(); }
    else if (b.dataset.k && selOp) {
      const k = b.dataset.k, run = wallRuns(st.rooms).find(q => q.hz === selOp.hz && Math.abs(q.c - selOp.c) < .3 && q.a < selOp.b && q.b > selOp.a);
      if (!run || k === selOp.k) return;
      push(); st.hand = true;
      const w = k === 'n' ? run.b - run.a : Math.min(KINDS.find(q => q[0] === k)[2], run.b - run.a), m = clamp((selOp.a + selOp.b) / 2, run.a + w / 2, run.b - w / 2);
      selOp.k = k; selOp.a = r2(m - w / 2); selOp.b = r2(m + w / 2); if (!'ds'.includes(k)) delete selOp.front; render();
    } else if (a === 'front' && selOp) {
      push(); st.hand = true; const on = !selOp.front; st.openings.forEach(o => delete o.front); if (on) selOp.front = 1; render();
    } else if (a === 'del') deleteSel();
    else if (a === 'undo') step(undo, redo);
    else if (a === 'redo') step(redo, undo);
    else if (a === 'fit') { userMoved = false; fit(); }
    else if (a === 'find') find();
    else if (a === 'save') save();
    else if (a === 'cancel') cancel();
    else if (a === 'keep') ask.hidden = true;
    else if (a === 'quit') { close(); onCancel?.(); }
  });
  function key(e) {
    e.stopPropagation(); // the planner behind must not react
    const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range';
    if (e.key === 'Escape') {
      if (typing) return e.target.blur();
      if (!ask.hidden) ask.hidden = true; else if (sel || selOp) { sel = selOp = null; render(); } else cancel();
    } else if (typing) return;
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); step(redo, undo); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); }
    else if (e.key === ' ') { if (e.target.tagName !== 'BUTTON') { e.preventDefault(); spacing = true; } }
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const [x, z] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], r = roomById(sel), s = e.shiftKey ? 1 : .25;
      if (r && tool === 'rooms') { push(); const at = anchors(); r.x0 = r2(r.x0 + x * s); r.x1 = r2(r.x1 + x * s); r.z0 = r2(r.z0 + z * s); r.z1 = r2(r.z1 + z * s); settle(at); }
      else { view.x -= x * 40; view.y -= z * 40; frame(); }
    }
  }
  function keyUp(e) { if (e.key === ' ') spacing = false; }
  addEventListener('keydown', key, true); addEventListener('keyup', keyUp, true);
  // refit on size changes until the person has moved the view themselves
  const sizer = new ResizeObserver(() => { if (!userMoved && !drag) fit(); }); sizer.observe(svg);
  render(); root.focus();

  (async () => {
    if (!image) return;
    let img = null;
    try {
      if (image instanceof HTMLImageElement) { if (!image.complete) await image.decode(); img = image; }
      else if (typeof image === 'string') img = await loadImage(image, true).catch(() => loadImage(image));
      else img = await loadImage(objURL = URL.createObjectURL(image));
      if (!img.naturalWidth) throw 0;
    } catch { if (!closed) toast("Couldn't open that picture. You can still draw rooms."); return; }
    if (closed) return;
    pic = img;
    const W = img.naturalWidth, H = img.naturalHeight;
    if (st.rooms.length) { // a guessed plan: lay the picture over it, centred
      const b = boundsOf(st.rooms); st.k = Math.max((b.x1 - b.x0) / W, (b.z1 - b.z0) / H) * 1.1;
      st.ox = (b.x0 + b.x1 - W * st.k) / 2; st.oz = (b.z0 + b.z1 - H * st.k) / 2;
    } else st.k = 50 / Math.max(W, H);
    // history made before the picture arrived has no placement for it
    for (const list of [undo, redo]) list.forEach((s, i) => { const o = JSON.parse(s), f = o.F / st.F; Object.assign(o, { k: st.k * f, ox: st.ox * f, oz: st.oz * f }); list[i] = JSON.stringify(o); });
    imgEl.setAttribute('href', img.src); imgEl.style.opacity = $('.pe-fade input').value; $('.pe-fade').hidden = false;
    try { const got = pixelsOf(img); mask = got.mask; maskF = got.f; $('[data-a=find]').hidden = false; }
    catch { toast('To find rooms for you, save the picture and add it from your device. You can trace it by hand now.'); }
    render(); fit();
  })();
  return { close };
}
