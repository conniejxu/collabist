/* The Collabist: Gift sets (brand dashboard, Brand > Gift sets).
   A brand plans a seasonal, limited edition gift set and sells it as one product in its own Shopify store.
   Other brands opt in with one product each: invited by link (no account needed) or by answering the open call
   from their own dashboard. Each brand ships its own piece to the buyer, and the host pays it per set shipped.
   Any brand on The Collabist can host, and any brand can join someone else's set.
   Loaded by index.html (window.CB). Backend: gift_sets.sql + the gift-sets edge function. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
/** The product's own page on its store, to see every photo and detail. */
const onStore = (u, t) => u && /^https:\/\//.test(u) ? `<a href="${h(u)}" target="_blank" rel="noopener" aria-label="See ${h(t)} on the store (opens a new tab)" style="display:inline-block;font-size:13px;font-weight:600;color:var(--ink);text-underline-offset:3px;padding:6px 0">See it on the store ↗</a>` : '';
const SITE = 'https://thecollabist.app';
if (!document.getElementById('gsCss')) { const st = document.createElement('style'); st.id = 'gsCss';
  st.textContent = '.gsGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:12px}.gsCard{border:1px solid var(--line);border-radius:18px;padding:14px;background:var(--card);display:flex;flex-direction:column;gap:6px}.gsCard img,.gsImg{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px;background:var(--blush)}.gsTwo{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:0 14px}.gsInfo{all:unset;cursor:pointer;display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1px solid var(--line);font:600 12px/1 Georgia,serif;font-style:italic;color:var(--mute);vertical-align:middle;margin-left:6px}.gsInfo:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.gsBar{height:8px;border-radius:99px;background:var(--blush);overflow:hidden}.gsBar i{display:block;height:100%;background:var(--ink)}.gsSteps{list-style:none;margin:0;padding:0}.gsSteps li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)}.gsSteps li:first-child{border-top:0}.gsSteps .ck{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;border:1px solid var(--line);font-size:12px}.gsSteps .ck.on{background:var(--sage);color:var(--ok);border-color:var(--sage)}.gsTable{width:100%;border-collapse:collapse;font-size:14px}.gsTable th{text-align:left;font-weight:600;color:var(--mute);font-size:12px;padding:6px 8px;border-bottom:1px solid var(--line)}.gsTable td{padding:8px;border-bottom:1px solid var(--line);vertical-align:top}.gsScroll{overflow-x:auto}';
  document.head.appendChild(st); }
const G = S.gs = { list: [], partners: [], orders: [], ships: [], mine: [], calls: null, missing: false, open: null, edit: null, join: null, busy: null, info: false, pick: null, found: null };
const money = n => n == null || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const day = v => v ? new Date(String(v).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const handle = s => String(s || '').trim().replace(/^@/, '');
const progName = id => S.programs.find(p => p.id === id)?.name || '';
const redraw = () => { if (S.tab === 'giftsets') { const y = scrollY; CB.render(); scrollTo(0, y); } };
const copy = (txt, ok) => navigator.clipboard?.writeText(txt).then(() => toast(ok), () => toast(txt)) ?? toast(txt);
const ask = (q, def = '') => { const v = prompt(q, def); return v == null ? null : v.trim(); };
const setOf = id => G.list.find(x => x.id === id);
const partnersOf = sid => G.partners.filter(p => p.set_id === sid);
const accepted = sid => partnersOf(sid).filter(p => p.status === 'accepted');
const edition = s => Math.min(s.edition_size, ...accepted(s.id).map(p => p.units ?? s.edition_size));
const pageLink = p => `${SITE}/giftset.html?k=${p.page_key}`;
const SSTAT = { draft: ['Planning', ''], inviting: ['Inviting brands', ''], selling: ['On sale', 'ok'], sold_out: ['Sold out', 'ok'], closed: ['Closed', ''], cancelled: ['Cancelled', ''] };
const PSTAT = { invited: ['Invited', ''], requested: ['Asked to join', 'warn'], offered: ['Offer in', 'warn'], accepted: ['In the set', 'ok'], declined: ['Declined', ''], withdrawn: ['Left', ''] };
const XSTAT = { to_ship: ['To ship', 'warn'], ordered: ['In their store', ''], shipped: ['Shipped', 'ok'], cancelled: ['Cancelled', ''] };
const INFO = 'A gift set is a limited edition bundle you sell as one product in your store. Other brands opt in with one product each and ship their piece to the buyer themselves. You set the edition size and pay each brand an agreed amount per set it ships. Any brand on The Collabist can host one or join one.';
const infoBtn = () => `<button class="gsInfo" data-gs="info" aria-expanded="${G.info}" aria-label="What is a gift set?">i</button>`;
const infoText = () => G.info ? `<p class="meta" style="max-width:62ch">${kept(INFO)}</p>` : '';

async function fn(body) {
  const r = await sb.functions.invoke('gift-sets', { body });
  if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch {} return { error: m }; }
  return r.data || {};
}

/* ---------- load ---------- */
async function load() {
  const ids = S.programs.map(p => p.id); if (!ids.length) return;
  const r = await sb.from('gift_sets').select('*').in('program_id', ids).order('created_at', { ascending: false });
  if (r.error) { G.missing = /gift_sets/.test(r.error.message || ''); G.list = []; return; }
  G.missing = false; G.list = r.data || [];
  const sids = G.list.map(x => x.id);
  if (sids.length) {
    const [p, o] = await Promise.all([sb.from('gift_set_partners').select('*').in('set_id', sids).order('created_at'), sb.from('gift_set_orders').select('*').in('set_id', sids).order('ordered_at', { ascending: false }).limit(1000)]);
    G.partners = p.data || []; G.orders = o.data || [];
    const oids = G.orders.map(x => x.id);
    G.ships = oids.length ? ((await sb.from('gift_set_shipments').select('*').in('order_id', oids)).data || []) : [];
  } else { G.partners = []; G.orders = []; G.ships = []; }
  const m = await fn({ action: 'my_sets', program_ids: ids }); G.mine = m.sets || [];
}
async function loadCalls() {
  const pid = S.brand !== 'all' ? S.brand : S.programs[0]?.id; if (!pid) return;
  G.calls = null; const r = await fn({ action: 'open_calls', program_id: pid }); G.calls = r.calls || []; G.callsFor = pid; redraw();
}

