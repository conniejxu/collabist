/* The Collabist: Updates (brand dashboard tab, Dec 12, 2026).
   News with reactions and comments, the same feed as the iPhone app (backend/updates.sql, functions upd_*).
   "For brands" is The Collabist's news for brand owners. "Your team" is what your reps see: your news plus
   The Collabist's news for reps. Owners post to their team; The Collabist team also posts to every rep or brand.
   Loaded by index.html, which exposes window.CB. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const REP = !!CB.rep; // the rep's own page (rep.html) reads the same feed, with no posting
const U = S.upd = { feed: 'rep', items: [], loaded: false, error: null, home: null, open: {}, comments: {}, reports: [], composing: false, editing: null, key: '', missing: false };
const $ = s => document.querySelector(s);
const on = () => S.tab === 'updates';
const EMOJI = ['❤️', '👏', '🎉', '😍', '🙌', '💡'];
const REASONS = ['Spam', 'Inappropriate', 'Harassment or bullying', 'Something else'];
const pidNow = () => (S.brand !== 'all' ? S.brand : S.programs[0]?.id) || null;
const prog = () => S.programs.find(p => p.id === pidNow());
const program = () => U.feed === 'rep' ? pidNow() : null;
// "All brands" shows every brand's posts together. One brand, or The Collabist's own news, is a single feed.
const pids = () => U.feed !== 'rep' ? [null] : S.brand === 'all' ? S.programs.map(p => p.id) : [pidNow()];
const feedKey = () => U.feed + '|' + pids().join();
const listOf = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + (a.length > 2 ? ',' : '') + ' and ' + a.at(-1);
const when = v => { if (!v) return ''; const d = new Date(v), now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const say = e => (e && e.message) || "That didn't go through. Check your connection and try again.";
// Before updates.sql is live the functions don't exist yet; the tab says so instead of showing an error.
const isMissing = e => e && (e.code === 'PGRST202' || /Could not find the function/i.test(e.message || ''));

async function loadUnread() {
  const r = await sb.rpc('upd_unread', { p: pidNow() });
  if (r.error) { S.updUnread = 0; return; }
  S.updUnread = (REP ? r.data?.rep : r.data?.brand) || 0;
}

const once = (a, k) => [...new Map(a.map(x => [k(x), x])).values()];
// The Collabist's news for reps comes back with every brand, so each post is kept once. Pinned first, then newest.
const merge = fs => once(fs.flatMap(x => x.data || []), x => x.id).sort((a, b) => (b.pinned - a.pinned) || b.created_at.localeCompare(a.created_at));

async function load() {
  if (!S.user || !S.programs.length) return;
  const key = feedKey(), ids = pids();
  if (key !== U.key) { U.key = key; U.items = []; U.loaded = false; U.open = {}; U.comments = {}; }
  const [fs, home] = await Promise.all([Promise.all(ids.map(p => sb.rpc('upd_feed', { feed: U.feed, p }))), U.home ? { data: U.home } : sb.rpc('upd_home')]);
  if (key !== feedKey()) return;
  const f = { error: fs.find(x => x.error)?.error, data: merge(fs) };
  if (f.error) { U.missing = isMissing(f.error); U.error = U.missing ? null : say(f.error); U.loaded = true; return; }
  U.missing = false; U.error = null; U.items = f.data || []; U.loaded = true;
  if (!home.error) U.home = home.data;
  const canMod = U.home && (U.home.staff || (U.home.brands || []).length);
  U.reports = canMod ? once((await Promise.all(ids.map(p => sb.rpc('upd_open_reports', { p })))).flatMap(x => x.data || []), x => x.kind + x.target_id) : [];
  await Promise.all(ids.map(p => sb.rpc('upd_mark_seen', { feed: U.feed, p })));
  if (U.feed === 'brand' || REP) S.updUnread = 0;
}

async function loadComments(id) {
  const r = await sb.rpc('upd_comments', { u: id });
  U.comments[id] = r.error ? { error: say(r.error) } : { rows: r.data || [] };
}

const redraw = () => { if (on()) { const y = scrollY; CB.render(); scrollTo(0, y); } };
async function refresh() { await load(); redraw(); }

function targets() {
  const t = (U.home?.brands || []).map(b => ({ key: b.id, label: `${b.name} team`, note: `Every rep on ${b.name}'s team gets a notification.` }));
  if (U.home?.staff) t.push({ key: 'reps', label: 'Every rep on The Collabist', note: 'All reps on every brand get a notification. Brand owners can read it too.' },
                             { key: 'brands', label: 'Every brand on The Collabist', note: 'Every brand owner gets a notification.' });
  return t;
}
function defaultTarget() {
  if (U.feed === 'brand' && U.home?.staff) return 'brands';
  const mine = (U.home?.brands || []).find(b => b.id === pidNow()) || (U.home?.brands || [])[0];
  return mine ? mine.id : (U.home?.staff ? 'reps' : '');
}

function composerHtml() {
  const e = U.editing, t = targets(), pick = U.pick || defaultTarget(), note = t.find(x => x.key === pick)?.note || '';
  return `<section class="panel" id="updCompose"><h3>${e ? 'Edit your <em>update</em>' : 'Post an <em>update</em>'}</h3>
  <form id="updForm" class="upform">
    ${e ? '' : `<label>Who it's for<select id="updTarget">${t.map(x => `<option value="${h(x.key)}" ${x.key === pick ? 'selected' : ''}>${h(x.label)}</option>`).join('')}</select></label><p class="meta" id="updNote" style="margin:-4px 0 4px">${kept(note)}</p>`}
    <label>Title <span class="meta">(optional)</span><input id="updTitle" maxlength="120" placeholder="A few words people see first" value="${h(e?.title || '')}"></label>
    <label>Update<textarea id="updBody" rows="5" maxlength="4000" placeholder="What's new?">${h(e?.body || '')}</textarea></label>
    <label>Link <span class="meta">(optional)</span><input id="updLink" type="url" inputmode="url" placeholder="https://" value="${h(e?.link || '')}"></label>
    ${e ? '' : `<label class="uptog"><input type="checkbox" id="updComments" checked> <span><b>Allow comments</b> <span class="meta">Reactions are always on.</span></span></label>
    <label class="uptog"><input type="checkbox" id="updPin"> <span><b>Pin to the top</b> <span class="meta">Replaces any update pinned there now.</span></span></label>`}
    <div class="row" style="gap:8px"><button class="b">${e ? 'Save changes' : 'Post update'}</button><button type="button" class="b ghost" data-upd="cancelCompose">Cancel</button></div>
  </form></section>`;
}

function reactHtml(u) {
  const chips = (u.reactions || []).map(r => `<button type="button" class="upr${r.mine ? ' on' : ''}" data-upd="react" data-id="${u.id}" data-e="${h(r.emoji)}" aria-pressed="${r.mine}" aria-label="${h(r.emoji)} ${r.count}${r.mine ? ', you reacted' : ''}">${h(r.emoji)} ${r.count}</button>`).join('');
  return `${chips}<details class="upadd"><summary class="upr" aria-label="Add a reaction">☺︎ +</summary><div class="uppop">${EMOJI.map(e => `<button type="button" class="upr" data-upd="react" data-id="${u.id}" data-e="${e}">${e}</button>`).join('')}</div></details>`;
}

function commentsHtml(u) {
  const c = U.comments[u.id];
  if (!c) return `<p class="meta">Loading…</p>`;
  if (c.error) return `<p class="meta">${h(c.error)}</p>`;
  const canWrite = u.comments_on || u.can_manage;
  const rows = c.rows.map(x => `<li class="upc"><div><div class="meta"><b style="color:var(--ink)">${h(x.mine ? 'You' : x.who.name)}</b>${x.who.badge ? ` <span class="pill">${h(x.who.badge)}</span>` : ''} · ${h(when(x.created_at))}${x.edited ? ' · edited' : ''}</div>
    ${x.reply ? `<div class="meta upq"><b>${h(x.reply.name)}</b> ${h(x.reply.body)}</div>` : ''}
    <div class="upbody">${h(x.body)}</div>${x.hidden ? `<div class="meta" style="color:var(--warn)">${kept("Hidden from others while it's reviewed.")}</div>` : ''}
    <div class="upacts"><button type="button" class="lnk" data-upd="like" data-id="${x.id}" data-u="${u.id}" data-on="${!x.liked}">${x.liked ? '♥' : '♡'} ${x.likes || 'Like'}</button>
    ${canWrite ? `<button type="button" class="lnk" data-upd="reply" data-id="${x.id}" data-u="${u.id}" data-name="${h(x.who.name)}">Reply</button>` : ''}
    ${x.mine ? `<button type="button" class="lnk" data-upd="editC" data-id="${x.id}" data-u="${u.id}">Edit</button>` : `<button type="button" class="lnk" data-upd="reportC" data-id="${x.id}" data-u="${u.id}">Report</button><button type="button" class="lnk" data-upd="block" data-id="${x.author}" data-name="${h(x.who.name)}">Block</button>`}
    ${x.can_remove ? `<button type="button" class="lnk" data-upd="delC" data-id="${x.id}" data-u="${u.id}">${x.mine ? 'Delete' : 'Remove'}</button>` : ''}</div></div></li>`).join('');
  const reply = U.replyTo && U.replyTo.u === u.id ? `<p class="meta">Replying to ${h(U.replyTo.name)} <button type="button" class="lnk" data-upd="noReply">Cancel</button></p>` : '';
  return `<ul class="list upcl">${rows || `<li class="meta">${kept(canWrite ? 'No comments yet. Start the conversation.' : 'Comments are off for this update.')}</li>`}</ul>
  ${canWrite ? `${reply}<form class="msend" data-upd-form="${u.id}"><textarea rows="1" maxlength="1000" placeholder="Add a comment" aria-label="Add a comment"></textarea><button class="b">Send</button></form>` : ''}`;
}

function itemHtml(u) {
  const sub = [u.who.sub, when(u.created_at) + (u.edited ? ' · edited' : '')].filter(Boolean).join(' · ');
  const open = !!U.open[u.id];
  return `<article class="panel upi" id="upd-${u.id}">
  <div class="row sp" style="align-items:flex-start;gap:10px"><div><div class="who">${h(u.who.name)} ${u.who.badge ? `<span class="pill">${h(u.who.badge)}</span>` : ''} ${u.pinned ? '<span class="pill">Pinned</span>' : ''}</div><div class="meta">${h(sub)}</div></div>
  <details class="upmore"><summary class="b sm ghost" aria-label="More options for this update">More</summary><div class="uppop col">
    ${u.mine ? `<button type="button" class="lnk" data-upd="edit" data-id="${u.id}">Edit</button>` : ''}
    ${u.can_manage ? `<button type="button" class="lnk" data-upd="comments" data-id="${u.id}" data-on="${!u.comments_on}">${u.comments_on ? 'Turn comments off' : 'Turn comments on'}</button>
      <button type="button" class="lnk" data-upd="pin" data-id="${u.id}" data-on="${!u.pinned}">${u.pinned ? 'Unpin' : 'Pin to the top'}</button>
      <button type="button" class="lnk" data-upd="delete" data-id="${u.id}">Delete update</button>` : ''}
    ${u.mine ? '' : `<button type="button" class="lnk" data-upd="report" data-id="${u.id}">Report update</button>`}
  </div></details></div>
  ${u.title ? `<h3 style="margin:10px 0 4px"><em>${h(u.title)}</em></h3>` : ''}
  <div class="upbody">${h(u.body)}</div>
  ${u.link ? `<p style="margin:8px 0 0"><a href="${h(u.link)}" target="_blank" rel="noopener">${h((() => { try { return new URL(u.link).host; } catch { return 'Open link'; } })())}</a></p>` : ''}
  ${u.hidden ? `<p class="meta" style="color:var(--warn)">${kept("Hidden from others while it's reviewed.")}</p>` : ''}
  <div class="upacts" style="margin-top:12px">${reactHtml(u)}
    ${u.comments_on || u.comments ? `<button type="button" class="b sm ghost" data-upd="toggle" data-id="${u.id}" aria-expanded="${open}">${u.comments ? `${u.comments} ${u.comments === 1 ? 'comment' : 'comments'}` : 'Comment'}</button>` : '<span class="meta">Comments off</span>'}</div>
  ${open ? `<div class="upcwrap">${commentsHtml(u)}</div>` : ''}
  </article>`;
}

function reportsHtml() {
  if (!U.reports.length) return '';
  return `<section class="panel" style="border-color:var(--warn)"><h3>Reports to <em>review</em></h3><p class="meta">${kept('Remove what breaks the guidelines, or keep it and it shows again for everyone.')}</p><ul class="list">
  ${U.reports.map(r => `<li><div><div class="meta">${r.kind === 'update' ? 'Update' : 'Comment'} by ${h(r.author_name || 'someone')}${r.reports > 1 ? ` · reported ${r.reports} times` : ''}${r.reason ? ' · ' + h(r.reason) : ''}</div><div>“${h(r.snapshot || '')}”</div></div>
  <div class="row" style="gap:6px"><button class="b sm" data-upd="resolve" data-k="${r.kind}" data-id="${r.target_id}" data-remove="true">Remove it</button><button class="b sm ghost" data-upd="resolve" data-k="${r.kind}" data-id="${r.target_id}" data-remove="false">Keep it</button></div></li>`).join('')}</ul></section>`;
}

function view() {
  if (!S.programs.length) return `<p class="lead">Loading…</p>`;
  const key = feedKey(); if (key !== U.key) setTimeout(refresh, 0);
  const canPost = !REP && U.home && (U.home.staff || (U.home.brands || []).length);
  const lead = REP ? `News from ${prog()?.name || 'your brand'} and The Collabist. React, comment, and ask questions.` : U.feed === 'brand' ? 'News from The Collabist for brand owners. React, comment, and tell us what you think.'
    : S.brand === 'all' && S.programs.length > 1 ? `Your news for the ${listOf(S.programs.map(p => p.name))} teams, plus The Collabist's news for reps. Each rep sees only the brands they're on.`
    : `What your reps see: your news for the ${prog()?.name || 'team'} team, plus The Collabist's news for reps.`;
  return `<style>
  .upi{margin-bottom:14px}.upbody{white-space:pre-wrap;overflow-wrap:anywhere}
  .upacts{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .upr{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:4px;min-height:32px;padding:0 10px;border-radius:999px;border:1px solid var(--line);background:var(--card2);font-size:13px}
  .upr.on{background:var(--blush);border-color:var(--ink)}.upr:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
  .upadd,.upmore{position:relative}.upadd summary,.upmore summary{list-style:none}.upadd summary::-webkit-details-marker,.upmore summary::-webkit-details-marker{display:none}
  .uppop{position:absolute;z-index:4;top:38px;left:0;display:flex;gap:6px;padding:8px;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}
  .upmore .uppop{left:auto;right:0}.uppop.col{flex-direction:column;align-items:flex-start;min-width:180px}
  .lnk{all:unset;cursor:pointer;font-size:13px;font-weight:600;color:var(--mute);padding:4px 2px}.lnk:hover{color:var(--ink)}.lnk:focus-visible{outline:2px solid var(--ink)}
  .upcwrap{border-top:1px solid var(--line);margin-top:12px;padding-top:12px}.upcl li{display:block}.upc .upacts{gap:12px;margin-top:4px}
  .upq{border-left:2px solid var(--line);padding-left:8px;margin:2px 0}
  .upform{display:grid;gap:12px}.upform label{display:grid;gap:6px}.uptog{display:flex!important;gap:10px;align-items:flex-start}.uptog input{width:auto;margin-top:4px}
  .msend{display:flex;gap:8px;align-items:flex-end;margin-top:10px}.msend textarea{resize:none;border-radius:20px;min-height:44px;max-height:140px}
  </style>
  <h2>Your <em>updates</em></h2><p class="lead">${kept(lead)}</p>
  ${REP ? '' : `<div class="chips" role="group" aria-label="Which updates to show" style="margin-bottom:14px">
    <button class="chip" data-upd="feed" data-id="rep" aria-pressed="${U.feed === 'rep'}">Your team's feed</button>
    <button class="chip" data-upd="feed" data-id="brand" aria-pressed="${U.feed === 'brand'}">News for brands${U.feed !== 'brand' && S.updUnread ? ` (${S.updUnread} new)` : ''}</button></div>`}
  ${U.missing ? `<section class="panel"><h3>Updates are <em>almost here</em></h3><p class="meta">${kept('News from The Collabist and your own updates for your team will show up here, with reactions and comments.')}</p></section>` : `
  ${canPost && !U.composing && !U.editing ? `<button class="b" data-upd="compose" style="margin-bottom:14px">Post an update</button>` : ''}
  ${U.composing || U.editing ? composerHtml() : ''}
  ${reportsHtml()}
  ${U.error ? `<p class="meta" style="color:var(--warn)">${h(U.error)}</p>` : ''}
  ${!U.loaded ? '<p class="meta">Loading…</p>' : U.items.length ? U.items.map(itemHtml).join('') : `<div class="empty"><h2>No updates <em>yet</em></h2><p>${kept(U.feed === 'brand' ? 'When The Collabist has news for brands, it shows up here, and you can react and comment.' : REP ? 'When your brand shares news, it shows up here, and you can react and comment.' : 'Post your first update and every rep on your team gets a notification.')}</p></div>`}`}`;
}

const rpc = async (fn, args) => { const r = await sb.rpc(fn, args); if (r.error) { toast(say(r.error)); return false; } return true; };

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-upd]'); if (!t || !on()) return;
  const a = t.dataset.upd, id = t.dataset.id;
  if (a === 'feed') { U.feed = id; U.composing = false; U.editing = null; return refresh(); }
  if (a === 'compose') { U.composing = true; U.pick = null; return redraw(); }
  if (a === 'cancelCompose') { U.composing = false; U.editing = null; return redraw(); }
  if (a === 'edit') { U.editing = U.items.find(x => x.id === id); U.composing = false; redraw(); return $('#updCompose')?.scrollIntoView({ block: 'start' }); }
  if (a === 'react') { const u = U.items.find(x => x.id === id), mine = !!u?.reactions?.find(r => r.emoji === t.dataset.e)?.mine; t.closest('details')?.removeAttribute('open');
    if (await rpc('upd_react', { u: id, emo: t.dataset.e, on_off: !mine })) await refresh(); return; }
  if (a === 'toggle') { U.open[id] = !U.open[id]; if (U.open[id]) { redraw(); await loadComments(id); } return redraw(); }
  if (a === 'comments') { if (await rpc('upd_set', { u: id, comments: t.dataset.on === 'true', pin: null })) await refresh(); return; }
  if (a === 'pin') { if (await rpc('upd_set', { u: id, comments: null, pin: t.dataset.on === 'true' })) await refresh(); return; }
  if (a === 'delete') { if (!confirm('Delete this update? It disappears for everyone, with its comments and reactions.')) return; if (await rpc('upd_delete', { u: id })) { toast('Update deleted.'); await refresh(); } return; }
  if (a === 'report' || a === 'reportC') {
    const why = prompt(`Why are you reporting this? (${REASONS.join(', ')})`, REASONS[0]); if (why === null) return;
    if (await rpc('upd_report', { k: a === 'report' ? 'update' : 'comment', target: id, why: why.slice(0, 200) })) {
      toast("Reported. It's hidden for you now."); if (a === 'reportC') { await loadComments(t.dataset.u); } await refresh(); }
    return; }
  if (a === 'block') { if (!confirm(`Block ${t.dataset.name}? You won't see their posts, comments, or messages. They aren't told.`)) return;
    if (await rpc('collabist_block', { u: id, on_off: true })) { for (const k of Object.keys(U.open)) await loadComments(k); await refresh(); } return; }
  if (a === 'like') { if (await rpc('upd_like', { c: id, on_off: t.dataset.on === 'true' })) { await loadComments(t.dataset.u); redraw(); } return; }
  if (a === 'reply') { U.replyTo = { u: t.dataset.u, id, name: t.dataset.name }; redraw(); return $(`[data-upd-form="${t.dataset.u}"] textarea`)?.focus(); }
  if (a === 'noReply') { U.replyTo = null; return redraw(); }
  if (a === 'editC') { const c = U.comments[t.dataset.u]?.rows?.find(x => x.id === id); const txt = prompt('Edit your comment', c?.body || ''); if (txt === null) return;
    if (await rpc('upd_comment_edit', { c: id, txt })) { await loadComments(t.dataset.u); redraw(); } return; }
  if (a === 'delC') { if (!confirm('Remove this comment?')) return; if (await rpc('upd_comment_delete', { c: id })) { await loadComments(t.dataset.u); await refresh(); } return; }
  if (a === 'resolve') { if (await rpc('upd_resolve', { k: t.dataset.k, target: id, remove: t.dataset.remove === 'true' })) await refresh(); return; }
});

document.addEventListener('change', e => {
  if (e.target.id !== 'updTarget') return;
  U.pick = e.target.value; const n = $('#updNote'); if (n) n.textContent = kept(targets().find(x => x.key === U.pick)?.note || '');
});

document.addEventListener('keydown', e => { const f = e.target.closest?.('[data-upd-form]'); if (f && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } });

document.addEventListener('submit', async e => {
  if (!on()) return;
  if (e.target.id === 'updForm') {
    e.preventDefault();
    const title = $('#updTitle').value.trim() || null, txt = $('#updBody').value, url = $('#updLink').value.trim() || null;
    if (!txt.trim()) return toast('Add your update first.');
    if (U.editing) {
      if (!(await rpc('upd_edit', { u: U.editing.id, ttl: title, txt, url }))) return;
      U.editing = null; toast('Update saved.');
    } else {
      const tgt = $('#updTarget')?.value || defaultTarget(), sc = (tgt === 'reps' || tgt === 'brands') ? tgt : 'program';
      if (!(await rpc('upd_post', { sc, p: sc === 'program' ? tgt : null, ttl: title, txt, url, comments: $('#updComments').checked, pin: $('#updPin').checked }))) return;
      U.composing = false; toast('Update posted.');
      if (sc === 'brands') U.feed = 'brand'; else if (sc === 'program' || sc === 'reps') { U.feed = 'rep'; if (sc === 'program' && S.brand !== 'all' && S.brand !== tgt) S.brand = tgt; }
    }
    return refresh();
  }
  const f = e.target.closest('[data-upd-form]'); if (!f) return;
  e.preventDefault();
  const box = f.querySelector('textarea'), txt = (box.value || '').trim(), u = f.dataset.updForm; if (!txt) return;
  const reply = U.replyTo && U.replyTo.u === u ? U.replyTo.id : null;
  if (!(await rpc('upd_comment', { u, txt, reply }))) return;
  U.replyTo = null; await loadComments(u); await refresh();
});

setInterval(() => { if (document.hidden || !S.user || !S.programs.length || on()) return; loadUnread(); }, 120000);

CB.views.updates = view;
CB.loaders.push(async () => { await loadUnread(); if (on()) await load(); });
CB.ready();
})();
