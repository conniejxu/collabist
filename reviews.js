// Product reviews from reps: what they think, what can go on the brand's website, and private notes. Loaded by index.html.
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast, render } = CB;
const R = { pid: null, d: null, err: '', show: 'waiting', prod: '', busy: false, no: null, reply: null, open: false, draft: null };
const OFF = [['wrong', "It's about a different product"], ['private', 'It has private details'], ['rude', 'It has rude or harmful words'], ['person', 'They asked us not to']];
const FIT = { small: 'Runs small', true: 'True to size', large: 'Runs large' }, GOT = { wrong: 'about a different product', private: 'private details', rude: 'rude or harmful words', person: 'they asked us not to' };
const stars = n => `<span role="img" aria-label="${n} of 5 stars" style="color:var(--ink);letter-spacing:2px;white-space:nowrap">${'★'.repeat(Math.round(n))}<span style="color:var(--line)">${'★'.repeat(5 - Math.round(n))}</span></span>`;
const info = (label, text) => `<details style="display:inline-block;vertical-align:middle;max-width:100%"><summary aria-label="${label}" style="list-style:none;cursor:pointer;display:inline-flex;width:44px;height:44px;align-items:center;justify-content:flex-start"><span aria-hidden="true" style="width:20px;height:20px;border-radius:50%;border:1.5px solid var(--ink);color:var(--ink);display:inline-flex;align-items:center;justify-content:center;font:italic 600 13px/1 Georgia,serif">i</span></summary><p class="meta" style="margin:0 0 10px;max-width:60ch">${h(kept(text))}</p></details>`;
const prog = () => S.programs.find(p => p.id === R.pid);
// What a rep said would make it 5 stars. Only the brand sees it. Turn on once five-star-why 1_up.sql is live.
const FIVE_WHY_ON = true, WHY = { fit: 'Fit', size: 'Size', quality: 'Quality', color: 'Color', comfort: 'Comfort', other: 'Other' };
const why = r => !FIVE_WHY_ON || !r.improve ? '' : `<p class="hint" style="margin:10px 0 0;background:var(--card2);border-radius:12px;padding:10px 12px"><b>What would make it 5 stars</b>${r.improve_tags?.length ? `<br><span class="meta">${h(r.improve_tags.map(t => WHY[t]).filter(Boolean).join(', '))}</span>` : ''}<br>${h(kept(r.improve))}</p>`;
async function load() {
  const want = S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : S.programs.some(p => p.id === R.pid) ? R.pid : (S.programs.find(p => p.settings?.reviews?.on) || S.programs.find(p => p.settings?.shop_domain) || S.programs[0])?.id;
  if (!want) return; if (want !== R.pid) Object.assign(R, { pid: want, d: null, prod: '', no: null, reply: null, draft: null, open: false });
  const r = await sb.rpc('collabist_brand_reviews', { p: want }); if (R.pid !== want) return;
  R.err = r.error ? "We couldn't load your reviews. Try again in a minute." : ''; if (r.data) R.d = r.data;
}
const draw = () => { if (S.tab === 'reviews') { const y = scrollY, a = document.activeElement?.id; render(); scrollTo(0, y); if (a) document.getElementById(a)?.focus({ preventScroll: true }); } };
const reload = async () => { await load(); draw(); };
const list = () => (R.d?.reviews || []).filter(r => (R.show === 'all' || r.status === R.show) && (!R.prod || r.product_id === R.prod));
function card(r) {
  const size = [r.variant, r.pet && `for ${r.pet}${r.pet_size ? `, who wears ${r.pet_size}` : ''}`].filter(Boolean).join(' · ');
  return `<li style="align-items:flex-start"><div style="flex:1 1 320px"><div class="who">${h(r.rep_name)}</div><div class="meta">${h(kept(r.title))}${size ? `<br>${h(kept(size))}` : ''}</div>
    <div style="margin:8px 0 2px">${stars(r.stars)}${r.fit ? ` <span class="pill">${FIT[r.fit]}</span>` : ''}</div><p style="margin:4px 0 8px">${h(kept(r.body))}</p>
    ${r.media ? `<button class="b sm ghost" data-rva="media" data-id="${h(r.id)}">${r.media_kind === 'video' ? 'Watch the video' : 'See the photo'}</button>` : ''}
    ${why(r)}
    ${r.private_note ? `<p class="hint" style="margin:10px 0 0;background:var(--card2);border-radius:12px;padding:10px 12px"><b>Just for you</b><br>${h(kept(r.private_note))}</p>` : ''}
    ${r.reply && R.reply !== r.id ? `<p class="meta" style="margin:10px 0 0"><b>You wrote back</b><br>${h(kept(r.reply))}</p>` : ''}
    ${r.status === 'off' ? `<p class="meta" style="margin:8px 0 0">${h(kept(`Kept off your website: ${GOT[r.off_why]}.`))}</p>` : ''}
    ${!r.featured ? `<p class="meta" style="margin:8px 0 0">${h(kept('They asked not to be featured, so this stays here.'))}</p>` : ''}
    ${R.no === r.id ? `<label class="mt">Why keep it off?<select id="rvWhy"><option value="">Choose a reason</option>${OFF.map(([k, l]) => `<option value="${k}">${h(l)}</option>`).join('')}</select></label><p class="meta" style="margin:-4px 0 8px">${h(kept("Low stars can't be the reason. Hiding honest low reviews misleads shoppers."))}</p>` : ''}
    ${R.reply === r.id ? `<label class="mt">Write back to ${h(r.rep_name)}<textarea id="rvReply" rows="3" maxlength="1000">${h(r.reply || '')}</textarea></label><p class="meta" style="margin:-4px 0 8px">Only they see this.</p>` : ''}</div>
  <div class="row">${R.no === r.id ? `<button class="b sm" data-rva="offYes" data-id="${h(r.id)}" ${R.busy ? 'disabled' : ''}>Keep it off</button><button class="b sm ghost" data-rva="back">Go back</button>`
    : R.reply === r.id ? `<button class="b sm" data-rva="send" data-id="${h(r.id)}" ${R.busy ? 'disabled' : ''}>${R.busy ? 'Sending…' : 'Send'}</button><button class="b sm ghost" data-rva="back">Go back</button>`
    : `${r.status !== 'shown' && r.featured ? `<button class="b sm" data-rva="show" data-id="${h(r.id)}" ${R.busy ? 'disabled' : ''}>Approve for website</button>` : r.status === 'shown' ? '<span class="pill ok">Approved</span>' : ''}${r.status !== 'off' && r.featured ? `<button class="b sm ghost" data-rva="off" data-id="${h(r.id)}">Keep off</button>` : ''}<button class="b sm ghost" data-rva="reply" data-id="${h(r.id)}">${r.reply ? 'Change reply' : 'Write back'}</button>`}</div></li>`;
}
function settings() {
  const e = R.d.rules || {}, on = R.draft ?? (e.on === true), n = (k, l, v, max) => `<label>${l}<input id="rvs_${k}" type="number" inputmode="numeric" min="0" max="${max}" step="1" value="${h(v)}"></label>`;
  return `<section class="panel mt"><details ${R.open ? 'open' : ''} id="rvSet"><summary style="font-weight:600;padding:10px 0;color:var(--ink)">Review settings: ${e.on ? 'on' : 'off'} <span aria-hidden="true" style="font-weight:400">⌄</span></summary>
    <label style="display:flex;gap:10px;align-items:center;color:var(--text);min-height:44px"><input type="checkbox" id="rvs_on" style="width:20px;height:20px;flex:none;margin:0;accent-color:var(--ink)" ${on ? 'checked' : ''}>Ask reps to review what they received</label>
    ${!on ? '' : `<div class="grid2">${n('days', 'Days after it arrives to ask', e.days ?? 10, 60)}${n('points', 'Points for each review', e.points ?? 25, 500)}${n('photo', 'Extra points for a photo or video', e.photo ?? 10, 500)}${n('gift_max', 'The most points for one gift', e.gift_max ?? 100, 2000)}
    <label>Before one is ready for your website<select id="rvs_show"><option value="ask">I approve each one</option><option value="auto" ${e.show === 'auto' ? 'selected' : ''}>Approve them for me</option></select></label></div>
    <p class="meta">${h(kept('Reps get one note and one reminder a week later, then we stop. Points are the same for one star as for five.'))}</p>`}
    <button class="b sm mt" data-rva="save" ${R.busy ? 'disabled' : ''}>${R.busy ? 'Saving…' : 'Save'}</button></details></section>`;
}
CB.views.reviews = () => {
  if (S.brand !== 'all' && S.brand !== R.pid && S.programs.some(p => p.id === S.brand)) { R.d = null; R.pid = S.brand; setTimeout(reload); }
  const pick = S.brand === 'all' && S.programs.length > 1 ? `<label style="max-width:320px">Brand<select id="rvProg">${S.programs.map(p => `<option value="${h(p.id)}" ${p.id === R.pid ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>` : '';
  const head = `<h2>Product <em>reviews</em></h2><p class="lead">${kept('What reps think of the products you sent them, with stars, photos, and how they fit.')}</p>${pick}`;
  if (!R.d) return head + (R.err ? `<p class="lead">${h(R.err)}</p><button class="b" data-rva="again">Try again</button>` : '<p class="lead">Loading…</p>');
  const d = R.d, on = d.rules?.on === true, wait = d.reviews.filter(r => r.status === 'waiting' && r.featured).length, ready = d.reviews.filter(r => r.status === 'shown' && r.featured), l = list();
  if (!d.reviews.length) return `${head}<section class="empty"><h2>${on ? 'No reviews <em>yet</em>' : 'Hear what reps <em>think</em>'}</h2><p>${h(kept(on ? `We ask each rep ${d.rules.days} days after their gift arrives. Their reviews show up here.` : 'Turn reviews on, and we ask each rep a few days after their gift arrives.'))}</p></section>${settings()}`;
  const prods = `<section class="panel"><h3>By product ${info('How averages work', 'Every review counts toward the average, whether or not you approve it for your website.')}</h3><ul class="list">${d.products.slice(0, R.more ? 999 : 5).map(p => { const f = [p.small && `${p.small} said runs small`, p.true_size && `${p.true_size} said true to size`, p.large && `${p.large} said runs large`].filter(Boolean); return `<li><div style="flex:1 1 220px"><div class="who">${h(kept(p.title))}</div>${f.length ? `<div class="meta">${h(kept(f.join(', ')))}</div>` : ''}</div><div class="row" style="gap:8px">${stars(+p.stars)}<span class="meta"><b>${(+p.stars).toFixed(1)}</b> from ${p.n}</span></div></li>`; }).join('')}</ul>${d.products.length > 5 ? `<button class="b sm ghost mt" data-rva="more">${R.more ? 'Show less' : `Show ${d.products.length - 5} more`}</button>` : ''}</section>`;
  const site = `<section class="panel mt"><h3>For your website ${info('What shoppers see', "Every review starts with a line saying the reviewer is your rep, got the product free, and earned points. It can't be turned off. Shoppers see a first name, a last initial, and a pet's name.")}</h3><p class="meta">${h(kept(ready.length ? `${ready.length} approved. Download them, then upload the file in Judge.me under Import reviews.` : 'Approve a review and it waits here for your website.'))}</p>${ready.length ? `<div class="row"><button class="b sm" data-rva="file" ${R.busy || !ready.some(r => !r.exported) ? 'disabled' : ''}>Download new ones</button><button class="b sm ghost" data-rva="fileAll" ${R.busy ? 'disabled' : ''}>Download all</button></div>` : ''}</section>`;
  return `${head}${prods}<section class="panel mt"><div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))"><label>Show<select id="rvShow">${[['waiting', `Waiting for you${wait ? ` (${wait})` : ''}`], ['shown', 'Approved for website'], ['off', 'Kept off'], ['all', 'All reviews']].map(([k, t]) => `<option value="${k}" ${R.show === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Product<select id="rvProd"><option value="">All products</option>${d.products.map(p => `<option value="${h(p.product_id)}" ${R.prod === p.product_id ? 'selected' : ''}>${h(p.title)}</option>`).join('')}</select></label></div>
    ${l.length ? `<ul class="list">${l.slice(0, 60).map(card).join('')}</ul>` : `<p class="meta">${h(kept(R.show === 'waiting' ? "You're all caught up." : 'Nothing here yet.'))}</p>`}</section>${site}${settings()}`;
};
CB.loaders.push(load);
/** Spreadsheets run anything that starts like a formula, so those get a plain quote in front. */
const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
async function act(a, id) {
  const r = R.d?.reviews.find(x => x.id === id);
  if (R.busy) return;
  if (a === 'again') return reload();
  if (a === 'more') { R.more = !R.more; return draw(); }
  if (a === 'back') { R.no = R.reply = null; return draw(); }
  if (a === 'off') { R.no = id; R.reply = null; draw(); return document.getElementById('rvWhy')?.focus({ preventScroll: true }); }
  if (a === 'reply') { R.reply = id; R.no = null; draw(); return document.getElementById('rvReply')?.focus({ preventScroll: true }); }
  if (a === 'media') { const w = window.open('', '_blank'); const u = await sb.storage.from('review-media').createSignedUrl(r.media, 600); if (u.data?.signedUrl && w) { w.opener = null; w.location = u.data.signedUrl; } else { w?.close(); toast("We couldn't open that. Try again in a minute."); } return; }
  const val = k => document.getElementById(k)?.value.trim() ?? ''; let call, done, kept_ = {};
  if (a === 'save') { const on = !!document.getElementById('rvs_on')?.checked; call = ['collabist_review_rules_save', { p: R.pid, r: on ? { on, days: val('rvs_days'), points: val('rvs_points'), photo: val('rvs_photo'), gift_max: val('rvs_gift_max'), show: val('rvs_show') } : { on } }]; done = on ? 'Saved. Reviews are on.' : 'Reviews are off.'; R.open = true; }
  else if (a === 'show') { call = ['collabist_review_decide', { p_id: id, what: 'show', p_text: null }]; done = 'Approved.'; }
  else if (a === 'offYes') { const why = val('rvWhy'); if (!why) return toast('Choose a reason first.'); call = ['collabist_review_decide', { p_id: id, what: 'off', p_text: why }]; done = 'Kept off your website.'; }
  else if (a === 'send') { const t = val('rvReply'); if (!t) return toast('Write your reply first.'); call = ['collabist_review_decide', { p_id: id, what: 'reply', p_text: t }]; done = 'Sent.'; }
  else if (a === 'file' || a === 'fileAll') call = ['collabist_review_file', { p: R.pid, p_all: a === 'fileAll' }];
  else return;
  document.querySelectorAll('#rvSet input, #rvSet select, #rvWhy, #rvReply').forEach(i => kept_[i.id] = i.value); const put = () => { for (const [k, v] of Object.entries(kept_)) { const i = document.getElementById(k); if (i && i.type !== 'checkbox') i.value = v; } };
  R.busy = true; if (a === 'save') R.draft = call[1].r.on; draw(); put(); const x = await sb.rpc(...call); R.busy = false;
  if (x.error) { draw(); put(); return toast(/[.]$/.test(x.error.message) ? x.error.message : "We couldn't do that. Try again in a minute."); }
  if (a === 'save') { const p = prog(); if (p) p.settings = { ...p.settings, reviews: x.data }; R.draft = null; }
  if (a.startsWith('file')) { const rows = x.data || []; if (rows.length) { const csv = [['title', 'body', 'rating', 'review_date', 'reviewer_name', 'product_id', 'curated'], ...rows.map(z => ['', z.body, z.rating, z.review_date.split('-').reverse().join('/'), z.reviewer_name, z.product_id, 'ok'])].map(l => l.map(cell).join(',')).join('\r\n'); const b = document.createElement('a'); b.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); b.download = `${(prog()?.name || 'rep').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-rep-reviews.csv`; b.click(); setTimeout(() => URL.revokeObjectURL(b.href), 5000); } done = rows.length ? `${rows.length} review${rows.length === 1 ? '' : 's'} downloaded.` : 'Nothing new to download.'; }
  R.no = R.reply = null; await reload(); toast(done);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-rva]'); if (b && S.tab === 'reviews') act(b.dataset.rva, b.dataset.id); });
document.addEventListener('change', e => { if (S.tab !== 'reviews') return; const t = e.target;
  if (t.id === 'rvShow') { R.show = t.value; R.no = R.reply = null; draw(); } else if (t.id === 'rvProd') { R.prod = t.value; draw(); } else if (t.id === 'rvProg') { R.pid = t.value; R.d = null; R.prod = ''; draw(); reload(); } else if (t.id === 'rvs_on') { R.draft = t.checked; R.open = true; draw(); } });
document.addEventListener('toggle', e => { if (e.target.id === 'rvSet') R.open = e.target.open; }, true);
})();