/* ---------- list ---------- */
function setCard(s) {
  const [lbl, cls] = SSTAT[s.status] || [s.status, ''], ed = edition(s), inn = accepted(s.id).length;
  const wait = partnersOf(s.id).filter(p => ['offered', 'requested'].includes(p.status)).length;
  return `<div class="gsCard">${s.image_url ? `<img src="${h(s.image_url)}" alt="" loading="lazy">` : ''}
    <div class="row sp"><b>${h(s.title)}</b><span class="pill ${cls}">${h(lbl)}</span></div>
    <div class="meta" style="margin:0">${h([s.season, `edition of ${ed}`, S.programs.length > 1 ? progName(s.program_id) : ''].filter(Boolean).join(' · '))}</div>
    <div class="meta" style="margin:0">${inn} ${inn === 1 ? 'brand' : 'brands'} in${wait ? ` · <b>${wait} waiting on you</b>` : ''}${s.listing_version && ['draft', 'inviting'].includes(s.status) ? ` · ${approvedCount(s)} of ${inn} approved` : ''}${['selling', 'sold_out', 'closed'].includes(s.status) ? ` · ${s.sold} sold` : ''}</div>
    <button class="b sm ghost" data-gs="open" data-id="${s.id}" style="align-self:flex-start;margin-top:4px">Open</button></div>`;
}
function mineBlock() {
  if (!G.mine.length) return '';
  return `<section class="panel mt"><h3 style="margin:0 0 4px">Sets you're in</h3><p class="meta">${kept('Gift sets other brands are hosting with your product in them.')}</p>
    <ul class="list">${G.mine.map(m => { const [l, c] = PSTAT[m.status] || [m.status, ''];
      return `<li><div><div class="who">${h(m.set.title)} <span class="meta">· hosted by ${h(m.set.host)}</span></div>
        <div class="meta">${h([m.product_title, m.payout != null ? money(m.payout) + ' per set' : '', S.programs.length > 1 ? progName(m.program_id) : ''].filter(Boolean).join(' · '))}${m.to_ship ? ` · <b>${m.to_ship} to ship</b>` : ''}${m.approval === 'waiting' ? ' · <b>listing needs your OK</b>' : m.approval === 'changes' ? ' · you asked for changes' : ''}</div></div>
        <div class="row"><span class="pill ${c}">${h(l)}</span><a class="b sm ${m.approval === 'waiting' ? '' : 'ghost'}" href="${h(m.link)}" target="_blank" rel="noopener">${m.approval === 'waiting' ? 'Review and approve' : 'Open your page'}</a></div></li>`; }).join('')}</ul></section>`;
}
function callsBlock() {
  const pid = S.brand !== 'all' ? S.brand : S.programs[0]?.id;
  if (G.callsFor !== pid) { G.callsFor = pid; setTimeout(loadCalls, 0); }
  const head = `<section class="panel mt"><h3 style="margin:0 0 4px">Open calls from other brands</h3><p class="meta">${kept(`Sets that are looking for brands to join${S.programs.length > 1 && S.brand === 'all' ? ', shown for ' + h(progName(pid)) : ''}. Ask to join with one product: the host decides, and you ship your own piece if it sells.`)}</p>`;
  if (G.calls == null) return head + '<p class="meta">Loading…</p></section>';
  if (!G.calls.length) return head + `<p class="meta">${kept('No open calls right now. When a brand opens its set to others, it shows up here.')}</p></section>`;
  return head + `<div class="gsGrid">${G.calls.map(c => `<div class="gsCard">${c.image_url ? `<img src="${h(c.image_url)}" alt="" loading="lazy">` : ''}
      <b>${h(c.title)}</b><div class="meta" style="margin:0">${h([c.host, c.season, `edition of ${c.edition_size}`].filter(Boolean).join(' · '))}</div>
      ${c.story ? `<div class="meta" style="margin:0">${h(c.story.slice(0, 180))}${c.story.length > 180 ? '…' : ''}</div>` : ''}
      <div class="meta" style="margin:0">${h([c.payout_default != null ? money(c.payout_default) + ' per set suggested' : '', c.join_by ? 'join by ' + day(c.join_by) : '', `${c.spots_left} ${c.spots_left === 1 ? 'spot' : 'spots'} left`].filter(Boolean).join(' · '))}</div>
      ${c.mine ? `<div class="row"><span class="pill ${PSTAT[c.mine.status]?.[1] || ''}">${h(PSTAT[c.mine.status]?.[0] || c.mine.status)}</span><a class="b sm ghost" href="${h(c.mine.link)}" target="_blank" rel="noopener">Your page</a></div>`
        : `<button class="b sm" data-gs="join" data-id="${c.id}" style="align-self:flex-start">Ask to join</button>`}
      ${G.join?.id === c.id ? joinForm(c, pid) : ''}</div>`).join('')}</div></section>`;
}
function joinForm(c, pid) {
  return `<form id="gsJoin" class="mt" data-set="${c.id}" data-pid="${pid}">
    <label>Product you'd put in the set<input name="product_title" required maxlength="160"></label>
    <div class="gsTwo"><label>Units you can commit<input name="units" type="number" min="1" max="10000" value="${c.edition_size}" required></label>
    <label>Paid per set ($)<input name="payout" type="number" min="0" step="0.01" value="${c.payout_default ?? ''}" required></label></div>
    <div class="gsTwo"><label>Retail value ($)<input name="retail_value" type="number" min="0" step="0.01"></label>
    <label>Product link<input name="product_url" type="url" placeholder="https://"></label></div>
    <label>Photo link (optional)<input name="image_url" type="url" placeholder="https://"></label>
    <label>Note to ${h(c.host)} (optional)<textarea name="partner_note" maxlength="600"></textarea></label>
    <div class="row"><button class="b sm" ${G.busy === 'join' ? 'disabled' : ''}>${G.busy === 'join' ? 'Sending…' : 'Send my offer'}</button><button type="button" class="b sm ghost" data-gs="join" data-id="">Cancel</button></div></form>`;
}

