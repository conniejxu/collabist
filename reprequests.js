/* The Collabist: Rep requests (Team > Rep requests). Same as the iPhone app's "Requests from reps" (BrandSearch.swift).
   Creators who find the brand in brand search can ask to join (that lands in Applications) or pitch a one-time gifted collab
   (that lands here). The owner also picks whether the brand shows in brand search and whether it takes gifted collab requests.
   Backend: backend/drafts/brand-search-20261220/1_up.sql (cr_inbox, cr_brand, collabist_set_discovery). Loaded by index.html. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const R = S.rr = { pid: null, rows: null, err: '', set: null, open: null, change: null, busy: false };
const redraw = () => { if (S.tab === 'requests') { const y = scrollY; CB.render(); scrollTo(0, y); } };
const plan = p => { const parts = [[p?.reels, 'Reel', 'Reels'], [p?.carousels, 'carousel', 'carousels'], [p?.stories, 'Story', 'Stories']]
  .filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return parts.length < 3 ? parts.join(' and ') || 'Nothing yet' : `${parts[0]}, ${parts[1]}, and ${parts[2]}`; };
const STAT = { sent: ['Needs you', 'warn'], changes: ['Change suggested', ''], approved: ['Approved', 'ok'], declined: ['Passed', ''], withdrawn: ['Withdrawn', ''] };
const pick = () => S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : S.programs.some(p => p.id === R.pid) ? R.pid : S.programs[0]?.id;
const igLine = r => { const u = r.ig?.username || String(r.handle || '').replace(/^@/, ''); return [u && '@' + u, r.ig?.followers != null && Number(r.ig.followers).toLocaleString() + ' followers', r.ig?.connected === false && 'Instagram not connected yet'].filter(Boolean).join(' · '); };
const GIFTED = [['trial_or_once', 'One-time or as a team trial'], ['trial', 'Only as a team trial'], ['no', 'Not right now']];

async function load() {
  const pid = pick(); if (!pid) return;
  if (pid !== R.pid) Object.assign(R, { pid, rows: null, set: null, open: null, change: null });
  const [a, b] = await Promise.all([sb.rpc('cr_inbox', { p: pid }), sb.rpc('collabist_set_discovery', { p: pid })]);
  if (R.pid !== pid) return;
  R.err = a.error ? "We couldn't load requests. Try again in a minute." : '';
  R.rows = a.data || []; R.set = b.data || null;
}

function row(r) {
  const [st, cls] = STAT[r.status] || STAT.withdrawn, open = R.open === r.id;
  return `<li style="align-items:flex-start"><div style="flex:1 1 320px">
    <div class="who">${h(r.name)} <span class="pill ${cls}">${st}</span>${r.missed ? ' <span class="pill warn">Missed a gifted collab</span>' : ''}${r.on_team ? ' <span class="pill ok">On your team</span>' : ''}</div>
    <div class="meta">${h(igLine(r))}</div>
    <p style="margin:8px 0 4px"><b>${h(r.product?.title || 'A piece')}</b>${r.product?.url && /^https:\/\//i.test(r.product.url) ? ` · <a href="${h(r.product.url)}" target="_blank" rel="noopener">link</a>` : ''} · ${h(plan(r.plan))} · within ${h(r.post_within_days)} days of delivery</p>
    ${open ? `<p class="meta" style="margin:6px 0"><b style="color:var(--text)">Why</b><br>${h(kept(r.why))}</p>
      ${r.plan?.idea ? `<p class="meta" style="margin:6px 0"><b style="color:var(--text)">Idea</b><br>${h(kept(r.plan.idea))}</p>` : ''}
      ${r.open_to_team ? `<p class="meta" style="margin:6px 0">${kept('Open to a spot on the team if it goes well.')}</p>` : ''}
      ${(r.links || []).filter(l => /^https:\/\//i.test(l)).map(l => `<p class="meta" style="margin:4px 0"><a href="${h(l)}" target="_blank" rel="noopener">${h(l)}</a></p>`).join('')}
      ${R.change === r.id ? `<div class="f2 mt">${[['reels', 'Reels', 5], ['carousels', 'Carousels', 5], ['stories', 'Stories', 10]].map(([k, l, max]) => `<label>${l}<input id="rr_${k}" type="number" min="0" max="${max}" value="${h(r.plan?.[k] || 0)}"></label>`).join('')}</div>
        <label>A note for them (optional)<textarea id="rr_note" rows="2" maxlength="1000"></textarea></label>
        <div class="row"><button class="b sm" data-rr="sendChange" data-id="${h(r.id)}" ${R.busy ? 'disabled' : ''}>Send</button><button class="b sm ghost" data-rr="cancelChange">Cancel</button></div>`
      : r.status === 'sent' ? `<div class="row mt"><button class="b sm" data-rr="approve" data-id="${h(r.id)}" ${R.busy ? 'disabled' : ''}>Say yes</button><button class="b sm ghost" data-rr="change" data-id="${h(r.id)}">Suggest a change</button><button class="b sm ghost" data-rr="decline" data-id="${h(r.id)}">Pass this time</button></div>
        <p class="meta">${kept('Say yes and it becomes a gifted collab. Pick the exact piece and ship it from Gifting.')}</p>` : ''}` : ''}
    <div class="row">${CB.trBtn ? CB.trBtn(r.rep_id, R.pid) : ''}<button class="b sm ghost" data-rr="toggle" data-id="${h(r.id)}">${open ? 'Hide details' : 'See their pitch'}</button></div>
  </div></li>`;
}

CB.views.requests = () => {
  if (pick() !== R.pid || (!R.rows && !R.err)) { load().then(redraw); }
  const s = R.set || { directory_hidden: false, gifted: 'no' };
  const settings = `<section class="panel"><h3>How reps find you</h3>
    <label style="display:flex;gap:10px;align-items:flex-start;color:var(--text)"><input id="rr_shown" type="checkbox" style="width:20px;height:20px;flex:none;margin:2px 0 0;accent-color:var(--ink)" ${s.directory_hidden ? '' : 'checked'}><span>Show us in brand search<br><span class="meta">${kept('Creators on The Collabist can find you, see your profile card, and ask to join. Asks land in Applications.')}</span></span></label>
    <label class="mt">Gifted collab requests<select id="rr_gifted">${GIFTED.map(([k, l]) => `<option value="${k}" ${s.gifted === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="meta">${kept('A one-time collab: you send one piece, they post what they proposed by the date they picked. No fee either way.')}</p></section>`;
  const list = R.err ? `<div class="empty"><p>${h(R.err)}</p></div>` : !R.rows ? '<p class="lead">Loading…</p>'
    : R.rows.length ? `<ul class="list">${R.rows.map(row).join('')}</ul>`
    : `<p class="meta">${kept(s.gifted === 'no' ? 'Turn on gifted collab requests, and pitches from creators show up here.' : 'No pitches yet. They show up here, and we let you know.')}</p>`;
  return `<h2>Rep <em>requests</em></h2><p class="lead">${kept('Gifted collab pitches from creators, and how they find ' + (CB.progName(R.pid) || 'you') + ' in brand search.')}</p>
    <div class="grid2"><section class="panel"><h3>Gifted collab requests</h3>${list}</section>${settings}</div>`;
};

async function save(patch) {
  const r = await sb.rpc('collabist_set_discovery', Object.assign({ p: R.pid }, patch));
  if (r.error) { toast("That didn't save. Try again."); } else { R.set = r.data; toast('Saved'); }
  redraw();
}
async function decide(id, action, extra = {}) {
  R.busy = true; redraw();
  const r = await sb.rpc('cr_brand', Object.assign({ p_id: id, p_action: action }, extra));
  R.busy = false;
  if (r.error) { toast(r.error.message || "That didn't go through."); redraw(); return; }
  toast(action === 'approve' ? 'Said yes. Ship it from Gifting.' : action === 'decline' ? 'Passed. We let them know.' : 'Change sent.');
  R.change = null; await load(); redraw();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rr]'); if (!b || S.tab !== 'requests') return;
  const id = b.dataset.id, a = b.dataset.rr;
  if (a === 'toggle') { R.open = R.open === id ? null : id; R.change = null; redraw(); }
  else if (a === 'approve') decide(id, 'approve');
  else if (a === 'decline') { if (confirm('Pass on this request? We let them know kindly.')) decide(id, 'decline'); }
  else if (a === 'change') { R.change = id; redraw(); }
  else if (a === 'cancelChange') { R.change = null; redraw(); }
  else if (a === 'sendChange') {
    const n = k => Math.max(0, parseInt(document.getElementById('rr_' + k)?.value, 10) || 0);
    const p = { reels: n('reels'), carousels: n('carousels'), stories: n('stories') };
    if (!p.reels && !p.carousels && !p.stories) return toast('Ask for at least one post.');
    decide(id, 'changes', { p_note: document.getElementById('rr_note')?.value.trim() || null, p_plan: p });
  }
});
document.addEventListener('change', e => {
  if (S.tab !== 'requests') return;
  if (e.target.id === 'rr_shown') save({ hidden: !e.target.checked });
  else if (e.target.id === 'rr_gifted') save({ gifted: e.target.value });
});
CB.loaders.push(async () => { if (window.BRAND_SEARCH) await load(); });
})();
