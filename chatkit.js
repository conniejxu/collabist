/* The Collabist: chat extras shared by the dashboard's Messages tab (messages.js) and Shop Talk (chat.html).
   GIF search (KLIPY), @tags with a people menu, and safe rendering of both. Dec 19, 2026.
   GIFs are searched straight from the browser, as KLIPY asks. With no key set, the GIF button stays hidden. */
(() => {
// KLIPY app key from partner.klipy.com (free). Keys are public by design: KLIPY limits them to our sites and apps.
const KEY = 'JmE4JQzllvulKYQAEImpgQ8rlPnetw3CXWSViVr0VVUWI4qkQ8sIk3ud0rDavioV';
const API = 'https://api.klipy.com/api/v1/';
const OK_URL = /^https:\/\/static[0-9]*\.klipy\.com\/[A-Za-z0-9/_.%-]+\.(gif|webp|mp4)$/;
const OK_STILL = /^https:\/\/static[0-9]*\.klipy\.com\/[A-Za-z0-9/_.%-]+\.(jpg|jpeg|png|webp|gif)$/;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GIF_NOTE = 'Sent a GIF. Update the app to see it.', PHOTO_NOTE = 'Sent a photo. Update the app to see it.';

// An anonymous id per browser (KLIPY uses it to keep results fresh). Never the person's account.
const cid = () => { try { let v = localStorage.getItem('collabist-gif-id'); if (!v) { v = crypto.randomUUID(); localStorage.setItem('collabist-gif-id', v); } return v; } catch { return 'web'; } };

// One result in the shape the server accepts: {id, url, w, h, still?}
function shape(it) {
  const f = it?.file || {}, pick = (...sizes) => { for (const s of sizes) for (const k of ['gif', 'webp']) { const x = f[s]?.[k]; if (x?.url && OK_URL.test(x.url)) return x; } return null; };
  const big = pick('sm', 'md', 'xs', 'hd'), small = pick('xs', 'sm', 'md') || big; if (!big) return null; // sm is about 220 px wide, plenty for a chat bubble
  const still = ['sm', 'xs', 'md'].map(s => f[s]?.jpg?.url).find(u => u && OK_STILL.test(u));
  const g = { id: String(it.slug || it.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80), url: big.url, w: Math.max(1, Math.min(9999, Math.round(+big.width || 200))), h: Math.max(1, Math.min(9999, Math.round(+big.height || 200))) };
  if (!g.id) return null; if (still) g.still = still;
  return { gif: g, thumb: small.url, title: String(it.title || 'GIF').slice(0, 120) };
}
async function search(q, page = 1) {
  const base = `${API}${encodeURIComponent(KEY)}/gifs/${q ? 'search' : 'trending'}`;
  const qs = new URLSearchParams({ page: String(page), per_page: '24', customer_id: cid(), locale: (navigator.language || 'en-US').replace('-', '_'), content_filter: 'high' });
  if (q) qs.set('q', q.slice(0, 80));
  const r = await fetch(`${base}?${qs}`, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('gif ' + r.status);
  const j = await r.json(), list = j?.data?.data || j?.data || [];
  return { items: (Array.isArray(list) ? list : []).map(shape).filter(Boolean), more: !!j?.data?.has_next };
}
const gifOk = g => !!g && OK_URL.test(g.url || '') && (!g.still || OK_STILL.test(g.still));

// The picker: a dialog with a search box and a grid. onPick gets {id,url,w,h,still?}.
let dlg = null;
function pickGif(onPick, opener) {
  if (!KEY) return;
  dlg?.remove();
  dlg = document.createElement('dialog'); dlg.className = 'ckgif'; dlg.setAttribute('aria-label', 'Pick a GIF');
  dlg.innerHTML = `<style>
  .ckgif{border:1px solid var(--line,#e8dcd6);border-radius:20px;padding:0;width:min(520px,94vw);max-height:min(640px,88vh);background:var(--card,#fff);color:var(--text,#2b2523);box-shadow:0 20px 60px rgba(0,0,0,.18)}
  .ckgif::backdrop{background:rgba(30,22,20,.35)}.ckgif form{display:flex;flex-direction:column;max-height:min(640px,88vh)}
  .ckgif .ckh{display:flex;gap:8px;align-items:center;padding:14px 14px 10px}.ckgif input{flex:1;min-height:44px;border-radius:22px;border:1px solid var(--line,#e8dcd6);padding:0 16px;font:inherit;background:var(--bg,#fffaf7);color:inherit}
  .ckgif .ckx{all:unset;cursor:pointer;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;font-size:22px}.ckgif .ckx:focus-visible,.ckgif .ckg button:focus-visible{outline:2px solid var(--ink,#2b2523);outline-offset:2px}
  .ckgif .ckg{overflow-y:auto;padding:0 14px 6px;columns:3 140px;column-gap:8px}.ckgif .ckg button{all:unset;cursor:pointer;display:block;width:100%;margin:0 0 8px;break-inside:avoid;border-radius:12px;overflow:hidden;background:var(--blush,#f6e7e1)}
  .ckgif .ckg img{display:block;width:100%;height:auto}.ckgif .ckm{padding:16px;text-align:center;color:var(--mute,#7a6e6a);font-size:14px;column-span:all}
  .ckgif .ckf{display:flex;justify-content:space-between;align-items:center;padding:8px 16px 12px;font-size:12px;color:var(--mute,#7a6e6a);border-top:1px solid var(--line,#e8dcd6)}.ckgif .ckmore{all:unset;cursor:pointer;text-decoration:underline;color:var(--ink,#2b2523)}
  </style><form method="dialog"><div class="ckh"><input type="search" placeholder="Search KLIPY" aria-label="Search KLIPY for GIFs" maxlength="80" autocomplete="off"><button class="ckx" value="close" aria-label="Close">×</button></div>
  <div class="ckg" role="list" aria-live="polite"><p class="ckm">Loading…</p></div><div class="ckf"><span>Powered by KLIPY</span><button type="button" class="ckmore" hidden>Show more</button></div></form>`;
  document.body.appendChild(dlg);
  const box = dlg.querySelector('input'), grid = dlg.querySelector('.ckg'), more = dlg.querySelector('.ckmore');
  let q = '', page = 1, seq = 0, items = [];
  const paint = (msg) => { grid.innerHTML = items.map((x, i) => `<button type="button" role="listitem" data-i="${i}" aria-label="${esc(x.title)}"><img src="${esc(x.thumb)}" alt="" loading="lazy" style="aspect-ratio:${x.gif.w}/${x.gif.h}"></button>`).join('') + (msg ? `<p class="ckm">${esc(msg)}</p>` : ''); };
  const load = async (add) => { const n = ++seq; if (!add) { page = 1; items = []; paint('Loading…'); }
    try { const r = await search(q, page); if (n !== seq) return; items = add ? items.concat(r.items) : r.items; more.hidden = !r.more; paint(items.length ? '' : (q ? `No GIFs for “${q}”. Try another word.` : 'No GIFs right now.')); }
    catch { if (n === seq) { more.hidden = true; paint("GIFs didn't load. Check your connection and try again."); } } };
  let t; box.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { q = box.value.trim(); load(false); }, 300); });
  more.addEventListener('click', () => { page++; load(true); });
  grid.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = items[+b.dataset.i]; dlg.close(); if (x && gifOk(x.gif)) onPick(x.gif); });
  dlg.addEventListener('close', () => { dlg?.remove(); dlg = null; opener?.focus?.(); });
  dlg.showModal(); box.focus(); load(false);
}

