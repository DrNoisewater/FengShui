// The "add a home" dialog: one box for a link or listing text, plus a floor plan picture. Everything from a listing goes in as text, never HTML.
import { TYPES, guessType } from './home.js';
import { parseLink, parseText, completeRooms, layoutRooms, decodeListing, grabber, SAMPLE } from './listing.js';

const web = s => typeof s === 'string' && /^https?:\/\//i.test(s);

// What the bookmarklet or the phone's share menu sent, if anything. Cleans the address bar so a reload does not repeat it.
export function readIncoming() {
  const q = new URLSearchParams(location.search), hash = location.hash.startsWith('#listing=');
  const shared = ['url', 'text', 'title'].some(k => q.has(k));
  if (!hash && !shared) return null;
  const got = hash ? decodeListing(location.hash) || {} : { url: q.get('url'), text: q.get('text'), title: q.get('title') };
  for (const k of ['url', 'text', 'title']) q.delete(k);
  history.replaceState(history.state, '', location.pathname + (String(q) ? '?' + q : '') + (hash ? '' : location.hash));
  const out = {};
  if (web(got.url)) out.url = got.url;
  for (const k of ['text', 'title']) if (typeof got[k] === 'string' && got[k]) out[k] = got[k].slice(0, 60000);
  if (Array.isArray(got.images)) out.images = got.images.filter(web).slice(0, 24);
  return Object.keys(out).length ? out : null;
}

function addStyle() {
  if (document.getElementById('im-css')) return;
  document.head.append(Object.assign(document.createElement('link'), { id: 'im-css', rel: 'stylesheet', href: new URL('import.css', import.meta.url).href }));
}
// h('button', { class: 'x', onclick }, 'text', child)
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) el[k] = v; else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  el.append(...kids.filter(k => k || k === 0)); return el;
}

// a picture file as a data URL, shrunk so a phone photo does not fill up storage
function readPicture(file) {
  return new Promise((done, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2200 / Math.max(img.width, img.height)), c = h('canvas', { width: Math.round(img.width * k) || 1000, height: Math.round(img.height * k) || 1000 }), g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); done(c.toDataURL('image/jpeg', .88));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('not a picture')); };
    img.src = url;
  });
}
// page source to rough lines of text, keeping the data scripts that hold room sizes
function pageText(html) {
  const data = (html.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || []).filter(s => /room(Type|Dimensions)|livingArea/.test(s));
  const body = html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(div|p|li|tr|h\d|br|section|dt|dd|ul|table)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
  return body + '\n' + data.join('\n');
}

