/* The Collabist: Help chat (brand dashboard, Dec 12, 2026).
   An AI assistant that answers questions about how The Collabist works, from our own help guide
   (help/collabist.md in the shared help-chat Edge Function). Same backend as the iPhone app.
   POST /functions/v1/help-chat { app: 'collabist', messages, handoff?, note? } -> { reply, offer_handoff?, handoff?, remaining?, error? }
   The function checks the sign-in, rate limits per person, and keeps the API key on the server.
   "Talk to our team" sends the conversation to The Collabist team (push to staff + saved request).
   Opens from the ⋯ menu, from any element with data-help="open", or from ?help=1 in the address.
   Loaded by index.html, which exposes window.CB. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, URL_, KEY } = CB;
const APP = 'collabist', EMAIL = 'hello@thecollabist.app', MAX_SEND = 12, MAX_LEN = 2000;
const STARTERS = ['How do points work?', 'Connect Instagram', 'Bring my reps over', 'Change my plan'];
const H = { open: false, msgs: [], busy: false, team: false, sent: null, err: '', note: '', remaining: null };
const store = () => 'collabist-help-' + (S.user?.id || 'guest');
const save = () => { try { sessionStorage.setItem(store(), JSON.stringify(H.msgs.slice(-40))); } catch {} };
const restore = () => { try { H.msgs = JSON.parse(sessionStorage.getItem(store()) || '[]').filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'); } catch { H.msgs = []; } };

/* ---------- styles (scoped to .hc) ---------- */
document.head.insertAdjacentHTML('beforeend', `<style>
.hc-q{all:unset;box-sizing:border-box;cursor:pointer;flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--ink)}.hc-q:hover{background:var(--card2)}.hc-q:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.hc-scrim{position:fixed;inset:0;z-index:60;background:rgb(58 30 30/.18);opacity:0;transition:opacity .2s}
.hc-scrim.on{opacity:1}
.hc{position:fixed;z-index:61;top:0;right:0;bottom:0;width:min(440px,100vw);display:flex;flex-direction:column;background:var(--bg);border-left:1px solid var(--line);box-shadow:var(--shadow);transform:translateX(100%);transition:transform .22s ease}
.hc.on{transform:none}
.hc-hd{display:flex;align-items:flex-start;gap:12px;padding:calc(env(safe-area-inset-top) + 18px) 20px 14px;border-bottom:1px solid var(--line)}
.hc-hd h2{font:400 30px/1.05 "Instrument Serif",serif;margin:0;color:var(--ink)}.hc-hd h2 em{font-style:italic}
.hc-hd p{margin:4px 0 0;color:var(--mute);font-size:13.5px;line-height:1.45}
.hc-x{all:unset;cursor:pointer;flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--ink)}
.hc-x:focus-visible,.hc-send:focus-visible,.hc-team:focus-visible,.hc-start:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.hc-body{flex:1;overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column;gap:12px;overscroll-behavior:contain}
.hc-m{max-width:88%;padding:10px 14px;border-radius:18px;font-size:15px;line-height:1.5;overflow-wrap:anywhere;text-wrap:pretty}
.hc-m p{margin:0 0 8px}.hc-m p:last-child,.hc-m ul:last-child,.hc-m ol:last-child{margin-bottom:0}
.hc-m ul,.hc-m ol{margin:0 0 8px;padding-left:20px}.hc-m li{margin:2px 0}
.hc-m a{color:var(--ink);font-weight:500}
.hc-u{align-self:flex-end;background:var(--ink);color:#fffdfb;border-bottom-right-radius:6px}
.hc-u a{color:#fffdfb}
.hc-a{align-self:flex-start;background:var(--card);border:1px solid var(--line);color:var(--text);border-bottom-left-radius:6px}
.hc-dots{display:inline-flex;gap:4px;padding:4px 0}.hc-dots i{width:6px;height:6px;border-radius:50%;background:var(--mute);animation:hcb 1.2s infinite}
.hc-dots i:nth-child(2){animation-delay:.15s}.hc-dots i:nth-child(3){animation-delay:.3s}
@keyframes hcb{0%,60%,100%{opacity:.25}30%{opacity:1}}
@media (prefers-reduced-motion:reduce){.hc,.hc-scrim{transition:none}.hc-dots i{animation:none;opacity:.6}}
.hc-hello{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px 18px}
.hc-hello h3{font:400 22px/1.15 "Instrument Serif",serif;margin:0 0 6px;color:var(--ink)}.hc-hello h3 em{font-style:italic}
.hc-hello p{margin:0 0 12px;color:var(--text);font-size:14.5px;line-height:1.5}
.hc-starts{display:flex;flex-wrap:wrap;gap:8px}
.hc-start{all:unset;cursor:pointer;padding:7px 13px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font-size:13.5px;font-weight:500}
.hc-start:hover{background:var(--blush)}
.hc-err{color:var(--warn);font-size:14px;margin:0}
.hc-ft{border-top:1px solid var(--line);padding:12px 16px calc(env(safe-area-inset-bottom) + 12px);background:var(--bg)}
.hc-form{display:flex;gap:8px;align-items:flex-end}
.hc-form textarea{flex:1;margin:0;resize:none;min-height:44px;max-height:140px;padding:11px 14px;border-radius:22px;border:1px solid var(--line);background:var(--card);color:var(--text);font:16px/1.4 inherit}
.hc-form textarea:focus{outline:none;border-color:var(--ink)}
.hc-send{all:unset;cursor:pointer;flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--ink);color:#fffdfb}
.hc-send[disabled]{opacity:.45;cursor:default}
.hc-row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap}
.hc-team{all:unset;cursor:pointer;color:var(--ink);font-size:13.5px;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.hc-fine{color:var(--mute);font-size:12px;line-height:1.4;margin:0}
.hc-teambox{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px 18px}
.hc-teambox h3{font:400 22px/1.15 "Instrument Serif",serif;margin:0 0 6px;color:var(--ink)}.hc-teambox h3 em{font-style:italic}
.hc-teambox p{margin:0 0 10px;font-size:14.5px;line-height:1.5}
.hc-teambox textarea{width:100%;box-sizing:border-box;min-height:80px;margin:0 0 10px;padding:10px 12px;border-radius:14px;border:1px solid var(--line);background:var(--bg);font:15px/1.45 inherit;color:var(--text);resize:vertical}
.hc-teambox a,.hc-err a{color:var(--ink);font-weight:500}.hc-teambox textarea:focus{outline:none;border-color:var(--ink)}
.hc-teambox .row{display:flex;gap:8px;flex-wrap:wrap}
</style>`);

