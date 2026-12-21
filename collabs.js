/* The Collabist: gifted collabs (top of the Gifting tab).
   One-off creators who get a gift for a set of posts, without joining the rep team. The creator accepts on a private
   page (collab.html?k=...), a $0 order lands in Shopify, the posting clock starts on delivery, posts are found through
   the brand's Instagram or pasted by the creator, and the owner can invite them to the team.
   Loaded by index.html, which exposes window.CB (its client, state and helpers). Backend: gifted_collabs.sql + gifted-collabs function. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
/** The product's own page on its store, to see every photo and detail. */
const onStore = (u, t) => u && /^https:\/\//.test(u) ? `<a href="${h(u)}" target="_blank" rel="noopener" aria-label="See ${h(t)} on the store (opens a new tab)" style="display:inline-block;font-size:13px;font-weight:600;color:var(--ink);text-underline-offset:3px;padding:6px 0">See it on the store ↗</a>` : '';
const SITE = 'https://thecollabist.app';
const C = S.cl = { list: [], missing: false, edit: null, busy: false, showOld: false };
const money = n => n == null || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const day = v => v ? new Date(String(v).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const handle = s => String(s || '').trim().replace(/^@/, '');
const shopOf = p => p?.settings?.shop_domain || p?.shopify_domain || '';
const shopProgs = () => S.programs.filter(p => CB.inBrand(p.id) && shopOf(p));
const progName = id => S.programs.find(p => p.id === id)?.name || '';
const linkOf = c => `${SITE}/collab.html?k=${c.page_key}`;
const copy = (txt, ok) => navigator.clipboard?.writeText(txt).then(() => toast(ok), () => toast(txt)) ?? toast(txt);
const redraw = () => { if (S.tab === 'gifting') { const y = scrollY; CB.render(); scrollTo(0, y); } };
const priceOf = it => Math.max(0, ...(it.variants || []).map(v => +v.price || 0));
const need = d => { const p = []; const n = (k, one, many) => { const v = +(d?.[k] || 0); if (v > 0) p.push(v === 1 ? '1 ' + one : v + ' ' + many); };
  n('reels', 'reel', 'reels'); n('carousels', 'carousel', 'carousels'); n('stories', 'story', 'stories'); return p.join(', ') || 'a post'; };
const STATUS = { invited: ['Waiting for them', ''], accepted: ['Order not placed', 'warn'], ordered: ['To pack in Shopify', 'warn'], shipped: ['Shipped', ''], delivered: ['Delivered', ''],
  posted: ['Posted', 'ok'], done: ['Done', 'ok'], declined: ['Passed', ''], cancelled: ['Cancelled', ''] };
const RIGHTS = { repost: 'Repost with credit', ads_90: 'Repost + ads for 90 days' };

async function fn(body) {
  const r = await sb.functions.invoke('gifted-collabs', { body });
  if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch {} return { error: m }; }
  return r.data || {};
}
async function load() {
  const ids = S.programs.map(p => p.id); if (!ids.length) return;
  const r = await sb.from('collabs').select('*').in('program_id', ids).order('created_at', { ascending: false }).limit(300);
  if (r.error) { C.missing = /collabs/.test(r.error.message || ''); C.list = []; return; }
  C.missing = false; C.list = r.data || [];
}

