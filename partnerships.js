/* The Collabist: paid partnerships (Campaigns > Partnerships).
   A brand sends an offer (fee, deliverables, dates, usage rights) to a rep or an outside creator. Each side can counter;
   every counter is a new version, and accepting locks that version. Then each post moves draft > changes > approved > live > done,
   and payments are marked sent by the brand and confirmed by the creator. Money moves outside the app for now (Stripe later).
   Outside creators answer on a private page (deal.html?k=...). Loaded by index.html (window.CB). Backend: paid_partnerships.sql. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const SITE = 'https://thecollabist.app';
if (!document.getElementById('ppCss')) { const st = document.createElement('style'); st.id = 'ppCss';
  st.textContent = '.ppActs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px;max-width:440px}.ppActs .b{width:100%;justify-content:center;text-align:center}.ppLink{background:none;border:0;padding:0;font:inherit;color:var(--mute);text-decoration:underline;text-underline-offset:3px;cursor:pointer}';
  document.head.appendChild(st); }
const P = S.pp = { list: [], terms: [], dels: [], pays: [], events: [], missing: false, open: null, edit: null, busy: false, showOld: false };
const money = (n, cur = 'USD') => n == null || n === '' ? '' : (cur === 'USD' ? '$' : cur + ' ') + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const day = v => v ? new Date(String(v).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const handle = s => String(s || '').trim().replace(/^@/, '');
const progName = id => S.programs.find(p => p.id === id)?.name || '';
const redraw = () => { if (S.tab === 'partnerships') { const y = scrollY; CB.render(); scrollTo(0, y); } };
const copy = (txt, ok) => navigator.clipboard?.writeText(txt).then(() => toast(ok), () => toast(txt)) ?? toast(txt);
const KINDS = [['reel', 'Reel', 'Reels'], ['carousel', 'Carousel', 'Carousels'], ['story', 'Story set', 'Story sets'], ['tiktok', 'TikTok', 'TikToks'], ['ugc', 'Video for your ads', 'Videos for your ads']];
const KIND = Object.fromEntries(KINDS.map(([k, one]) => [k, one]));
const RIGHTS = { repost: 'Repost with credit', ads_30: 'Repost + ads for 30 days', ads_90: 'Repost + ads for 90 days', whitelist_30: 'Ads from their account for 30 days', whitelist_90: 'Ads from their account for 90 days' };
const SCHED = { on_completion: 'Paid when everything is done', half_upfront: 'Half up front, half when done' };
const DSTAT = { todo: ['Not started', ''], draft: ['Draft to review', 'warn'], changes: ['Changes asked', ''], approved: ['Approved, not live', ''], live: ['Live', 'ok'], done: ['Done', 'ok'] };
const PSTAT = { waiting: ['Not due yet', ''], due: ['Due', 'warn'], paid: ['Marked sent', ''], confirmed: ['Received', 'ok'], refunded: ['Refunded', ''] };

const who = d => d.rep_id ? CB.repName(d.rep_id) : (d.guest?.first_name || 'Creator');
const ig = d => handle(d.rep_id ? S.reps[d.rep_id]?.handle : d.guest?.handle);
const termsOf = (d, v) => P.terms.find(t => t.partnership_id === d.id && t.version === (v ?? d.version));
const need = t => (t?.deliverables || []).map(x => `${x.count} ${x.count === 1 ? KIND[x.kind] : (KINDS.find(k => k[0] === x.kind)?.[2] || x.kind)}`.toLowerCase().replace(/^(\d+) (.)/, (m, n, c) => n + ' ' + c)).join(', ');

async function load() {
  const ids = S.programs.map(p => p.id); if (!ids.length) return;
  const r = await sb.from('partnerships').select('*').in('program_id', ids).order('updated_at', { ascending: false }).limit(300);
  if (r.error) { P.missing = /partnerships/.test(r.error.message || ''); P.list = []; return; }
  P.missing = false; P.list = r.data || [];
  const pids = P.list.map(d => d.id); if (!pids.length) { P.terms = P.dels = P.pays = []; return; }
  const [t, d, p] = await Promise.all([
    sb.from('partnership_terms').select('*').in('partnership_id', pids).order('version'),
    sb.from('partnership_deliverables').select('*').in('partnership_id', pids).order('n'),
    sb.from('partnership_payments').select('*').in('partnership_id', pids)]);
  P.terms = t.data || []; P.dels = d.data || []; P.pays = p.data || [];
}
async function loadEvents(id) {
  const r = await sb.from('partnership_events').select('at,actor,kind,detail').eq('partnership_id', id).order('at', { ascending: false }).limit(60);
  P.events = r.data || []; redraw();
}
async function rpc(name, args) {
  const r = await sb.rpc(name, args);
  if (r.error) return { error: String(r.error.message || 'Something went wrong').replace(/^.*?ERROR:\s*/, '') };
  return r.data || {};
}

