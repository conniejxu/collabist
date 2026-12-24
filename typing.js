/* The Collabist: "Mabel is typing…" in the human chats (Dec 24, 2026). DRAFT.
   Used by messages.js (dashboard and rep page: team chat and private chats) and chat.html (Shop Talk). Never the AI help chat.
   Each open chat joins one PRIVATE Supabase Realtime Broadcast channel. While the box has text and is changing, this page
   sends "typing" at most every 3 seconds, and "stop" on send, on clearing the box, on leaving, and when the tab is hidden.
   Nothing is stored. The server lets only people in that chat join (realtime.messages policies, collabist_typing_ok).
   Until those policies are live the join is refused: then nothing is sent or shown, and nothing is said to the person. */
(() => {
const ON = true;            // kill switch: false and nothing joins, sends, or shows
const EXPIRE = 5000, GAP = 3000;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const line = n => !n.length ? '' : n.length === 1 ? `${n[0]} is typing` : n.length === 2 ? `${n[0]} and ${n[1]} are typing` : 'Several people are typing';
const msgTopic = (pid, thread) => `collabist-typing:msg:${String(pid).toLowerCase()}:${String(thread).toLowerCase()}`;
const bizTopic = room => `collabist-typing:biz:${String(room).toLowerCase()}`;

const CSS = `.cktype{min-height:26px;display:flex;align-items:center;gap:8px;padding:2px 2px 0;font-size:12px;color:var(--mute,#7a6e6a)}
.cktype .ckdots{display:inline-flex;gap:4px;padding:7px 10px;border-radius:14px 14px 14px 4px;background:var(--card2,#faf3ef);border:1px solid var(--line,#e8dcd6)}
.cktype .ckdots i{width:6px;height:6px;border-radius:50%;background:var(--mute,#7a6e6a);opacity:.35;animation:ckdot 1.2s ease-in-out infinite}
.cktype .ckdots i:nth-child(2){animation-delay:.15s}.cktype .ckdots i:nth-child(3){animation-delay:.3s}
@keyframes ckdot{0%,80%,100%{opacity:.3;transform:none}40%{opacity:.9;transform:translateY(-2px)}}
@media (prefers-reduced-motion:reduce){.cktype .ckdots i{animation:none;opacity:.55}}
.cksr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}`;
const style = () => { if (document.getElementById('cktype-css')) return; const s = document.createElement('style'); s.id = 'cktype-css'; s.textContent = CSS; document.head.appendChild(s); };

// The row: dots and the words are for the eye; a separate quiet region says "Mabel is typing" once per person.
const rowHtml = text => text ? `<span class="ckdots" aria-hidden="true"><i></i><i></i><i></i></span><span aria-hidden="true">${esc(text)}…</span>` : '';

/* open(sb, topic, o): o = { me, myName(), nameOf(uid), hidden() (Set of ids never shown), slot() (the element to draw in), onShow(shown) }
   Gives back { draft(text), sent(), arrived(uid), close(), paint(), live, text }. */
function open(sb, topic, o) {
  const T = { live: false, text: '', draft() {}, sent() {}, arrived() {}, close() {}, paint() {} };
  if (!ON || !sb?.channel || !o?.me) return T;
  style();
  const who = new Map(), told = new Set(); let last = '', sentAt = 0, said = false, closed = false, ever = false;
  const ch = sb.channel(topic, { config: { private: true, broadcast: { self: false } } });
  const send = (event, payload) => { if (T.live) ch.send({ type: 'broadcast', event, payload }).catch(() => {}); };
  const stop = () => { sentAt = 0; if (!said) return; said = false; send('stop', { uid: o.me }); };
  const say = msg => { const s = o.slot?.(); if (!s) return; let r = s.querySelector('.cksr'); if (!r) return; r.textContent = ''; setTimeout(() => { r.textContent = msg; }, 50); clearTimeout(say.t); say.t = setTimeout(() => { r.textContent = ''; }, 4000); };
  T.paint = () => { const s = o.slot?.(); if (!s) return; s.classList.add('cktype');
    if (!s.querySelector('.ckrow')) s.innerHTML = '<span class="ckrow" style="display:contents"></span><span class="cksr" role="status" aria-live="polite"></span>';
    const r = s.querySelector('.ckrow'), h = rowHtml(T.text); if (r.dataset.t !== T.text) { r.innerHTML = h; r.dataset.t = T.text; } };
  const redraw = () => {
    const hide = o.hidden?.() || new Set(), shown = [...who].filter(([id]) => id !== o.me && !hide.has(id));
    const t = line(shown.map(([, v]) => v.name)); const was = T.text; T.text = t; T.paint();
    for (const [id, v] of shown) if (!told.has(id)) { told.add(id); say(`${v.name} is typing`); }
    if (!!t !== !!was) o.onShow?.(!!t);
  };
  const forget = id => { who.delete(id); told.delete(id); };
  const heard = (p, on) => { const id = String(p?.uid || '').toLowerCase(); if (!/^[0-9a-f-]{36}$/.test(id)) return;
    if (!on) { forget(id); return redraw(); }
    const sent = String(p.name || '').trim().slice(0, 40);
    who.set(id, { name: o.nameOf?.(id) || sent || 'Someone', at: Date.now() }); redraw(); };
  ch.on('broadcast', { event: 'typing' }, m => heard(m.payload, true)).on('broadcast', { event: 'stop' }, m => heard(m.payload, false));
  ch.subscribe(status => {
    if (closed) return;
    if (status === 'SUBSCRIBED') { T.live = ever = true; return; }
    T.live = false;
    // Refused before it ever joined (policy not live, or not in this chat): leave quietly and don't keep asking.
    if (!ever && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')) { closed = true; sb.removeChannel(ch).catch(() => {}); }
  });
  const tick = setInterval(() => { let gone = false; const now = Date.now(); for (const [id, v] of who) if (now - v.at > EXPIRE) { forget(id); gone = true; } if (gone) redraw(); }, 1000);
  const vis = () => { if (document.hidden) { last = ''; stop(); } };
  document.addEventListener('visibilitychange', vis);
  addEventListener('pagehide', stop);
  T.draft = text => { if (!T.live || document.hidden) return;
    if (!String(text || '').trim()) { last = ''; return stop(); }
    if (text === last) return; last = text;
    if (Date.now() - sentAt < GAP) return; sentAt = Date.now(); said = true;
    send('typing', { uid: o.me, name: String(o.myName?.() || '').slice(0, 40) }); };
  T.sent = () => { last = ''; stop(); };
  T.arrived = uid => { const id = String(uid || '').toLowerCase(); if (who.has(id)) { forget(id); redraw(); } };
  T.close = () => { if (closed && !T.live) { clearInterval(tick); document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', stop); return; }
    stop(); closed = true; T.live = false; clearInterval(tick); document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', stop);
    who.clear(); T.text = ''; T.paint(); sb.removeChannel(ch).catch(() => {}); };
  return T;
}

window.ChatTyping = { on: ON, open, line, msgTopic, bizTopic, EXPIRE, GAP };
})();