/* ---------- the new-collab form ---------- */
function form() {
  const e = C.edit, ps = shopProgs(), p = ps.find(x => x.id === e.pid) || ps[0];
  const img = u => u && /^https:\/\//.test(u) ? `<img src="${h(u)}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:10px;flex:none">` : '<span style="width:44px;height:44px;border-radius:10px;background:var(--card2,#f8f0eb);flex:none"></span>';
  const sizes = it => { const v = (it.variants || []).filter(x => x.available !== false); return !v.length ? 'Sold out' : v.length === 1 && v[0].title === 'Default Title' ? 'One size' : v.map(x => x.title).join(', '); };
  const f = e.f;
  return `<section class="panel mt"><div class="row sp"><h3 style="margin:0">New gifted collab</h3><button class="b sm ghost" data-cl="cancelNew">Cancel</button></div>
  <form id="clForm" class="grid2 mt">
    <div>
      ${ps.length > 1 ? `<label>From<select name="pid">${ps.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>` : ''}
      <div class="f2"><label>First name<input name="fn" required maxlength="60" value="${h(f.fn)}"></label><label>Instagram<input name="ig" maxlength="31" placeholder="@handle" value="${h(f.ig)}"></label></div>
      <label>Email (to send the link and tracking)<input name="em" type="email" maxlength="200" value="${h(f.em)}"></label>
      <label>Note for them (optional)<input name="note" maxlength="500" placeholder="We love Winnie's style and think she'd look great in this!" value="${h(f.note)}"></label>
      <p class="meta mt"><b>What you're asking for</b></p>
      <div class="f2"><label>Reels<input name="reels" type="number" min="0" max="10" value="${h(f.reels)}"></label><label>Carousels<input name="car" type="number" min="0" max="10" value="${h(f.car)}"></label>
        <label>Stories<input name="sto" type="number" min="0" max="10" value="${h(f.sto)}"></label><label>Post within (days after delivery)<input name="days" type="number" min="1" max="90" value="${h(f.days)}"></label></div>
      <label>Anything specific (optional)<input name="ask" maxlength="300" placeholder="Show the harness on a walk; mention the reflective trim" value="${h(f.ask)}"></label>
      <label>Usage rights<select name="rights"><option value="repost" ${f.rights === 'repost' ? 'selected' : ''}>Repost with credit on our accounts and site</option><option value="ads_90" ${f.rights === 'ads_90' ? 'selected' : ''}>Repost, plus paid ads for 90 days</option></select></label>
      <div class="f2"><label style="display:flex;gap:8px;align-items:center;color:var(--text)"><input name="code" type="checkbox" style="width:auto" ${f.code ? 'checked' : ''}> ${kept('Give them a code for followers')}</label>
        <label>Code discount (%)<input name="pct" type="number" min="5" max="50" value="${h(f.pct)}"></label></div>
      <p class="meta">${kept('The code is made when they accept, works once per customer, and ends after 60 days.')}</p>
    </div>
    <div>
      <p class="meta"><b>The gift</b></p>
      <div class="row"><input id="cl_q" placeholder="Search ${h(p.name)} products" value="${h(e.q)}" style="flex:1"><button type="button" class="b sm ghost" data-cl="search">Search</button></div>
      ${e.err ? `<p class="meta" style="color:var(--warn)">${h(e.err)}</p>` : ''}
      <ul class="list" style="max-height:300px;overflow:auto">${(e.products || []).map(x => { const on = e.picked.some(y => y.product_id === x.product_id);
        return `<li><div class="row" style="gap:10px;align-items:center">${img(x.image)}<div><div class="who">${h(x.title)}</div><div class="meta">${money(priceOf(x))} · ${h(sizes(x))}</div>${onStore(x.url, x.title)}</div></div>
        <button type="button" class="b sm ${on ? '' : 'ghost'}" data-cl="prod" data-id="${h(x.product_id)}" ${!on && e.picked.length >= 8 ? 'disabled' : ''}>${on ? 'Added' : 'Add'}</button></li>`; }).join('') || `<li><span class="meta">${e.products ? 'No products matched.' : 'Loading…'}</span></li>`}</ul>
      ${e.picked.length ? `<p class="meta mt"><b>Offering</b> ${e.picked.map(x => h(x.title)).join(', ')} · ${money(e.picked.reduce((s, x) => s + priceOf(x), 0))} retail in all</p>` : ''}
      <label class="mt">Let them choose, up to this much retail (optional)<input name="budget" type="number" min="1" step="1" placeholder="Leave empty to send everything above" value="${h(f.budget)}"></label>
      <label style="display:flex;gap:8px;align-items:center;color:var(--text)"><input name="send" type="checkbox" style="width:auto" ${f.send ? 'checked' : ''}> ${kept('Email them the link now')}</label>
      <button class="b mt" ${C.busy || !e.picked.length ? 'disabled' : ''}>${C.busy ? 'Creating…' : e.picked.length ? 'Create the collab' : 'Add a product first'}</button>
      <p class="meta">${kept("Nothing is ordered until they accept. Then a $0 order with free shipping lands in Shopify, tagged Gifted collab.")}</p>
    </div>
  </form></section>`;
}
function keepForm() {
  const f = document.getElementById('clForm'); if (!f || !C.edit) return;
  const v = n => f[n]?.value ?? '';
  C.edit.f = { fn: v('fn'), ig: v('ig'), em: v('em'), note: v('note'), reels: v('reels'), car: v('car'), sto: v('sto'), days: v('days'), ask: v('ask'), rights: v('rights'),
    code: !!f.code?.checked, pct: v('pct'), budget: v('budget'), send: !!f.send?.checked };
  if (f.pid && f.pid.value !== C.edit.pid) { C.edit.pid = f.pid.value; C.edit.products = null; C.edit.picked = []; search(); }
  const q = document.getElementById('cl_q'); if (q) C.edit.q = q.value;
}
async function search() {
  const e = C.edit; if (!e) return; const pid = e.pid || shopProgs()[0]?.id; e.pid = pid; e.products = null; redraw();
  const r = await fn({ action: 'products', program_id: pid, q: (e.q || '').trim() });
  if (C.edit !== e) return; e.products = r.products || []; e.err = r.error || null; redraw();
}

/* ---------- the list ---------- */
function card(c) {
  const [label, tone] = STATUS[c.status] || [c.status, ''];
  const p = S.programs.find(x => x.id === c.program_id), shop = c.shop || shopOf(p);
  const num = (c.order_id || '').split('/').pop();
  const left = c.due_on && c.delivered_at ? Math.round((new Date(c.due_on + 'T12:00:00') - new Date(new Date().toISOString().slice(0, 10) + 'T12:00:00')) / 864e5) : null;
  const what = c.claim?.choices?.length ? c.claim.choices.map(x => x.label).join(', ') : (c.items || []).map(x => x.title).join(', ') + (c.budget != null ? ` (they choose up to ${money(c.budget)})` : '');
  const due = ['shipped', 'delivered'].includes(c.status) && c.due_on ? (left == null ? `posts due about ${day(c.due_on)}` : left < 0 ? `<b style="color:var(--warn)">post was due ${day(c.due_on)}</b>` : `posts due ${day(c.due_on)} (${left} day${left === 1 ? '' : 's'})`) : '';
  const posts = (c.posts || []).map(x => x.url && /^https:\/\//.test(x.url) ? `<a href="${h(x.url)}" target="_blank" rel="noopener">${h({ reel: 'Reel', carousel: 'Carousel', tiktok: 'TikTok', story: 'Stories' }[x.kind] || 'Post')}</a>${x.likes != null ? ` <span class="meta">${x.likes} likes · ${x.comments ?? 0} comments</span>` : ''}` : 'Stories (they said they posted)').join(' · ');
  const btn = (act, txt, ghost = true) => `<button class="b sm ${ghost ? 'ghost' : ''}" data-cl="${act}" data-id="${c.id}">${txt}</button>`;
  const canInvite = !c.converted_at && (c.email || c.claim?.email) && ['ordered', 'shipped', 'delivered', 'posted', 'done'].includes(c.status);
  return `<li><div style="flex:1 1 320px"><div class="who">${h(c.first_name)}${c.handle ? ` <a class="meta" href="https://www.instagram.com/${encodeURIComponent(handle(c.handle))}/" target="_blank" rel="noopener">@${h(handle(c.handle))}</a>` : ''}${S.brand === 'all' && S.programs.length > 1 ? ` <span class="meta">· ${h(progName(c.program_id))}</span>` : ''}
      ${c.strong_post && !c.converted_at ? ' <span class="pill ok">Beating your team average</span>' : ''}${c.converted_at ? ' <span class="pill">Invited to the team</span>' : ''}</div>
    <div class="meta">${h(what)}</div>
    <div class="meta">Asked for ${h(need(c.deliverables))} within ${c.post_within_days} days of delivery · ${h(RIGHTS[c.rights] || c.rights)}${c.rights === 'ads_90' && c.posts?.[0]?.at ? ' (ads through ' + day(new Date(new Date(c.posts[0].at).getTime() + 90 * 864e5).toISOString()) + ')' : ''}</div>
    ${due ? `<div class="meta">${due}</div>` : ''}
    ${posts ? `<div class="meta">${posts}</div>` : ''}
    ${c.code ? `<div class="meta">Code <b>${h(c.code)}</b> (${c.code_percent}% off, ends ${day(c.code_ends_on)})${c.code_uses != null ? ` · ${c.code_uses} use${c.code_uses === 1 ? '' : 's'}${c.code_sales != null ? ', ' + money(c.code_sales) + ' in sales' : ''}` : ''}</div>` : ''}
    ${c.claim?.dog?.name ? `<div class="meta">Dog: ${h([c.claim.dog.name, c.claim.dog.breed, c.claim.dog.size].filter(Boolean).join(', '))}</div>` : ''}</div>
    <div class="row"><span class="pill ${tone}">${h(label)}</span>${c.order_name ? `<span class="meta">${h(c.order_name)}</span>` : ''}
      ${['invited', 'accepted', 'ordered', 'shipped', 'delivered', 'posted'].includes(c.status) ? btn('copy', 'Copy their link') : ''}
      ${c.status === 'invited' && c.email ? btn('email', c.invite_email_sent_at ? 'Email it again' : 'Email the link') : ''}
      ${c.status === 'accepted' ? btn('order', 'Place the $0 order', false) : ''}
      ${num && shop ? `<a class="b sm ghost" href="https://admin.shopify.com/store/${encodeURIComponent(shop.replace('.myshopify.com', ''))}/orders/${h(num)}" target="_blank" rel="noopener">${c.tracking_url ? 'Order' : 'Open in Shopify'}</a>` : ''}
      ${c.tracking_url && /^https:\/\//.test(c.tracking_url) ? `<a class="b sm ghost" href="${h(c.tracking_url)}" target="_blank" rel="noopener">Track</a>` : ''}
      ${c.status === 'posted' ? btn('done', 'Mark complete', false) : ''}
      ${canInvite ? btn('convert', 'Invite to the team', !c.strong_post) : ''}
      ${['invited', 'accepted'].includes(c.status) ? btn('cancel', 'Cancel') : ''}</div></li>`;
}
function view() {
  if (C.missing) return `<section class="panel"><h3>Gifted collabs</h3><p class="meta">${kept('Almost ready: the gifted collabs tables still need to be added to the database.')}</p></section>`;
  const mine = C.list.filter(c => CB.inBrand(c.program_id));
  const g = st => mine.filter(c => st.includes(c.status));
  const waiting = g(['invited']), going = g(['accepted', 'ordered', 'shipped', 'delivered']), posted = g(['posted']), old = g(['done', 'declined', 'cancelled']);
  const group = (t, list, note) => list.length ? `<p class="meta mt"><b>${t}</b>${note ? ' · ' + note : ''}</p><ul class="list">${list.map(card).join('')}</ul>` : '';
  const can = shopProgs().length;
  return `<section class="panel"><div class="row sp"><div><h3 style="margin:0">Gifted collabs</h3><p class="meta">${kept('One-off creators: they get a gift for a few posts, without joining the team. They accept on a private page, pick sizes, and a $0 order lands in Shopify. The posting clock starts when it arrives.')}</p></div>
    <div class="row">${going.length || posted.length ? `<button class="b sm ghost" data-cl="refresh">Check for updates</button>` : ''}${can ? `<button class="b sm" data-cl="new">New gifted collab</button>` : `<button class="b sm ghost" data-tab="settings">Connect Shopify first</button>`}</div></div>
    ${C.created ? `<div class="panel mt" style="background:var(--card2,#f8f0eb)"><p><b>Created.</b> ${C.created.emailed ? 'We emailed them the link.' : 'Send them this link (DM works great):'}</p><div class="row"><input readonly value="${h(C.created.link)}" style="flex:1"><button class="b sm" data-cl="copyNew">Copy</button><button class="b sm ghost" data-cl="closeNew">Done</button></div></div>` : ''}
    ${C.edit ? '' : mine.length ? '' : `<p class="meta mt">${kept('No gifted collabs yet. Start one when a creator you like reaches out, or after a DM.')}</p>`}
    ${group('Waiting for them to accept', waiting)}${group('In progress', going)}${group('Posted', posted, 'mark complete once everything is up')}
    ${old.length ? `<p class="meta mt"><button class="b sm ghost" data-cl="old">${C.showOld ? 'Hide' : 'Show'} finished (${old.length})</button></p>${C.showOld ? `<ul class="list">${old.map(card).join('')}</ul>` : ''}` : ''}
  </section>${C.edit ? form() : ''}`;
}

/* ---------- clicks and the form ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-cl]'); if (!t) return;
  const a = t.dataset.cl, id = t.dataset.id, c = C.list.find(x => x.id === id);
  if (a === 'new') { const p = shopProgs()[0]; C.created = null;
    C.edit = { pid: p?.id, q: '', products: null, picked: [], err: null, f: { fn: '', ig: '', em: '', note: '', reels: 1, car: 0, sto: 2, days: 14, ask: '', rights: 'repost', code: false, pct: 10, budget: '', send: true } };
    search(); return; }
  if (a === 'cancelNew') { C.edit = null; return redraw(); }
  if (a === 'search') { keepForm(); return search(); }
  if (a === 'prod') { keepForm(); const x = (C.edit.products || []).find(y => y.product_id === id); if (!x) return;
    C.edit.picked = C.edit.picked.some(y => y.product_id === id) ? C.edit.picked.filter(y => y.product_id !== id) : [...C.edit.picked, x].slice(0, 8); return redraw(); }
  if (a === 'copyNew') return copy(C.created.link, 'Link copied');
  if (a === 'closeNew') { C.created = null; return redraw(); }
  if (a === 'old') { C.showOld = !C.showOld; return redraw(); }
  if (a === 'copy' && c) return copy(linkOf(c), `Link copied. Send it to ${c.first_name}.`);
  const run = async (body, ok, confirmText) => {
    if (confirmText && !confirm(confirmText)) return;
    t.disabled = true; const r = await fn(body); t.disabled = false;
    if (r.error) return toast(r.error);
    toast(typeof ok === 'function' ? ok(r) : ok); await load(); redraw();
  };
  if (a === 'refresh') { const ids = [...new Set(C.list.filter(x => CB.inBrand(x.program_id) && ['ordered', 'shipped', 'delivered', 'posted'].includes(x.status)).map(x => x.program_id))];
    t.disabled = true; t.textContent = 'Checking…';
    return (async () => { let n = { shipped: 0, delivered: 0, posts: 0, cancelled: 0 }, err = null;
      for (const pid of ids) { const r = await fn({ action: 'refresh', program_id: pid }); if (r.error) err = r.error; else for (const k of Object.keys(n)) n[k] += r[k] || 0; }
      const parts = [n.shipped && `${n.shipped} shipped`, n.delivered && `${n.delivered} delivered`, n.posts && `${n.posts} new post${n.posts === 1 ? '' : 's'}`, n.cancelled && `${n.cancelled} cancelled`].filter(Boolean);
      toast(err || (parts.length ? parts.join(', ') + '.' : 'Nothing new yet.')); await load(); redraw(); })(); }
  if (!c) return;
  if (a === 'email') return run({ action: 'email_invite', id }, `Emailed ${c.first_name} the link`);
  if (a === 'order') return run({ action: 'order', id }, r => `Order ${r.order_name} is in Shopify`);
  if (a === 'done') return run({ action: 'done', id }, 'Marked complete');
  if (a === 'cancel') return run({ action: 'cancel', id }, 'Cancelled', `Cancel ${c.first_name}'s gifted collab? Their link will stop working.`);
  if (a === 'convert') return run({ action: 'convert', id }, r => r.emailed ? `Invited ${c.first_name}. They got an email to download the app.` : `Invited ${c.first_name}. Send them the app link: they sign in with ${c.claim?.email || c.email}.`,
    `Invite ${c.first_name} to ${progName(c.program_id)}'s rep team? They'll get an email, and when they sign in with ${c.claim?.email || c.email} their profile is set up with what they already gave you.`);
});
document.addEventListener('change', e => { if (e.target.closest('#clForm') && e.target.name === 'pid') keepForm(); });
document.addEventListener('submit', e => {
  if (e.target.id !== 'clForm') return; e.preventDefault(); keepForm();
  const ed = C.edit, f = ed.f;
  if (!f.fn.trim()) return toast('Add their first name');
  if (!(+f.reels || +f.car || +f.sto)) return toast('Ask for at least one reel, carousel, or story');
  if (f.send && !f.em.trim()) return toast('Add their email, or untick "Email them the link"');
  C.busy = true; redraw();
  (async () => {
    const r = await fn({ action: 'create', program_id: ed.pid, first_name: f.fn.trim(), handle: f.ig, email: f.em.trim() || null, note: f.note.trim() || null,
      items: ed.picked, budget: f.budget === '' ? null : +f.budget, deliverables: { reels: +f.reels || 0, carousels: +f.car || 0, stories: +f.sto || 0, ask: f.ask.trim() || null },
      post_within_days: +f.days || 14, rights: f.rights, code_percent: f.code ? +f.pct || 10 : null, send_email: f.send });
    C.busy = false;
    if (r.error) { toast(r.error); return redraw(); }
    C.edit = null; C.created = { link: r.link, emailed: r.emailed }; await load(); redraw();
  })();
});

CB.views.collabs = view;
CB.loaders.push(load);
CB.ready();
})();
