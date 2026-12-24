/* The Collabist rep web: Find brands (Me > Find brands). Same as the iPhone app's Search brands (BrandSearch.swift).
   Search every brand on The Collabist, see what it chose to share, then apply, ask to join, or pitch a gifted collab.
   Backend: backend/drafts/brand-search-20261220/1_up.sql (collabist_brand_search, collabist_request_invite, cr_send, cr_creator).
   Loaded by rep.html after rep.js. */
(() => {
const CB = window.CB; if (!CB || !CB.rep || !window.BRAND_SEARCH) return;
const { sb, S, h, kept, toast } = CB;
const B = S.bs = { q: '', hits: null, err: '', open: null, mode: null, mine: null, busy: false, t: 0 };
const redraw = () => { if (S.tab === 'brands') { const y = scrollY, a = document.activeElement?.id; CB.render(); scrollTo(0, y); if (a) { const el = document.getElementById(a); el?.focus({ preventScroll: true }); if (el?.setSelectionRange && el.value != null) el.setSelectionRange(el.value.length, el.value.length); } } };
const say = e => e?.code === 'P0001' ? e.message : "That didn't go through. Check your connection and try again.";
const TEAM = { lt15: 'Fewer than 15 reps', '15-50': '15 to 50 reps', '50+': 'More than 50 reps' };
const GIFT = { trial_or_once: 'Open to one-time gifted collabs or a team trial', trial: 'Gifted collabs as a team trial' };
const handle = x => x.instagram_handle ? '@' + String(x.instagram_handle).replace(/^@/, '') : '';
const status = x => x.member === 'active' ? ['On your team', 'ok'] : x.application && !['approved', 'declined'].includes(x.application) ? [x.open_form ? 'Applied' : 'Asked to join', ''] : x.collab_request === 'changes' ? ['Suggested a change', 'warn'] : ['sent'].includes(x.collab_request) ? ['Collab request sent', ''] : x.collab_request === 'approved' ? ['Gifted collab on', 'ok'] : null;
const badge = (x, s = 40) => { const c = /^#?[0-9a-f]{6}$/i.test(x.accent || '') ? '#' + x.accent.replace('#', '') : 'var(--ink)';
  return `<span aria-hidden="true" style="flex:none;width:${s}px;height:${s}px;border-radius:50%;background:${c};color:#fff;display:inline-flex;align-items:center;justify-content:center;font:italic 400 ${s / 2}px/1 'Instrument Serif',serif;overflow:hidden">${x.logo_url && /^https:\/\//i.test(x.logo_url) ? `<img src="${h(x.logo_url)}" alt="" style="width:100%;height:100%;object-fit:cover">` : h((x.name || 'C')[0])}</span>`; };

async function search() {
  const q = B.q.trim().slice(0, 60), r = await sb.rpc('collabist_brand_search', { q: q || null });
  if (q !== B.q.trim().slice(0, 60)) return;
  B.err = r.error ? "We couldn't load brands. Check your connection and try again." : ''; B.hits = r.data || [];
}
async function loadMine(pid) {
  const r = await sb.from('collab_requests').select('id,status,product,plan,changed_plan,brand_note,post_within_days').eq('program_id', pid).eq('rep_id', S.user.id).order('created_at', { ascending: false }).limit(1);
  const m = (r.data || [])[0]; B.mine = m && !['withdrawn', 'declined'].includes(m.status) ? m : null;
}
const plan = p => { const parts = [[p?.reels, 'Reel', 'Reels'], [p?.carousels, 'carousel', 'carousels'], [p?.stories, 'Story', 'Stories']].filter(([n]) => n > 0).map(([n, a, b]) => `${n} ${n === 1 ? a : b}`);
  return parts.length < 3 ? parts.join(' and ') || 'nothing yet' : `${parts[0]}, ${parts[1]}, and ${parts[2]}`; };

function page(x) {
  const c = x.card || {}, lines = [['About', c.about], ['Mission', c.mission], ['Values', (c.values || []).join(' · ')], ['Based in', c.based_in], ['Founded', c.founded], ['Team', TEAM[c.reps]], ['Collabs', GIFT[c.gifted]], ['Paid partnerships', c.paid_open ? 'Yes' : '']].filter(([, v]) => v);
  const asked = x.member !== 'active' && x.application && !['approved', 'declined'].includes(x.application), m = B.mine;
  let join;
  if (x.member === 'active') join = `<p class="who">You're on the ${h(x.name)} team.</p>`;
  else if (asked) join = `<p class="who">${x.open_form ? 'You applied.' : 'You asked to join.'}</p><p class="meta">${kept(`${x.name} will see it with their applications. We'll let you know when they answer.`)}</p>`;
  else if (x.application === 'declined' && x.asked_again_on) join = `<p class="meta">${kept(`${x.name} said not right now. You can ask again after ${new Date(x.asked_again_on + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.`)}</p>`;
  else if (x.open_form) join = `<a class="b" href="/apply.html?form=${h(x.open_form)}">Apply to ${h(x.name)}</a><p class="meta">${kept(`${x.name} has an application open. It takes a couple of minutes.`)}</p>`;
  else if (B.mode === 'ask') join = `<form id="bsAsk"><label>Why you'd love to rep for ${h(x.name)}<textarea id="bsNote" rows="4" maxlength="600" required minlength="10"></textarea></label><p class="meta">${kept(`${x.name} sees your name, your Instagram, your pets, and this note. Never your email.`)}</p><div class="row"><button class="b" ${B.busy ? 'disabled' : ''}>Send</button><button type="button" class="b ghost" data-bs="mode" data-id="">Cancel</button></div></form>`;
  else join = `<button class="b" data-bs="mode" data-id="ask">Ask to join</button><p class="meta">${kept(`${x.name} isn't taking applications right now. Tell them why you'd love to rep, and they can add you.`)}</p>`;
  let collab = '';
  if (m && ['sent', 'changes'].includes(m.status)) collab = m.status === 'changes'
    ? `<p>${kept(`${x.name} suggested a change: ${plan(m.changed_plan || m.plan)}.`)}</p>${m.brand_note ? `<p class="meta">“${h(kept(m.brand_note))}”</p>` : ''}<div class="row"><button class="b" data-bs="creator" data-id="${h(m.id)}" data-v="accept_changes">Accept and start</button><button class="b ghost" data-bs="creator" data-id="${h(m.id)}" data-v="withdraw">Withdraw my request</button></div>`
    : `<p class="who">Request sent for ${h(m.product?.title || 'a piece')}.</p><p class="meta">${kept(`We'll let you know when ${x.name} answers.`)}</p><button class="b ghost sm" data-bs="creator" data-id="${h(m.id)}" data-v="withdraw">Withdraw my request</button>`;
  else if (m && m.status === 'approved') collab = `<p class="who">${h(x.name)} said yes to your gifted collab.</p><p class="meta">${kept(`Watch your email for shipping. Post what you proposed within ${m.post_within_days} days of delivery.`)}</p>`;
  else if (x.gifted_open && B.mode === 'collab') collab = `<form id="bsCollab">
      <label>The piece you'd love<input id="bsPiece" required maxlength="120"></label>
      <label>Link to it (optional)<input id="bsPieceUrl" type="url" placeholder="https://" maxlength="400"></label>
      <label>Why this piece, for you and your pet<textarea id="bsWhy" rows="3" required minlength="20" maxlength="1000"></textarea></label>
      <div class="f2">${[['reels', 'Reels', 5, 1], ['carousels', 'Carousels', 5, 0], ['stories', 'Stories', 10, 0]].map(([k, l, max, v]) => `<label>${l}<input id="bs_${k}" type="number" min="0" max="${max}" value="${v}"></label>`).join('')}
      <label>Post within<select id="bsDays">${[7, 14, 21, 30].map(d => `<option value="${d}" ${d === 14 ? 'selected' : ''}>${d} days of delivery</option>`).join('')}</select></label></div>
      <label>Your idea, in a sentence or two<textarea id="bsIdea" rows="3" required minlength="20" maxlength="1000"></textarea></label>
      <label>A post you're proud of (optional)<input id="bsL1" type="url" placeholder="https://"></label>
      <label>Another one (optional)<input id="bsL2" type="url" placeholder="https://"></label>
      <label class="opt"><input id="bsTeam" type="checkbox" checked> If it goes well, I'd love a spot on the team</label>
      <label class="opt"><input id="bsAgree" type="checkbox" required> ${kept("I'll post what I proposed. If my piece arrives and nothing is posted a week after my date, I get reminders and 14 days to post, return it, or explain. After that, gifted collabs pause on my account with every brand.")}</label>
      <div class="row"><button class="b" ${B.busy ? 'disabled' : ''}>Send request</button><button type="button" class="b ghost" data-bs="mode" data-id="">Cancel</button></div></form>`;
  else if (x.gifted_open) collab = `<button class="b ghost" data-bs="mode" data-id="collab">Request a gifted collab</button><p class="meta">${kept('Pitch one piece and what you\'d make with it. No fee either way.')}</p>`;
  return `<button class="b ghost sm" data-bs="back">All brands</button>
    <div class="row mt" style="gap:14px;align-items:center">${badge(x, 56)}<div><h2 style="margin:0">${h(x.name)}</h2>${handle(x) ? `<a class="meta" href="https://instagram.com/${h(handle(x).slice(1))}" target="_blank" rel="noopener">${h(handle(x))}</a>` : ''}</div></div>
    ${c.tagline ? `<p class="lead">${h(kept(c.tagline))}</p>` : ''}
    <div class="grid2">${lines.length ? `<section class="panel">${lines.map(([k, v]) => `<p class="meta" style="margin:0 0 10px"><b style="color:var(--text)">${h(k)}</b><br>${h(kept(String(v)))}</p>`).join('')}</section>` : ''}
    ${CB.repRatings ? CB.repRatings(x.ratings, x.name) : ''}
    <section class="panel"><h3>Join the <em>team</em></h3>${join}${collab ? `<h3 class="mt">One-time <em>collab</em></h3>${collab}` : ''}</section></div>`;
}

CB.views.brands = () => {
  if (B.open) { const x = (B.hits || []).find(y => y.id === B.open); if (x) return page(x); B.open = null; }
  if (!B.hits && !B.err) search().then(redraw);
  const list = B.err ? `<div class="empty"><p>${h(B.err)}</p><button class="b" data-bs="again">Try again</button></div>` : !B.hits ? '<p class="lead">Loading…</p>'
    : B.hits.length ? `<p class="meta">${B.hits.length} ${B.hits.length === 1 ? 'brand' : 'brands'}</p><ul class="list">${B.hits.map(x => { const s = status(x); return `<li><button type="button" data-bs="open" data-id="${h(x.id)}" style="all:unset;cursor:pointer;display:flex;gap:12px;align-items:center;width:100%">${badge(x)}<span style="flex:1"><span class="who">${h(x.name)}</span><br><span class="meta">${h(kept(x.card?.tagline || handle(x)))}</span>${CB.repRatingLine ? CB.repRatingLine(x.ratings) : ''}${s ? ` <span class="pill ${s[1]}">${s[0]}</span>` : ''}</span><span aria-hidden="true">›</span></button></li>`; }).join('')}</ul>`
    : `<div class="empty"><h2>No ${B.q.trim() ? 'match' : 'brands'} <em>yet</em></h2><p>${kept(B.q.trim() ? 'Try a shorter name, or their Instagram handle.' : 'As more brands join The Collabist, they show up here.')}</p></div>`;
  return `<h2>Find <em>brands</em></h2><p class="lead">${kept('Every brand on The Collabist that chose to be found. Apply, ask to join, or pitch a gifted collab.')}</p>
    <label class="panel" style="display:block;margin-bottom:16px">Search<input id="bsQ" type="search" value="${h(B.q)}" placeholder="Brand name, handle, or what they make" autocomplete="off"></label>${list}`;
};

document.addEventListener('input', e => {
  if (e.target.id !== 'bsQ' || S.tab !== 'brands') return;
  B.q = e.target.value; clearTimeout(B.t); B.t = setTimeout(async () => { await search(); redraw(); }, 350);
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-bs]'); if (!b || S.tab !== 'brands') return;
  const a = b.dataset.bs, id = b.dataset.id;
  if (a === 'open') { B.open = id; B.mode = null; B.mine = null; redraw(); await loadMine(id); redraw(); scrollTo(0, 0); }
  else if (a === 'back') { B.open = null; B.mode = null; redraw(); }
  else if (a === 'mode') { B.mode = id || null; redraw(); }
  else if (a === 'again') { B.err = ''; B.hits = null; redraw(); }
  else if (a === 'creator') { const r = await sb.rpc('cr_creator', { p_id: id, p_action: b.dataset.v }); if (r.error) return toast(say(r.error)); await loadMine(B.open); await search(); redraw(); toast(b.dataset.v === 'withdraw' ? 'Request withdrawn.' : "You're set. Watch for shipping."); }
});
document.addEventListener('submit', async e => {
  if (S.tab !== 'brands' || !['bsAsk', 'bsCollab'].includes(e.target.id)) return;
  e.preventDefault(); const x = B.hits.find(y => y.id === B.open); if (!x || B.busy) return;
  const v = k => (document.getElementById(k)?.value || '').trim();
  B.busy = true;
  let r;
  if (e.target.id === 'bsAsk') r = await sb.rpc('collabist_request_invite', { p: x.id, note: v('bsNote') });
  else {
    const links = [v('bsL1'), v('bsL2')].filter(Boolean), n = k => Math.max(0, parseInt(v('bs_' + k), 10) || 0);
    if (links.some(l => !/^https:\/\//i.test(l))) { B.busy = false; return toast('Links start with https://'); }
    r = await sb.rpc('cr_send', { p_program: x.id, p_product: { product_id: 'request', title: v('bsPiece'), url: v('bsPieceUrl') || null }, p_why: v('bsWhy'),
      p_plan: { reels: n('reels'), carousels: n('carousels'), stories: n('stories'), idea: v('bsIdea') }, p_days: +v('bsDays') || 14, p_links: links,
      p_agree: document.getElementById('bsAgree')?.checked || false, p_open_team: document.getElementById('bsTeam')?.checked || false });
  }
  B.busy = false;
  if (r.error) { redraw(); return toast(say(r.error)); }
  const joined = e.target.id === 'bsAsk' && r.data?.status === 'approved';
  B.mode = null; await search(); if (e.target.id === 'bsCollab') await loadMine(x.id); redraw();
  toast(joined ? `You're on the ${x.name} team now.` : e.target.id === 'bsAsk' ? `Sent to ${x.name}.` : 'Request sent.');
  if (joined) CB.load?.();
});
})();