let openBox = null;
export function openImport({ prefill, onHome, onPicture, onClose } = {}) {
  openBox?.(); addStyle();
  const before = document.activeElement, tried = new Map();
  let extra = '', link = null, rooms = [], info = {}, picture = null, typed = 0, closed = false;

  const box = h('textarea', { class: 'im-text', rows: 4, 'aria-label': 'Listing link or text', placeholder: 'Paste a listing link, or the text from the listing' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { usePicture(file.files[0]); file.value = ''; } });
  const status = h('p', { class: 'im-status', role: 'status' });
  const help = h('div', { class: 'im-help', hidden: true });
  const found = h('section', { class: 'im-found', hidden: true }), shot = h('div', { class: 'im-shot', hidden: true }), thumbs = h('section', { class: 'im-thumbs', hidden: true });
  const note = h('p', { class: 'im-note' });
  const go = h('button', { type: 'button', class: 'im-go', onclick: finish }, 'Build this home');
  const card = h('div', { class: 'im-card', role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'im-h' },
    h('header', { class: 'im-head' }, h('h2', { id: 'im-h' }, 'Add a new home'), h('button', { type: 'button', class: 'im-x', 'aria-label': 'Close', onclick: () => close() }, '✕')),
    h('div', { class: 'im-body' }, box,
      h('div', { class: 'im-row' }, h('button', { type: 'button', onclick: () => file.click() }, 'Add floor plan picture'), h('button', { type: 'button', onclick: sample }, 'Try a sample home'), file),
      shot, status, help, thumbs, found),
    h('footer', { class: 'im-foot' }, note, go));
  const root = h('div', { class: 'im-back' }, card);
  document.body.append(root);

  function close() {
    if (closed) return; closed = true; openBox = null; clearTimeout(typed);
    document.removeEventListener('paste', paste, true); root.remove(); before?.focus?.(); onClose?.();
  }
  openBox = close;
  // keys stay in the dialog so the planner's own shortcuts do not fire behind it
  root.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key !== 'Tab') return;
    const all = [...card.querySelectorAll('button,textarea,input,a[href]')].filter(el => !el.disabled && el.offsetParent), a = all[0], b = all[all.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  };
  root.onkeyup = e => e.stopPropagation();
  root.onpointerdown = e => { if (e.target === root && !box.value && !picture) close(); };
  root.ondragover = e => { e.preventDefault(); card.classList.add('im-drop'); };
  root.ondragleave = e => { if (!root.contains(e.relatedTarget)) card.classList.remove('im-drop'); };
  root.ondrop = e => {
    e.preventDefault(); card.classList.remove('im-drop');
    const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) return usePicture(f);
    const t = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text'); if (t && !t.startsWith('javascript:')) { box.value = t; read(); }
  };
  function paste(e) {
    const f = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'))?.getAsFile();
    if (f) { e.preventDefault(); e.stopPropagation(); usePicture(f); }
  }
  document.addEventListener('paste', paste, true);
  box.oninput = () => { extra = ''; clearTimeout(typed); typed = setTimeout(read, 200); };

  async function usePicture(f) {
    if (!f) return;
    try { picture = await readPicture(f); } catch { say('That file is not a picture I can open.'); return; }
    if (closed) return;
    shot.replaceChildren(h('img', { src: picture, alt: 'Your floor plan' }), h('button', { type: 'button', onclick: () => { picture = null; shot.hidden = true; refresh(); } }, 'Remove picture'));
    shot.hidden = false; refresh();
  }
  function sample() { box.value = SAMPLE; extra = ''; read(); }
  const say = t => { status.textContent = t; };

  // everything understood from the box (and from a page that was sent to us)
  function read() {
    link = parseLink(box.value) || (extra && parseLink(prefill?.url)) || null;
    const got = parseText(box.value + '\n' + extra);
    rooms = got.rooms; delete got.rooms;
    info = { ...got, address: link?.address || got.address || '' };
    help.hidden = true; say('');
    const linkOnly = link && !extra && box.value.replace(link.url, '').replace(/https?:\/\/\S+/g, '').trim().length < 80 && !rooms.length && !got.beds && !got.sqft;
    refresh(true);
    if (linkOnly) fetchPage(link);
    else if (!link && box.value.trim().length > 3 && !rooms.length && !got.beds && !got.sqft) say('I did not find sizes yet. Paste the part of the listing that shows beds, baths or room sizes.');
  }

  // one honest try; almost every listing site refuses, and then we show what does work
  async function fetchPage(at) {
    if (!tried.has(at.url)) {
      say('Looking at the link...');
      tried.set(at.url, fetch(at.url, { signal: AbortSignal.timeout(6000), credentials: 'omit' })
        .then(r => r.ok ? r.text() : '').then(t => t ? parseText(pageText(t.slice(0, 2e6))) : null).catch(() => null));
    }
    const got = await tried.get(at.url);
    if (closed || link?.url !== at.url) return;
    if (got && (got.rooms.length || got.beds || got.sqft)) {
      rooms = got.rooms; delete got.rooms; info = { ...got, address: at.address || got.address || '' };
      say('I read the listing page.'); refresh(true);
    } else { say(`${at.site} does not let other apps read its pages, so I only have the address from the link.`); showHelp(); }
  }
  function showHelp() {
    const mark = h('a', { class: 'im-mark', draggable: 'true', onclick: e => { e.preventDefault(); say('Drag that button to your bookmarks bar. Then open a listing and click it there.'); } }, 'Send to planner');
    mark.setAttribute('href', grabber(location.origin + location.pathname));
    help.replaceChildren(h('b', {}, 'Here is what works:'), h('ul', {},
      h('li', {}, 'Open the listing, choose Select all on the part with the facts and rooms, Copy, and paste it here.'),
      h('li', {}, 'Add the floor plan picture, or a screenshot of it.'),
      !matchMedia('(pointer: coarse)').matches && h('li', {}, 'On a computer, drag this to your bookmarks bar, then click it while the listing is open: ', mark)));
    help.hidden = false;
  }

  const numIn = (label, value, set, step = 1) => h('label', {}, h('span', {}, label), h('input', { type: 'number', inputmode: 'decimal', min: 0, step, value: value ?? '', oninput: e => { set(e.target.value === '' ? undefined : +e.target.value); refresh(); } }));
  function roomRow(r) {
    const size = (k, label) => h('input', { type: 'number', inputmode: 'decimal', min: 3, max: 60, step: 'any', value: r[k], 'aria-label': `${r.n} ${label} in feet`, class: 'im-n', oninput: e => { r[k] = +e.target.value; } });
    const row = h('li', {},
      h('input', { type: 'text', value: r.n, 'aria-label': 'Room name', class: 'im-name', oninput: e => { r.n = e.target.value; r.type = guessType(r.n); } }),
      size('w', 'width'), h('i', {}, '×'), size('d', 'depth'),
      h('button', { type: 'button', class: 'im-x', 'aria-label': 'Remove ' + r.n, onclick: () => { rooms.splice(rooms.indexOf(r), 1); row.remove(); refresh(); } }, '✕'));
    return row;
  }
  function refresh(rebuild) {
    const any = !!(rooms.length || info.beds || info.sqft || info.address || link);
    if (rebuild) {
      found.hidden = !any;
      if (any) {
        const list = h('ul', { class: 'im-rooms' }, ...rooms.map(roomRow));
        found.replaceChildren(
          h('h3', {}, info.address || link?.name || 'What I found'),
          h('div', { class: 'im-facts' }, numIn('Beds', info.beds, v => info.beds = v), numIn('Baths', info.baths, v => info.baths = v, .5), numIn('Sq ft', info.sqft, v => info.sqft = v, 'any')),
          h('p', { class: 'im-sub' }, rooms.length ? 'Rooms (width × depth in feet)' : 'No room sizes found. Typical rooms will be made from beds, baths and size.'),
          list,
          h('button', { type: 'button', class: 'im-add', onclick: () => { const r = { n: 'Bedroom', type: 'bedroom', w: TYPES.bedroom.w, d: TYPES.bedroom.d, level: 1 }; rooms.push(r); const row = roomRow(r); list.append(row); row.querySelector('input').select(); refresh(); } }, '+ Add room'));
      }
      thumbs.hidden = !prefill?.images?.length;
    }
    go.textContent = picture ? 'Trace the floor plan' : 'Build this home';
    go.disabled = !picture && !any;
    note.textContent = picture ? 'You will draw the rooms over your picture.' : any ? 'Room positions are a guess. You can drag them to fix it.' : '';
  }

  function meta() {
    const name = link?.name || info.address?.split(',')[0] || prefill?.title?.slice(0, 40) || 'New home';
    const source = {}; for (const [k, v] of Object.entries({ url: link?.url, address: info.address, beds: info.beds, baths: info.baths, sqft: info.sqft, price: info.price })) if (v) source[k] = v;
    return { name, source };
  }
  function sendPicture(image) { const { name, source } = meta(); close(); onPicture?.({ image, name, source, sqft: info.sqft }); }
  function finish() {
    clearTimeout(typed);
    if (picture) return sendPicture(picture);
    const { name, source } = meta(), list = rooms.filter(r => r.w >= 3 && r.d >= 3 && r.w <= 60 && r.d <= 60);
    const home = layoutRooms(completeRooms({ ...info, ...source, name, rooms: list }));
    close(); onHome?.(home);
  }

  if (prefill) {
    // a whole page from the bookmarklet would swamp the box, so show its link and read the rest behind it
    if (prefill.images || prefill.text?.length > 3000) { box.value = prefill.url || ''; extra = [prefill.title, prefill.text].filter(Boolean).join('\n'); }
    else box.value = [prefill.text || prefill.title, prefill.url && !prefill.text?.includes(prefill.url) ? prefill.url : ''].filter(Boolean).join('\n');
    const pics = (prefill.images || []).filter(web);
    if (pics.length) thumbs.replaceChildren(h('p', { class: 'im-sub' }, 'Tap the floor plan if you see it'), h('div', {}, ...pics.map((src, i) =>
      h('button', { type: 'button', 'aria-label': `Use picture ${i + 1} as the floor plan`, onclick: () => sendPicture(src) }, h('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: e => e.target.parentNode.remove() })))));
    read();
    if (extra) say('Here is what I read from the page you sent.');
  } else refresh(true);
  // on a phone, focusing the box would pop the keyboard over the whole dialog
  (matchMedia('(pointer: coarse)').matches ? card.querySelector('.im-x') : box).focus();
  return close;
}