/* ---------- the offer / counter form ---------- */
const blank = () => ({ to: 'rep', rep: '', fn: '', ig: '', em: '', title: '', fee: '', schedule: 'on_completion', reel: 1, carousel: 0, story: 0, tiktok: 0, ugc: 0,
  draft_due: '', live_from: '', live_to: '', keep_up_days: 30, rights: 'repost', exclusivity_days: 0, revisions: 1, gift: false, code_percent: '', brief: '', note: '' });
const fromTerms = t => ({ ...blank(), fee: t.fee, schedule: t.schedule, ...Object.fromEntries(KINDS.map(([k]) => [k, (t.deliverables.find(x => x.kind === k) || {}).count || 0])),
  draft_due: t.draft_due || '', live_from: t.live_from || '', live_to: t.live_to || '', keep_up_days: t.keep_up_days, rights: t.rights, exclusivity_days: t.exclusivity_days,
  revisions: t.revisions, gift: !!t.gift, code_percent: t.code_percent ?? '', brief: t.brief || '' });
const termsFrom = f => ({ fee: +f.fee || 0, currency: 'USD', schedule: f.schedule, deliverables: KINDS.map(([k]) => ({ kind: k, count: +f[k] || 0 })),
  draft_due: f.draft_due || null, live_from: f.live_from || null, live_to: f.live_to || null, keep_up_days: +f.keep_up_days || 0, rights: f.rights,
  exclusivity_days: +f.exclusivity_days || 0, revisions: +f.revisions || 0, gift: !!f.gift, code_percent: f.code_percent === '' ? null : +f.code_percent, brief: f.brief.trim() });
