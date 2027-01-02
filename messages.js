/* The Collabist: Messages (brand dashboard tab).
   The rep team chat and private rep threads, the same conversations as the iPhone app,
   plus a way into the small business chat. Loaded by index.html, which exposes window.CB. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const REP = !!CB.rep; // the rep's own page (rep.html): their team chat, and one private chat with each brand
const M = S.msg = { pid: null, threads: [], open: 'team', rows: [], names: {}, loaded: false, biz: null, sending: false, key: '', x: null, menu: null, edit: null, photo: null, out: [], urls: {}, md: null, people: null, gif: null };
const CK = window.ChatKit; // GIFs and @tags (chatkit.js). Missing script or old server: the chat works as before.
const TY = window.ChatTyping; // "Mabel is typing…" (typing.js). Missing script, or the server not allowing it yet: nothing shows.
const NOTE = 'Sent a photo. Update the app to see it.', QUICK = ['👍', '❤️', '😂', '🙌', '🎉', '🙏'];
let EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*/u; try { EMOJI = new RegExp('\\p{RGI_Emoji}', 'v'); } catch {} // older Safari keeps the simpler one
const caption = b => String(b || '').split(NOTE).join('').trim();
const photoBody = c => c ? c.slice(0, 1900) + '\n\n' + NOTE : NOTE;
const photoOf = id => M.x?.photos?.find(p => p.id === id)?.path || null;
const gifOf = id => M.md?.gifs?.find(g => g.id === id)?.gif || null;
const tagsOf = id => M.md?.mentions?.find(g => g.id === id)?.people || [];
const textOf = (t, id) => CK ? CK.textHtml(t, tagsOf(id)) : h(t);
const fresh15 = m => Date.now() - new Date(m.created_at) < 15 * 60000;
const $ = s => document.querySelector(s);
const on = () => S.tab === 'messages';
const pidNow = () => (S.brand !== 'all' ? S.brand : (M.pid && S.programs.some(p => p.id === M.pid) ? M.pid : (REP ? S.programs : withTeam())[0]?.id)) || null;
const prog = () => S.programs.find(p => p.id === pidNow());
const teamOn = () => prog()?.settings?.team_chat !== false; // the owner's switch in Brand settings
// With team chat off nothing is open until the owner picks a rep, so no one's message is marked read by accident.
const settle = () => { if (REP) { if (!M.open || (M.open === 'team' && !teamOn())) M.open = teamOn() ? 'team' : S.user.id; return; } if (M.open === 'team' && !teamOn()) M.open = null; else if (!M.open && teamOn()) M.open = 'team'; };
const repName = id => { const r = S.reps[id]; return r ? (r.first_name + (r.last_initial ? ' ' + r.last_initial + '.' : '')) : null; };
const when = v => { if (!v) return ''; const d = new Date(v), now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const BIZ = 'biz'; // the small business chat, shown in the panel from its own page
const brandName = () => prog()?.settings?.contact_name || prog()?.name || 'Your brand';
const titleOf = t => REP && t !== 'team' ? brandName() : t === BIZ ? 'Small business chat' : t === 'team' ? 'Team chat' : (M.threads.find(x => x.thread === t)?.name || repName(t) || 'Rep');

async function loadThreads() {
  const pid = pidNow(); if (!pid) return;
  if (REP) { // reps have two chats, so the last line of each comes straight from the messages they can read
    const last = t => sb.from('messages').select('sender, body, created_at').eq('program_id', pid).eq('thread', t).order('created_at', { ascending: false }).limit(1);
    const [n, a, b] = await Promise.all([sb.rpc('collabist_unread'), last('team'), last(S.user.id)]);
    if (pid !== pidNow()) return;
    M.threads = [['team', a], [S.user.id, b]].filter(([, x]) => x.data?.length).map(([t, x]) => ({ thread: t, last: CK?.clean(x.data[0].body) || 'A photo or GIF', last_at: x.data[0].created_at, unread: 0 }));
    S.msgUnread = n.error ? 0 : n.data || 0; return;
  }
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
  // Edits, reads, reactions, and photos. If the server doesn't have them yet, the chat stays as it was.
  const x = await sb.rpc('collabist_chat_extras', { p: pid, t });
  if (pid !== pidNow() || t !== M.open) return;
  if (!x.error) M.x = x.data;
  // GIFs and tags (chat-media). If the server doesn't have them yet, they stay off.
  const [md, ppl] = await Promise.all([sb.rpc('collabist_chat_media', { p: pid, t }), t === 'team' && !M.people ? sb.rpc('collabist_chat_people', { p: pid }) : null]);
  if (pid !== pidNow() || t !== M.open) return;
  M.md = md.error ? null : md.data; if (ppl && !ppl.error) M.people = ppl.data || [];
  const need = (M.x?.photos || []).map(p => p.path).filter(p => !M.urls[p] || M.urls[p].until < Date.now());
  if (need.length) {
    const u = await sb.storage.from('chat-photos').createSignedUrls(need, 3600);
    if (pid !== pidNow() || t !== M.open) return;
    (u.data || []).forEach(i => { if (i.signedUrl) M.urls[i.path] = { url: i.signedUrl, until: Date.now() + 50 * 60000 }; });
  }
  M.error = null; const had = new Set(M.rows.map(m => m.id)); M.rows = (r.data || []).reverse();
  if (M.loaded) M.rows.forEach(m => { if (!had.has(m.id)) M.typing?.arrived(m.sender); }); M.loaded = true;
  M.out = M.out.filter(o => !M.rows.some(m => m.id === o.id));
  if (markRead && M.rows.length) await sb.rpc('collabist_mark_read', { p: pid, t });
}

async function refresh(full) {
  if (!S.user || !S.programs.length) return;
  settle();
  const key = pidNow() + '|' + M.open;
  if (key !== M.key) { typingFor(pidNow(), M.open); M.key = key; M.rows = []; M.loaded = false; M.x = null; M.menu = null; M.edit = null; M.photo = null; M.out = []; M.md = null; M.people = null; M.gif = null; }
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
  const n = logHtml(); if (M.last !== n || !log.innerHTML) { const f = document.activeElement?.closest?.('#msgLog') ? document.activeElement.dataset.k : null; log.innerHTML = M.last = n; if (f) log.querySelector(`[data-k="${f}"]`)?.focus(); } log.dataset.n = M.rows.length;
  const extra = $('#msgExtra'); if (extra) extra.innerHTML = extraHtml(); const add = $('#msgAdd'); if (add) add.hidden = !M.x || !!M.edit; const gb = $('#msgGif'); if (gb) gb.hidden = gifHidden(); tagUp();
  if (stick || was !== String(M.rows.length)) log.scrollTop = log.scrollHeight;
  const head = $('#msgHead'); if (head) head.textContent = titleOf(M.open);
  M.typing?.paint();
  tabs();
}

/* Typing line. One channel for the open chat: the team chat or a private chat, never the small business chat frame
   (chat.html runs its own) and never with nothing open. */
let myIds = null;
function typingFor(pid, t) {
  M.typing?.close(); M.typing = null;
  if (!TY || !pid || !t || t === BIZ || !S.user) return;
  if (!myIds) { myIds = new Set([S.user.id]); sb.rpc('collabist_my_ids').then(r => (r.data || []).forEach(i => myIds.add(String(i).toLowerCase()))).catch(() => {}); }
  M.typing = TY.open(sb, TY.msgTopic(pid, t), {
    me: S.user.id,
    myName: () => REP ? (repName(S.user.id) || '') : brandName(),
    // Names as this chat shows them: reps by first name and initial, owners as the brand.
    nameOf: id => repName(id) || M.people?.find(p => p.id === id)?.name || (REP ? brandName() : null),
    hidden: () => myIds,
    slot: () => $('#msgTyping'),
    onShow: on => { const log = $('#msgLog'); if (on && log && log.scrollHeight - log.scrollTop - log.clientHeight < 60) log.scrollTop = log.scrollHeight; }
  });
}

const gifHidden = () => !CK?.gifsOn || !M.md || !!M.edit;
// @tags in the team chat: the brand and every rep. Hooked to the box each time it's drawn.
let tagger = null;
function tagUp() { const box = $('#msgText'); if (!CK || !box || box.dataset.ck || M.open !== 'team' || !M.md) return;
  tagger = CK.tagger(box, () => (M.people || []).map(p => ({ id: p.id, name: p.name, brand: p.brand, detail: p.handle ? '@' + String(p.handle).replace(/^@/, '') : '' }))); }
const tagsNow = () => (M.open === 'team' && tagger ? tagger.tags() : []);

/* New message: search your reps and tap one to open the chat, or write to several at once, each in their own private chat. */
const withTeam = () => { const l = S.programs.filter(p => S.members.some(m => m.program_id === p.id && ['active', 'paused'].includes(m.status))); return l.length ? l : S.programs.slice(0, 1); };
const teamOf = pid => S.members.filter(m => m.program_id === pid && ['active', 'paused'].includes(m.status) && S.reps[m.rep_id]).map(m => ({ id: m.rep_id, name: repName(m.rep_id), handle: String(S.reps[m.rep_id].handle || '').replace(/^@+/, ''), paused: m.status === 'paused' })).sort((a, b) => a.name.localeCompare(b.name));
function openChat(pid, id) {
  if (S.brand !== 'all' && S.brand !== pid) S.brand = pid;
  M.pid = pid; M.open = id; M.showPeople = false; S.tab = 'messages'; try { localStorage.setItem('collabist-web-tab', 'messages'); } catch {}
  document.querySelectorAll('dialog[open]').forEach(d => { d.close(); if (d.matches('.mnew')) d.remove(); }); CB.render(); scrollTo(0, 0); refresh(true).then(toChat);
}
// On a phone the conversation sits under the list, so bring it into view.
const toChat = () => { if (innerWidth <= 900) $('#msgHead')?.closest('.panel')?.scrollIntoView({ block: 'start' }); };
function newMessage(pid, ids) {
  const brands = withTeam(), P = { pid: brands.some(p => p.id === pid) ? pid : brands[0]?.id, q: '', many: !!ids.length, on: new Set(ids), text: '', busy: false, err: '', keys: {} }; if (!P.pid) return;
  P.on = new Set(ids.filter(id => teamOf(P.pid).some(r => r.id === id)));
  const d = document.createElement('dialog'); d.className = 'mask mnew'; d.setAttribute('aria-labelledby', 'mnewT');
  const brand = () => S.programs.find(p => p.id === P.pid), nm = () => [...P.on].map(repName);
  d.innerHTML = `<style>.mnew{width:min(460px,calc(100% - 24px))}.mnew[open]{display:flex;flex-direction:column;max-height:calc(100dvh - 24px);box-sizing:border-box;overflow:hidden}.mnew label{margin:0 0 10px}.mnew .ml{overflow-y:auto;min-height:130px;border-top:1px solid var(--line);margin:4px 0 0;padding:6px 0}.mnew .mrow{min-height:52px;margin:0}.mnew .mrow input{width:20px;height:20px;flex:none;margin:0;accent-color:var(--ink)}.mnew .mrow:focus-within{outline:2px solid var(--ink);outline-offset:-2px}.mnew .many2{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--text);min-height:44px;margin:0}.mnew .many2 input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--ink)}.mnew .mf{border-top:1px solid var(--line);padding-top:12px}.mnew .mf:empty{display:none}.mnew textarea{min-height:76px;resize:vertical}</style>
  <div class="row sp" style="flex-wrap:nowrap;margin-bottom:10px"><h3 id="mnewT" style="margin:0">Message your <em>team</em></h3><button type="button" class="b sm ghost" data-n="close">Close</button></div>
  ${brands.length > 1 ? `<label>Brand<select data-n="brand">${brands.map(p => `<option value="${h(p.id)}"${p.id === P.pid ? ' selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>` : ''}
  <label>Find a rep<input type="search" data-n="q" autocomplete="off" placeholder="Name or Instagram handle"></label>
  <label class="many2"><input type="checkbox" data-n="many"${P.many ? ' checked' : ''}>Write to several reps at once</label>
  <div class="ml"></div><div class="mf"></div>`;
  const list = () => { const q = P.q.trim().toLowerCase().replace(/^@/, ''), all = teamOf(P.pid), l = all.filter(r => !q || r.name.toLowerCase().includes(q) || r.handle.toLowerCase().includes(q));
    const who = r => `<span class="mwho"><span class="who">${h(r.name)}</span><span class="meta">${h(r.handle ? '@' + r.handle : 'Rep')}</span></span>${r.paused ? '<span class="pill warn">Paused</span>' : ''}`, dot = t => `<span class="mdot" aria-hidden="true">${t}</span>`;
    d.querySelector('.ml').innerHTML = (!P.many && !q && brand()?.settings?.team_chat !== false ? `<button type="button" class="mrow" data-n="open" data-id="team">${dot('◦◦')}<span class="mwho"><span class="who">Team chat</span><span class="meta">${h(`Everyone on ${brand().name}'s team sees it`)}</span></span></button>` : '')
      + l.map(r => P.many ? `<label class="mrow"><input type="checkbox" data-n="rep" value="${h(r.id)}"${P.on.has(r.id) ? ' checked' : ''}${P.busy ? ' disabled' : ''}>${who(r)}</label>` : `<button type="button" class="mrow" data-n="open" data-id="${h(r.id)}">${dot(h(r.name.slice(0, 1)))}${who(r)}</button>`).join('')
      + (l.length ? '' : `<p class="meta" style="margin:12px 8px">${h(kept(all.length ? 'No rep matches that. Try another name or handle.' : 'Reps show up here once they join your team.'))}</p>`); };
  const foot = () => { const n = P.on.size, f = d.querySelector('.mf'); if (!P.many) { f.innerHTML = ''; return; }
    if (!f.querySelector('textarea')) f.innerHTML = `<label>Your message<textarea data-n="text" maxlength="2000" rows="3"></textarea></label><p class="meta" style="margin:0 0 10px">${h(kept("Each rep gets this in their own private chat with you. They won't see who else got it."))}</p><p class="meta" data-n="err" role="alert" style="color:var(--warn);margin:0 0 10px"></p><button type="button" class="b" data-n="send" style="width:100%"></button>`;
    const b = f.querySelector('[data-n=send]'), e = f.querySelector('[data-n=err]'); f.querySelector('textarea').value = P.text; f.querySelector('textarea').disabled = P.busy; e.textContent = P.err; e.hidden = !P.err;
    b.disabled = P.busy || !n || !P.text.trim(); b.textContent = P.busy ? 'Sending…' : n ? `Send to ${n} rep${n === 1 ? '' : 's'}` : 'Pick who gets it'; };
  async function send() {
    const text = P.text.trim().slice(0, 2000), pid = P.pid, to = [...P.on]; if (!text || !to.length || P.busy) return; P.busy = true; P.err = ''; list(); foot();
    let sent = 0; for (const id of to) { // one at a time, and the same message id on a retry, so nobody gets it twice
      const k = P.keys[pid + id + text] ||= crypto.randomUUID(), r = await Promise.resolve(sb.from('messages').insert({ id: k, program_id: pid, thread: id, sender: S.user.id, body: text })).then(x => x, error => ({ error }));
      if (!r.error || r.error.code === '23505') { sent++; P.on.delete(id); } }
    P.busy = false;
    if (!P.on.size) { d.close(); d.remove(); toast(`Sent to ${sent} rep${sent === 1 ? '' : 's'}.`); M.key = ''; return void refresh(true); }
    P.err = kept(`${sent ? `Sent to ${sent}. ` : ''}It didn't reach ${new Intl.ListFormat('en', { type: 'conjunction' }).format(nm())}. Try again.`); list(); foot(); }
  d.addEventListener('click', e => { const t = e.target.closest('[data-n]'); if (e.target === d || t?.dataset.n === 'close') { if (!P.busy) { d.close(); d.remove(); } return; } if (t?.dataset.n === 'open') return openChat(P.pid, t.dataset.id); if (t?.dataset.n === 'send') send(); });
  d.addEventListener('input', e => { const k = e.target.dataset.n; if (k === 'q') { P.q = e.target.value; list(); } if (k === 'text') { P.text = e.target.value; P.err = ''; foot(); } });
  d.addEventListener('change', e => { const t = e.target, k = t.dataset.n; if (k === 'brand') { P.pid = t.value; P.on.clear(); P.err = ''; list(); foot(); } if (k === 'many') { P.many = t.checked; list(); foot(); } if (k === 'rep') { t.checked ? P.on.add(t.value) : P.on.delete(t.value); foot(); } });
  d.addEventListener('cancel', e => { if (P.busy) e.preventDefault(); }); d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); list(); foot(); d.showModal();
}

function bizRow() {
  const b = M.biz, n = b?.unread || 0, st = b?.me?.status;
  const line = st === 'active' ? 'Owners helping owners' : st === 'pending' ? 'Your request is with a host' : 'A private group chat for small business owners';
  return `<button type="button" class="mrow" data-msg="open" data-id="${BIZ}" aria-current="${M.open === BIZ}"><span class="mdot">✦</span><span class="mwho"><span class="who">Small business chat</span><span class="meta">${h(line)}</span></span>${n && M.open !== BIZ ? `<span class="pill">${n}</span>` : ''}</button>
  <details class="mtip"><summary aria-label="What is the small business chat?">i</summary><p class="meta">${kept('A private group chat for small business owners to ask questions, share what works, and stay in touch. Joining is by invitation, and every member agrees to the community guidelines. It opens right here, or on its own page.')}</p></details>`;
}

function sideHtml() {
  if (REP) { const l = t => M.threads.find(x => x.thread === t)?.last, me = S.user.id;
    const one = (t, name, sub, mark) => `<button type="button" class="mrow" data-msg="open" data-id="${h(t)}" aria-current="${M.open === t}"><span class="mdot">${mark}</span><span class="mwho"><span class="who">${h(name)}</span><span class="meta">${h(sub)}</span></span></button>`;
    return (teamOn() ? one('team', 'Team chat', l('team') || `Everyone on the ${prog()?.name || ''} team`, '◦◦') : '') + one(me, brandName(), l(me) || 'Just you and the brand', h(brandName().slice(0, 1))); }
  const team = M.threads.find(t => t.thread === 'team'), reps = M.threads.filter(t => t.thread !== 'team');
  const row = (t, name, last, unread, mark) => `<button type="button" class="mrow" data-msg="open" data-id="${h(t)}" aria-current="${M.open === t}"><span class="mdot">${mark}</span><span class="mwho"><span class="who">${h(name)}</span><span class="meta">${h(last || '')}</span></span>${unread ? `<span class="pill">${unread}</span>` : ''}</button>`;
  return `<button type="button" class="b" data-msg="new" style="width:100%;margin:0 0 10px">New message</button>
  ${teamOn() ? row('team', 'Team chat', team?.last || `Everyone on ${prog()?.name || 'the'} team`, team?.unread || 0, '◦◦') : ''}
  <div class="mbiz">${bizRow()}</div>
  ${reps.map(t => row(t.thread, t.name, t.last, t.unread, h(String(t.name || 'R').slice(0, 1)))).join('')}
  ${!reps.length && M.threads.length <= 1 ? `<p class="meta" style="margin:12px 4px 0">${kept('When a rep writes to you, the conversation shows up here.')}</p>` : ''}`;
}

// Who's in the team chat: the brand first, then every active or paused rep. Tapping a rep opens a private chat.
function peopleOf() {
  const pid = pidNow();
  if (REP) return (M.people || []).filter(p => !p.brand).map(p => ({ id: p.id, name: p.name, r: { handle: p.handle } })).concat(M.people?.some(p => p.id === S.user.id) ? [] : [{ id: S.user.id, name: 'You', r: {} }]);
  return S.members.filter(m => m.program_id === pid && ['active', 'paused'].includes(m.status) && S.reps[m.rep_id])
    .map(m => ({ id: m.rep_id, name: repName(m.rep_id), r: S.reps[m.rep_id], d: S.dogs.find(x => x.rep_id === m.rep_id), paused: m.status === 'paused' }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
function peopleHtml() {
  const list = peopleOf(), p = prog(), pic = r => r.avatar_url || r.photo_url || '';
  const face = (img, letter) => img ? `<span class="mdot" style="background:center/cover no-repeat url('${h(img)}')" aria-hidden="true"></span>` : `<span class="mdot" aria-hidden="true">${h(letter)}</span>`;
  return `<div class="row sp" style="align-items:baseline;margin:0 4px 8px"><h3 style="margin:0">In this <em>chat</em></h3><span class="meta">${list.length + 1}</span></div>
  <div class="mrow" style="cursor:default">${face('', (p?.name || 'B').slice(0, 1))}<span class="mwho"><span class="who">${h(p?.name || 'Your brand')}</span><span class="meta">${h(p?.instagram_handle ? '@' + String(p.instagram_handle).replace(/^@/, '') : 'Your team')}</span></span><span class="pill">Brand</span></div>
  ${list.map(x => `<${REP ? 'div class="mrow" style="cursor:default"' : `button type="button" class="mrow" data-msg="open" data-id="${h(x.id)}" title="Message ${h(x.name)}"`}>${face(pic(x.r), x.name.slice(0, 1))}<span class="mwho"><span class="who">${h(x.name)}</span><span class="meta">${h([x.d?.name, x.r.handle && '@' + String(x.r.handle).replace(/^@/, '')].filter(Boolean).join(' · ') || 'Rep')}</span></span>${x.paused ? '<span class="pill warn">Paused</span>' : ''}</${REP ? 'div' : 'button'}>`).join('')}
  ${list.length ? '' : `<p class="meta" style="margin:8px 4px">${kept('Reps show up here once they join your team.')}</p>`}
  ${REP ? '' : '<button type="button" class="b sm ghost" data-msg="seeReps" style="margin:12px 4px 2px">See all reps</button>'}`;
}

function logHtml() {
  if (M.error && !M.rows.length) return `<p class="meta" style="text-align:center;margin:auto">${h(M.error)}</p>`;
  if (!M.loaded) return `<p class="meta" style="text-align:center;margin:auto">Loading…</p>`;
  if (!M.rows.length && !M.out.length) return `<div style="text-align:center;margin:auto;max-width:38ch"><div class="who">No messages yet</div><p class="meta">${kept(M.open === 'team' ? 'Say hi to the team! Everyone on the team sees messages here.' : `Say hi! Only you and ${h(titleOf(M.open))} see this conversation.`)}</p></div>`;
  const brand = prog()?.settings?.contact_name || prog()?.name || 'Brand';
  const seen = receipt();
  return M.rows.map(m => { const mine = m.sender === S.user.id, who = mine ? 'You' : (repName(m.sender) || (!REP && M.open !== 'team' && m.sender === M.open ? titleOf(M.open) : REP ? (M.people?.find(p => p.id === m.sender && !p.brand)?.name || brand) : brand));
    const path = photoOf(m.id), g = gifOf(m.id), text = path || g ? CK?.clean(m.body) ?? caption(m.body) : m.body, url = path && M.urls[path]?.url, marks = (M.x?.reactions || []).filter(r => r.id === m.id);
    const [, w, hh] = (path || '').match(/_(\d+)x(\d+)\.jpg$/) || [0, 1, 1], width = Math.round(Math.max(60, Math.min(260, 320 * w / hh)));
    return `<div class="mmsg${mine ? ' mine' : ''}"><div class="meta">${h(who)} · ${h(when(m.created_at))}${M.x?.edited?.includes(m.id) ? ' · Edited' : ''}</div><div class="mline"><div class="mbub${path || g ? ' pic' : ''}">${g ? CK.gifHtml(g, who) : ''}${path ? (url ? `<a href="${h(url)}" target="_blank" rel="noopener" aria-label="Open the photo full size"><img src="${h(url)}" alt="Photo from ${h(who)}" style="width:${width}px;aspect-ratio:${w}/${hh}"></a>` : '<span class="meta">The photo is loading…</span>') : ''}${text ? `<span class="mtxt">${textOf(text, m.id)}</span>` : ''}</div>
    ${M.x ? `<button type="button" class="mmore" data-msg="menu" data-id="${m.id}" data-k="menu-${m.id}" aria-expanded="${M.menu === m.id}" aria-label="Options for this message">⋯</button>` : ''}</div>
    ${M.menu === m.id ? menuHtml(m, mine, text) : ''}
    ${marks.length ? `<div class="mrx">${marks.map(r => `<button type="button" data-msg="react" data-id="${m.id}" data-e="${h(r.emoji)}" data-k="rx-${m.id}-${h(r.emoji)}" aria-pressed="${r.mine}" aria-label="${h(r.emoji)}, ${r.count}">${h(r.emoji)}${r.count > 1 ? ' ' + r.count : ''}</button>`).join('')}</div>` : ''}
    ${seen?.id === m.id ? `<div class="meta mseen">${h(seen.line)}</div>` : ''}</div>`; }).join('')
    + M.out.map(o => `<div class="mmsg mine"><div class="mbub pic" style="opacity:.65">${o.gif ? CK.gifHtml(o.gif, 'you') : `<img src="${o.url}" alt="Your photo" style="width:${Math.round(Math.max(60, Math.min(260, 320 * o.w / o.h)))}px;aspect-ratio:${o.w}/${o.h}">`}${o.caption ? `<span class="mtxt">${h(o.caption)}</span>` : ''}</div>
    <div class="meta mseen">${o.failed ? `Your ${o.gif ? 'GIF' : 'photo'} didn't send. <button type="button" class="mlink" data-msg="retry" data-id="${o.id}">Try again</button> <button type="button" class="mlink" data-msg="unsend" data-id="${o.id}">Remove</button>` : 'Sending…'}</div></div>`).join('');
}

// "Read 1:05 PM" in a private chat, "Seen by 3" in the team chat, under my newest message they've seen.
function receipt() {
  const reads = (M.x?.reads || []).map(d => new Date(d));
  for (const m of [...M.rows].reverse()) { if (m.sender !== S.user.id) continue;
    const seen = reads.filter(d => d >= new Date(m.created_at)).sort((a, b) => a - b);
    if (seen.length) return { id: m.id, line: M.open === 'team' ? `Seen by ${seen.length}` : `Read ${when(seen[0])}` }; }
  return null;
}
function menuHtml(m, mine, text) {
  const b = (act, label, cls = '') => `<button type="button" class="mact ${cls}" data-msg="${act}" data-id="${m.id}">${label}</button>`;
  return `<div class="mmenu" role="group" aria-label="Message options"><div class="mquick">${QUICK.map(e => `<button type="button" data-msg="react" data-id="${m.id}" data-e="${e}" aria-label="React with ${e}">${e}</button>`).join('')}</div>
  <label class="many">Any emoji <input data-emoji="${m.id}" data-k="em-${m.id}" maxlength="16" autocomplete="off" aria-label="Type or paste an emoji"></label>
  ${mine ? (fresh15(m) ? b('edit', 'Edit') : '') + (canMove(m) ? b('move', 'Move to another chat') : '') + b('del', 'Delete', 'red') : b('report', 'Report message') + (M.open === 'team' && !REP ? b('del', 'Remove message', 'red') : '') + b('block', 'Block this person', 'red')}</div>`;
}
// My own text posts can move to another of my team chats. Photos belong to one chat, so they stay.
const movers = () => { const me = prog(); return S.programs.filter(p => p.id !== me?.id && p.account_id === me?.account_id && p.settings?.team_chat !== false); };
const canMove = m => !REP && M.open === 'team' && !photoOf(m.id) && !gifOf(m.id) && movers().length > 0;
// A small sheet in the page instead of the browser's own pop-up. Gives back the picked brand, true, or null.
function ask(title, text, yes, picks) {
  const d = document.createElement('dialog'); d.className = 'mask'; d.setAttribute('aria-labelledby', 'maskT');
  d.innerHTML = `<form method="dialog"><h3 id="maskT">${h(title)}</h3>${picks ? `<fieldset><legend class="meta">Which chat?</legend>${picks.map((p, i) => `<label class="mpick"><input type="radio" name="to" value="${h(p.id)}"${i ? '' : ' checked'}> ${h(p.name)} team chat</label>`).join('')}</fieldset>` : ''}<p class="meta">${kept(text)}</p><div class="row" style="gap:8px;justify-content:flex-end"><button class="b ghost" value="">Cancel</button><button class="b" value="yes">${h(yes)}</button></div></form>`;
  document.body.appendChild(d); d.showModal();
  return new Promise(r => d.addEventListener('close', () => { const ok = d.returnValue === 'yes'; r(ok ? (picks ? d.querySelector('[name=to]:checked').value : true) : null); d.remove(); }));
}
function extraHtml() {
  if (M.edit) return `<div class="mnote"><span>Editing your message</span><button type="button" class="mlink" data-msg="stopEdit">Cancel</button></div>`;
  if (M.photo) return `<div class="mnote"><img src="${M.photo.url}" alt="Your photo"><span>Ready to send</span><button type="button" class="mlink" data-msg="noPhoto">Remove</button></div>`;
  if (M.gif) return `<div class="mnote"><img src="${h(M.gif.url)}" alt="Your GIF"><span>GIF ready to send</span><button type="button" class="mlink" data-msg="noGif">Remove</button></div>`;
  return '';
}

function view() {
  if (!S.programs.length) return `<p class="lead">Loading…</p>`;
  const pid = pidNow();
  const pl = REP ? S.programs : withTeam(), pick = S.brand === 'all' && pl.length > 1 ? `<label style="display:block;max-width:320px;margin:0 0 14px">Brand<select data-msg="brand">${pl.map(x => `<option value="${h(x.id)}"${x.id === pid ? ' selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>` : '';
  setTimeout(() => { const log = $('#msgLog'); if (log) log.scrollTop = log.scrollHeight; tagUp(); M.typing?.paint(); }, 0);
  return `<style>
  .mwrap{display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:16px;align-items:start}@media(max-width:900px){.mwrap{grid-template-columns:1fr}}
  .mwrap.team{grid-template-columns:minmax(220px,280px) 1fr 250px}.mppl{padding:12px;max-height:min(72vh,680px);overflow-y:auto}.mpbtn{display:none}
  @media(max-width:1180px){.mwrap.team{grid-template-columns:minmax(240px,320px) 1fr}.mwrap.team>.mppl{display:none}.mpbtn{display:inline-flex}.mppl.drop{display:block;margin:0 0 12px;border:1px solid var(--line);border-radius:16px;max-height:340px}}
  @media(max-width:900px){.mwrap.team{grid-template-columns:1fr}}
  .mrow{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;padding:10px 8px;border-radius:14px;cursor:pointer}.mrow:hover,.mrow[aria-current="true"]{background:var(--card2)}.mrow:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
  .mdot{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--blush);color:var(--ink);font-family:"Instrument Serif",serif;font-size:19px}
  .mwho{flex:1;min-width:0;display:grid}.mwho .meta{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mbiz{position:relative;border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:8px}.mbiz .mrow{padding-right:40px}
  .mtip{position:absolute;top:9px;right:4px}.mtip summary{list-style:none;cursor:pointer;width:22px;height:22px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;font-size:12px;font-style:italic;font-family:"Instrument Serif",serif;color:var(--mute);background:var(--card)}.mtip summary::-webkit-details-marker{display:none}
  .mtip[open] p{position:absolute;right:0;top:28px;z-index:3;width:min(320px,calc(100vw - 32px));margin:0;padding:18px 20px;line-height:1.5;font-size:14px;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}@media(max-width:600px){.mtip[open] p{position:fixed;left:16px;right:16px;top:auto;bottom:calc(16px + env(safe-area-inset-bottom));width:auto;z-index:60}}
  .mlog{display:flex;flex-direction:column;gap:10px;height:min(56vh,520px);overflow-y:auto;padding:4px 2px 10px}
  .mmsg{max-width:78%;align-self:flex-start}.mmsg.mine{align-self:flex-end;text-align:right}.mmsg .meta{font-size:11px;margin:0 6px 3px}
  .mbub{display:inline-block;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;padding:10px 14px;border-radius:18px 18px 18px 4px;background:var(--card2);border:1px solid var(--line);color:var(--text)}.mmsg.mine .mbub{border-radius:18px 18px 4px 18px;background:var(--ink);border-color:var(--ink);color:#fffdfb}
  .mline{display:flex;align-items:center;gap:4px}.mine .mline{flex-direction:row-reverse}.mbub.pic{padding:6px}.mbub.pic img{display:block;border-radius:13px;max-width:100%;object-fit:cover;background:var(--blush)}.mbub.pic .mtxt{display:block;padding:8px 6px 4px;max-width:260px}
  .mmore,.mlink{all:unset;cursor:pointer;color:var(--mute)}.mmore{width:32px;height:32px;display:grid;place-items:center;border-radius:50%;opacity:.55}.mmore:hover,.mmore:focus-visible,.mmore[aria-expanded="true"]{opacity:1;background:var(--card2)}.mlink{text-decoration:underline;color:var(--ink);margin-left:8px}.mmore:focus-visible,.mlink:focus-visible{outline:2px solid var(--ink)}
  .mrx{display:flex;gap:6px;margin-top:4px;overflow-x:auto}.mine .mrx{justify-content:flex-end}.mrx button{all:unset;cursor:pointer;flex:none;font-size:13px;padding:3px 9px;border-radius:99px;border:1px solid var(--line);background:var(--card)}.mrx button[aria-pressed="true"]{border-color:var(--ink);background:var(--blush)}.mrx button:focus-visible{outline:2px solid var(--ink)}
  .mask{border:1px solid var(--line);border-radius:20px;background:var(--card);color:var(--text);padding:20px;width:min(400px,calc(100% - 32px));box-shadow:var(--shadow)}.mask::backdrop{background:rgba(40,20,20,.35)}.mask h3{margin:0 0 10px}.mask fieldset{border:0;padding:0;margin:0 0 10px}.mask .mpick{display:flex;align-items:center;gap:10px;min-height:44px;margin:0;font-size:15px;color:var(--text);border-bottom:1px solid var(--line)}.mask .mpick input{width:auto;margin:0;accent-color:var(--ink)}
  .mmsg .mseen{margin:4px 6px 0}.mmenu{display:inline-grid;text-align:left;margin-top:6px;min-width:220px;background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow);padding:8px}.mquick{display:flex;justify-content:space-between}.mquick button{all:unset;cursor:pointer;font-size:20px;width:34px;height:36px;display:grid;place-items:center;border-radius:10px}.mquick button:hover,.mquick button:focus-visible{background:var(--card2)}
  .mact{all:unset;cursor:pointer;padding:9px 10px;border-radius:10px;font-size:14px}.mact:hover,.mact:focus-visible{background:var(--card2)}.mact.red{color:#a3231f}.many{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px;padding:6px 10px}.many input{width:64px;min-height:34px;text-align:center}
  .mnote{display:flex;align-items:center;gap:10px;font-size:14px;padding:8px 4px}.mnote img{width:48px;height:48px;object-fit:cover;border-radius:10px}.msend{position:relative}.madd{flex:none;margin:0!important;cursor:pointer;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--line)}.madd[hidden]{display:none}.madd:focus-within{outline:2px solid var(--ink)}.madd input{position:absolute;opacity:0;width:1px;height:1px}
  .mframe{display:block;width:100%;height:min(68vh,640px);border:1px solid var(--line);border-radius:16px;background:var(--bg)}
  .msend{display:flex;gap:8px;align-items:flex-end;border-top:1px solid var(--line);padding-top:12px}.msend .b{flex:none}.msend textarea{resize:none;border-radius:20px;min-height:44px;max-height:140px}.msend textarea::placeholder{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  </style>
  <h2>Your <em>messages</em></h2><p class="lead">${kept(REP ? (teamOn() ? `The same conversations as the app. Chat with the team, or write privately to ${h(brandName())}.` : `The same conversations as the app. Only you and ${h(brandName())} see this one.`) : teamOn() ? 'The same conversations as the app. Chat with the whole team, or write to one rep.' : 'The same conversations as the app. Write to any rep privately.')}</p>${pick}
  <div class="mwrap${M.open === 'team' ? ' team' : ''}"><section class="panel" id="msgSide" style="padding:12px">${sideHtml()}</section>
  ${M.open === BIZ ? `<section class="panel" style="padding-bottom:12px"><div class="row sp" style="align-items:baseline;margin-bottom:10px"><h3 id="msgHead" style="margin:0">Small business <em>chat</em></h3><a class="meta" href="chat.html" target="_blank" rel="noopener">Open on its own page</a></div><iframe id="msgFrame" class="mframe" src="chat.html?embed=1" title="Small business chat"></iframe></section></div>` : !M.open ? `
  <section class="panel" id="msgOff"><div style="text-align:center;margin:48px auto;max-width:38ch"><div class="who">Team chat is off</div><p class="meta">${kept(`Pick a rep to message them privately. To bring ${h(prog()?.name || 'your brand')}'s team chat back, turn it on in Brand settings.`)}</p><button type="button" class="b sm ghost" data-msg="settings">Open settings</button></div></section></div>` : `
  <section class="panel"><div class="row sp" style="align-items:center;margin:0 0 10px"><h3 id="msgHead" style="margin:0">${h(titleOf(M.open))}</h3>${M.open === 'team' ? `<button type="button" class="b sm ghost mpbtn" data-msg="people" aria-expanded="${!!M.showPeople}">${peopleOf().length + 1} people</button>` : ''}</div>
  ${M.open === 'team' && M.showPeople ? `<div class="mppl drop" id="msgPplDrop">${peopleHtml()}</div>` : ''}
  <div class="mlog" id="msgLog" data-n="${M.rows.length}" aria-live="polite">${logHtml()}</div>
  <div id="msgTyping" class="cktype"></div>
  <p class="meta" id="msgTo" style="margin:10px 4px 6px">${h(kept(M.open === 'team' ? `Posting to ${prog()?.name || 'your'} team chat` : `Only you and ${titleOf(M.open)} see this`))}</p>
  <div id="msgExtra">${extraHtml()}</div>
  <form id="msgForm" class="msend"><label class="madd" id="msgAdd" title="Add a photo"${!M.x || M.edit ? ' hidden' : ''}><input type="file" id="msgFile" accept="image/*" aria-label="Add a photo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10.5" r="1.6"/><path d="M4 18l5.5-5 4 3.5L16.5 13l4 4"/></svg></label><button type="button" class="ckbtn" id="msgGif" data-msg="gif" aria-label="Add a GIF"${gifHidden() ? ' hidden' : ''}>GIF</button><textarea id="msgText" rows="1" maxlength="2000" placeholder="${REP ? 'Message' : M.open === 'team' ? 'Message the team' : 'Message ' + h(titleOf(M.open))}" aria-label="Message"></textarea><button class="b">Send</button></form></section>${M.open === 'team' ? `<aside class="panel mppl" id="msgPpl" aria-label="People in this chat">${peopleHtml()}</aside>` : ''}</div>`}`;
}

// Shrinks to 2000 px and saves as a new JPEG, which also drops the location and camera details.
async function pickPhoto(file) {
  const img = new Image(), src = URL.createObjectURL(file);
  try { img.src = src; await img.decode(); } catch { URL.revokeObjectURL(src); return toast("That photo didn't open. Try another one."); }
  const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(src);
  let blob = null; for (const q of [.82, .6, .4]) { blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (blob && blob.size < 4900000) break; }
  if (!blob || blob.size >= 4900000) return toast('That photo is too big. Try another one.');
  M.photo = { id: crypto.randomUUID(), blob, w: c.width, h: c.height, url: URL.createObjectURL(blob) }; paint(); $('#msgText')?.focus();
}
// Safe to run again: it never uploads or sends the same photo twice.
async function push(o) {
  o.failed = false; paint();
  if (o.gif) { const r = await sb.from('messages').insert({ id: o.id, program_id: o.pid, thread: o.thread, sender: S.user.id, body: CK.mediaBody(o.caption, CK.GIF_NOTE), gif: o.gif, mentions: o.tags?.length ? o.tags : null });
    if (r.error && r.error.code !== '23505') { o.failed = true; return paint(); } return refresh(false); }
  const path = `${o.pid}/${o.thread}/${S.user.id}/${o.id}_${o.w}x${o.h}.jpg`;
  if (!o.up) { const u = await sb.storage.from('chat-photos').upload(path, o.blob, { contentType: 'image/jpeg' }).catch(error => ({ error }));
    if (u.error && String(u.error.statusCode) !== '409') { o.failed = true; return paint(); } o.up = true; }
  const r = await sb.from('messages').insert({ id: o.id, program_id: o.pid, thread: o.thread, sender: S.user.id, body: photoBody(o.caption), photo_path: path, ...(o.tags?.length ? { mentions: o.tags } : {}) });
  if (r.error && r.error.code !== '23505') { o.failed = true; return paint(); }
  await refresh(false);
}
async function react(id, emo) {
  const mine = (M.x?.reactions || []).some(r => r.id === id && r.emoji === emo && r.mine);
  M.menu = null; const r = await sb.rpc('collabist_react', { m: id, emo, on_off: !mine });
  if (r.error) toast(r.error.message || "That reaction didn't save. Try again."); await refresh(false);
}
async function act(t) {
  const id = t.dataset.id, m = M.rows.find(x => x.id === id), k = t.dataset.msg;
  if (k === 'menu') { M.menu = M.menu === id ? null : id; return paint(); }
  if (k === 'react') return react(id, t.dataset.e);
  if (k === 'stopEdit') { M.edit = null; $('#msgText').value = ''; return paint(); }
  if (k === 'noPhoto') { M.photo = null; return paint(); }
  if (k === 'noGif') { M.gif = null; return paint(); }
  if (k === 'gif') return CK?.pickGif(g => { M.gif = g; M.photo = null; paint(); $('#msgText')?.focus(); }, t);
  if (k === 'unsend') { M.out = M.out.filter(o => o.id !== id); return paint(); }
  if (k === 'retry') { const o = M.out.find(x => x.id === id); return o && push(o); }
  if (!m) return; M.menu = null;
  if (k === 'edit') { M.photo = null; M.edit = id; paint(); const b = $('#msgText'); b.value = photoOf(id) ? caption(m.body) : m.body; return b.focus(); }
  if (k === 'del') { paint(); const own = m.sender === S.user.id;
    if (!await ask(own ? 'Delete this message?' : `Remove ${repName(m.sender) || 'this person'}'s message?`, "It's removed for everyone in this chat, along with its notification in the app. A phone alert that already arrived can't be taken back.", own ? 'Delete' : 'Remove')) return;
    const path = photoOf(id), r = await sb.rpc('collabist_delete_message', { m: id }); if (r.error) toast("That didn't delete. Try again."); else if (path) await sb.storage.from('chat-photos').remove([path]); return refresh(false); }
  if (k === 'move') { paint(); const to = await ask('Move this message', 'It posts in the chat you pick, and everyone there gets a notification. It comes off this chat, with its reactions.', 'Move message', movers()); if (!to) return;
    const r = await sb.rpc('collabist_move_message', { m: id, p: to }); toast(r.error ? (r.error.message || "That didn't move. Try again.") : `Moved to the ${S.programs.find(p => p.id === to)?.name} team chat.`); return refresh(false); }
  if (k === 'report') { paint(); if (!await ask('Report this message?', "The brand's owners will review it. It's hidden for you now.", 'Report')) return;
    const r = await sb.rpc('collabist_report', { k: 'message', target: id, why: 'Reported from the website' }); toast(r.error ? "We couldn't send that report. Try again." : 'Thanks. The report is in.'); return refresh(false); }
  if (k === 'block') { paint(); if (!await ask('Block this person?', "You won't see their posts, comments, or messages. They aren't told.", 'Block')) return;
    const r = await sb.rpc('collabist_block', { u: m.sender, on_off: true }); toast(r.error ? "We couldn't block them just now. Try again." : 'Blocked.'); return refresh(false); }
}
const ACTS = ['menu', 'react', 'edit', 'del', 'move', 'report', 'block', 'retry', 'unsend', 'stopEdit', 'noPhoto', 'noGif', 'gif'];

document.addEventListener('click', e => {
  const t = e.target.closest('[data-msg]'); if (!t || t.tagName === 'SELECT') return;
  if (ACTS.includes(t.dataset.msg)) return void act(t);
  if (t.dataset.msg === 'open') { M.open = t.dataset.id; M.showPeople = false; refresh(true).then(toChat); }
  if (t.dataset.msg === 'people') { M.showPeople = !M.showPeople; CB.render(); }
  if (t.dataset.msg === 'settings') { S.tab = 'settings'; try { localStorage.setItem('collabist-web-tab', 'settings'); } catch {} CB.render(); scrollTo(0, 0); }
  if (t.dataset.msg === 'seeReps') { S.tab = 'reps'; try { localStorage.setItem('collabist-web-tab', 'reps'); } catch {} CB.render(); scrollTo(0, 0); }
  if (t.dataset.msg === 'new') return newMessage($('#msgSide') ? pidNow() : S.brand !== 'all' ? S.brand : M.pid, (t.dataset.ids || '').split(',').filter(Boolean));
  if (t.dataset.msg === 'to') return openChat(t.dataset.p, t.dataset.id);
});
document.addEventListener('change', e => { const t = e.target.closest('select[data-msg="brand"]'); if (t && t.value) { M.pid = t.value; M.open = 'team'; M.threads = []; refresh(true); } });
document.addEventListener('change', e => { if (e.target.id === 'msgFile' && e.target.files[0]) { pickPhoto(e.target.files[0]); e.target.value = ''; } });
document.addEventListener('input', e => { const id = e.target.dataset?.emoji; if (!id) return; const m = e.target.value.match(EMOJI); if (m) react(id, m[0]); else if (e.target.value) e.target.value = ''; });
document.addEventListener('input', e => { if (e.target.id === 'msgText' && !M.edit) M.typing?.draft(e.target.value); });
document.addEventListener('keydown', e => { if (e.target.id === 'msgText' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#msgForm')?.requestSubmit(); } });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'msgForm') return; e.preventDefault();
  const box = $('#msgText'), text = (box.value || '').trim(), pid = pidNow(); if (!pid || M.sending) return;
  M.typing?.sent();
  if (M.edit) { const id = M.edit; if (!text && !photoOf(id)) return; M.sending = true; const r = await sb.rpc('collabist_edit_message', { m: id, b: text }); M.sending = false;
    if (r.error) return toast(r.error.message || "That edit didn't save. Try again."); M.edit = null; box.value = ''; await refresh(false); return box.focus(); }
  if (M.gif) { const o = { id: crypto.randomUUID(), gif: M.gif, pid, thread: M.open, caption: text, tags: tagsNow() }; M.out.push(o); M.gif = null; box.value = ''; tagger?.reset(); push(o); return box.focus(); }
  if (M.photo) { const o = { ...M.photo, pid, thread: M.open, caption: text, tags: tagsNow() }; tagger?.reset(); M.out.push(o); M.photo = null; box.value = ''; const log = $('#msgLog'); push(o); if (log) log.scrollTop = log.scrollHeight; return box.focus(); }
  if (!text) return;
  M.sending = true;
  const tags = tagsNow();
  const r = await sb.from('messages').insert({ program_id: pid, thread: M.open, sender: S.user.id, body: text.slice(0, 2000), ...(tags.length ? { mentions: tags } : {}) });
  M.sending = false;
  if (r.error) return toast("That didn't send. Try again.");
  box.value = ''; tagger?.reset(); await refresh(false); box.focus();
});

// Keeps the open conversation fresh, and the unread count on the tab, while the page is in view.
setInterval(() => { if (document.hidden || !S.user || !S.programs.length) return; if (on()) refresh(false); }, 5000);
setInterval(() => { if (document.hidden || !S.user || !S.programs.length || on()) return; loadThreads().then(() => document.querySelectorAll('#tabs [data-tab="messages"]').forEach(b => { b.querySelector('.cnt')?.remove(); if (S.msgUnread) b.insertAdjacentHTML('beforeend', ` <span class="cnt" aria-label="${S.msgUnread} new">${S.msgUnread}</span>`); })); }, 60000);

CB.views.messages = () => { settle(); const key = pidNow() + '|' + M.open; if (key !== M.key) setTimeout(() => refresh(true), 0); return view(); };
CB.loaders.push(async () => { await loadThreads(); if (on()) await refresh(false); });
CB.ready();
})();