/* ---------- small, safe markdown: paragraphs, lists, bold, links (https and mailto only) ---------- */
function inline(t) {
  let s = h(t);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, (m, l, u) => `<a href="${u}" target="_blank" rel="noopener">${l}</a>`);
  s = s.replace(/(^|[\s(])((?:https:\/\/)?thecollabist\.app\/[\w./?=&#-]*[\w/])/g, (m, pre, u) => `${pre}<a href="${u.startsWith('https://') ? u : 'https://' + u}" target="_blank" rel="noopener">${u}</a>`);
  s = s.replace(/(^|[\s(])(hello@thecollabist\.app)/g, '$1<a href="mailto:$2">$2</a>');
  return s;
}
function md(text) {
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`<${list.tag}>${list.items.map(i => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; } };
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    const ul = line.match(/^[-*•]\s+(.*)$/), ol = line.match(/^\d+[.)]\s+(.*)$/);
    if (ul || ol) { const tag = ul ? 'ul' : 'ol'; if (!list || list.tag !== tag) { close(); list = { tag, items: [] }; } list.items.push((ul || ol)[1]); continue; }
    close();
    if (!line) continue;
    out.push(`<p>${inline(line.replace(/^#+\s*/, ''))}</p>`);
  }
  close();
  return out.join('');
}

/* ---------- talking to the server ---------- */
async function call(body) {
  const { data } = await sb.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return { status: 401, j: { error: 'Sign in again to use help chat.' } };
  const r = await fetch(URL_ + '/functions/v1/help-chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, apikey: KEY }, body: JSON.stringify({ app: APP, ...body }) }).catch(() => null);
  if (!r) return { status: 0, j: { error: "We couldn't reach help chat. Check your connection and try again." } };
  const j = await r.json().catch(() => ({}));
  // Before the function is deployed the address answers 404: point people to email instead of an error.
  if (r.status === 404) return { status: 404, j: { error: `Help chat is almost here. For now, email us at ${EMAIL} and we'll help.` } };
  return { status: r.status, j };
}
const recent = () => H.msgs.slice(-MAX_SEND).map(m => ({ role: m.role, content: m.content }));

async function ask(text) {
  text = String(text || '').trim().slice(0, MAX_LEN);
  if (!text || H.busy) return;
  H.err = ''; H.team = false; H.sent = null;
  H.msgs.push({ role: 'user', content: text }); save();
  H.busy = true; draw(true);
  const { status, j } = await call({ messages: recent() });
  H.busy = false;
  if (j.reply) { H.msgs.push({ role: 'assistant', content: String(j.reply) }); save(); }
  else { H.err = j.error || (status === 429 ? "You've asked a lot of questions in a short time. Try again a little later, or talk to our team." : "That didn't go through. Try again in a moment."); }
  if (typeof j.remaining === 'number') H.remaining = j.remaining;
  if (j.offer_handoff || (j.handoff && !j.handoff.sent)) H.team = true;
  draw(true);
}

async function sendToTeam() {
  if (H.busy) return;
  H.busy = true; H.err = ''; draw();
  const { j } = await call({ messages: recent(), handoff: true, note: H.note.trim().slice(0, 1000) });
  H.busy = false;
  if (j.handoff?.sent || j.reply) { H.sent = { email: S.user?.email || '' }; H.team = false; H.note = ''; }
  else H.err = (j.error || "That didn't send.") + ` You can also email ${EMAIL}.`;
  draw(true);
}
function mailto() {
  const lines = H.msgs.slice(-MAX_SEND).map(m => (m.role === 'user' ? 'Me: ' : 'Assistant: ') + m.content);
  const body = (H.note ? H.note + '\n\n' : '') + (lines.length ? 'From help chat:\n' + lines.join('\n\n') : '');
  return `mailto:${EMAIL}?subject=${encodeURIComponent('The Collabist help')}&body=${encodeURIComponent(body.slice(0, 1800))}`;
}

/* ---------- drawing ---------- */
const send = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 16V4M5 9l5-5 5 5"/></svg>';
const qmark = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.6 7.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7"/><circle cx="10" cy="14.6" r=".4" fill="currentColor"/></svg>';
const x = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>';
function hello() {
  const name = S.ownerName ? `, ${h(S.ownerName)}` : '';
  return `<div class="hc-hello"><h3>Hi${name}. How can we <em>help?</em></h3><p>${kept('Ask anything about running your rep program on The Collabist: reps, codes, points, Instagram, Shopify, plans, and more.')}</p>
    <div class="hc-starts" role="group" aria-label="Suggested questions">${STARTERS.map(q => `<button type="button" class="hc-start" data-hc-q="${h(q)}">${h(q)}</button>`).join('')}</div></div>`;
}
function teamBox() {
  if (H.sent) return `<div class="hc-teambox" role="status"><h3>Sent to our <em>team</em></h3><p>${kept(`We'll reply by email${H.sent.email ? ' to ' + H.sent.email : ''}, usually within one business day.`)}</p></div>`;
  if (!H.team) return '';
  return `<div class="hc-teambox"><h3>Talk to our <em>team</em></h3><p>${kept("We'll send this conversation to The Collabist team. Add anything that helps, like the brand, the rep, or what you expected to happen.")}</p>
    <label class="sr" for="hcNote">Note for our team</label><textarea id="hcNote" maxlength="1000" placeholder="Optional note">${h(H.note)}</textarea>
    <div class="row"><button type="button" class="b" data-hc="sendTeam" ${H.busy ? 'disabled' : ''}>Send to our team</button><button type="button" class="b ghost" data-hc="cancelTeam">Not now</button></div>
    <p class="hc-fine" style="margin-top:10px">${kept('Prefer email?')} <a href="${h(mailto())}">${EMAIL}</a></p></div>`;
}
function draw(scroll) {
  const box = document.getElementById('hcBox'); if (!box) return;
  const body = box.querySelector('.hc-body');
  body.innerHTML = (H.msgs.length ? '' : hello())
    + H.msgs.map(m => `<div class="hc-m ${m.role === 'user' ? 'hc-u' : 'hc-a'}">${m.role === 'user' ? md(m.content) : md(m.content)}</div>`).join('')
    + (H.busy && !H.team ? '<div class="hc-m hc-a" aria-label="Writing an answer"><span class="hc-dots"><i></i><i></i><i></i></span></div>' : '')
    + (H.err ? `<p class="hc-err" role="alert">${inline(H.err)}</p>` : '')
    + teamBox();
  const btn = box.querySelector('.hc-send'); if (btn) btn.disabled = H.busy;
  if (scroll) body.scrollTop = body.scrollHeight;
}
function open() {
  if (!S.user) return;
  if (!H.open) restore();
  H.open = true;
  let box = document.getElementById('hcBox');
  if (!box) {
    document.body.insertAdjacentHTML('beforeend', `<div class="hc-scrim" id="hcScrim"></div>
    <aside class="hc" id="hcBox" role="dialog" aria-modal="true" aria-labelledby="hcTitle">
      <div class="hc-hd"><div style="flex:1"><h2 id="hcTitle">Ask <em>The Collabist</em></h2><p>${kept('Quick answers about how The Collabist works. Our team is one tap away.')}</p></div><button type="button" class="hc-x" data-hc="close" aria-label="Close help">${x}</button></div>
      <div class="hc-body" aria-live="polite"></div>
      <div class="hc-ft"><form class="hc-form" id="hcForm"><label class="sr" for="hcIn">Your question</label><textarea id="hcIn" rows="1" maxlength="${MAX_LEN}" placeholder="Ask a question" enterkeyhint="send"></textarea><button class="hc-send" aria-label="Send">${send}</button></form>
        <div class="hc-row"><button type="button" class="hc-team" data-hc="team">Talk to our team</button><button type="button" class="hc-team" data-hc="clear" style="font-weight:500;color:var(--mute)">Start over</button></div>
        <p class="hc-fine" style="margin-top:6px">${kept('Answers come from an AI assistant and can be wrong. Never share passwords or card numbers here.')}</p></div>
    </aside>`);
    box = document.getElementById('hcBox');
    const inp = box.querySelector('#hcIn');
    const grow = () => { inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px'; };
    inp.addEventListener('input', grow);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); box.querySelector('#hcForm').requestSubmit(); } });
    box.querySelector('#hcForm').addEventListener('submit', e => { e.preventDefault(); const v = inp.value; if (!v.trim() || H.busy) return; inp.value = ''; grow(); ask(v); });
    box.addEventListener('input', e => { if (e.target.id === 'hcNote') H.note = e.target.value; });
    box.addEventListener('click', e => {
      const q = e.target.closest('[data-hc-q]'); if (q) return ask(q.dataset.hcQ);
      const a = e.target.closest('[data-hc]')?.dataset.hc; if (!a) return;
      if (a === 'close') close();
      else if (a === 'team') { H.team = true; H.sent = null; H.err = ''; draw(true); setTimeout(() => box.querySelector('#hcNote')?.focus(), 50); }
      else if (a === 'cancelTeam') { H.team = false; draw(); }
      else if (a === 'sendTeam') sendToTeam();
      else if (a === 'clear') { H.msgs = []; H.err = ''; H.team = false; H.sent = null; save(); draw(); inp.focus(); }
    });
    document.getElementById('hcScrim').addEventListener('click', close);
  }
  document.getElementById('hcScrim').style.display = '';
  requestAnimationFrame(() => { box.classList.add('on'); document.getElementById('hcScrim').classList.add('on'); });
  draw(true);
  setTimeout(() => box.querySelector('#hcIn')?.focus(), 60);
}
function close() {
  H.open = false;
  const box = document.getElementById('hcBox'), scrim = document.getElementById('hcScrim');
  if (box) box.classList.remove('on');
  if (scrim) { scrim.classList.remove('on'); setTimeout(() => { if (!H.open) scrim.style.display = 'none'; }, 220); }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && H.open) close(); });
document.addEventListener('click', e => { if (e.target.closest('[data-help="open"]')) { e.preventDefault(); open(); } });

// ⋯ menu entry: renderChrome rebuilds the menu, so add the item each time it appears.
new MutationObserver(() => {
  const menu = document.querySelector('#topRight details.more .menu');
  if (menu && !menu.querySelector('[data-help]')) menu.insertAdjacentHTML('afterbegin', '<button type="button" data-help="open">Ask for help</button>');
  const more = document.querySelector('#topRight details.more');
  if (more && !document.querySelector('#topRight .hc-q')) more.insertAdjacentHTML('beforebegin', `<button type="button" class="hc-q" data-help="open" aria-label="Ask for help" title="Ask for help">${qmark}</button>`);
}).observe(document.getElementById('topRight') || document.body, { childList: true, subtree: true });

// thecollabist.app/?help=1 opens the chat once signed in (used by the Support page).
if (new URLSearchParams(location.search).get('help') === '1') {
  const q = new URLSearchParams(location.search); q.delete('help'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
  const wait = setInterval(() => { if (S.user && S.programs.length) { clearInterval(wait); open(); } }, 300);
  setTimeout(() => clearInterval(wait), 20000);
}
CB.help = { open, close };
})();