function teamReps(pid) { return S.members.filter(m => m.program_id === pid && m.status === 'active').map(m => m.rep_id).filter((v, i, a) => a.indexOf(v) === i); }
function form() {
  const e = P.edit, f = e.f, counter = !!e.counter;
  const progs = S.programs.filter(p => CB.inBrand(p.id)), pid = e.pid || progs[0]?.id;
  const reps = teamReps(pid);
  const sel = (n, opts, v) => `<select name="${n}">${Object.entries(opts).map(([k, t]) => `<option value="${k}" ${String(v) === k ? 'selected' : ''}>${h(t)}</option>`).join('')}</select>`;
  return `<section class="panel mt"><div class="row sp"><h3 style="margin:0">${counter ? `Counter ${h(who(e.counter))}'s terms` : 'New paid partnership'}</h3><button type="button" class="b sm ghost" data-pp="cancelForm">Cancel</button></div>
  <form id="ppForm" class="grid2 mt">
    <div>
      ${counter ? '' : `${progs.length > 1 ? `<label>From${sel('pid', Object.fromEntries(progs.map(p => [p.id, p.name])), pid)}</label>` : ''}
      <label>Send to${sel('to', { rep: 'Someone on your rep team', guest: 'A creator outside your team' }, f.to)}</label>
      ${f.to === 'rep' ? (reps.length ? `<label>Rep${sel('rep', Object.fromEntries([['', 'Pick a rep'], ...reps.map(id => [id, CB.repName(id) + (S.reps[id]?.handle ? ' · @' + handle(S.reps[id].handle) : '')])]), f.rep)}</label>
        <p class="meta">${kept('Reps answer offers in The Collabist app starting with its next update. Until then, choose "A creator outside your team" to get a private link.')}</p>`
        : `<p class="meta">${kept('No active reps on this team yet. Send it to an outside creator instead.')}</p>`)
      : `<div class="f2"><label>First name<input name="fn" maxlength="60" value="${h(f.fn)}"></label><label>Instagram<input name="ig" maxlength="31" placeholder="@handle" value="${h(f.ig)}"></label></div>
        <label>Email (to send the private link)<input name="em" type="email" maxlength="200" value="${h(f.em)}"></label>`}
      <label>Name for this deal<input name="title" maxlength="80" placeholder="Holiday harness launch" value="${h(f.title)}"></label>`}
      <div class="f2"><label>Fee (USD)<input name="fee" type="number" min="1" step="1" required value="${h(f.fee)}"></label><label>When they're paid${sel('schedule', SCHED, f.schedule)}</label></div>
      <p class="meta mt"><b>What you're asking for</b></p>
      <div class="f2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr))">${KINDS.map(([k, one, many]) => `<label>${h(many)}<input name="${k}" type="number" min="0" max="20" value="${h(f[k])}"></label>`).join('')}</div>
      <label>Brief (what to show, key points, anything to avoid)<textarea name="brief" rows="4" maxlength="4000">${h(f.brief)}</textarea></label>
    </div>
    <div>
      <p class="meta"><b>Dates</b></p>
      <div class="f2"><label>Drafts due<input name="draft_due" type="date" value="${h(f.draft_due)}"></label><label>Go live from<input name="live_from" type="date" value="${h(f.live_from)}"></label>
        <label>Go live by<input name="live_to" type="date" value="${h(f.live_to)}"></label><label>Keep posts up (days)<input name="keep_up_days" type="number" min="0" max="365" value="${h(f.keep_up_days)}"></label></div>
      <p class="meta mt"><b>Terms</b></p>
      <label>Usage rights${sel('rights', RIGHTS, f.rights)}</label>
      <div class="f2"><label>Rounds of changes<input name="revisions" type="number" min="0" max="5" value="${h(f.revisions)}"></label><label>No competing brands (days)<input name="exclusivity_days" type="number" min="0" max="365" value="${h(f.exclusivity_days)}"></label>
        <label>Code for followers (% off)<input name="code_percent" type="number" min="5" max="50" placeholder="None" value="${h(f.code_percent)}"></label></div>
      <label style="display:flex;gap:8px;align-items:center;color:var(--text)"><input name="gift" type="checkbox" style="width:auto" ${f.gift ? 'checked' : ''}> ${kept('Products are sent free on top of the fee')}</label>
      <label class="mt">Note to them (optional)<input name="note" maxlength="500" placeholder="${counter ? 'Two reels works for that date' : 'We love your walks with Winnie!'}" value="${h(f.note)}"></label>
      <p class="meta">${kept('Gifting products only, with no fee? Use a gifted collab in Gifting instead.')}</p>
      <p class="meta">${kept('Paid posts must be marked with the Paid partnership label or #ad. That is always part of the terms.')}</p>
      <button class="b mt" ${P.busy ? 'disabled' : ''}>${P.busy ? 'Sending…' : counter ? 'Send counteroffer' : 'Send offer'}</button>
      <p class="meta">${kept(counter ? 'They can accept, counter again, or pass.' : 'Nothing is agreed until they accept. They can accept, counter, or pass.')}</p>
    </div>
  </form></section>`;
}
function keepForm() {
  const fm = document.getElementById('ppForm'); if (!fm || !P.edit) return;
  const f = P.edit.f;
  for (const el of fm.elements) { if (!el.name) continue; if (el.name === 'pid') { P.edit.pid = el.value; continue; } f[el.name] = el.type === 'checkbox' ? el.checked : el.value; }
}

/* ---------- one deal ---------- */
function diffRow(label, a, b) { const ch = a !== undefined && String(a) !== String(b); return `<tr><td class="meta" style="padding:4px 12px 4px 0;white-space:nowrap;vertical-align:top">${h(label)}</td><td style="padding:4px 0;text-wrap:balance">${ch ? `<b>${kept(h(b))}</b> <span class="meta" style="text-decoration:line-through">${kept(h(a))}</span>` : kept(h(b))}</td></tr>`; }
function termsTable(t, prev) {
  const v = x => x ? {
    fee: money(x.fee, x.currency), when: SCHED[x.schedule], need: need(x) || 'nothing',
    dates: [x.draft_due && 'drafts ' + day(x.draft_due), (x.live_from || x.live_to) && 'live ' + [day(x.live_from), day(x.live_to)].filter(Boolean).join(' to '), x.keep_up_days && `up ${x.keep_up_days} days`].filter(Boolean).join(', ') || 'open',
    rights: RIGHTS[x.rights], extra: [x.revisions + ' round' + (x.revisions === 1 ? '' : 's') + ' of changes', x.exclusivity_days ? `no competing brands for ${x.exclusivity_days} days` : '', x.gift ? 'free products' : '', x.code_percent ? `${x.code_percent}% code` : ''].filter(Boolean).join(', ')
  } : {};
  const a = v(prev), b = v(t);
  return `<table style="border-collapse:collapse;margin-top:6px">${[['Fee', 'fee'], ['Payment', 'when'], ['Posts', 'need'], ['Dates', 'dates'], ['Usage', 'rights'], ['Also', 'extra']].map(([l, k]) => diffRow(l, prev ? a[k] : undefined, b[k])).join('')}</table>
    ${t.brief ? `<p class="meta mt" style="white-space:pre-wrap"><b>Brief</b> ${h(t.brief)}</p>` : ''}`;
}
function dealView(d) {
  const t = termsOf(d), prevT = d.version > 1 ? termsOf(d, d.version - 1) : null, tr = t?.terms;
  const at = d.status === 'agreed' || d.status === 'done' ? termsOf(d, d.agreed_version)?.terms : null;
  const dels = P.dels.filter(x => x.partnership_id === d.id), pays = P.pays.filter(x => x.partnership_id === d.id).sort((a, b) => a.milestone < b.milestone ? 1 : -1);
  const btn = (act, txt, ghost = true, id = d.id) => `<button class="b sm ${ghost ? 'ghost' : ''}" data-pp="${act}" data-id="${id}">${txt}</button>`;
  const status = d.status === 'open' ? (d.turn === 'brand' ? ['Your turn', 'warn'] : ['Waiting for them', '']) : { agreed: ['In progress', 'ok'], done: ['Done', 'ok'], declined: ['They passed', ''], withdrawn: ['Withdrawn', ''], cancelled: ['Cancelled', ''] }[d.status];
  const history = P.terms.filter(x => x.partnership_id === d.id).slice().reverse();
  const evLabel = { offer: 'Offer sent', counter: 'Counteroffer', agreed: 'Agreed', declined: 'Passed', withdrawn: 'Withdrawn', cancelled: 'Cancelled', done: 'Finished',
    deliverable_draft: 'Draft shared', deliverable_changes: 'Changes asked', deliverable_approve: 'Draft approved', deliverable_live: 'Marked live', deliverable_done: 'Post done',
    deliverable_disclosure_ok: 'Paid label checked', payment_paid: 'Payment marked sent', payment_confirm: 'Payment received', payment_not_received: 'Payment not received yet' };
  return `<section class="panel"><div class="row sp"><div><button class="b sm ghost" data-pp="back">← All partnerships</button>
      <h3 style="margin:10px 0 2px">${h(d.title)}</h3>
      <div class="meta">${h(who(d))}${ig(d) ? ` <a href="https://www.instagram.com/${encodeURIComponent(ig(d))}/" target="_blank" rel="noopener">@${h(ig(d))}</a>` : ''}${d.rep_id ? ' · on your team' : ' · outside creator'}${S.brand === 'all' && S.programs.length > 1 ? ' · ' + h(progName(d.program_id)) : ''}</div></div>
    <div class="row"><span class="pill ${status[1]}">${h(status[0])}</span>${!d.rep_id && !['declined', 'withdrawn', 'cancelled'].includes(d.status) ? btn('copyLink', 'Copy their link') : ''}</div></div>
  ${d.status === 'open' && tr ? `<div class="mt"><p class="meta"><b>${t.proposed_by === 'brand' ? 'Your offer' : 'Their counteroffer'}, version ${d.version}</b> · ${day(t.created_at)}${prevT ? ' · changes in bold' : ''}</p>
      ${t.note ? `<p style="margin:6px 0">“${h(t.note)}”</p>` : ''}${termsTable(tr, prevT?.terms)}
      ${d.turn === 'brand' ? `<div class="ppActs mt">${btn('accept', 'Accept these terms', false)}${btn('counter', 'Counter with new terms')}</div>` : ''}
      <p class="meta mt"><button class="ppLink" data-pp="withdraw" data-id="${d.id}">Withdraw the offer</button></p>
      ${d.turn === 'brand' ? '' : `<p class="meta">${kept(`Waiting for ${who(d)} to accept, counter, or pass.`)}</p>`}</div>` : ''}
  ${at ? `<div class="mt"><p class="meta"><b>Agreed terms</b> · ${day(d.agreed_at)}</p>${termsTable(at)}</div>` : ''}
  ${d.close_note ? `<p class="meta mt"><b>Note</b> ${h(d.close_note)}</p>` : ''}
  </section>
  ${dels.length ? `<section class="panel mt"><h3 style="margin:0">Posts</h3><ul class="list mt">${dels.map(x => { const [l, tone] = DSTAT[x.status] || [x.status, ''];
    const draft = (x.drafts || []).slice(-1)[0], fb = (x.feedback || []).slice(-1)[0], over = x.revisions_used >= (at?.revisions ?? 1);
    return `<li><div style="flex:1 1 300px"><div class="who">${x.n}. ${h(KIND[x.kind] || x.kind)}</div>
      <div class="meta">${[x.draft_due && 'draft due ' + day(x.draft_due), x.live_by && 'live by ' + day(x.live_by), x.revisions_used ? `${x.revisions_used} round${x.revisions_used === 1 ? '' : 's'} of changes used` : ''].filter(Boolean).join(' · ')}</div>
      ${draft && /^https:\/\//.test(draft.url) ? `<div class="meta"><a href="${h(draft.url)}" target="_blank" rel="noopener">Latest draft</a>${draft.note ? ' · ' + h(draft.note) : ''}</div>` : ''}
      ${fb && x.status === 'changes' ? `<div class="meta">You asked: ${h(fb.text)}</div>` : ''}
      ${x.status === 'draft' ? `<div class="ppActs mt">${btn('approve', 'Approve the draft', false, x.id)}${btn('changes', over ? 'Ask for changes (extra round)' : 'Ask for changes', true, x.id)}</div>` : ''}
      ${x.post_url && /^https:\/\//.test(x.post_url) ? `<div class="meta"><a href="${h(x.post_url)}" target="_blank" rel="noopener">Live post</a>${x.up_until ? ' · stays up until ' + day(x.up_until) : ''}${x.metrics?.likes != null ? ` · ${x.metrics.likes} likes, ${x.metrics.comments ?? 0} comments` : ''}${x.disclosure_ok ? ' · paid label seen' : ''}</div>` : ''}</div>
      <div class="row"><span class="pill ${tone}">${h(l)}</span>
        
        ${['approved', 'todo', 'changes'].includes(x.status) && d.status === 'agreed' ? btn('markLive', 'Add the live link', true, x.id) : ''}
        ${x.status === 'live' && !x.disclosure_ok ? btn('label', 'Paid label is on', true, x.id) : ''}
        ${x.status === 'live' ? btn('delDone', 'Mark done', false, x.id) : ''}</div></li>`; }).join('')}</ul></section>` : ''}
  ${pays.length ? `<section class="panel mt"><h3 style="margin:0">Payments</h3><p class="meta">${kept('Pay them the way you usually do (bank transfer, PayPal, or Venmo), then mark it sent here. They confirm when it arrives.')}</p>
    <ul class="list mt">${pays.map(x => { const [l, tone] = PSTAT[x.status] || [x.status, ''];
      return `<li><div><div class="who">${x.milestone === 'upfront' ? 'Up front' : 'On completion'} · ${money(x.amount, x.currency)}</div>
        <div class="meta">${x.status === 'waiting' ? 'Due once every post is done' : x.due_on && ['due'].includes(x.status) ? 'Due ' + day(x.due_on) : ''}${x.paid_at ? 'Sent ' + day(x.paid_at) + (x.paid_note ? ' · ' + h(x.paid_note) : '') : ''}${x.confirmed_at ? ' · received ' + day(x.confirmed_at) : ''}</div></div>
        <div class="row"><span class="pill ${tone}">${h(l)}</span>${['due', 'waiting'].includes(x.status) ? btn('paid', 'Mark sent', x.status !== 'due', x.id) : ''}</div></li>`; }).join('')}</ul></section>` : ''}
  ${history.length > 1 ? `<section class="panel mt"><h3 style="margin:0">Every version</h3><ul class="list mt">${history.map(x => `<li><div><div class="who">Version ${x.version} · ${x.proposed_by === 'brand' ? 'you' : h(who(d))}</div><div class="meta">${money(x.terms.fee, x.terms.currency)} · ${h(need(x.terms))} · ${day(x.created_at)}${x.note ? ' · “' + h(x.note) + '”' : ''}</div></div></li>`).join('')}</ul></section>` : ''}
  ${P.events.length ? `<section class="panel mt"><h3 style="margin:0">Activity</h3><ul class="list mt">${P.events.map(ev => `<li><div class="meta">${h(evLabel[ev.kind] || ev.kind)}${ev.detail?.n ? ' · post ' + ev.detail.n : ''}${ev.detail?.amount != null ? ' · ' + money(ev.detail.amount) : ''} · ${ev.actor === 'brand' ? 'you' : ev.actor === 'creator' ? h(who(d)) : 'The Collabist'}</div><div class="meta">${day(ev.at)}</div></li>`).join('')}</ul></section>` : ''}
  ${P.edit ? form() : ''}`;
}

/* ---------- the list ---------- */
function row(d) {
  const t = termsOf(d, d.status === 'open' ? d.version : d.agreed_version)?.terms;
  const dels = P.dels.filter(x => x.partnership_id === d.id), live = dels.filter(x => ['live', 'done'].includes(x.status)).length;
  const toReview = dels.filter(x => x.status === 'draft').length, due = P.pays.filter(x => x.partnership_id === d.id && x.status === 'due').length;
  const status = d.status === 'open' ? (d.turn === 'brand' ? ['Your turn', 'warn'] : ['Waiting for them', '']) : d.status === 'agreed' ? (toReview ? [`${toReview} draft${toReview === 1 ? '' : 's'} to review`, 'warn'] : due ? ['Payment due', 'warn'] : ['In progress', 'ok']) : { done: ['Done', 'ok'], declined: ['They passed', ''], withdrawn: ['Withdrawn', ''], cancelled: ['Cancelled', ''] }[d.status];
  return `<li><div style="flex:1 1 300px"><div class="who">${h(d.title)}</div>
    <div class="meta">${h(who(d))}${ig(d) ? ' · @' + h(ig(d)) : ''}${d.rep_id ? '' : ' · outside creator'}${S.brand === 'all' && S.programs.length > 1 ? ' · ' + h(progName(d.program_id)) : ''}</div>
    ${t ? `<div class="meta">${money(t.fee, t.currency)} · ${h(need(t))}${d.status === 'agreed' && dels.length ? ` · ${live} of ${dels.length} live` : ''}${d.status === 'open' && d.version > 1 ? ` · version ${d.version}` : ''}</div>` : ''}</div>
    <div class="row"><span class="pill ${status[1]}">${h(status[0])}</span><button class="b sm ghost" data-pp="open" data-id="${d.id}">Open</button></div></li>`;
}
function view() {
  if (P.missing) return `<h2>Paid <em>partnerships</em></h2><section class="panel"><p class="meta">${kept('Almost ready: the paid partnerships tables still need to be added to the database.')}</p></section>`;
  const d = P.open && P.list.find(x => x.id === P.open);
  if (d) return `<h2>Paid <em>partnerships</em></h2>${dealView(d)}`;
  const mine = P.list.filter(x => CB.inBrand(x.program_id));
  const yours = mine.filter(x => (x.status === 'open' && x.turn === 'brand') || (x.status === 'agreed' && (P.dels.some(y => y.partnership_id === x.id && y.status === 'draft') || P.pays.some(y => y.partnership_id === x.id && y.status === 'due'))));
  const waiting = mine.filter(x => x.status === 'open' && x.turn !== 'brand');
  const going = mine.filter(x => x.status === 'agreed' && !yours.includes(x));
  const old = mine.filter(x => ['done', 'declined', 'withdrawn', 'cancelled'].includes(x.status));
  const group = (t, list) => list.length ? `<p class="meta mt"><b>${t}</b></p><ul class="list">${list.map(row).join('')}</ul>` : '';
  const agreed = mine.filter(x => ['agreed', 'done'].includes(x.status));
  const spent = agreed.reduce((s, x) => s + (+termsOf(x, x.agreed_version)?.terms?.fee || 0), 0);
  const paid = P.pays.filter(x => agreed.some(y => y.id === x.partnership_id) && ['paid', 'confirmed'].includes(x.status)).reduce((s, x) => s + +x.amount, 0);
  return `<div class="row sp"><div><h2>Paid <em>partnerships</em></h2><p class="lead">${kept('Offer creators a fee for posts, agree on terms together, then track every draft, live post, and payment in one place.')}</p></div>
    ${P.edit ? '' : `<button class="b" data-pp="new">New offer</button>`}</div>
  ${agreed.length ? `<section class="panel"><div class="f2"><div><div class="meta">Agreed</div><div class="who">${money(spent)}</div></div><div><div class="meta">Paid so far</div><div class="who">${money(paid)}</div></div><div><div class="meta">Deals in progress</div><div class="who">${going.length + yours.filter(x => x.status === 'agreed').length}</div></div></div></section>` : ''}
  ${P.edit ? form() : ''}
  <section class="panel mt">${mine.length ? '' : `<p class="meta">${kept('No paid partnerships yet. Send an offer to a rep on your team, or to any creator with a private link they can answer without an account.')}</p>`}
    ${group('Needs you', yours)}${group('Waiting for them', waiting)}${group('In progress', going)}
    ${old.length ? `<p class="meta mt"><button class="b sm ghost" data-pp="old">${P.showOld ? 'Hide' : 'Show'} finished (${old.length})</button></p>${P.showOld ? `<ul class="list">${old.map(row).join('')}</ul>` : ''}` : ''}
    ${mine.length ? '' : ''}</section>
  <p class="meta mt">${kept('Payments happen outside The Collabist for now: you pay the way you usually do and mark it sent here.')}</p>`;
}

/* ---------- clicks ---------- */
const ask = (q, def = '') => { const v = prompt(q, def); return v == null ? null : v.trim(); };
document.addEventListener('click', e => {
  const t = e.target.closest('[data-pp]'); if (!t) return;
  const a = t.dataset.pp, id = t.dataset.id, d = P.list.find(x => x.id === id) || (P.open && P.list.find(x => x.id === P.open));
  if (a === 'new') { P.edit = { pid: S.brand !== 'all' ? S.brand : S.programs[0]?.id, f: blank() }; return redraw(); }
  if (a === 'cancelForm') { P.edit = null; return redraw(); }
  if (a === 'old') { P.showOld = !P.showOld; return redraw(); }
  if (a === 'open') { P.open = id; P.edit = null; P.events = []; scrollTo(0, 0); redraw(); return loadEvents(id); }
  if (a === 'back') { P.open = null; P.edit = null; return redraw(); }
  if (a === 'copyLink' && d) return copy(`${SITE}/deal.html?k=${d.page_key}`, `Link copied. Send it to ${who(d)}.`);
  if (a === 'counter' && d) { const tr = termsOf(d)?.terms; P.edit = { counter: d, f: tr ? fromTerms(tr) : blank() }; return redraw(); }
  const run = async (name, args, ok) => {
    t.disabled = true; const r = await rpc(name, args); t.disabled = false;
    if (r.error) return toast(r.error);
    toast(ok); await load(); redraw(); if (P.open) loadEvents(P.open);
  };
  if (a === 'accept' && d) { if (!confirm(`Accept version ${d.version}? These terms lock in for both of you.`)) return; return run('pp_accept', { p_id: d.id, p_version: d.version }, 'Agreed. The posts are on the tracker now.'); }
  if (a === 'withdraw' && d) { const n = ask('Withdraw this offer? Add a short note for them (optional).'); if (n == null) return; return run('pp_close', { p_id: d.id, p_note: n || null }, 'Offer withdrawn'); }
  if (a === 'approve') return run('pp_brand_step', { p_deliverable: id, p_action: 'approve' }, 'Draft approved. They can post it now.');
  if (a === 'changes') { const n = ask('What should they change?'); if (!n) return; return run('pp_brand_step', { p_deliverable: id, p_action: 'changes', p_text: n }, 'Sent. They will share a new draft.'); }
  if (a === 'markLive') { const n = ask('Paste the link to the live post (https://...)'); if (!n) return; return run('pp_brand_step', { p_deliverable: id, p_action: 'live', p_text: n }, 'Marked live'); }
  if (a === 'label') return run('pp_brand_step', { p_deliverable: id, p_action: 'disclosure_ok' }, 'Noted: the paid label is on');
  if (a === 'delDone') return run('pp_brand_step', { p_deliverable: id, p_action: 'done' }, 'Marked done');
  if (a === 'paid') { const x = P.pays.find(y => y.id === id); const n = ask(`Mark ${money(x?.amount, x?.currency)} as sent? Add how you paid (optional), like "PayPal, Dec 12".`); if (n == null) return;
    return run('pp_payment', { p_payment: id, p_action: 'paid', p_note: n || null }, 'Marked sent. They will confirm when it arrives.'); }
});
document.addEventListener('change', e => { const fm = e.target.closest('#ppForm'); if (fm && ['to', 'pid'].includes(e.target.name)) { keepForm(); redraw(); } });
document.addEventListener('submit', e => {
  if (e.target.id !== 'ppForm') return; e.preventDefault(); keepForm();
  const ed = P.edit, f = ed.f;
  if (!(+f.fee >= 1)) return toast('Add a fee. For products only, use a gifted collab in Gifting.');
  if (!KINDS.some(([k]) => +f[k] > 0)) return toast('Ask for at least one post or video');
  if (!ed.counter) {
    if (f.to === 'rep' && !f.rep) return toast('Pick a rep');
    if (f.to === 'guest' && !f.fn.trim()) return toast('Add their first name');
  }
  P.busy = true; redraw();
  (async () => {
    const terms = termsFrom(f);
    const r = ed.counter ? await rpc('pp_counter', { p_id: ed.counter.id, p_terms: terms, p_note: f.note.trim() || null })
      : await rpc('pp_offer', { p_program: ed.pid, p_rep: f.to === 'rep' ? f.rep : null, p_guest: f.to === 'guest' ? { first_name: f.fn.trim(), handle: handle(f.ig), email: f.em.trim() } : null,
          p_title: f.title.trim() || 'Paid partnership', p_terms: terms, p_note: f.note.trim() || null });
    P.busy = false;
    if (r.error) { toast(r.error); return redraw(); }
    const sentTo = ed.counter ? who(ed.counter) : f.to === 'rep' ? CB.repName(f.rep) : f.fn.trim();
    P.edit = null; await load();
    if (!ed.counter && r.id) { P.open = r.id; loadEvents(r.id); }
    toast(ed.counter ? `Counteroffer sent to ${sentTo}` : f.to === 'rep' ? `Offer sent to ${sentTo}.` : `Offer created. Copy their link and send it to ${sentTo}.`);
    redraw();
  })();
});

CB.views.partnerships = view;
CB.loaders.push(load);
CB.ready();
})();