// A GIF in a message. Width fits the bubble like photos do.
function gifHtml(g, who) {
  if (!gifOk(g)) return '';
  const w = Math.round(Math.max(80, Math.min(240, 280 * g.w / g.h)));
  return `<img class="ckimg" src="${esc(g.url)}" alt="GIF from ${esc(who || 'someone')}" loading="lazy" style="display:block;border-radius:13px;width:${w}px;max-width:100%;aspect-ratio:${g.w}/${g.h};background:var(--blush,#f6e7e1)">`;
}

// Message text with @tags marked. people = [{id,name,me}] from the server for this message.
function textHtml(text, people) {
  let out = esc(text);
  const names = (people || []).filter(p => p?.name).sort((a, b) => b.name.length - a.name.length);
  for (const p of names) {
    const at = esc('@' + p.name), re = new RegExp(at.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'gu');
    out = out.replace(re, `<span class="cktag${p.me ? ' me' : ''}">${at}</span>`);
  }
  return out;
}
// The stored text without the line meant for older builds.
const clean = b => String(b || '').split(GIF_NOTE).join('').split(PHOTO_NOTE).join('').trim();
const mediaBody = (caption, note) => caption ? caption.slice(0, 1900) + '\n\n' + note : note;

// @tags in a textarea. people() returns [{id,name,brand?}]. tags() gives the ids still named in the text.
function tagger(area, people, onChange) {
  if (!area || area.dataset.ck) return null; area.dataset.ck = '1';
  const chosen = new Map(); let list = null, hits = [], at = -1, sel = 0;
  const id = 'ck-' + Math.random().toString(36).slice(2);
  area.setAttribute('aria-autocomplete', 'list'); area.setAttribute('aria-controls', id);
  const close = () => { list?.remove(); list = null; hits = []; at = -1; area.setAttribute('aria-expanded', 'false'); area.removeAttribute('aria-activedescendant'); };
  const show = () => {
    if (!hits.length) return close();
    if (!list) { list = document.createElement('div'); list.id = id; list.className = 'cklist'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'People to tag');
      area.parentElement.style.position ||= 'relative'; area.parentElement.appendChild(list);
      list.addEventListener('mousedown', e => { const o = e.target.closest('[data-k]'); if (o) { e.preventDefault(); pick(+o.dataset.k); } }); }
    list.innerHTML = hits.map((p, i) => `<div role="option" id="${id}-${i}" data-k="${i}" aria-selected="${i === sel}">${esc(p.name)}${p.brand ? ' <span>Brand</span>' : p.detail ? ` <span>${esc(p.detail)}</span>` : ''}</div>`).join('');
    area.setAttribute('aria-expanded', 'true'); area.setAttribute('aria-activedescendant', `${id}-${sel}`);
  };
  const scan = () => {
    const v = area.value, end = area.selectionStart ?? v.length, m = v.slice(0, end).match(/(^|\s)@([\p{L}\p{N} .'-]{0,24})$/u);
    if (!m) return close();
    at = end - m[2].length - 1; const q = m[2].toLowerCase().trim();
    hits = (people() || []).filter(p => p?.name && (!q || p.name.toLowerCase().split(/\s+/).some(w => w.startsWith(q)) || p.name.toLowerCase().startsWith(q))).slice(0, 6); sel = 0; show();
  };
  const pick = i => { const p = hits[i]; if (!p) return; const v = area.value, end = area.selectionStart ?? v.length, ins = '@' + p.name + ' ';
    area.value = v.slice(0, at) + ins + v.slice(end); const pos = at + ins.length; area.setSelectionRange(pos, pos); chosen.set(p.id, p.name); close(); area.focus(); onChange?.(); };
  area.addEventListener('input', scan); area.addEventListener('click', scan); area.addEventListener('blur', () => setTimeout(close, 150));
  area.addEventListener('keydown', e => { if (!list) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; show(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); } }, true);
  return { tags: () => [...chosen].filter(([, n]) => area.value.includes('@' + n)).map(([i]) => i).slice(0, 25), reset: () => { chosen.clear(); close(); } };
}

const CSS = `.cktag{font-weight:600;color:var(--ink,#2b2523);background:var(--blush,#f6e7e1);border-radius:6px;padding:0 3px}.mine .cktag,.mmsg.mine .cktag{color:inherit;background:rgba(255,255,255,.18)}.cktag.me{outline:1px solid currentColor}
.cklist{position:absolute;left:0;bottom:calc(100% + 6px);z-index:20;min-width:220px;max-width:min(320px,90vw);background:var(--card,#fff);border:1px solid var(--line,#e8dcd6);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.12);padding:6px}
.cklist [role=option]{padding:10px 12px;border-radius:10px;cursor:pointer;font-size:14px}.cklist [role=option][aria-selected=true],.cklist [role=option]:hover{background:var(--card2,#faf3ef)}.cklist span{color:var(--mute,#7a6e6a);font-size:12px;margin-left:4px}
.ckbtn{flex:none;all:unset;cursor:pointer;box-sizing:border-box;min-width:44px;height:44px;padding:0 10px;display:grid;place-items:center;border-radius:22px;border:1px solid var(--line,#e8dcd6);font-size:12px;font-weight:700;letter-spacing:.04em}.ckbtn:focus-visible{outline:2px solid var(--ink,#2b2523)}.ckbtn[hidden]{display:none}`;
const style = () => { if (document.getElementById('ck-css')) return; const s = document.createElement('style'); s.id = 'ck-css'; s.textContent = CSS; document.head.appendChild(s); };
style();

window.ChatKit = { gifsOn: !!KEY, pickGif, gifHtml, gifOk, textHtml, tagger, clean, mediaBody, GIF_NOTE, PHOTO_NOTE, esc };
})();
