// Turns a house listing (a link, pasted text, or what the bookmarklet collected) into a home. Pure functions, no DOM, so it also runs in Node.
// A "spec" is { name?, url?, address?, beds?, baths?, sqft?, price?, rooms: [{ n, type, w, d, level, guess? }] }, sizes in feet, level 0/1/2.
import { TYPES, guessType, autoOpenings } from './home.js';

const r2 = v => Math.round(v * 100) / 100, half = v => Math.round(v * 2) / 2;

/* ---------- links ---------- */
const SUFFIX = /^(st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|cir|circle|blvd|boulevard|way|pl|place|ter|terrace|trl|trail|pkwy|parkway|hwy|highway|loop|run|sq|square|cv|cove|pike|xing|crossing|row|aly|alley|walk|path|bnd|bend|pt|point)$/i;
const cap = s => s.replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase());

// "123-Main-St-Columbus-OH-43215" has no mark between street and city, so split after the street word ("St", "Ave"...)
function splitSlug(slug) {
  const t = slug.split(/[-\s+]+/).filter(Boolean); let zip = '', state = '';
  if (/^\d{5}$/.test(t[t.length - 1])) zip = t.pop();
  if (t.length > 2 && /^[a-z]{2}$/i.test(t[t.length - 1]) && !SUFFIX.test(t[t.length - 1])) state = t.pop().toUpperCase();
  let cut = t.findIndex((w, i) => i >= 2 && SUFFIX.test(w));
  if (cut < 0) cut = state ? t.length - 2 : t.length - 1;
  if (/^(n|s|e|w|ne|nw|se|sw)$/i.test(t[cut + 1] || '') && t.length > cut + 2) cut++;
  if (/^(apt|unit|ste|suite|lot|#)$/i.test(t[cut + 1] || '') && t[cut + 2]) cut += 2; else if (/^#/.test(t[cut + 1] || '')) cut++;
  return { street: cap(t.slice(0, cut + 1).join(' ')), city: cap(t.slice(cut + 1).join(' ')), state, zip };
}
const joinAddr = (street, city, state, zip) => [street, city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');

const LINK = /(?:https?:\/\/|\bwww\.|\b(?=(?:zillow|redfin|realtor|trulia|homes|apartments)\.com\/))[^\s<>"'`]+/i;
export function parseLink(text) {
  const found = String(text || '').match(LINK); if (!found) return null;
  let u; try { const s = found[0].replace(/[).,;!?\]]+$/, ''); u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); } catch { return null; }
  const site = u.hostname.replace(/^(www|m)\./, '');
  const parts = u.pathname.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  const out = (name, address = '') => ({ site, address, name, url: u.href });
  const from = a => out(a.street, joinAddr(a.street, a.city, a.state, a.zip));
  const after = key => { const i = parts.indexOf(key); return i >= 0 ? parts[i + 1] : ''; };
  if (/zillow/.test(site) && after('homedetails') && /^\d+-/.test(after('homedetails'))) return from(splitSlug(after('homedetails')));
  if (/redfin/.test(site)) {
    const i = parts.indexOf('home');
    if (i >= 3 && /^[A-Z]{2}$/i.test(parts[0])) {
      const zip = parts[2].match(/-(\d{5})$/), street = cap(parts[2].replace(/-\d{5}$/, '').replace(/-/g, ' ')), unit = /^unit-/i.test(parts[3]) ? ' Unit ' + parts[3].slice(5) : '';
      return out(street + unit, joinAddr(street + unit, cap(parts[1].replace(/-/g, ' ')), parts[0].toUpperCase(), zip?.[1]));
    }
  }
  if (/realtor/.test(site) && after('realestateandhomes-detail')) {
    const p = after('realestateandhomes-detail').split('_').map(s => s.replace(/-/g, ' '));
    if (p.length >= 4) return out(cap(p[0]), joinAddr(cap(p[0]), cap(p[1]), p[2].toUpperCase(), /^\d{5}$/.test(p[3]) ? p[3] : ''));
  }
  if (/trulia|homes\.com/.test(site)) {
    const s = parts.find(p => /^\d+-[a-z]/i.test(p));
    if (s) return from(splitSlug(s.replace(/--.*$/, '').replace(/(-\d{5})-\d+$/, '$1')));
  }
  if (/apartments\.com/.test(site) && parts[0]) {
    const s = parts[0].split('-'), state = s.length > 2 && s[s.length - 1].length === 2 ? s.pop().toUpperCase() : '';
    if (/^\d+$/.test(s[0])) return from(splitSlug(parts[0]));
    const name = cap(s.join(' ')); return out(name, state ? `${name}, ${state}` : '');
  }
  const readable = parts.map(p => p.replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').trim()).filter(p => /[a-z]{3}/i.test(p) && !/^[a-f0-9 ]{8,}$/i.test(p) && !/^\S*\d\S*[a-z]\S*\d\S*$/i.test(p));
  return out(cap(readable.sort((a, b) => b.length - a.length)[0] || '').slice(0, 60) || site);
}

/* ---------- text ---------- */
// one measurement: 14, 14.5, 14'2", 14 ft 2 in, 4.2 m
const NUM = `(\\d{1,4}(?:\\.\\d+)?)(?:\\s*(?:'(?!')|’|′|ft\\b\\.?|feet\\b)(?:\\s*-?\\s*(\\d{1,2}(?:\\.\\d+)?)\\s*(?:"|”|″|''|in\\b\\.?))?|\\s*(m|meters?|metres?)(?![a-z²2])|\\s*(?:"|”|″))?`;
const DIMS = new RegExp(`(?<![\\d.,$])${NUM}\\s*(?:x|×|\\bby\\b)\\s*${NUM}(?![\\d])`, 'gi');
const feet = (v, inch, metric) => metric ? +v * 3.28084 : +v + (+inch || 0) / 12;
// matchAll and replace use DIMS; single tests use this copy so they never leave a position behind in it
const ONE = new RegExp(DIMS.source, 'i');
function size(m) {
  const metric = m[3] || m[6], w = r2(feet(m[1], m[2], metric)), d = r2(feet(m[4], m[5], metric));
  return w >= 3 && d >= 3 && w <= 60 && d <= 60 ? { w, d } : null;
}
const LEVELS = [[0, /\b(lower|basement|below)\b/i], [2, /\b(second|2nd|upper|upstairs)\b/i], [1, /\b(main|first|1st|ground|entry)\b/i]];
const levelOf = s => (LEVELS.find(([, r]) => r.test(s || '')) || [])[0];
const NOTROOM = /\b(lot|photos?|images?|pictures?|pixels?|px|resolution|parcel|acre|rug|tv|screen|window size|mattress|bed size)\b/i;
const LEVELWORDS = /\b(?:(?:main|upper|lower|second|2nd|first|1st|ground|basement)\s+(?:level|floor)|level|floor)\b/gi;
// a heading or the words beside a size, cut down to a room name
function label(s) {
  let t = String(s).replace(LEVELWORDS, ' ').replace(/[*#=>_]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let p; p !== t;) { p = t; t = t.replace(/[\s\-–—:(\[.]+$/, '').replace(/\b(dimensions?|size|measures?|measuring|approximately|approx|about|is|at|of|area)$/i, '').replace(/^(the|a|an|and|with)\b\s*/i, '').replace(/^[\s\-–—:)\].]+/, '').trim(); }
  return /^(main|upper|lower|second|first|dimensions?|sq ?ft|sqft|ft|feet|room sizes?|rooms)?$/i.test(t) ? '' : t;
}
const isRoom = s => s && (guessType(s) !== 'other' || /\b(room|flex|space)\b/i.test(s));
function room(name, s, level) {
  const type = guessType(name); let n = name.replace(/\s+/g, ' ').trim();
  if (!n || n.length > 30) n = TYPES[type].n;
  n = cap(n === n.toUpperCase() ? n.toLowerCase() : n);
  return { n, type, ...s, ...(level === undefined ? {} : { level }) };
}

// page data such as {"roomType":"Bedroom","roomDimensions":"14 x 12","roomLevel":"Upper"}
function jsonRooms(text, add) {
  return text.replace(/\{[^{}]*"room(?:Type|Dimensions|Length)"[^{}]*\}/g, obj => {
    const get = k => { const m = obj.match(new RegExp(`"${k}"\\s*:\\s*(?:"((?:\\\\.|[^"\\\\])*)"|([\\d.]+))`)); return m ? (m[1] ?? m[2]).replace(/\\(["\\/])/g, '$1') : ''; };
    const dims = get('roomDimensions') || (get('roomWidth') && get('roomLength') ? get('roomWidth') + ' x ' + get('roomLength') : '');
    const m = ONE.exec(dims), s = m && size(m), name = get('roomType') || get('roomName');
    if (s && name) add(room(name.replace(/([a-z])([A-Z])/g, '$1 $2'), s, levelOf(get('roomLevel') || get('level'))));
    return '\n';
  });
}

function textRooms(text, add) {
  const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean); let section;
  const plain = l => !ONE.test(l);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(main|upper|lower|second|first|basement|ground)( (level|floor))?:?$/i.test(line) && /level|floor/i.test(line)) section = levelOf(line);
    let from = 0;
    for (const m of [...line.matchAll(DIMS)]) {
      if (m.index < from) continue;
      const s = size(m), before = line.slice(from, m.index), end = m.index + m[0].length; from = end;
      if (!s) continue;
      const pre = before.split(/[:;,|•()\[\]{}"]|\s[-–—]\s|\.\s/).map(label).filter(Boolean).pop() || '';
      if (NOTROOM.test(before.slice(-30))) continue;
      let name = isRoom(pre) ? pre : '', head = -1;
      if (!name) { // "12x10 kitchen"
        const post = line.slice(end).match(/^[\s)"'\-–—:]*([a-z][a-z' /\-]{2,28})/i);
        if (post && isRoom(label(post[1]))) { name = label(post[1]); from = end + post[0].length; }
      }
      // a heading a few lines up, past "Level:", "Area:" and "Features:" lines
      for (let j = i - 1; !name && !pre && j >= 0 && j >= i - 6 && plain(lines[j]); j--) {
        const l = lines[j]; if (/^(features|flooring|level|area|description|appliances|dimensions|size)\b/i.test(l) || l.length > 40) continue;
        if (isRoom(label(l))) { name = label(l); head = j; }
        else if (!/^[\d,. ]*(sq|sf|$)/i.test(l)) break;
      }
      if (!name) continue;
      // the level may sit on this line, or on its own line between the heading and the size (or just after)
      const near = lines.slice(head < 0 ? i + 1 : head + 1, head < 0 ? i + 3 : i + 2);
      let lv = levelOf((line.match(/\b(?:main|upper|lower|second|2nd|first|1st|ground|basement)\s+(?:level|floor)\b|\((?:main|upper|lower)\)|\b(?:upper|lower|upstairs)\b|level\s*:\s*\w+/i) || [])[0]);
      for (const l of near) { if (lv !== undefined || (head < 0 && !plain(l))) break; const k = l.match(/^level\s*:\s*(.+)/i); if (k) lv = levelOf(k[1]); }
      add(room(name, s, lv ?? section));
    }
  }
}

function facts(text) {
  const t = text.replace(DIMS, ' · '), out = {}, num = v => +String(v).replace(/,/g, '');
  const first = (res, ok) => { for (const re of res) for (const m of t.matchAll(re)) { const v = num(m[1]); if (ok(v, m)) return v; } };
  const beds = first([/"(?:bedrooms|beds)"\s*:\s*"?(\d{1,2})/g, /(?<![\d.])(\d{1,2})\s*(?:-\s*)?(?:beds?|bedrooms?|bd|bdrm?s?|br)\b(?!\s*\d*\s*:)/gi, /\b(?:bedrooms|beds)\s*[:=]?\s*(\d{1,2})\b/gi], v => v > 0 && v <= 12);
  let baths = first([/"(?:bathrooms|baths)"\s*:\s*"?(\d{1,2}(?:\.\d+)?)/g, /(?<![\d.])(\d{1,2}(?:\.\d+)?)\s*(?:-\s*)?(?:total\s+)?(?:baths?|bathrooms?|ba)\b(?!\s*\d*\s*:)/gi, /\b(?:bathrooms|baths)\s*[:=]?\s*(\d{1,2}(?:\.\d+)?)\b/gi], v => v > 0 && v <= 12);
  if (baths === undefined) {
    const full = t.match(/(\d)\s*full\s*bath/i) || t.match(/full bath(?:room)?s?\s*:\s*(\d)/i), h = t.match(/(\d)\s*half\s*bath/i) || t.match(/half bath(?:room)?s?\s*:\s*(\d)/i);
    if (full) baths = +full[1] + (h ? h[1] * .5 : 0);
  }
  const lot = m => /lot[^\n\d]{0,20}$/i.test(t.slice(Math.max(0, m.index - 30), m.index)) || /^\s*lot\b/i.test(t.slice(m.index + m[0].length, m.index + m[0].length + 8));
  let sqft = first([/"(?:livingArea|sqft|squareFeet|livingAreaValue)"\s*:\s*"?([\d,]+)/g, /(?<![\d.,])(\d{1,2},\d{3}|\d{3,5})\s*(?:sq\.?\s*\.?\s*ft\b\.?|sqft\b|square\s*f(?:ee|oo)t\b|sf\b)/gi, /(?:living area|square feet|sq\.?\s*ft\.?|sqft)\s*[:=]\s*(\d{1,2},\d{3}|\d{3,5})/gi], (v, m) => v >= 200 && v <= 30000 && !lot(m));
  if (!sqft) { const m = first([/(?<![\d.,])(\d{2,4})\s*(?:m²|m2\b|sq\.?\s*m\b)/gi], v => v >= 20 && v <= 3000); if (m) sqft = Math.round(m * 10.7639); }
  const price = first([/"price"\s*:\s*"?(\d{3,9})/g, /\$\s?(\d{1,3}(?:,\d{3})+|\d{3,9})/g], v => v >= 500);
  const street = String.raw`\d{1,6}[ ]+(?:[A-Za-z0-9.'#]+[ ]+){0,4}?[A-Za-z0-9.'#]+`;
  const full = t.match(new RegExp(String.raw`\b${street},[ ]*[A-Za-z .'\-]{2,30},[ ]*[A-Z]{2}\b(?:[ ]*\d{5})?`)) || t.match(/\b\d{1,6} (?:[A-Z][A-Za-z']+ ){1,3}(?:St|Street|Ave|Avenue|Rd|Road|Drive|Dr|Lane|Ln|Court|Ct|Circle|Blvd|Way|Place|Pl|Trail|Terrace)\b/);
  for (const [k, v] of Object.entries({ address: full?.[0], beds, baths, sqft, price })) if (v !== undefined) out[k] = v;
  return out;
}

export function parseText(input) {
  let text = String(input || '').slice(0, 400000).replace(/\r/g, '\n').replace(/\u00a0/g, ' ').replace(new RegExp(LINK.source, 'gi'), ' ');
  if (text.includes('\\"room')) text = text.replace(/\\\\/g, '\\').replace(/\\"(?=\s*[:,}\]])|(?<=[:,{\[]\s*)\\"/g, '"');
  const rooms = [], add = r => {
    const dup = rooms.some(o => o.n.toLowerCase() === r.n.toLowerCase() && Math.abs(o.w - r.w) < .2 && Math.abs(o.d - r.d) < .2 && (o.level === r.level || o.level === undefined || r.level === undefined));
    if (!dup && rooms.length < 40) rooms.push(r);
  };
  const rest = jsonRooms(text, add); textRooms(rest, add);
  return { ...facts(text), rooms: rooms.map(r => ({ ...r, level: r.level ?? 1 })) };
}

/* ---------- filling the gaps ---------- */
export function completeRooms(spec) {
  const rooms = (spec.rooms || []).map(r => { const type = r.type || guessType(r.n); return { ...r, type, n: r.n || TYPES[type].n, w: +r.w || TYPES[type].w, d: +r.d || TYPES[type].d, level: r.level ?? 1 }; });
  const has = (...t) => rooms.filter(r => t.includes(r.type));
  const beds = Math.min(10, Math.round(spec.beds ?? Math.max(1, has('primary', 'bedroom').length))), baths = Math.min(8, spec.baths ?? Math.max(1, has('bath').length));
  const made = [], upstairs = has('bedroom', 'primary')[0]?.level ?? 1;
  const make = (type, n, w, d, level = 1) => { const r = { n: n || TYPES[type].n, type, w: w || TYPES[type].w, d: d || TYPES[type].d, level, guess: true }; rooms.push(r); made.push(r); };
  const bare = !rooms.length;
  if (!has('living', 'family').length) make('living');
  if (!has('kitchen').length) make('kitchen');
  if (bare && beds >= 2) make('dining');
  for (let have = has('primary', 'bedroom').length; have < Math.max(1, beds); have++) make(has('primary').length ? 'bedroom' : 'primary', '', 0, 0, upstairs);
  for (let have = has('bath').length; have < Math.max(1, Math.ceil(baths)); have++) {
    const small = have === Math.ceil(baths) - 1 && baths % 1 > 0 && have > 0;
    make('bath', small ? 'Half bath' : '', small ? 5 : 0, small ? 5 : 0, small ? 1 : upstairs);
  }
  if (bare) { make('closet', '', 0, 0, upstairs); make('laundry'); make('entry'); }
  // stretch only the made-up rooms so the total is about the listed size (walls and hall take the rest)
  if (spec.sqft && made.length) {
    const area = l => l.reduce((s, r) => s + (TYPES[r.type].out ? 0 : r.w * r.d), 0);
    const k = Math.min(1.6, Math.max(.75, Math.sqrt(Math.max(0, spec.sqft * .88 - area(rooms.filter(r => !r.guess))) / area(made))));
    for (const r of made) { const f = /bath|closet|laundry|entry/.test(r.type) ? Math.sqrt(k) : k; r.w = half(r.w * f); r.d = half(r.d * f); }
  }
  return { ...spec, beds: spec.beds ?? beds, baths: spec.baths ?? baths, rooms };
}

/* ---------- a floor plan with the real sizes ---------- */
// The listing does not say where rooms sit, so: a hall down the middle of each level, rooms on both sides of it, front door at the bottom.
const HALL = 4, GAP = 6;
const PUBLIC = { living: 0, family: 1, dining: 2, kitchen: 3, other: 5, laundry: 7, storage: 8, garage: 9 };
const lengthOf = col => col.reduce((s, g) => s + g.reduce((t, r) => t + r.d, 0), 0);
function columns(rooms) {
  const left = rooms.filter(r => r.type in PUBLIC).sort((a, b) => PUBLIC[a.type] - PUBLIC[b.type]).map(r => [r]);
  let rest = rooms.filter(r => !(r.type in PUBLIC) && r.type !== 'patio');
  // the primary bedroom keeps its bath and closet beside it
  const suite = [], main = rest.find(r => r.type === 'primary');
  if (main) {
    const bath = rest.find(r => r.type === 'bath' && /primary|master|en-?suite/i.test(r.n)), closet = rest.find(r => r.type === 'closet');
    suite.push([main, bath, closet].filter(Boolean)); rest = rest.filter(r => !suite[0].includes(r));
  }
  const order = { bath: 2, closet: 1, bedroom: 3, office: 4, stairs: 5, hall: 5, entry: 9 };
  const right = [...suite, ...rest.sort((a, b) => (order[a.type] ?? 3) - (order[b.type] ?? 3)).map(r => [r])];
  // even the two sides out so the hall is not mostly blank wall
  for (let n = 0; n < 40; n++) {
    const [from, to] = lengthOf(left) > lengthOf(right) ? [left, right] : [right, left], max = lengthOf(from);
    let pick = -1, best = max - .5;
    from.forEach((g, i) => {
      if (g.some(r => ['living', 'family', 'dining', 'kitchen', 'garage', 'entry'].includes(r.type))) return;
      const s = lengthOf([g]), m = Math.max(max - s, lengthOf(to) + s); if (m < best) { best = m; pick = i; }
    });
    if (pick < 0) break;
    const g = from.splice(pick, 1)[0], tail = to.findIndex(x => x.some(r => r.type === 'garage' || r.type === 'entry'));
    to.splice(tail < 0 ? to.length : tail, 0, g);
  }
  return [left.flat(), right.flat()];
}
function layLevel(rooms) {
  const [left, right] = columns(rooms), len = r2(Math.max(8, lengthOf([left]), lengthOf([right])));
  const x0 = r2(Math.max(0, ...left.map(r => r.w))), x1 = r2(x0 + HALL), out = [{ n: 'Hall', type: 'hall', x0, z0: 0, x1, z1: len }];
  for (const [col, side] of [[left, -1], [right, 1]]) {
    let z = r2(len - lengthOf([col]));
    for (const r of col) { const z1 = r2(z + r.d); out.push({ n: r.n, type: r.type, x0: side < 0 ? r2(x0 - r.w) : x1, z0: z, x1: side < 0 ? x0 : r2(x1 + r.w), z1 }); z = z1; }
  }
  // the yard is out the back of the living room (or whatever is at the back on that side)
  const back = out.find(r => r.type === 'living' && r.x1 === x0) || out.slice(1).find(r => r.x1 === x0);
  let edge = x0;
  for (const p of rooms.filter(r => r.type === 'patio')) { const z = back ? back.z0 : 0; out.push({ n: p.n, type: 'patio', x0: r2(edge - p.w), z0: r2(z - p.d), x1: edge, z1: z }); edge = r2(edge - p.w); }
  return out;
}

export function layoutRooms(spec) {
  let list = (spec.rooms?.length ? spec : completeRooms(spec)).rooms.map(r => {
    const type = TYPES[r.type] ? r.type : guessType(r.n); let w = +r.w || TYPES[type].w, d = +r.d || TYPES[type].d;
    if (d < 3.5) [w, d] = [d, w]; // a doorway needs more than 3 ft of shared wall
    return { n: r.n || TYPES[type].n, type, w: r2(w), d: r2(Math.max(3.5, d)), level: r.level ?? 1 };
  });
  // tell same-named rooms apart, and give the primary bedroom a bath of its own when there are two or more
  const baths = list.filter(r => r.type === 'bath');
  if (baths.length > 1 && list.some(r => r.type === 'primary') && !baths.some(r => /primary|master|en-?suite/i.test(r.n))) {
    const b = baths.filter(r => !/half|powder/i.test(r.n)).sort((p, q) => q.w * q.d - p.w * p.d)[0]; if (b) b.n = 'Primary bathroom';
  }
  const seen = {}; for (const r of list) { const k = r.n.toLowerCase(); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) r.n += ' ' + seen[k]; }
  const levels = [1, 2, 0].filter(l => list.some(r => r.level === l)); if (!levels.length) levels.push(1);
  const rooms = []; let x = 0, mainCount = 0;
  for (const l of levels) {
    const here = list.filter(r => r.level === l);
    if (levels.length > 1 && !here.some(r => r.type === 'stairs')) here.push({ n: 'Stairs', type: 'stairs', w: 10, d: 4, level: l });
    const laid = layLevel(here), minX = Math.min(...laid.map(r => r.x0)), dx = x - minX;
    for (const r of laid) rooms.push({ ...r, x0: r2(r.x0 + dx), x1: r2(r.x1 + dx) });
    mainCount ||= laid.length;
    x = r2(Math.max(...laid.map(r => r.x1)) + dx + GAP);
  }
  const top = Math.min(...rooms.map(r => r.z0)); for (const r of rooms) { r.z0 = r2(r.z0 - top); r.z1 = r2(r.z1 - top); }
  // front door at the bottom of the main level: into the entry if it is there, else the end of the hall
  const main = rooms.slice(0, mainCount), end = main[0].z1;
  const at = main.find(r => r.type === 'entry' && Math.abs(r.z1 - end) < .05 && r.x1 - r.x0 > 3.4) || main[0];
  const a = r2(at.x0 + .5), front = { k: 'd', hz: true, c: at.z1, a, b: r2(a + 3), side: -1, hinge: 0, front: 1 };
  const openings = autoOpenings(rooms).filter(o => !o.front && !(o.hz && Math.abs(o.c - front.c) < .3 && o.a < front.b + .3 && o.b > front.a - .3));
  openings.push(front);
  const source = {}; for (const k of ['url', 'address', 'beds', 'baths', 'sqft', 'price']) if (spec[k] !== undefined && spec[k] !== '') source[k] = spec[k];
  return { name: spec.name || spec.address?.split(',')[0] || 'New home', source, rooms, openings, guess: true };
}

export const SAMPLE = `418 Juniper Hollow Lane, Maple Ford, OH 43000
$289,000 · 3 beds · 2 baths · 1,520 sqft

Living room: 17 x 14
Dining room: 11 x 10
Kitchen: 13'4" x 11'
Primary bedroom: 14 x 13
Primary bathroom: 9 x 7
Walk-in closet: 7 x 5
Bedroom 2: 11 x 11
Bedroom 3: 11 x 10
Bathroom: 8 x 6
Laundry: 7 x 6
Garage: 20 x 21
Patio: 14 x 10`;

/* ---------- carrying a listing in the address bar ---------- */
const MAX = 60000;
const b64 = s => { const u = new TextEncoder().encode(s); let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export function encodeListing(obj) {
  const o = { ...obj }; if (o.images) o.images = o.images.slice(0, 24);
  let out = b64(JSON.stringify(o));
  while (out.length > MAX) {
    if (o.text?.length > 500) o.text = o.text.slice(0, o.text.length * MAX / out.length * .9 | 0);
    else if (o.images?.length) o.images = o.images.slice(0, -4);
    else return '';
    out = b64(JSON.stringify(o));
  }
  return out;
}
export function decodeListing(str) {
  try {
    const s = String(str).replace(/^#?listing=/, ''); if (!s || s.length > MAX * 1.2) return null;
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/')), o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    return o && typeof o === 'object' ? o : null;
  } catch { return null; }
}

// Runs on the listing page when the person clicks the bookmark. Self-contained (it is sent as its own source); makes no requests.
function grab(app) {
  const want = /room|bed|bath|sq\.? ?ft|sqft|square f|dimension|\d\s*['′]?\s*[x×]\s*\d|level:|\$\d/i;
  const lines = (document.body.innerText || '').split('\n'), keep = new Set();
  lines.forEach((l, i) => { if (want.test(l)) for (let j = i - 3; j <= i + 2; j++) if (j >= 0 && j < lines.length) keep.add(j); });
  let text = [...keep].sort((a, b) => a - b).map(i => lines[i].slice(0, 300)).join('\n').slice(0, 25000);
  // the page's own data often holds sizes that are not on screen
  const seen = new Set();
  for (const s of document.scripts) {
    const raw = s.textContent; if (!/room(Type|Dimensions)|livingArea/.test(raw)) continue;
    const t = raw.replace(/\\"(?=\s*[:,}\]])|([:,{\[])\\"/g, (m, p) => (p || '') + '"');
    for (const m of t.match(/\{[^{}]*"room(?:Type|Dimensions|Length)"[^{}]*\}|"(?:livingArea|bedrooms|bathrooms|price)"\s*:\s*"?[\d.]+/g) || []) if (m.length < 600) seen.add(m);
  }
  text = (text + '\n' + [...seen].join('\n')).slice(0, 40000);
  const plan = /floor.?plan|blueprint|site.?plan/i, found = new Map();
  for (const im of document.images) {
    const src = im.currentSrc || im.src, big = Math.max(im.naturalWidth, im.width);
    const isPlan = plan.test(src + ' ' + im.alt + ' ' + (im.closest('figure,a,button,li,div')?.textContent || '').slice(0, 200));
    if (/^https?:/.test(src) && (big >= 400 || (isPlan && big >= 100)) && !found.has(src)) found.set(src, isPlan);
  }
  const images = [...found].sort((a, b) => b[1] - a[1]).slice(0, 24).map(e => e[0].slice(0, 500));
  const enc = () => { const u = new TextEncoder().encode(JSON.stringify({ url: location.href, title: document.title, text, images })); let b = ''; for (const c of u) b += String.fromCharCode(c); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  let data = enc(); while (data.length > 60000 && text.length > 500) { text = text.slice(0, text.length * .85 | 0); data = enc(); }
  const to = app + '#listing=' + data;
  if (!window.open(to, '_blank')) location.href = to;
}
export const grabber = appUrl => 'javascript:' + encodeURIComponent(`(${grab})(${JSON.stringify(String(appUrl).split('#')[0])})`);
