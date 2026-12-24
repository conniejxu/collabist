/* The Collabist: a brand's private page for one gift set (giftset.html?k=<page key>). No account needed.
   Before the set sells: see the set, opt in with one product (or update the offer), or say no thanks.
   Once it sells: the orders to ship (buyer name and address), mark shipped with tracking, and what the host owes.
   Brands on The Collabist can also link their piece to their own store, so each sale becomes a $0 order there.
   Every action goes through the gift-sets edge function, which checks the key. */
(() => {
const sb = supabase.createClient('https://bkrhwgffmqufqlpgsssj.supabase.co', 'sb_publishable_-LWGYK6tH8J8PkJgu-_YEw_-Fl0L4aG', { auth: { persistSession: false } });
const $ = s => document.querySelector(s);
const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const kept = s => { s = String(s ?? ''); const i = s.lastIndexOf(' '); return i > 0 ? s.slice(0, i) + '\u00a0' + s.slice(i + 1) : s; };
const toast = m => { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2800); };
const money = n => n == null || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const day = v => v ? new Date(String(v).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '';
const safeUrl = u => /^https:\/\//i.test(String(u || '')) ? String(u) : '';
const igLink = hd => { const u = String(hd || '').replace(/^@/, ''); return /^[a-z0-9._]{1,30}$/i.test(u) ? `<a href="https://instagram.com/${h(u)}" target="_blank" rel="noopener">@${h(u)}</a>` : ''; };
const key = new URLSearchParams(location.search).get('k') || '';
const XSTAT = { to_ship: ['To ship', 'warn'], ordered: ['In your store', ''], shipped: ['Shipped', 'ok'], cancelled: ['Cancelled', ''] };
let D = null, editing = false, found = null, shipFor = null, busy = false, showShipped = false, asking = false, photo = 0;

async function call(body) {
  const r = await sb.functions.invoke('gift-sets', { body: { key, ...body } });
  if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch {} return { error: m }; }
  return r.data || {};
}
const addrText = x => x.ship_to ? [x.ship_name, x.ship_to.address1, x.ship_to.address2, `${x.ship_to.city || ''}${x.ship_to.province ? ', ' + x.ship_to.province : ''} ${x.ship_to.zip || ''}`.trim(), x.ship_to.country && x.ship_to.country !== 'US' ? x.ship_to.country : ''].filter(Boolean).join('\n') : '';

function setBlock(s) {
  const facts = [
    ['Edition', `${s.edition} sets, then it's gone`],
    s.price != null ? ['Set price', money(s.price)] : null,
    s.payout_default != null ? ['Suggested pay per set', money(s.payout_default)] : null,
    s.join_by ? ['Answer by', day(s.join_by)] : null,
    s.sale_starts || s.sale_ends ? ['On sale', [day(s.sale_starts), day(s.sale_ends)].filter(Boolean).join(' to ')] : null,
    ['You ship within', `${s.ship_within_days} business ${s.ship_within_days === 1 ? 'day' : 'days'} of each order`],
  ].filter(Boolean);
  return `<section class="offer"><div class="hero">${safeUrl(s.image_url) ? `<img src="${h(s.image_url)}" alt="">` : ''}<div>
      <h2>${h(s.title)}</h2><p class="meta">${h([s.season, 'hosted by ' + s.host].filter(Boolean).join(' · '))}${s.host_instagram ? ' · ' + igLink(s.host_instagram) : ''}</p>
      ${s.story ? `<p style="white-space:pre-wrap">${h(s.story)}</p>` : ''}
      <ul class="facts">${facts.map(([k, v]) => `<li><b>${h(k)}</b> · ${h(v)}</li>`).join('')}</ul>
      ${s.ships_note ? `<p class="meta">${kept(h(s.ships_note))}</p>` : ''}</div></div>
    ${s.brands.length ? `<h3 style="margin-top:20px;font:600 15px/1.3 inherit">Also in the set</h3><div class="brands">${s.brands.map(b => `<div class="brandc">${safeUrl(b.image) ? `<img src="${h(b.image)}" alt="" loading="lazy">` : ''}<b>${h(b.name)}</b>${b.product ? `<div class="meta" style="margin:0">${kept(h(b.product))}</div>` : ''}</div>`).join('')}</div>` : ''}
  </section>`;
}
/** The listing the host wrote (photos, description, each brand's piece). Every brand approves it before the set sells. */
function listingBlock(d) {
  const L = d.listing, me = d.me, s = d.set;
  if (!L) return `<section class="offer"><h2>The listing <em>comes next</em></h2><p class="meta">${kept(`${s.host} is writing the listing: the photos, the set description, and a line about your piece. We'll email you to look it over and approve it before the set goes on sale.`)}</p></section>`;
  const st = me.approval, imgs = (L.images || []).filter(safeUrl), i = Math.min(photo, Math.max(0, imgs.length - 1));
  const pill = { approved: ['You approved', 'ok'], changes: ['You asked for changes', 'warn'], waiting: ['Needs your OK', 'warn'] }[st] || ['', ''];
  return `<section class="offer" id="listing"><div class="row" style="justify-content:space-between"><h2>Your OK on the listing</h2>${pill[0] ? `<span class="pill ${pill[1]}">${h(pill[0])}</span>` : ''}</div>
    <p class="meta">${kept(`This is how ${s.host} will show the set in their store. Check how your piece is described${L.approve_by ? ', and answer by ' + day(L.approve_by) : ''}.`)}</p>
    <div class="listing">${imgs.length ? `<div class="gal"><img src="${h(imgs[i])}" alt="Photo ${i + 1} of ${imgs.length} of the set">${imgs.length > 1 ? `<div class="thumbs" role="group" aria-label="Photos">${imgs.map((u, j) => `<button data-act="photo" data-i="${j}" aria-label="Photo ${j + 1}" aria-pressed="${j === i}"><img src="${h(u)}" alt=""></button>`).join('')}</div>` : ''}</div>` : ''}
      <div><h3 class="lt">${h(L.title)}</h3><p style="white-space:pre-wrap">${h(L.body)}</p>
      <h4>What's inside</h4><ul class="pieces">${(L.pieces || []).map(x => `<li class="${x.name === me.name ? 'mine' : ''}">${safeUrl(x.image) ? `<img src="${h(x.image)}" alt="" loading="lazy">` : ''}<div><b>${h(x.name)}</b>${x.name === me.name ? ' <span class="meta">· your piece</span>' : ''}${x.product ? `<div class="meta" style="margin:0">${h(x.product)}</div>` : ''}<div>${h(x.blurb)}</div></div></li>`).join('')}</ul></div></div>
    ${st === 'approved' ? `<p class="meta" style="margin-top:14px">${kept(`You approved this on ${day(me.approved_at)}. ${s.host} will put the set on sale once every brand approves.`)}</p>${asking ? changesForm() : '<p class="meta"><button class="link" data-act="ask">Something wrong? Ask for changes</button></p>'}`
      : `${st === 'changes' ? `<p style="margin-top:14px"><b>Your note to ${h(s.host)}:</b> “${h(me.change_note)}”</p><p class="meta">${kept(`${s.host} will send an updated version for your OK. If it's fine as it is after all, you can still approve it.`)}</p>` : ''}
      <div class="row" style="margin-top:14px"><button class="b" data-act="approve" ${busy ? 'disabled' : ''}>${st === 'changes' ? 'Approve it as it is' : 'Approve'}</button>${asking ? '' : `<button class="b ghost" data-act="ask">${st === 'changes' ? 'Ask for something else' : 'Ask for changes'}</button>`}</div>${asking ? changesForm() : ''}`}
  </section>`;
}
const changesForm = () => `<form id="chg" style="margin-top:12px"><label>What should change?<textarea name="msg" maxlength="1000" required placeholder="${h('Please call it unscented, and use our product photo.')}"></textarea></label><div class="row"><button class="b" ${busy ? 'disabled' : ''}>Send to the host</button><button type="button" class="b ghost" data-act="askStop">Cancel</button></div></form>`;
function offerForm(me, s) {
  const o = me.offer || {};
  const v = k => h(o[k] ?? '');
  return `<section class="offer"><h2>${me.status === 'offered' || me.status === 'requested' ? 'Your offer' : 'Opt in'}</h2>
    <p class="meta">${kept(`Tell ${s.host} which product you'd put in the set, how many you can commit, and what you'd like per set. ${s.host} sells the set and pays you for each one you ship.`)}</p>
    <form id="offer" class="mt" style="margin-top:14px">
      <label>Product<input name="product_title" value="${v('product_title')}" required maxlength="160" placeholder="${h('Holiday candle, 8 oz')}"></label>
      <div class="two"><label>Units you can commit<input name="units" type="number" min="1" max="10000" value="${o.units ?? s.edition}" required></label>
      <label>Paid per set ($)<input name="payout" type="number" min="0" step="0.01" value="${o.payout ?? s.payout_default ?? ''}" required></label></div>
      <div class="two"><label>Retail value ($)<input name="retail_value" type="number" min="0" step="0.01" value="${v('retail_value')}"></label>
      <label>Product link<input name="product_url" type="url" value="${v('product_url')}" placeholder="https://"></label></div>
      <label>Photo link (optional)<input name="image_url" type="url" value="${v('image_url')}" placeholder="https://"></label>
      <label>Note to ${h(s.host)} (optional)<textarea name="partner_note" maxlength="600">${v('partner_note')}</textarea></label>
      <label class="ask"><input type="checkbox" name="agree" required ${me.status === 'offered' || me.status === 'requested' ? 'checked' : ''}><span>${kept(`If the set sells, I'll ship my piece to each buyer within ${s.ship_within_days} business days and add tracking here.`)}</span></label>
      <div class="row"><button class="b" ${busy ? 'disabled' : ''}>${busy ? 'Sending…' : me.status === 'offered' || me.status === 'requested' ? 'Update my offer' : 'Send my offer'}</button>${me.status === 'offered' || me.status === 'requested' ? '<button type="button" class="b ghost" data-act="stopEdit">Cancel</button>' : ''}</div>
    </form>
    <p class="meta"><button class="link" data-act="decline">${me.status === 'invited' ? 'No thanks, not this time' : 'Withdraw my offer'}</button></p></section>`;
}
function storeBlock(me) {
  if (!me.can_link_store) return '';
  return `<section class="offer"><h2>Pack it like any order</h2>
    <p class="meta">${kept('Link your product in your Shopify store, and each set that sells becomes a $0 order there, with the buyer\'s address. Tracking comes back here when you fulfill it.')}</p>
    ${me.shop_item ? `<p><b>Linked:</b> ${h(me.shop_item.title)} · ${me.auto_order ? 'orders go to your store' : 'orders stay on this page only'}</p>
      <div class="row"><button class="b ghost" data-act="toggleAuto">${me.auto_order ? 'Stop adding orders to my store' : 'Add orders to my store'}</button><button class="b ghost" data-act="unlink">Unlink</button></div>` : ''}
    <form id="find" class="row" style="margin-top:12px"><input name="q" placeholder="Search your store" style="flex:1 1 220px"><button class="b">Search</button></form>
    ${found == null ? '' : !found.length ? '<p class="meta">Nothing found.</p>' : `<ul class="found">${found.map((x, i) => `<li><div class="row">${safeUrl(x.image) ? `<img src="${h(x.image)}" alt="">` : ''}<b>${h(x.title)}</b></div>
      <div class="row">${x.variants.length > 1 ? `<select data-v="${i}" aria-label="Option for ${h(x.title)}">${x.variants.map(v => `<option value="${h(v.id)}">${h(v.title)}</option>`).join('')}</select>` : ''}<button class="b" data-act="link" data-i="${i}">Use this</button></div></li>`).join('')}</ul>`}
  </section>`;
}
function shipRow(x) {
  const [l, c] = XSTAT[x.status] || [x.status, ''];
  const addr = addrText(x);
  return `<div class="rep"><div class="row" style="justify-content:space-between"><span class="nm">${h(x.order_name || 'Order')}${x.qty > 1 ? ` × ${x.qty}` : ''}</span><span class="pill ${c}">${h(l)}</span></div>
    <div class="meta" style="margin:0">${h(day(x.ordered_at))}${x.partner_order_name ? ' · your order ' + h(x.partner_order_name) : ''}</div>
    ${x.address_hidden ? `<div class="addr">${kept('Address hidden 30 days after shipping, for the buyer\'s privacy.')}</div>` : addr ? `<div class="addr">${h(addr)}</div>` : `<div class="addr">${kept('Address coming soon. The host is adding it.')}</div>`}
    ${x.gift_note ? `<div class="meta" style="margin:0">Gift note: “${h(x.gift_note)}”</div>` : ''}
    ${x.status === 'shipped' ? `<div class="meta" style="margin:0">${x.tracking_url ? `<a href="${h(safeUrl(x.tracking_url))}" target="_blank" rel="noopener">Track${x.tracking_number ? ' ' + h(x.tracking_number) : ''}</a>` : x.tracking_number ? h(x.tracking_number) : 'Shipped'}${x.paid ? ' · paid' : ''}</div>` : ''}
    ${['to_ship', 'ordered'].includes(x.status) ? (shipFor === x.id ? `<form class="shipf" data-id="${x.id}"><div class="two"><label>Tracking number<input name="tracking_number" maxlength="80"></label><label>Carrier<input name="carrier" maxlength="40" placeholder="USPS"></label></div>
        <label>Tracking link (optional)<input name="tracking_url" type="url" placeholder="https://"></label><div class="row"><button class="b">Mark shipped</button><button type="button" class="b ghost" data-act="shipCancel">Cancel</button></div></form>`
      : `<div class="row">${addr ? `<button class="b ghost" data-copy="${h(addr)}">Copy address</button>` : ''}${addr ? `<button class="b" data-act="ship" data-id="${x.id}">Mark shipped</button>` : ''}</div>`) : ''}</div>`;
}
function ordersBlock(d) {
  const todo = d.shipments.filter(x => ['to_ship', 'ordered'].includes(x.status)), done = d.shipments.filter(x => x.status === 'shipped');
  const m = d.money;
  return `${m ? `<section class="offer"><h2>Your payout</h2><div class="money"><div><b>${m.shipped}</b>${m.shipped === 1 ? 'set shipped' : 'sets shipped'}</div><div><b>${money(m.owed)}</b>owed to you</div><div><b>${money(m.paid)}</b>marked paid</div></div>
      <p class="meta">${kept(`${d.set.host} pays ${money(m.payout)} for each set you ship and marks it paid here.`)}</p></section>` : ''}
    <section class="offer"><h2>To ship</h2><p class="meta">${kept(`${d.set.sold} of ${d.set.edition} sold so far. Ship your piece within ${d.set.ship_within_days} business days of each order, with a note that it's part of the ${d.set.title}.`)}</p>
      ${todo.length ? `<div class="reps">${todo.map(shipRow).join('')}</div>` : `<p class="empty">${kept('Nothing to ship right now. New orders show up here, and we email you too.')}</p>`}</section>
    ${done.length ? `<section class="offer"><div class="row" style="justify-content:space-between"><h2>Shipped</h2><button class="b ghost" data-act="toggleShipped">${showShipped ? 'Hide' : 'Show'} (${done.length})</button></div>${showShipped ? `<div class="reps">${done.map(shipRow).join('')}</div>` : ''}</section>` : ''}`;
}

function render() {
  const d = D, s = d.set, me = d.me;
  $('#title').innerHTML = `${h(s.title)}`;
  const lede = {
    invited: `${s.host} would love one of your products in this limited edition set. ${s.host} sells it, and you ship your piece straight to each buyer.`,
    requested: `You asked to join. ${s.host} will accept or decline your offer, and we'll email you either way.`,
    offered: `Your offer is with ${s.host}. We'll email you when they decide.`,
    accepted: ['selling', 'sold_out', 'closed'].includes(s.status) ? `You're in the set. Here's what to ship.` : me.approval === 'waiting' ? `${s.host} wrote the listing for the set. Please look it over and approve it, or ask for changes.` : me.approval === 'changes' ? `You asked for changes to the listing. ${s.host} will send an updated version for your OK.` : `You're in! We'll email you when the set goes on sale and each time an order comes in.`,
    declined: `This one didn't work out. You can still send an offer if ${s.host} is open to it.`,
    withdrawn: `You left this set.`,
  }[me.status] || '';
  $('#lede').textContent = kept(lede);
  let body = '';
  const closed = ['closed', 'cancelled'].includes(s.status);
  if (me.status === 'accepted' && ['selling', 'sold_out', 'closed'].includes(s.status)) body = ordersBlock(d) + storeBlock(me) + setBlock(s);
  else if (me.status === 'accepted') body = listingBlock(d) + `<section class="offer"><h2>Your piece</h2><p>${h(me.offer.product_title || '')}${me.offer.units ? ` · ${me.offer.units} units` : ''}${me.offer.payout != null ? ` · ${money(me.offer.payout)} per set` : ''}</p>
      ${me.host_note ? `<p class="meta">“${h(me.host_note)}”</p>` : ''}<p class="meta">${kept(`Please keep ${s.edition} ready to ship. If anything changes, message ${s.host}.`)}</p>
      ${['selling', 'sold_out'].includes(s.status) ? '' : '<p class="meta"><button class="link" data-act="decline">Leave the set</button></p>'}</section>` + storeBlock(me) + setBlock(s);
  else if (!closed && (editing || ['invited', 'declined', 'withdrawn'].includes(me.status) && !['selling', 'sold_out'].includes(s.status))) body = setBlock(s) + offerForm(me, s);
  else if (['offered', 'requested'].includes(me.status)) { const o = me.offer; body = `<section class="offer"><h2>Your offer</h2><p>${h(o.product_title)} · ${o.units} units · ${money(o.payout)} per set${o.retail_value != null ? ` · ${money(o.retail_value)} retail` : ''}</p>${o.partner_note ? `<p class="meta">“${h(o.partner_note)}”</p>` : ''}
      <div class="row"><button class="b ghost" data-act="edit">Change my offer</button></div><p class="meta"><button class="link" data-act="decline">Withdraw my offer</button></p></section>` + setBlock(s); }
  else body = setBlock(s) + (closed ? `<p class="empty">${kept('This set is closed.')}</p>` : `<p class="empty">${kept('This set is on sale now, so it isn\'t taking new brands.')}</p>`);
  $('#view').innerHTML = body + `<section class="cta"><div><h2>Run sets <em>of your own</em></h2><p>${kept('Any brand on The Collabist can host a gift set, join other brands\' sets, and run an ambassador team with codes, challenges, and gifting.')}</p></div>
    <a href="waitlist.html?brand=${encodeURIComponent(me.name)}&from=giftset#join">Start your own</a></section>`;
}

document.addEventListener('click', async e => {
  const c = e.target.closest('[data-copy]'); if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); toast('Address copied'); } catch { toast('Select the address to copy it'); } return; }
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act;
  if (a === 'edit') { editing = true; return render(); }
  if (a === 'photo') { photo = +t.dataset.i; return render(); }
  if (a === 'ask') { asking = true; render(); return document.querySelector('#chg textarea')?.focus(); }
  if (a === 'askStop') { asking = false; return render(); }
  if (a === 'approve') {
    busy = true; render(); const r = await call({ action: 'approve', version: D.listing?.version }); busy = false;
    if (r.error) { toast(r.error); return load(); }
    D = r; asking = false; toast(`Approved. ${D.set.host} has been told.`); return render();
  }
  if (a === 'stopEdit') { editing = false; return render(); }
  if (a === 'toggleShipped') { showShipped = !showShipped; return render(); }
  if (a === 'ship') { shipFor = t.dataset.id; return render(); }
  if (a === 'shipCancel') { shipFor = null; return render(); }
  if (a === 'decline') {
    if (!confirm(D.me.status === 'accepted' ? `Leave the ${D.set.title}? ${D.set.host} will be told.` : D.me.status === 'invited' ? `Say no thanks to ${D.set.host}?` : 'Withdraw your offer?')) return;
    const r = await call({ action: 'decline' }); if (r.error) return toast(r.error); toast('Done. They have been told.'); editing = false; return load();
  }
  if (a === 'link') { const x = found?.[+t.dataset.i]; if (!x) return; const sel = document.querySelector(`[data-v="${t.dataset.i}"]`);
    const r = await call({ action: 'link_item', item: { variant_id: x.variants.length > 1 ? sel?.value : x.variants[0]?.id }, auto_order: true }); if (r.error) return toast(r.error);
    found = null; toast('Linked. Each set sold becomes a $0 order in your store.'); return load(); }
  if (a === 'toggleAuto') { const r = await call({ action: 'link_item', item: { variant_id: D.me.shop_item.variant_id }, auto_order: !D.me.auto_order }); if (r.error) return toast(r.error); return load(); }
  if (a === 'unlink') { const r = await call({ action: 'link_item', item: null }); if (r.error) return toast(r.error); toast('Unlinked'); return load(); }
});
document.addEventListener('submit', async e => {
  const fm = e.target; e.preventDefault();
  if (fm.id === 'offer') {
    const o = Object.fromEntries(new FormData(fm)); delete o.agree;
    busy = true; render(); const r = await call({ action: 'offer', o }); busy = false;
    if (r.error) { toast(r.error); return render(); }
    D = r; editing = false; toast(`Sent. ${D.set.host} will be in touch.`); scrollTo(0, 0); return render();
  }
  if (fm.id === 'chg') {
    const msg = String(new FormData(fm).get('msg') || '').trim(); if (!msg) return toast('Say what should change');
    busy = true; render(); const r = await call({ action: 'changes', msg }); busy = false;
    if (r.error) { toast(r.error); return render(); }
    D = r; asking = false; toast(`Sent to ${D.set.host}`); return render();
  }
  if (fm.id === 'find') { const q = new FormData(fm).get('q') || ''; const r = await call({ action: 'products', q }); if (r.error) return toast(r.error); found = r.products || []; return render(); }
  if (fm.classList.contains('shipf')) {
    const d = Object.fromEntries(new FormData(fm));
    const r = await call({ action: 'ship', shipment_id: fm.dataset.id, ...d }); if (r.error) return toast(r.error);
    shipFor = null; toast(`Marked shipped. ${D.set.host} can see it.`); return load();
  }
});

async function load() {
  if (!/^[0-9a-f-]{36}$/i.test(key)) { $('#lede').textContent = kept('This link is missing part of its address. Open it again from the email you were sent.'); return; }
  const r = await call({ action: 'page' });
  if (r.error) { $('#lede').textContent = kept(r.error); return; }
  D = r; render();
}
load();
})();
