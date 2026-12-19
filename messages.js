/* The Collabist: Messages (brand dashboard tab).
   The rep team chat and private rep threads, the same conversations as the iPhone app,
   plus a way into the small business chat. Loaded by index.html, which exposes window.CB. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const M = S.msg = { pid: null, threads: [], open: 'team', rows: [], names: {}, loaded: false, biz: null, sending: false, key: '' };
const $ = s => document.querySelector(s);
const on = () => S.tab === 'messages';
const pidNow = () => (S.brand !== 'all' ? S.brand : (M.pid && S.programs.some(p => p.id === M.pid) ? M.pid : S.programs[0]?.id)) || null;
const prog = () => S.programs.find(p => p.id === pidNow());
const teamOn = () => prog()?.settings?.team_chat !== false; // the owner's switch in Brand settings
// With team chat off nothing is open until the owner picks a rep, so no one's message is marked read by accident.
const settle = () => { if (M.open === 'team' && !teamOn()) M.open = null; else if (!M.open && teamOn()) M.open = 'team'; };
const repName = id => { const r = S.reps[id]; return r ? (r.first_name + (r.last_initial ? ' ' + r.last_initial + '.' : '')) : null; };
const when = v => { if (!v) return ''; const d = new Date(v), now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const BIZ = 'biz'; // the small business chat, shown in the panel from its own page
const titleOf = t => t === BIZ ? 'Small business chat' : t === 'team' ? 'Team chat' : (M.threads.find(x => x.thread === t)?.name || repName(t) || 'Rep');

async function loadThreads() {
  const pid = pidNow(); if (!pid) return;
  const [inbox, unread, biz] = await Promise.all([sb.rpc('collabist_inbox', { p: pid }), sb.rpc('collabist_unread'), sb.rpc('biz_home')]);
  if (pid !== pidNow()) return;
  if (!inbox.error) M.threads = inbox.data || [];
  M.biz = biz.error ? null : biz.data;
  S.msgUnread = (unread.error ? 0 : unread.data || 0) + (M.biz?.unread || 0);
}

async function loadRows(markRead = true) {
  const pid = pidNow(), t = M.open; if (!pid || !t || t === BIZ) return;
  const r = await sb.from('messages').select('id, sender, body, created_at').eq('program_id', pid).eq('thread', t).order('created_at', { ascending: false }).limit(200);
  if (pid !== pidNow() || t !== M.open) return;
  if (r.error) { M.error = "Messages didn't load. Check your connection."; return; }
  M.error = null; M.rows = (r.data || []).reverse(); M.loaded = true;
  if (markRead && M.rows.length) await sb.rpc('collabist_mark_read', { p: pid, t });
}

async function refresh(full) {
  if (!S.user || !S.programs.length) return;
  settle();
  const key = pidNow() + '|' + M.open;
  if (key !== M.key) { M.key = key; M.rows = []; M.loaded = false; }
  await loadRows(on());
  await loadThreads();
  if (!on()) return;
  if (full || !$(M.open === BIZ ? '#msgFrame' : M.open ? '#msgLog' : '#msgOff')) return CB.render();
  paint();
}

// Redraws only the lists, so a half-typed message stays put.
function paint() {
  const side = $('#msgSide'); if (!side) return;
  const tabs = () => document.querySelectorAll('#tabs [data-tab="messages"]').forEach(b => { b.querySelector('.cnt')?.remove(); if (S.msgUnread) b.insertAdjacentHTML('beforeend', ` <span class="cnt" aria-label="${S.msgUnread} new">${S.msgUnread}</span>`); });
  if (M.open === BIZ || !M.open) { side.innerHTML = sideHtml(); return tabs(); } // never redraw the frame: a half-typed message lives in it
  const log = $('#msgLog'); if (!log) return;
  const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 60, was = log.dataset.n;
  side.innerHTML = sideHtml();
  log.innerHTML = logHtml(); log.dataset.n = M.rows.length;
  if (stick || was !== String(M.rows.length)) log.scrollTop = log.scrollHeight;
  const head = $('#msgHead'); if (head) head.textContent = titleOf(M.open);
  tabs();
}

function bizRow() {
  const b = M.biz, n = b?.unread || 0, st = b?.me?.status;
  const line = st === 'active' ? 'Owners helping owners' : st === 'pending' ? 'Your request is with a host' : 'A private group chat for small business owners';
  return `<button type="button" class="mrow" data-msg="open" data-id="${BIZ}" aria-current="${M.open === BIZ}"><span class="mdot">✦</span><span class="mwho"><span class="who">Small business chat</span><span class="meta">${h(line)}</span></span>${n && M.open !== BIZ ? `<span class="pill">${n}</span>` : ''}</button>
  <details class="mtip"><summary aria-label="What is the small business chat?">i</summary><p class="meta">${kept('A private group chat for small business owners to ask questions, share what works, and stay in touch. Joining is by invitation, and every member agrees to the community guidelines. It opens right here, or on its own page.')}</p></details>`;
}

function sideHtml() {
  const team = M.threads.find(t => t.thread === 'team'), reps = M.threads.filter(t => t.thread !== 'team');
  const row = (t, name, last, unread, mark) => `<button type="button" class="mrow" data-msg="open" data-id="${h(t)}" aria-current="${M.open === t}"><span class="mdot">${mark}</span><span class="mwho"><span class="who">${h(name)}</span><span class="meta">${h(last || '')}</span></span>${unread ? `<span class="pill">${unread}</span>` : ''}</button>`;
  const known = new Set(reps.map(t => t.thread));
  const others = S.members.filter(m => m.program_id === pidNow() && ['active', 'paused'].includes(m.status) && !known.has(m.rep_id) && repName(m.rep_id));
  return `<div class="mbiz">${bizRow()}</div>
  ${teamOn() ? row('team', 'Team chat', team?.last || `Everyone on ${prog()?.name || 'the'} team`, team?.unread || 0, '◦◦') : ''}
  ${reps.map(t => row(t.thread, t.name, t.last, t.unread, h(String(t.name || 'R').slice(0, 1)))).join('')}
  ${!reps.length && M.threads.length <= 1 ? `<p class="meta" style="margin:12px 4px 0">${kept('When a rep writes to you, the conversation shows up here.')}</p>` : ''}
  ${others.length ? `<label class="meta" style="display:block;margin:14px 4px 0">Message a rep<select data-msg="pickRep" style="margin-top:6px"><option value="">Choose a rep</option>${others.map(m => `<option value="${h(m.rep_id)}">${h(repName(m.rep_id))}</option>`).join('')}</select></label>` : ''}`;
}

// Who's in the team chat: the brand first, then every active or paused rep. Tapping a rep opens a private chat.
function peopleOf() {
  const pid = pidNow();
  return S.members.filter(m => m.program_id === pid && ['active', 'paused'].includes(m.status) && S.reps[m.rep_id])
    .map(m => ({ id: m.rep_id, name: repName(m.rep_id), r: S.reps[m.rep_id], d: S.dogs.find(x => x.rep_id === m.rep_id), paused: m.status === 'paused' }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
function peopleHtml() {
  const list = peopleOf(), p = prog(), pic = r => r.avatar_url || r.photo_url || '';
  const face = (img, letter) => img ? `<span class="mdot" style="background:center/cover no-repeat url('${h(img)}')" aria-hidden="true"></span>` : `<span class="mdot" aria-hidden="true">${h(letter)}</span>`;
  return `<div class="row sp" style="align-items:baseline;margin:0 4px 8px"><h3 style="margin:0">In this <em>chat</em></h3><span class="meta">${list.length + 1}</span></div>
  <div class="mrow" style="cursor:default">${face('', (p?.name || 'B').slice(0, 1))}<span class="mwho"><span class="who">${h(p?.name || 'Your brand')}</span><span class="meta">${h(p?.instagram_handle ? '@' + String(p.instagram_handle).replace(/^@/, '') : 'Your team')}</span></span><span class="pill">Brand</span></div>
  ${list.map(x => `<button type="button" class="mrow" data-msg="open" data-id="${h(x.id)}" title="Message ${h(x.name)}">${face(pic(x.r), x.name.slice(0, 1))}<span class="mwho"><span class="who">${h(x.name)}</span><span class="meta">${h([x.d?.name, x.r.handle && '@' + String(x.r.handle).replace(/^@/, '')].filter(Boolean).join(' · ') || 'Rep')}</span></span>${x.paused ? '<span class="pill warn">Paused</span>' : ''}</button>`).join('')}
  ${list.length ? '' : `<p class="meta" style="margin:8px 4px">${kept('Reps show up here once they join your team.')}</p>`}
  <button type="button" class="b sm ghost" data-msg="seeReps" style="margin:12px 4px 2px">See all reps</button>`;
}

function logHtml() {
  if (M.error && !M.rows.length) return `<p class="meta" style="text-align:center;margin:auto">${h(M.error)}</p>`;
  if (!M.loaded) return `<p class="meta" style="text-align:center;margin:auto">Loading…</p>`;
  if (!M.rows.length) return `<div style="text-align:center;margin:auto;max-width:38ch"><div class="who">No messages yet</div><p class="meta">${kept(M.open === 'team' ? 'Say hi to the team! Everyone on the team sees messages here.' : `Say hi! Only you and ${titleOf(M.open)} see this conversation.`)}</p></div>`;
  const brand = prog()?.settings?.contact_name || prog()?.name || 'Brand';
  return M.rows.map(m => { const mine = m.sender === S.user.id, who = mine ? 'You' : (repName(m.sender) || (M.open !== 'team' && m.sender === M.open ? titleOf(M.open) : brand));
    return `<div class="mmsg${mine ? ' mine' : ''}"><div class="meta">${h(who)} · ${h(when(m.created_at))}</div><div class="mbub">${h(m.body)}</div></div>`; }).join('');
}

function view() {
  if (!S.programs.length) return `<p class="lead">Loading…</p>`;
  const pid = pidNow();
  const pick = S.brand === 'all' && S.programs.length > 1 ? `<div class="chips" role="group" aria-label="Brand" style="margin-bottom:14px">${S.programs.map(x => `<button class="chip" data-msg="brand" data-id="${x.id}" aria-pressed="${x.id === pid}">${h(x.name)}</button>`).join('')}</div>` : '';
  setTimeout(() => { const log = $('#msgLog'); if (log) log.scrollTop = log.scrollHeight; }, 0);
  return `<style>
  .mwrap{display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:16px;align-items:start}@media(max-width:760px){.mwrap{grid-template-columns:1fr}}
  .mwrap.team{grid-template-columns:minmax(220px,280px) 1fr 250px}.mppl{padding:12px;max-height:min(72vh,680px);overflow-y:auto}.mpbtn{display:none}
  @media(max-width:1180px){.mwrap.team{grid-template-columns:minmax(240px,320px) 1fr}.mwrap.team>.mppl{display:none}.mpbtn{display:inline-flex}.mppl.drop{display:block;margin:0 0 12px;border:1px solid var(--line);border-radius:16px;max-height:340px}}
  @media(max-width:760px){.mwrap.team{grid-template-columns:1fr}}
  .mrow{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;padding:10px 8px;border-radius:14px;cursor:pointer}.mrow:hover,.mrow[aria-current="true"]{background:var(--card2)}.mrow:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
  .mdot{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--blush);color:var(--ink);font-family:"Instrument Serif",serif;font-size:19px}
  .mwho{flex:1;min-width:0;display:grid}.mwho .meta{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mbiz{position:relative;border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:8px}.mbiz .mrow{padding-right:40px}
  .mtip{position:absolute;top:9px;right:4px}.mtip summary{list-style:none;cursor:pointer;width:22px;height:22px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;font-size:12px;font-style:italic;font-family:"Instrument Serif",serif;color:var(--mute);background:var(--card)}.mtip summary::-webkit-details-marker{display:none}
  .mtip[open] p{position:absolute;right:0;top:28px;z-index:3;width:min(280px,72vw);margin:0;padding:12px 14px;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}
  .mlog{display:flex;flex-direction:column;gap:10px;height:min(56vh,520px);overflow-y:auto;padding:4px 2px 10px}
  .mmsg{max-width:78%;align-self:flex-start}.mmsg.mine{align-self:flex-end;text-align:right}.mmsg .meta{font-size:11px;margin:0 6px 3px}
  .mbub{display:inline-block;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;padding:10px 14px;border-radius:18px 18px 18px 4px;background:var(--card2);border:1px solid var(--line);color:var(--text)}.mmsg.mine .mbub{border-radius:18px 18px 4px 18px;background:var(--ink);border-color:var(--ink);color:#fffdfb}
  .mframe{display:block;width:100%;height:min(68vh,640px);border:1px solid var(--line);border-radius:16px;background:var(--bg)}
  .msend{display:flex;gap:8px;align-items:flex-end;border-top:1px solid var(--line);padding-top:12px}.msend textarea{resize:none;border-radius:20px;min-height:44px;max-height:140px}
  </style>
  <h2>Your <em>messages</em></h2><p class="lead">${kept(teamOn() ? 'The same conversations as the app. Chat with the whole team, or write to one rep.' : 'The same conversations as the app. Write to any rep privately.')}</p>${pick}
  <div class="mwrap${M.open === 'team' ? ' team' : ''}"><section class="panel" id="msgSide" style="padding:12px">${sideHtml()}</section>
  ${M.open === BIZ ? `<section class="panel" style="padding-bottom:12px"><div class="row sp" style="align-items:baseline;margin-bottom:10px"><h3 id="msgHead" style="margin:0">Small business <em>chat</em></h3><a class="meta" href="chat.html" target="_blank" rel="noopener">Open on its own page</a></div><iframe id="msgFrame" class="mframe" src="chat.html?embed=1" title="Small business chat"></iframe></section></div>` : !M.open ? `
  <section class="panel" id="msgOff"><div style="text-align:center;margin:48px auto;max-width:38ch"><div class="who">Team chat is off</div><p class="meta">${kept(`Pick a rep to message them privately. To bring ${prog()?.name || 'your brand'}'s team chat back, turn it on in Brand settings.`)}</p><button type="button" class="b sm ghost" data-msg="settings">Open settings</button></div></section></div>` : `
  <section class="panel"><div class="row sp" style="align-items:center;margin:0 0 10px"><h3 id="msgHead" style="margin:0">${h(titleOf(M.open))}</h3>${M.open === 'team' ? `<button type="button" class="b sm ghost mpbtn" data-msg="people" aria-expanded="${!!M.showPeople}">${peopleOf().length + 1} people</button>` : ''}</div>
  ${M.open === 'team' && M.showPeople ? `<div class="mppl drop" id="msgPplDrop">${peopleHtml()}</div>` : ''}
  <div class="mlog" id="msgLog" data-n="${M.rows.length}" aria-live="polite">${logHtml()}</div>
  <form id="msgForm" class="msend"><textarea id="msgText" rows="1" maxlength="2000" placeholder="${M.open === 'team' ? 'Message the team' : 'Message ' + h(titleOf(M.open))}" aria-label="Message"></textarea><button class="b">Send</button></form></section>${M.open === 'team' ? `<aside class="panel mppl" id="msgPpl" aria-label="People in this chat">${peopleHtml()}</aside>` : ''}</div>`}`;
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-msg]'); if (!t || t.tagName === 'SELECT') return;
  if (t.dataset.msg === 'open') { M.open = t.dataset.id; M.showPeople = false; refresh(true); }
  if (t.dataset.msg === 'people') { M.showPeople = !M.showPeople; CB.render(); }
  if (t.dataset.msg === 'settings') { S.tab = 'settings'; try { localStorage.setItem('collabist-web-tab', 'settings'); } catch {} CB.render(); scrollTo(0, 0); }
  if (t.dataset.msg === 'seeReps') { S.tab = 'reps'; try { localStorage.setItem('collabist-web-tab', 'reps'); } catch {} CB.render(); scrollTo(0, 0); }
  if (t.dataset.msg === 'brand') { M.pid = t.dataset.id; M.open = 'team'; M.threads = []; refresh(true); }
});
document.addEventListener('change', e => { const t = e.target.closest('select[data-msg="pickRep"]'); if (t && t.value) { M.open = t.value; refresh(true); } });
document.addEventListener('keydown', e => { if (e.target.id === 'msgText' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#msgForm')?.requestSubmit(); } });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'msgForm') return; e.preventDefault();
  const box = $('#msgText'), text = (box.value || '').trim(), pid = pidNow(); if (!text || !pid || M.sending) return;
  M.sending = true;
  const r = await sb.from('messages').insert({ program_id: pid, thread: M.open, sender: S.user.id, body: text.slice(0, 2000) });
  M.sending = false;
  if (r.error) return toast("That didn't send. Try again.");
  box.value = ''; await refresh(false); box.focus();
});

// Keeps the open conversation fresh, and the unread count on the tab, while the page is in view.
setInterval(() => { if (document.hidden || !S.user || !S.programs.length) return; if (on()) refresh(false); }, 5000);
setInterval(() => { if (document.hidden || !S.user || !S.programs.length || on()) return; loadThreads().then(() => document.querySelectorAll('#tabs [data-tab="messages"]').forEach(b => { b.querySelector('.cnt')?.remove(); if (S.msgUnread) b.insertAdjacentHTML('beforeend', ` <span class="cnt" aria-label="${S.msgUnread} new">${S.msgUnread}</span>`); })); }, 60000);

CB.views.messages = () => { settle(); const key = pidNow() + '|' + M.open; if (key !== M.key) setTimeout(() => refresh(true), 0); return view(); };
CB.loaders.push(async () => { await loadThreads(); if (on()) await refresh(false); });
CB.ready();
})();