/* ---------- new / edit ---------- */
const blank = () => ({ title: '', season: '', story: '', image_url: '', edition_size: 50, price: '', payout_default: '', join_by: '', sale_starts: '', sale_ends: '', max_partners: 6, ship_within_days: 3, ships_note: '', open_call: false });
function form() {
  const e = G.edit, f = e.f, isNew = !e.id;
  const v = k => h(f[k] ?? '');
  return `<section class="panel"><h3 style="margin:0 0 10px">${isNew ? 'Plan a gift set' : 'Edit ' + h(f.title)}</h3>
  <form id="gsForm">
    ${isNew && S.programs.length > 1 ? `<label>Hosted by<select name="pid">${S.programs.map(p => `<option value="${p.id}" ${e.pid === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>` : ''}
    <div class="gsTwo"><label>Name<input name="title" value="${v('title')}" required maxlength="80" placeholder="The Cozy Season Set"></label>
    <label>Season<input name="season" value="${v('season')}" maxlength="40" placeholder="Holiday 2026"></label></div>
    <label>What it is<textarea name="story" maxlength="1200" placeholder="${h('What goes in it, who it is for, and why these brands belong together. Brands see this before they opt in.')}">${v('story')}</textarea></label>
    <label>Photo or mood image link (optional)<input name="image_url" type="url" value="${v('image_url')}" placeholder="https://"></label>
    <div class="gsTwo"><label>Edition size<input name="edition_size" type="number" min="1" max="10000" value="${v('edition_size')}" required></label>
    <label>Set price ($)<input name="price" type="number" min="0" step="0.01" value="${v('price')}"></label></div>
    <div class="gsTwo"><label>Paid to each brand per set ($)<input name="payout_default" type="number" min="0" step="0.01" value="${v('payout_default')}"><span class="meta emhint">${kept('A starting point. Each brand can suggest its own amount.')}</span></label>
    <label>Most brands<input name="max_partners" type="number" min="1" max="20" value="${v('max_partners')}"></label></div>
    <div class="gsTwo"><label>Brands answer by<input name="join_by" type="date" value="${v('join_by')}"></label>
    <label>Brands ship within (business days)<input name="ship_within_days" type="number" min="1" max="30" value="${v('ship_within_days')}"></label></div>
    <div class="gsTwo"><label>On sale from<input name="sale_starts" type="date" value="${v('sale_starts')}"></label><label>Until<input name="sale_ends" type="date" value="${v('sale_ends')}"></label></div>
    <label>Shipping notes for brands (optional)<input name="ships_note" value="${v('ships_note')}" maxlength="200" placeholder="${h('Add a small card that says it is part of the set')}"></label>
    <label style="display:flex;gap:10px;align-items:flex-start;color:var(--text)"><input type="checkbox" name="open_call" ${f.open_call ? 'checked' : ''} style="width:auto;margin-top:3px">
      <span><b>Open call</b><br><span class="meta">${kept('Show this set to other brands on The Collabist so they can ask to join. You still choose who gets in.')}</span></span></label>
    <div class="row mt"><button class="b" ${G.busy === 'save' ? 'disabled' : ''}>${G.busy === 'save' ? 'Saving…' : isNew ? 'Save and invite brands' : 'Save changes'}</button><button type="button" class="b ghost" data-gs="cancelForm">Cancel</button></div>
  </form></section>`;
}

/* ---------- one set ---------- */
function owedFor(p) {
  const mine = G.ships.filter(x => x.partner_id === p.id && x.status === 'shipped' && !x.paid_at);
  const qty = mine.reduce((t, x) => t + (G.orders.find(o => o.id === x.order_id)?.qty || 1), 0);
  return { qty, amt: qty * Number(p.payout || 0) };
}
function partnerRow(s, p) {
  const [l, c] = PSTAT[p.status] || [p.status, ''];
  const btn = (act, txt, ghost = true) => `<button class="b sm ${ghost ? 'ghost' : ''}" data-gs="${act}" data-id="${p.id}">${txt}</button>`;
  const offer = p.product_title ? [p.product_title, p.units != null ? `${p.units} units` : '', p.payout != null ? money(p.payout) + ' per set' : '', p.retail_value != null ? money(p.retail_value) + ' retail' : ''].filter(Boolean).join(' · ') : 'No offer yet';
  const owed = p.status === 'accepted' ? owedFor(p) : null;
  return `<li><div style="flex:1 1 260px"><div class="who">${h(p.name)}${p.instagram ? ` <a class="meta" href="https://www.instagram.com/${encodeURIComponent(handle(p.instagram))}/" target="_blank" rel="noopener">@${h(handle(p.instagram))}</a>` : ''}${p.partner_program_id ? ' <span class="meta">· on The Collabist</span>' : ''}</div>
      <div class="meta">${h(offer)}${p.product_url ? ` · <a href="${h(p.product_url)}" target="_blank" rel="noopener">See it</a>` : ''}</div>
      ${p.partner_note ? `<div class="meta">“${h(p.partner_note)}”</div>` : ''}
      ${owed && (owed.qty || G.ships.some(x => x.partner_id === p.id)) ? `<div class="meta">${owed.qty ? `<b>Owed ${money(owed.amt)}</b> for ${owed.qty} shipped` : 'All paid up'}</div>` : ''}</div>
    <div class="row"><span class="pill ${c}">${h(l)}</span>
      ${['offered', 'requested'].includes(p.status) ? btn('accept', 'Accept', false) + btn('decline', 'Decline') : ''}
      ${['invited', 'offered'].includes(p.status) ? btn('copyLink', 'Copy link') + (p.contact_email ? btn('email', p.invited_email_at ? 'Email again' : 'Email invite') : '') : ''}
      ${p.status === 'accepted' ? btn('copyLink', 'Their page') : ''}
      ${owed?.qty ? btn('paid', 'Mark paid') : ''}</div></li>`;
}
function inviteForm(s) {
  return `<form id="gsInvite" data-set="${s.id}" class="mt"><div class="gsTwo"><label>Brand name<input name="name" required maxlength="80"></label><label>Email (optional)<input name="contact_email" type="email" maxlength="200"></label></div>
    <div class="gsTwo"><label>Instagram (optional)<input name="instagram" maxlength="31" placeholder="@brand"></label><label>Website (optional)<input name="website" type="url" placeholder="https://"></label></div>
    <label>Note with the invite (optional)<textarea name="host_note" maxlength="500" placeholder="${h('Why their product fits the set')}"></textarea></label>
    <div class="row"><button class="b sm" ${G.busy === 'inv' ? 'disabled' : ''}>${G.busy === 'inv' ? 'Adding…' : 'Add brand'}</button><button type="button" class="b sm ghost" data-gs="inviteToggle" data-id="${s.id}">Cancel</button></div>
    <p class="meta">${kept('With an email, we send them their private link. Without one, copy the link and DM it.')}</p></form>`;
}
function productPicker(s) {
  const f = G.found;
  return `<form id="gsFind" data-set="${s.id}" class="mt"><div class="row"><input name="q" placeholder="${h('Search your store, like "gift set"')}" style="flex:1 1 220px" value="${h(G.pick?.q || '')}"><button class="b sm">Search</button><button type="button" class="b sm ghost" data-gs="pickToggle" data-id="${s.id}">Cancel</button></div></form>
    ${f == null ? '' : !f.length ? `<p class="meta">${kept('Nothing found. Make the set as its own product in Shopify first (it can stay a draft), then search again.')}</p>`
      : `<ul class="list">${f.map((x, i) => `<li><div class="row">${x.image ? `<img src="${h(x.image)}" alt="" width="44" height="44" style="border-radius:8px;object-fit:cover">` : ''}<div><div class="who">${h(x.title)}</div><div class="meta">${h(x.variants.length > 1 ? x.variants.length + ' options' : money(x.variants[0]?.price))}</div>${onStore(x.url, x.title)}</div></div>
        <div class="row">${x.variants.length > 1 ? `<select data-gsv="${i}" aria-label="Option for ${h(x.title)}">${x.variants.map(v => `<option value="${h(v.id)}">${h(v.title)} · ${money(v.price)}</option>`).join('')}</select>` : ''}<button class="b sm" data-gs="pickThis" data-id="${s.id}" data-i="${i}">Use this</button></div></li>`).join('')}</ul>`}`;
}
function ordersBlock(s) {
  const orders = G.orders.filter(o => o.set_id === s.id);
  if (!['selling', 'sold_out', 'closed'].includes(s.status)) return '';
  const ps = accepted(s.id);
  return `<section class="panel mt"><div class="row sp"><h3 style="margin:0">Orders</h3><button class="b sm ghost" data-gs="sync" data-id="${s.id}" ${G.busy === 'sync' ? 'disabled' : ''}>${G.busy === 'sync' ? 'Checking…' : 'Check for orders'}</button></div>
    <p class="meta">${kept(`We check your store every hour and tell each brand what to ship.${s.synced_at ? ' Last check ' + new Date(s.synced_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '.' : ''}`)}</p>
    ${s.sync_note ? `<p class="meta"><span class="pill warn">Check this</span> ${h(s.sync_note)}</p>` : ''}
    ${!orders.length ? `<p class="meta">${kept('No orders yet.')}</p>` : `<div class="gsScroll"><table class="gsTable"><thead><tr><th>Order</th><th>Ship to</th>${ps.map(p => `<th>${h(p.name)}</th>`).join('')}</tr></thead><tbody>
      ${orders.map(o => `<tr><td><b>${h(o.order_name || '')}</b>${o.qty > 1 ? ` × ${o.qty}` : ''}<div class="meta" style="margin:0">${day(o.ordered_at)}${o.cancelled ? ' · cancelled' : ''}</div></td>
        <td>${o.ship_to?.address1 ? h([o.ship_name, o.ship_to.city, o.ship_to.province].filter(Boolean).join(', ')) : `<button class="b sm ghost" data-gs="addr" data-id="${o.id}">Add address</button><div class="meta" style="margin:0">${kept('Shopify did not share it.')}</div>`}</td>
        ${ps.map(p => { const x = G.ships.find(y => y.order_id === o.id && y.partner_id === p.id); if (!x) return '<td class="meta">Not in the set yet</td>';
          const [l, c] = XSTAT[o.cancelled ? 'cancelled' : x.status] || [x.status, ''];
          return `<td><span class="pill ${c}">${h(l)}</span>${x.tracking_url ? ` <a class="meta" href="${h(x.tracking_url)}" target="_blank" rel="noopener">Track</a>` : x.tracking_number ? `<div class="meta" style="margin:0">${h(x.tracking_number)}</div>` : ''}${x.paid_at ? '<div class="meta" style="margin:0">Paid</div>' : ''}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>`}</section>`;
}
/* ---------- listing approval (like collab giveaways): the host writes it, every brand approves, nudges for the rest ---------- */
const approvalOf = (p, s) => !s.listing_version || p.status !== 'accepted' ? 'none' : p.approved_version === s.listing_version ? 'approved' : p.change_note ? 'changes' : 'waiting';
const approvedCount = s => accepted(s.id).filter(p => approvalOf(p, s) === 'approved').length;
const allOk = s => !!s.listing_version && accepted(s.id).length > 0 && approvedCount(s) === accepted(s.id).length;
const ASTAT = { approved: ['Approved', 'ok'], waiting: ['Waiting', ''], changes: ['Asked for changes', 'warn'] };
const imgsOf = s => Array.isArray(s.listing_images) ? s.listing_images.filter(u => /^https:\/\//.test(u)) : [];
/** Has the host changed the listing since the version brands are approving? */
function unsent(s) {
  const L = s.listing_sent; if (!L) return false;
  const ps = accepted(s.id);
  if ((s.listing_title || s.title) !== L.title || (s.listing_body || '').trim() !== L.body || JSON.stringify(imgsOf(s)) !== JSON.stringify(L.images)) return true;
  if (ps.length !== (L.pieces || []).length) return true;
  return ps.some((p, i) => (p.piece_blurb || '').trim() !== (L.pieces[i]?.blurb || ''));
}
const when = v => v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
function approvalRow(s, p) {
  const st = approvalOf(p, s), [l, c] = ASTAT[st] || ['Not sent', ''];
  const sentIn = (s.listing_sent?.pieces || []).some(x => x.name === p.name);
  const why = st === 'approved' ? `Approved ${when(p.approved_at)}` : st === 'changes' ? `“${h(p.change_note)}”` : !sentIn ? kept('Joined after you sent it. Describe their piece and send the listing again.')
    : p.nudge_count ? `Reminded ${p.nudge_count} ${p.nudge_count === 1 ? 'time' : 'times'}, last ${when(p.nudged_at)}` : kept('Not reminded yet');
  const last = p.nudged_at || s.listing_sent_at, soon = last && Date.now() - new Date(last).getTime() < 12 * 3600e3;
  const reach = p.contact_email || p.partner_program_id;
  return `<li><div style="flex:1 1 240px"><div class="who">${h(p.name)}</div><div class="meta">${why}</div></div>
    <div class="row"><span class="pill ${c}">${h(l)}</span>${st === 'waiting' && sentIn ? (reach ? `<button class="b sm ghost" data-gs="nudge" data-id="${s.id}" data-p="${p.id}" ${soon ? `disabled title="${p.nudged_at ? 'Reminded' : 'Sent'} in the last 12 hours"` : ''}>${soon ? (p.nudged_at ? 'Reminded' : 'Just sent') : 'Nudge'}</button>` : `<button class="b sm ghost" data-gs="copyLink" data-id="${p.id}">Copy link</button>`) : ''}</div></li>`;
}
function listingPanel(s) {
  const ps = accepted(s.id), imgs = imgsOf(s), sent = !!s.listing_version, dirty = unsent(s), busy = G.busy === 'listing';
  const waiting = ps.filter(p => approvalOf(p, s) === 'waiting').length;
  const v = k => h(s[k] ?? '');
  return `<section class="panel mt" id="gsListingPanel"><div class="row sp"><h3 style="margin:0">The listing${infoBtnL()}</h3>${sent ? `<span class="pill ${allOk(s) ? 'ok' : ''}">${approvedCount(s)} of ${ps.length} approved</span>` : ''}</div>
    ${G.infoL ? `<p class="meta" style="max-width:62ch">${kept('The listing is how the set looks in your store: its photos, its description, and a line about each brand\'s piece. Every brand in the set approves it before it goes on sale, so no one is surprised by how their product is shown.')}</p>` : ''}
    <p class="meta">${kept(sent ? `Version ${s.listing_version}, sent ${when(s.listing_sent_at)}. Brands approve exactly what you sent.` : 'Write it once and send it. Each brand presses Approve or asks for changes, the same way partners approve giveaway drafts.')}</p>
    ${dirty ? `<p class="meta"><span class="pill warn">Not sent</span> ${kept('You changed the listing since you sent it. Send it again so every brand approves the new version.')}</p>` : ''}
    ${sent ? `<ul class="list">${ps.map(p => approvalRow(s, p)).join('')}</ul>
      <div class="row mt">${waiting > 1 ? `<button class="b sm ghost" data-gs="nudge" data-id="${s.id}">Nudge everyone waiting (${waiting})</button>` : ''}
      <label class="meta" style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" data-gsauto="${s.id}" ${s.nudges_on ? 'checked' : ''} style="width:auto">${kept('Remind brands for me every 2 days, up to 3 times')}</label></div>` : ''}
    ${sent ? `<details class="mt" ${dirty || G.lEdit === s.id ? 'open' : ''} data-gsdet="${s.id}"><summary class="meta" style="cursor:pointer">Edit the listing</summary>` : ''}
    <form id="gsListing" data-set="${s.id}" class="mt">
      <label>Product name in your store<input name="listing_title" value="${h(s.listing_title || s.title)}" maxlength="120" required></label>
      <div class="row sp"><b style="font-size:14px">Photos</b>${s.host_product_id ? `<button type="button" class="b sm ghost" data-gs="fromStore" data-id="${s.id}" ${G.busy === 'store' ? 'disabled' : ''}>${G.busy === 'store' ? 'Getting them…' : 'Use photos and text from your store product'}</button>` : ''}</div>
      ${imgs.length ? `<div class="gsGrid mt" style="grid-template-columns:repeat(auto-fill,minmax(110px,1fr))">${imgs.map((u, i) => `<figure style="margin:0"><img class="gsImg" src="${h(u)}" alt="Photo ${i + 1}${i === 0 ? ', the main photo' : ''}" style="aspect-ratio:1"><button type="button" class="b sm ghost" data-gs="imgOut" data-id="${s.id}" data-i="${i}" aria-label="Remove photo ${i + 1}">Remove</button></figure>`).join('')}</div>` : `<p class="meta">${kept('No photos yet. The first one is the main photo.')}</p>`}
      <div class="row mt"><button type="button" class="b sm ghost" data-gs="pickImgs" data-id="${s.id}" ${imgs.length >= 10 || G.busy === 'upload' ? 'disabled' : ''}>${G.busy === 'upload' ? 'Uploading…' : imgs.length >= 10 ? '10 photos is the most' : 'Upload photos'}</button><input type="file" accept="image/*" multiple data-gsup="${s.id}" id="gsUp-${s.id}" hidden aria-label="Upload photos"></div>
      <label class="mt">Set description<textarea name="listing_body" maxlength="4000" rows="6" placeholder="${h('What the set is, who it is for, and what makes it special.')}">${v('listing_body')}</textarea></label>
      <b style="font-size:14px;display:block;margin-top:12px">Each brand's piece</b>
      <p class="meta">${kept('A line or two about each product. Each brand approves how its own piece is described.')}</p>
      ${ps.map(p => `<div class="gsTwo"><label>${h(p.name)}${p.product_title ? ': ' + h(p.product_title) : ''}<textarea name="blurb:${p.id}" maxlength="600" rows="2">${h(p.piece_blurb || '')}</textarea></label>
        <label>Photo link (optional)<input name="pimg:${p.id}" type="url" value="${h(p.piece_image || '')}" placeholder="${p.image_url ? 'Uses the photo from their offer' : 'https://'}"></label></div>`).join('')}
      <label style="max-width:240px">Brands approve by (optional)<input name="approve_by" type="date" value="${v('approve_by')}"></label>
      <div class="row mt"><button class="b" name="go" value="send" ${busy ? 'disabled' : ''}>${busy ? 'Sending…' : sent ? 'Send the new version for approval' : 'Send for approval'}</button><button class="b ghost" name="go" value="save" ${busy ? 'disabled' : ''}>Save for now</button></div>
      ${sent ? `<p class="meta">${kept('Sending a new version asks every brand to approve again.')}</p>` : ''}
    </form>${sent ? '</details>' : ''}</section>`;
}
const infoBtnL = () => `<button class="gsInfo" data-gs="infoL" aria-expanded="${!!G.infoL}" aria-label="What is the listing?">i</button>`;
async function saveListing(fm) {
  const sid = fm.dataset.set, d = new FormData(fm), ps = accepted(sid);
  const row = { listing_title: String(d.get('listing_title') || '').trim() || null, listing_body: String(d.get('listing_body') || '').trim() || null, approve_by: d.get('approve_by') || null };
  const r = await sb.from('gift_sets').update(row).eq('id', sid); if (r.error) return "The listing didn't save. Try again.";
  for (const p of ps) {
    const blurb = String(d.get('blurb:' + p.id) || '').trim() || null, img = String(d.get('pimg:' + p.id) || '').trim();
    const piece_image = /^https:\/\//.test(img) ? img : null;
    if (blurb !== (p.piece_blurb || null) || piece_image !== (p.piece_image || null)) { const x = await sb.from('gift_set_partners').update({ piece_blurb: blurb, piece_image }).eq('id', p.id); if (x.error) return `${p.name}'s piece didn't save. Try again.`; }
  }
  return null;
}
async function setImages(sid, list) {
  const r = await sb.from('gift_sets').update({ listing_images: list.slice(0, 10) }).eq('id', sid);
  if (r.error) { toast("The photos didn't save. Try again."); return false; }
  return true;
}
document.addEventListener('toggle', e => { const d = e.target.closest?.('[data-gsdet]'); if (d) G.lEdit = d.open ? d.dataset.gsdet : null; }, true);
document.addEventListener('change', async e => {
  const up = e.target.closest('[data-gsup]');
  if (up) {
    const sid = up.dataset.gsup, s = setOf(sid), files = [...up.files].slice(0, 10 - imgsOf(s).length); if (!files.length) return;
    G.busy = 'upload'; redraw(); const add = []; let bad = '';
    for (const f of files) {
      if (!/^image\//.test(f.type)) { bad = `${f.name} isn't a photo.`; continue; }
      if (f.size > 10 * 1024 * 1024) { bad = `${f.name} is over 10 MB.`; continue; }
      const path = `${sid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${f.name.replace(/[^a-z0-9.]+/gi, '-').slice(-60)}`;
      const r = await sb.storage.from('gift-set-images').upload(path, f, { contentType: f.type, cacheControl: '31536000' });
      if (r.error) { bad = `${f.name}: ${r.error.message}`; continue; }
      add.push(sb.storage.from('gift-set-images').getPublicUrl(path).data.publicUrl);
    }
    if (add.length) await setImages(sid, [...imgsOf(s), ...add]);
    G.busy = null; await load(); toast(bad ? (add.length ? `${add.length} added. ` : '') + bad : `${add.length} ${add.length === 1 ? 'photo' : 'photos'} added`); return redraw();
  }
  const an = e.target.closest('[data-gsauto]');
  if (an) { const r = await sb.from('gift_sets').update({ nudges_on: an.checked }).eq('id', an.dataset.gsauto); if (r.error) { an.checked = !an.checked; return toast("That didn't save. Try again."); } toast(an.checked ? 'We will remind brands every 2 days' : 'Automatic reminders off. You can still nudge by hand.'); await load(); return redraw(); }
});
function setView(s) {
  const [lbl, cls] = SSTAT[s.status] || [s.status, ''], ps = partnersOf(s.id), ed = edition(s), inn = accepted(s.id);
  const btn = (act, txt, ghost = true) => `<button class="b sm ${ghost ? 'ghost' : ''}" data-gs="${act}" data-id="${s.id}">${txt}</button>`;
  const selling = ['selling', 'sold_out', 'closed'].includes(s.status);
  const steps = [
    ['Invite brands or open the call', ps.length > 0 || s.open_call, 'Add brands below, or turn on the open call so other brands on The Collabist can ask to join.'],
    ['Accept at least one brand', inn.length > 0, inn.length ? `${inn.length} in. Edition is ${ed}${ed < s.edition_size ? ` (the fewest units a brand committed)` : ''}.` : 'Their offers show up here to accept or decline.'],
    ['Make the set a product in your store', !!s.host_product_id, s.host_product_id ? `Linked: ${s.host_product_title || 'your product'}.` : 'Create it in Shopify like any product (one photo, the price, and what is inside), then link it here.'],
    ['Write the listing and get every brand\'s OK', allOk(s), !inn.length ? 'Once brands are in, write the listing below and send it to them.' : !s.listing_version ? 'Add photos, the set description, and a line about each brand\'s piece, then send it. Each brand presses Approve.' : allOk(s) ? `All ${inn.length} approved.` : `${approvedCount(s)} of ${inn.length} approved so far.`],
    ['Set its stock to the edition size', false, `In Shopify, set the set's stock to ${ed} so it can't oversell. We can't change your stock for you.`],
  ];
  return `<section class="panel"><div class="row sp"><div><button class="b sm ghost" data-gs="back">← All gift sets</button>
      <h3 style="margin:10px 0 2px">${h(s.title)}</h3><div class="meta">${h([s.season, S.programs.length > 1 ? 'hosted by ' + progName(s.program_id) : '', s.price != null ? money(s.price) : '', s.open_call ? 'open call on' : ''].filter(Boolean).join(' · '))}</div></div>
    <div class="row"><span class="pill ${cls}">${h(lbl)}</span>${['draft', 'inviting'].includes(s.status) ? btn('edit', 'Edit') : ''}</div></div>
    ${s.story ? `<p class="mt" style="white-space:pre-wrap;max-width:64ch">${h(s.story)}</p>` : ''}
    ${selling ? `<div class="mt"><div class="row sp"><b>${s.sold} of ${ed} sold</b><span class="meta">${s.sale_ends ? 'until ' + day(s.sale_ends) : ''}</span></div><div class="gsBar mt" role="img" aria-label="${s.sold} of ${ed} sold"><i style="width:${Math.min(100, Math.round(100 * s.sold / Math.max(1, ed)))}%"></i></div></div>` : ''}
  </section>
  ${!selling ? `<section class="panel mt"><h3 style="margin:0 0 6px">Before it goes on sale</h3><ul class="gsSteps">${steps.map(([t, ok, why], i) => `<li><span class="ck ${ok ? 'on' : ''}" aria-hidden="true">${ok ? '✓' : i + 1}</span><div><div class="who">${h(t)}</div><div class="meta">${kept(why)}</div>
      ${i === 2 ? (G.pick?.id === s.id ? productPicker(s) : `<button class="b sm ghost mt" data-gs="pickToggle" data-id="${s.id}">${s.host_product_id ? 'Change product' : 'Link the product'}</button>`) : ''}</div></li>`).join('')}</ul>
    <div class="row mt">${s.host_product_id && inn.length && allOk(s) ? btn('start', 'Put it on sale', false) : `<span class="meta">${kept('Put it on sale once the product is linked and every brand in the set has approved the listing.')}</span>`}</div></section>
  ${inn.length ? listingPanel(s) : ''}` : ''}
  <section class="panel mt"><div class="row sp"><h3 style="margin:0">Brands</h3>${['draft', 'inviting'].includes(s.status) ? btn('inviteToggle', G.inviting === s.id ? 'Close' : 'Invite a brand') : ''}</div>
    <p class="meta">${kept(`${inn.length} of ${s.max_partners} spots taken. Each brand ships its own piece to every buyer.`)}</p>
    ${G.inviting === s.id ? inviteForm(s) : ''}
    ${ps.length ? `<ul class="list">${ps.map(p => partnerRow(s, p)).join('')}</ul>` : `<p class="meta">${kept('No brands yet.')}</p>`}</section>
  ${ordersBlock(s)}
  <p class="meta mt">${s.status === 'selling' ? `<button class="b sm ghost" data-gs="close" data-id="${s.id}">Stop selling</button> ` : ''}${['draft', 'inviting'].includes(s.status) ? `<button class="b sm ghost" data-gs="cancel" data-id="${s.id}">Cancel this set</button> ` : ''}${kept('Payouts happen outside The Collabist for now: pay each brand the way you usually do and mark it paid here.')}</p>`;
}

function view() {
  if (G.missing) return `<section class="panel"><h3>Gift sets</h3><p class="meta">${kept('Gift sets are almost ready. They switch on with the next server update.')}</p></section>`;
  if (G.edit) return form();
  const s = G.open && setOf(G.open); if (s) return setView(s);
  const mine = G.list.filter(x => CB.inBrand(x.program_id));
  const live = mine.filter(x => !['closed', 'cancelled'].includes(x.status)), old = mine.filter(x => ['closed', 'cancelled'].includes(x.status));
  return `<p class="lead">${kept('Limited edition sets made with other brands. You sell the set, and every brand ships its own piece.')}${infoBtn()}</p>${infoText()}
  <section class="panel"><div class="row sp"><h3 style="margin:0">Your gift sets</h3><button class="b sm" data-gs="new">Plan a gift set</button></div>
    ${live.length ? `<div class="gsGrid mt">${live.map(setCard).join('')}</div>` : `<p class="meta">${kept('Plan one for the next season: pick an edition size, invite brands or open the call, and link the set to a product in your store.')}</p>`}
    ${old.length ? `<details class="mt"><summary class="meta">Past sets (${old.length})</summary><div class="gsGrid mt">${old.map(setCard).join('')}</div></details>` : ''}</section>
  ${mineBlock()}${callsBlock()}`;
}

/* ---------- actions ---------- */
function keep(fm) { const f = G.edit.f; for (const el of fm.elements) if (el.name && el.name !== 'pid') f[el.name] = el.type === 'checkbox' ? el.checked : el.value; const p = fm.elements.pid; if (p) G.edit.pid = p.value; }
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-gs]'); if (!t) return;
  const a = t.dataset.gs, id = t.dataset.id;
  if (a === 'info') { G.info = !G.info; return redraw(); }
  if (a === 'new') { G.edit = { pid: S.brand !== 'all' ? S.brand : S.programs[0]?.id, f: blank() }; return redraw(); }
  if (a === 'cancelForm') { G.edit = null; return redraw(); }
  if (a === 'open') { G.open = id; G.pick = null; G.found = null; G.inviting = null; scrollTo(0, 0); return redraw(); }
  if (a === 'back') { G.open = null; return redraw(); }
  if (a === 'edit') { const s = setOf(id); G.edit = { id, pid: s.program_id, f: Object.fromEntries(Object.keys(blank()).map(k => [k, s[k] ?? ''])) }; return redraw(); }
  if (a === 'join') { G.join = id ? { id } : null; return redraw(); }
  if (a === 'inviteToggle') { G.inviting = G.inviting === id ? null : id; return redraw(); }
  if (a === 'pickToggle') { G.pick = G.pick?.id === id ? null : { id, q: '' }; G.found = null; return redraw(); }
  if (a === 'infoL') { G.infoL = !G.infoL; return redraw(); }
  if (a === 'pickImgs') return document.getElementById('gsUp-' + id)?.click();
  if (a === 'imgOut') { const s = setOf(id), list = imgsOf(s); list.splice(+t.dataset.i, 1); if (await setImages(id, list)) { await load(); toast('Photo removed'); } return redraw(); }
  if (a === 'fromStore') {
    const fm = document.getElementById('gsListing'); if (fm) { const err = await saveListing(fm); if (err) return toast(err); await load(); }
    G.busy = 'store'; redraw(); const r = await fn({ action: 'host_product', set_id: id }); G.busy = null;
    if (r.error) { toast(r.error); return redraw(); }
    const cur = setOf(id), up = { listing_images: [...new Set([...imgsOf(cur), ...(r.images || [])])].slice(0, 10) };
    if (!cur.listing_title || cur.listing_title === cur.title) up.listing_title = r.title || cur.title;
    if (r.body && (!cur.listing_body || confirm('Replace your set description with the one from your store?'))) up.listing_body = r.body;
    const x = await sb.from('gift_sets').update(up).eq('id', id); if (x.error) { toast("That didn't save. Try again."); return redraw(); }
    await load(); toast('Added from your store. Look it over, then send it.'); return redraw();
  }
  if (a === 'nudge') {
    t.disabled = true; const r = await fn({ action: 'nudge', set_id: id, partner_id: t.dataset.p || undefined }); t.disabled = false;
    if (r.error) return toast(r.error);
    const bits = [r.sent ? `Reminder sent to ${r.sent} ${r.sent === 1 ? 'brand' : 'brands'}` : 'No reminder sent'];
    if (r.too_soon?.length) bits.push(`${r.too_soon.join(', ')} heard from you in the last 12 hours`);
    if (r.no_way?.length) bits.push(`copy ${r.no_way.join(', ')}'s link and DM it`);
    toast(bits.join('. ') + '.'); await load(); return redraw();
  }
  const p = G.partners.find(x => x.id === id);
  if (a === 'copyLink' && p) return copy(pageLink(p), `Link copied. Send it to ${p.name}.`);
  const run = async (body, ok, after) => { t.disabled = true; const r = await fn(body); t.disabled = false; if (r.error) return toast(r.error); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); await load(); after?.(r); redraw(); };
  if (a === 'email' && p) return run({ action: 'invite_email', partner_id: p.id }, `Invite emailed to ${p.name}`);
  if (a === 'accept' && p) { const n = ask(`Accept ${p.name} into the set? Add a note for them (optional).`); if (n == null) return; return run({ action: 'decide', partner_id: p.id, accept: true, note: n }, r => r.warn || `${p.name} is in the set`); }
  if (a === 'decline' && p) { const n = ask(`Decline ${p.name}'s offer? Add a kind note for them (optional).`); if (n == null) return; return run({ action: 'decide', partner_id: p.id, accept: false, note: n }, 'Declined. They have been told.'); }
  if (a === 'paid' && p) { const o = owedFor(p); const n = ask(`Mark ${money(o.amt)} for ${o.qty} shipped as paid to ${p.name}? Add how you paid (optional), like "PayPal, Dec 20".`); if (n == null) return; return run({ action: 'mark_paid', partner_id: p.id, note: n }, 'Marked paid'); }
  if (a === 'start') { const s = setOf(id); if (!confirm(`Put ${s.title} on sale? Every brand in it will be told, and new orders will reach them each hour. Make sure the product is live in your store with ${edition(s)} in stock.`)) return; return run({ action: 'start', set_id: id }, 'On sale. We will check your store for orders every hour.'); }
  if (a === 'sync') { G.busy = 'sync'; redraw(); const r = await fn({ action: 'sync', set_id: id }); G.busy = null; if (r.error) { toast(r.error); return redraw(); } toast(r.new_orders ? `${r.new_orders} new ${r.new_orders === 1 ? 'order' : 'orders'}. Brands have been told.` : 'No new orders'); await load(); return redraw(); }
  if (a === 'close') { if (!confirm('Stop selling this set? Brands still ship every order that already came in. Set its stock to 0 in Shopify too.')) return; return run({ action: 'close', set_id: id }, 'Closed'); }
  if (a === 'cancel') { if (!confirm('Cancel this set? Brands that opted in will see it was cancelled.')) return; return run({ action: 'cancel', set_id: id }, 'Cancelled', () => { G.open = null; }); }
  if (a === 'addr') {
    const name = ask('Buyer name'); if (!name) return;
    const a1 = ask('Street address'); if (!a1) return; const a2 = ask('Apartment or suite (optional)'); if (a2 == null) return;
    const city = ask('City'); if (!city) return; const st = ask('State (2 letters)'); if (st == null) return; const zip = ask('ZIP'); if (!zip) return;
    return run({ action: 'set_address', order_id: id, ship_name: name, ship_to: { address1: a1, address2: a2, city, province: st, zip, country: 'US' } }, 'Address saved. Brands can see it now.');
  }
  if (a === 'pickThis') {
    const x = G.found?.[+t.dataset.i]; if (!x) return;
    const sel = document.querySelector(`[data-gsv="${t.dataset.i}"]`); const vid = x.variants.length > 1 ? sel?.value : x.variants[0]?.id;
    const v = x.variants.find(y => y.id === vid);
    const r = await sb.from('gift_sets').update({ host_product_id: x.product_id, host_variant_id: x.variants.length > 1 ? vid : null, host_product_title: x.title + (x.variants.length > 1 && v ? ' · ' + v.title : ''), image_url: setOf(id).image_url || x.image }).eq('id', id);
    if (r.error) return toast("That didn't save. Try again.");
    G.pick = null; G.found = null; toast('Product linked'); await load(); return redraw();
  }
});
document.addEventListener('submit', async e => {
  const fm = e.target;
  if (fm.id === 'gsForm') {
    e.preventDefault(); keep(fm); const ed = G.edit, f = ed.f;
    if (!f.title.trim()) return toast('Give the set a name');
    const n = (v, d = null) => v === '' || v == null ? d : Number(v);
    const row = { title: f.title.trim(), season: f.season.trim() || null, story: f.story.trim() || null, image_url: /^https:\/\//.test(f.image_url) ? f.image_url.trim() : null,
      edition_size: Math.max(1, Math.floor(n(f.edition_size, 50))), price: n(f.price), payout_default: n(f.payout_default), join_by: f.join_by || null, sale_starts: f.sale_starts || null, sale_ends: f.sale_ends || null,
      max_partners: Math.max(1, Math.min(20, Math.floor(n(f.max_partners, 6)))), ship_within_days: Math.max(1, Math.min(30, Math.floor(n(f.ship_within_days, 3)))), ships_note: f.ships_note.trim() || null, open_call: !!f.open_call };
    if (row.sale_starts && row.sale_ends && row.sale_ends < row.sale_starts) return toast('The sale ends before it starts');
    G.busy = 'save'; redraw();
    const r = ed.id ? await sb.from('gift_sets').update(row).eq('id', ed.id).select('id').single()
      : await sb.from('gift_sets').insert({ ...row, program_id: ed.pid, status: row.open_call ? 'inviting' : 'draft' }).select('id').single();
    G.busy = null;
    if (r.error) { toast("That didn't save. Try again."); return redraw(); }
    if (ed.id && row.open_call) await sb.from('gift_sets').update({ status: 'inviting' }).eq('id', ed.id).eq('status', 'draft');
    G.edit = null; G.open = r.data.id; G.inviting = ed.id ? null : r.data.id; await load(); toast(ed.id ? 'Saved' : 'Saved. Now invite brands.'); return redraw();
  }
  if (fm.id === 'gsListing') {
    e.preventDefault(); const go = e.submitter?.value || 'save', sid = fm.dataset.set;
    G.busy = 'listing'; redraw();
    const err = await saveListing(fm); if (err) { G.busy = null; toast(err); return redraw(); }
    if (go === 'send') {
      const s = setOf(sid);
      if (s.listing_version && !confirm('Send this new version? Every brand will be asked to approve again.')) { G.busy = null; await load(); return redraw(); }
      const r = await fn({ action: 'send_listing', set_id: sid }); G.busy = null;
      if (r.error) { toast(r.error); await load(); return redraw(); }
      await load(); toast(`Sent to ${r.sent_to} ${r.sent_to === 1 ? 'brand' : 'brands'} for approval. We will tell you as they answer.`); return redraw();
    }
    G.busy = null; await load(); toast('Saved. Send it when it is ready.'); return redraw();
  }
  if (fm.id === 'gsInvite') {
    e.preventDefault(); const d = Object.fromEntries(new FormData(fm)); const sid = fm.dataset.set;
    if (!String(d.name).trim()) return toast('Add the brand name');
    G.busy = 'inv'; redraw();
    const r = await sb.from('gift_set_partners').insert({ set_id: sid, name: String(d.name).trim(), contact_email: String(d.contact_email || '').trim().toLowerCase() || null,
      instagram: handle(d.instagram) ? '@' + handle(d.instagram) : null, website: /^https:\/\//.test(d.website) ? d.website.trim() : null, host_note: String(d.host_note || '').trim() || null }).select('*').single();
    if (r.error) { G.busy = null; toast("That didn't save. Try again."); return redraw(); }
    let msg = `${r.data.name} added. Copy their link to send it.`;
    if (r.data.contact_email) { const m = await fn({ action: 'invite_email', partner_id: r.data.id }); msg = m.error ? `${r.data.name} added, but the email didn't send. Copy their link instead.` : `Invite emailed to ${r.data.name}`; }
    else await sb.from('gift_sets').update({ status: 'inviting' }).eq('id', sid).eq('status', 'draft');
    G.busy = null; G.inviting = null; await load(); toast(msg); return redraw();
  }
  if (fm.id === 'gsFind') {
    e.preventDefault(); const q = new FormData(fm).get('q') || ''; const s = setOf(fm.dataset.set);
    G.pick = { id: s.id, q }; G.found = null; redraw();
    const r = await fn({ action: 'products', program_id: s.program_id, q }); if (r.error) { toast(r.error); G.found = []; return redraw(); }
    G.found = r.products || []; return redraw();
  }
  if (fm.id === 'gsJoin') {
    e.preventDefault(); const d = Object.fromEntries(new FormData(fm));
    G.busy = 'join'; redraw();
    const r = await fn({ action: 'request_join', program_id: fm.dataset.pid, set_id: fm.dataset.set, o: d });
    G.busy = null; if (r.error) { toast(r.error); return redraw(); }
    G.join = null; toast('Sent. The host will accept or decline, and you will get a notice either way.'); await load(); return loadCalls();
  }
});

CB.views.giftsets = view;
CB.loaders.push(load);
CB.ready();
})();
