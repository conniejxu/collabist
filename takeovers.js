// Sunday Takeovers (Dec 25, 2026). Loaded by index.html (owners: Team > Takeovers) and rep.html
// (reps: the Takeover tab, shown only to reps who said yes to content reuse). Shows "almost here" until the SQL is live.
// Server: backend/drafts/sunday-takeovers-20261225/1_up.sql and edge function collabist-takeover-handoff.
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast, render } = CB;
const REP = !!CB.rep, TAB = REP ? 'takeover' : 'takeovers';
const T = { pid: null, d: null, err: '', off: false, busy: '', pick: null, redo: null, note: null, edit: null, urls: {}, plans: {}, ask: null };
const info = (label, text) => `<details style="display:inline-block;vertical-align:middle;max-width:100%"><summary aria-label="${label}" style="list-style:none;cursor:pointer;display:inline-flex;width:44px;height:44px;align-items:center;justify-content:flex-start"><span aria-hidden="true" style="width:20px;height:20px;border-radius:50%;border:1.5px solid var(--ink);color:var(--ink);display:inline-flex;align-items:center;justify-content:center;font:italic 600 13px/1 Georgia,serif">i</span></summary><p class="meta" style="margin:0 0 10px;max-width:60ch">${h(kept(text))}</p></details>`;
const TIP = "On the first Sunday of each month, one rep shares their day on the brand's Instagram Stories. The brand reviews every clip first and posts them from its own account, so no one shares a login.";
const CTIP = 'The Contentist is our content planner. Takeover clips land in your plan there as drafts, and nothing posts until you OK each one.';
const ET = { timeZone: 'America/New_York' };
const day = s => new Date(String(s).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
const when = s => { const d = new Date(s); const m = d.toLocaleString('en-US', { ...ET, minute: '2-digit' }); return `${d.toLocaleDateString('en-US', { ...ET, weekday: 'short', month: 'short', day: 'numeric' })} at ${d.toLocaleString('en-US', { ...ET, hour: 'numeric', ...(m === '00' ? {} : { minute: '2-digit' }) })} ET`; };
const today = () => new Date().toLocaleDateString('en-CA', ET);
const brandName = () => S.programs.find(p => p.id === T.pid)?.name || 'the brand';
const pidNow = () => S.brand && S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : S.programs.some(p => p.id === T.pid) ? T.pid : S.programs[0]?.id;

async function load() {
  const want = pidNow(); if (!want) return; T.plans = {};
  if (want !== T.pid) Object.assign(T, { pid: want, d: null, pick: null, redo: null, note: null, edit: null });
  const r = await sb.rpc(REP ? 'collabist_takeovers_mine' : 'collabist_takeovers_brand', { p: want }); if (T.pid !== want) return;
  T.off = !!r.error && /function|does not exist|schema cache/i.test(r.error.message || '');
  T.err = r.error && !T.off ? "We couldn't load takeovers. Try again in a minute." : '';
  T.d = r.error ? null : (r.data ?? false);   // false: this rep can't take over (no consent), so the tab hides
  for (const c of clipsAll()) if (!T.urls[c.path]) sb.storage.from('takeovers').createSignedUrl(c.path, 3600).then(u => { if (u.data?.signedUrl) { T.urls[c.path] = u.data.signedUrl; draw(); } });
}
const clipsAll = () => REP ? (T.d?.mine?.clips || []) : (T.d?.takeovers || []).flatMap(t => t.clips || []);
const draw = () => { if (S.tab === TAB) { const y = scrollY, a = document.activeElement?.id; render(); scrollTo(0, y); if (a) document.getElementById(a)?.focus({ preventScroll: true }); } };
const reload = async () => { await load(); draw(); };
CB.loaders.push(load);
// Reps without content reuse, or brands with takeovers off, never see the tab.
CB.takeoverVisible = () => REP ? !!T.d && (!!T.d.mine || (T.d.sundays || []).some(s => s.open)) : !T.off;

const thumb = c => { const u = T.urls[c.path]; const box = 'width:132px;aspect-ratio:9/16;border-radius:12px;overflow:hidden;background:var(--card2);display:flex;align-items:center;justify-content:center;border:' + (c.status === 'redo' ? '2px solid var(--ink)' : '1px solid var(--line)');
  return `<div style="${box}">${!u ? '<span class="meta">Loading…</span>' : c.type === 'video' ? `<video src="${h(u)}" controls playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover" aria-label="Video clip"></video>` : `<img src="${h(u)}" alt="Photo clip" style="width:100%;height:100%;object-fit:cover">`}</div>`; };
const clipCol = (c, extra) => `<li style="list-style:none;display:flex;flex-direction:column;gap:6px;width:132px;flex:none">${thumb(c)}<span class="meta"><b>${c.kind === 'reel' ? 'Reel' : `Story ${c.sort + 1}`}</b>${c.caption ? `<br>${h(kept(c.caption))}` : ''}</span>${c.status === 'redo' ? `<span class="meta" style="color:var(--ink)">${h(kept(`Redo: ${c.redo_note || ''}`))}</span>` : c.status === 'approved' ? '<span class="pill ok">Approved</span>' : ''}${extra || ''}</li>`;
const strip = (list, extra) => list.length ? `<ul style="display:flex;gap:12px;overflow-x:auto;padding:0;margin:8px 0">${list.map(c => clipCol(c, extra(c))).join('')}</ul>` : '';
const stories = l => (l || []).filter(c => c.kind === 'story').sort((a, b) => a.sort - b.sort);
const reelOf = l => (l || []).find(c => c.kind === 'reel');

// ---------- Rep ----------

// ---------- The rep checks the scheduled plan (draft, Dec 25, 2026; server: rep-check/1_up.sql) ----------
// The plan is read live from the owner's Contentist plan. Until that SQL is live the call fails and nothing shows.
const planFor = id => { if (!(id in T.plans)) { T.plans[id] = null; sb.rpc('collabist_takeover_plan', { tid: id }).then(r => { T.plans[id] = r.error ? false : r.data; draw(); }); } return T.plans[id]; };
function planView(id, rep) {
  const p = planFor(id); if (!p) return '';
  const lab = i => i.format === 'reel' ? 'Collab Reel' : `Story ${i.part ?? ''}`.trim();
  const items = p.items.map(i => `<li><div style="flex:1 1 240px"><div class="who">${h(lab(i))} · ${h(i.at ? when(i.at * 1000) : 'No time set')}</div><div class="meta">${h(kept(i.caption || 'No caption yet.'))}${i.format === 'reel' && !i.on_grid ? `<br>${h(kept('Shows in the Reels tab, kept off the grid.'))}` : ''}</div></div>${i.posted ? '<span class="pill ok">Posted</span>' : ''}</li>`).join('');
  const who = rep ? 'You' : (p.rep_name || 'your rep');
  const state = p.check === 'ok' ? `${who} said it looks good.` : p.check === 'change' ? `${who} asked for a change: “${p.note}”` : rep ? 'Does this look right? Tap Looks good, or ask for a change.' : `Waiting for ${who} to check the plan.`;
  const asking = T.ask === id;
  const btns = rep && p.can_answer ? (asking ? `<label class="mt">What should change?<textarea id="toAsk" rows="2" maxlength="1000" placeholder="Could the nap clip go up in the afternoon?"></textarea></label><div class="row"><button class="b sm" data-to="planSend" data-id="${h(id)}">Send to ${h(p.brand)}</button><button class="b sm ghost" data-to="back">Go back</button></div>`
    : `<div class="row mt"><button class="b sm" data-to="planOk" data-id="${h(id)}" ${p.check === 'ok' ? 'disabled' : ''}>Looks good</button><button class="b sm ghost" data-to="planAsk" data-id="${h(id)}">Ask for a change</button></div>`) : '';
  return `<h4 class="mt">The plan</h4><p class="meta">${h(kept(state))}</p>${items ? `<ul class="list">${items}</ul>` : `<p class="meta">${h(kept('No posts in the plan right now.'))}</p>`}${btns}`;
}
function vRep() {
  const head = `<h2>Sunday <em>Takeover</em> ${info('About Sunday Takeovers', TIP)}</h2>`;
  if (T.off) return `${head}<p class="lead">${kept('Almost here.')}</p>`;
  if (T.d === null) return head + (T.err ? `<p class="lead">${h(T.err)}</p><button class="b" data-to="again">Try again</button>` : '<p class="lead">Loading…</p>');
  if (T.d === false) return `${head}<p class="lead">${kept(`Takeovers are for reps who said yes to ${brandName()} reusing their content. You can turn that on in your profile.`)}</p>`;
  const d = T.d, st = d.settings, b = brandName(), m = d.mine;
  let out = `${head}<p class="lead">${kept(`Take over ${b}'s Instagram Stories for a day. ${b} picks one rep for each first Sunday and reviews every clip before it goes up. You earn ${st.points} points if you're picked.`)}</p>`;
  if (m) {
    const s = stories(m.clips), r = reelOf(m.clips), mine = m.status === 'picked';
    const line = mine ? (m.redo ? `${b} asked for a redo. Swap the clip marked Redo, then send again.` : `Upload ${st.clips_min} to ${st.clips_max} Story clips by ${when(m.due)}.`) : m.status === 'submitted' ? `Your clips are with ${b} for review.` : m.status === 'approved' ? `Every clip is approved. ${b} is setting them up.` : `Your clips are set for ${day(m.sunday)}.${r ? ' Accept the Collab invite for your Reel in Instagram.' : ''}`;
    out += `<section class="panel"><h3>Your takeover: ${h(day(m.sunday))}</h3><p class="meta">${h(kept(line))}</p>
      ${['handed_off', 'ran'].includes(m.status) ? planView(m.id, true) : ''}
      ${m.brief ? `<p class="hint" style="background:var(--card2);border-radius:12px;padding:10px 12px"><b>From ${h(b)}</b><br>${h(kept(m.brief))}</p>` : ''}
      <p class="meta"><b>Before you film:</b> ${h(kept(`vertical, in good light, a ${b} piece in frame, no other brands, and no text, stickers, or music added. ${b} adds those.`))}</p>
      <h4 class="mt">Story clips (${s.length})</h4>${strip(s, c => mine ? `<span class="row" style="gap:6px;flex-wrap:nowrap"><button class="b sm ghost" data-to="cnote" data-id="${h(c.id)}">Note</button><button class="b sm ghost" data-to="crm" data-id="${h(c.id)}">Remove</button></span>` : '')}
      ${mine && s.length < st.clips_max ? `<label class="b sm ghost" style="display:inline-flex;align-items:center;min-height:44px;cursor:pointer">${T.busy === 'story' ? 'Uploading…' : 'Add clips'}<input type="file" id="toStory" accept="image/jpeg,image/png,video/mp4,video/quicktime" multiple hidden ${T.busy ? 'disabled' : ''}></label>` : ''}
      ${m.reel ? `<h4 class="mt">Reel (optional) ${info('About the Reel', `It goes up as an Instagram Collab on both profiles once you accept the invite in Instagram. Up to 90 seconds. You earn ${st.reel_points} more points.`)}</h4>${strip(r ? [r] : [], c => mine ? `<button class="b sm ghost" data-to="crm" data-id="${h(c.id)}">Remove</button>` : '')}
        ${mine && !r ? `<label class="b sm ghost" style="display:inline-flex;align-items:center;min-height:44px;cursor:pointer">${T.busy === 'reel' ? 'Uploading…' : 'Add your Reel'}<input type="file" id="toReel" accept="video/mp4,video/quicktime" hidden ${T.busy ? 'disabled' : ''}></label>` : ''}` : ''}
      ${T.note ? `<label class="mt">Note for this clip<textarea id="toNote" rows="2" maxlength="300">${h(clipsAll().find(c => c.id === T.note)?.caption || '')}</textarea></label><div class="row"><button class="b sm" data-to="cnoteSave">Save</button><button class="b sm ghost" data-to="back">Go back</button></div>` : ''}
      ${mine ? `<div class="mt"><button class="b" data-to="submit" ${T.busy || s.length < st.clips_min || m.redo ? 'disabled' : ''}>Send my clips to ${h(b)}</button>${s.length < st.clips_min ? `<p class="meta">${h(kept(`Add ${st.clips_min - s.length} more to send.`))}</p>` : ''}</div>` : ''}</section>`;
  }
  out += `<section class="panel mt"><h3>Dates</h3>${d.sundays.length ? `<ul class="list">${d.sundays.map(s => `<li><div style="flex:1 1 220px"><div class="who">${h(day(s.sunday))}</div><div class="meta">${h(kept(s.open ? `Sign-ups close ${day(s.closes)}` : 'Sign-ups closed'))}${s.signed_up && s.note ? `<br>${h(kept(`Your note: ${s.note}`))}` : ''}</div>
      ${T.edit === s.id ? `<label class="mt">What you'd show (optional)<textarea id="toIdea" rows="2" maxlength="300">${h(s.note || '')}</textarea></label>` : ''}</div>
      <div class="row">${s.yours ? '<span class="pill">You\'re on</span>' : s.taken ? '<span class="pill">Taken</span>' : !s.open ? '' : T.edit === s.id ? `<button class="b sm" data-to="signup" data-id="${h(s.id)}">${s.signed_up ? 'Save' : 'Sign me up'}</button><button class="b sm ghost" data-to="back">Go back</button>`
        : s.signed_up ? `<span class="pill ok">Signed up</span><button class="b sm ghost" data-to="edit" data-id="${h(s.id)}">Edit note</button><button class="b sm ghost" data-to="unsign" data-id="${h(s.id)}">Take my name off</button>` : `<button class="b sm" data-to="edit" data-id="${h(s.id)}">Sign me up</button>`}</div></li>`).join('')}</ul>`
    : `<p class="meta">${h(kept('Sign-ups open about five weeks before each first Sunday. We\'ll let you know.'))}</p>`}</section>`;
  return out;
}

// ---------- Owner ----------
function vOwner() {
  if (S.brand !== 'all' && S.brand !== T.pid && S.programs.some(p => p.id === S.brand)) { T.d = null; T.pid = S.brand; setTimeout(reload); }
  const pick = S.brand === 'all' && S.programs.length > 1 ? `<label style="max-width:320px">Brand<select id="toProg">${S.programs.map(p => `<option value="${h(p.id)}" ${p.id === T.pid ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>` : '';
  const head = `<h2>Sunday <em>Takeovers</em> ${info('About Sunday Takeovers', TIP)}</h2><p class="lead">${kept('On the first Sunday of each month, one rep takes over your Instagram Stories. You pick the rep, approve every clip, and post from your own account. No logins are shared.')}</p>${pick}`;
  if (T.off) return `${head}<p class="lead">${kept('Almost here.')}</p>`;
  if (!T.d) return head + (T.err ? `<p class="lead">${h(T.err)}</p><button class="b" data-to="again">Try again</button>` : '<p class="lead">Loading…</p>');
  const d = T.d, st = d.settings;
  const set = `<section class="panel"><label style="display:flex;gap:10px;align-items:center;color:var(--text);min-height:44px"><input type="checkbox" id="to_on" style="width:20px;height:20px;flex:none;margin:0;accent-color:var(--ink)" ${st.on ? 'checked' : ''} ${T.busy ? 'disabled' : ''}>Sunday Takeovers are on</label>
    <p class="meta">${h(kept(`${d.eligible} ${d.eligible === 1 ? 'rep' : 'reps'} said yes to sharing their content and can sign up.`))}</p>
    ${st.on ? `<label style="display:flex;gap:10px;align-items:center;color:var(--text);min-height:44px"><input type="checkbox" id="to_reel" style="width:20px;height:20px;flex:none;margin:0;accent-color:var(--ink)" ${st.reel ? 'checked' : ''} ${T.busy ? 'disabled' : ''}>Reps can add a Collab Reel</label>
    <p class="meta">${h(kept(`The Reel shows in your Reels tab and on the rep's profile, kept off your grid unless you turn that on for a takeover. ${st.points} points for a takeover that runs, plus ${st.reel_points} for the Reel. They count toward tiers and monthly credit.`))}</p>` : ''}</section>`;
  if (!st.on) return head + set;
  const list = d.takeovers.filter(t => String(t.sunday) >= today() || !['ran', 'skipped'].includes(t.status));
  const ran = d.takeovers.filter(t => t.status === 'ran');
  return `${head}${set}${list.map(card).join('')}${ran.length ? `<p class="meta mt">${h(kept(`Past: ${ran.map(t => `${day(t.sunday)} with ${t.rep?.name || 'a rep'}`).join(', ')}`))}</p>` : ''}`;
}
function card(t) {
  const busy = T.busy === t.id, s = stories(t.clips), r = reelOf(t.clips), rep = t.rep ? `${t.rep.name}${t.rep.handle ? ` (${t.rep.handle})` : ''}` : '';
  const pills = { open: `<span class="pill">${t.signups.length} signed up</span>`, picked: '<span class="pill">Picked</span>', submitted: '<span class="pill">To review</span>', approved: '<span class="pill ok">Approved</span>', handed_off: '<span class="pill ok">In The Contentist</span>', ran: '<span class="pill ok">Ran</span>', skipped: '<span class="pill">Skipped</span>' };
  const sub = { open: today() <= t.closes ? `Sign-ups close ${day(t.closes)}.` : 'Sign-ups closed. Pick your rep.', picked: `${rep}. Clips due ${when(t.due)}.`, submitted: `${rep} sent their clips. Review each one.`, approved: 'Every clip is approved. Send them to The Contentist.', handed_off: `With ${rep}. In The Contentist, waiting for your OK on each post.`, skipped: 'Skipped.' }[t.status] || '';
  let body = '';
  if (t.status === 'open' || t.status === 'picked') {
    const others = t.signups.filter(x => x.id !== t.rep?.id).map((x, i) => [x, i]).sort((a, b) => (b[0].tier_rank || 0) - (a[0].tier_rank || 0) || a[1] - b[1]).map(a => a[0]); // Icon reps first (tier perk)
    if (t.status === 'picked') body += `${t.brief ? `<p class="meta">${h(kept(`Your brief: ${t.brief}`))}</p>` : ''}<p class="meta">${h(kept(`${s.length} Story clips in so far${r ? ', plus a Reel' : ''}.`))}</p>`;
    if (t.status === 'open' && !t.signups.length) body += `<p class="meta">${h(kept('No sign-ups yet.'))}</p>`;
    if (others.length) body += `${t.status === 'picked' ? `<p class="meta mt"><b>Pick someone else</b></p>` : ''}<ul class="list">${others.map(x => `<li><div style="flex:1 1 240px"><div class="who">${h(x.name)}${x.handle ? ` · ${h(x.handle)}` : ''}${x.tier && x.tier_rank >= 3 ? ` <span class="pill ok">${h(x.tier)}</span>` : ''}</div><div class="meta">${h(kept(`${x.posts} approved ${x.posts === 1 ? 'post' : 'posts'} in 90 days${x.takeovers ? ` · ${x.takeovers} past ${x.takeovers === 1 ? 'takeover' : 'takeovers'}` : ''}`))}${x.note ? `<br>“${h(kept(x.note))}”` : ''}${x.can ? '' : `<br>${h(kept('Turned off content sharing or isn\'t active.'))}`}</div>
      ${T.pick === `${t.id}/${x.id}` ? `<label class="mt">Brief for ${h(x.name)} (optional)<textarea id="toBrief" rows="3" maxlength="1000">${h(t.brief || '')}</textarea></label><p class="meta">${h(kept(`${x.name} gets a note with the date and when their clips are due.`))}</p>` : ''}</div>
      <div class="row">${!x.can ? '' : T.pick === `${t.id}/${x.id}` ? `<button class="b sm" data-to="pickYes" data-id="${h(t.id)}" data-rep="${h(x.id)}" ${busy ? 'disabled' : ''}>Pick ${h(x.name)}</button><button class="b sm ghost" data-to="back">Go back</button>` : `<button class="b sm" data-to="pick" data-id="${h(t.id)}" data-rep="${h(x.id)}">Pick</button>`}</div></li>`).join('')}</ul>`;
    body += `<button class="b sm ghost mt" data-to="skip" data-id="${h(t.id)}" ${busy ? 'disabled' : ''}>Skip this month</button>`;
  }
  if (t.status === 'submitted' || t.status === 'approved') {
    body += strip([...s, ...(r ? [r] : [])], c => c.status === 'pending' ? `<span class="row" style="gap:6px;flex-wrap:nowrap"><button class="b sm" data-to="ok" data-id="${h(c.id)}" ${busy ? 'disabled' : ''}>OK</button><button class="b sm ghost" data-to="redo" data-id="${h(c.id)}">Redo</button></span>` : '');
    const rc = T.redo && t.clips.find(c => c.id === T.redo);
    if (rc) body += `<label class="mt">What should ${h(t.rep?.name || 'they')} change?<textarea id="toRedo" rows="2" maxlength="300" placeholder="Could you film this one with the jacket on?"></textarea></label><div class="row"><button class="b sm" data-to="redoYes" data-id="${h(rc.id)}">Ask for a redo</button><button class="b sm ghost" data-to="back">Go back</button></div>`;
    if (r) body += `<label style="display:flex;gap:10px;align-items:center;color:var(--text);min-height:44px" class="mt"><input type="checkbox" data-grid="${h(t.id)}" style="width:20px;height:20px;flex:none;margin:0;accent-color:var(--ink)" ${t.on_grid ? 'checked' : ''}>Show the Reel on your grid</label><p class="meta">${h(kept('Off keeps it in your Reels tab only.'))}</p>`;
    body += `<div class="row mt">${t.status === 'submitted' ? `<button class="b sm ghost" data-to="okAll" data-id="${h(t.id)}" ${busy ? 'disabled' : ''}>Approve all</button>` : `<button class="b sm" data-to="hand" data-id="${h(t.id)}" ${busy ? 'disabled' : ''}>${busy ? 'Sending…' : 'Send to The Contentist'}</button>${info('About The Contentist', CTIP)}`}</div>`;
  }
  if (t.status === 'handed_off') body += planView(t.id, false);
  if (t.status === 'skipped' && String(t.sunday) > today()) body += `<button class="b sm ghost" data-to="unskip" data-id="${h(t.id)}">Bring it back</button>`;
  return `<section class="panel mt"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h3 style="margin:0">${h(day(t.sunday))}</h3><p class="meta" style="margin:2px 0 0">${h(kept(sub))}</p></div>${pills[t.status] || ''}</div>${body}</section>`;
}

CB.views[TAB] = () => REP ? vRep() : vOwner();

// ---------- Actions ----------
const err = x => toast(/[.]$/.test(x?.message || '') ? x.message : "We couldn't do that. Try again in a minute.");
async function rpc(name, args, done) { const x = await sb.rpc(name, args); if (x.error) { err(x.error); return false; } if (done) toast(done); return x.data == null || x.data === '' ? true : x.data; }
async function upload(files, kind) {
  const m = T.d?.mine; if (!m || !files.length) return;
  T.busy = kind; draw();
  for (const f of files) {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov' }[f.type];
    if (!ext) { toast('Use a photo (JPEG or PNG) or a video (MP4 or MOV).'); continue; }
    if (f.size > 200 * 1024 * 1024) { toast('Each clip can be up to 200 MB.'); continue; }
    const dims = await new Promise(res => { const u = URL.createObjectURL(f); const done = v => { URL.revokeObjectURL(u); res(v); };
      if (f.type.startsWith('video')) { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => done({ w: v.videoWidth, h: v.videoHeight, secs: v.duration }); v.onerror = () => done({}); v.src = u; }
      else { const i = new Image(); i.onload = () => done({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => done({}); i.src = u; } });
    if (dims.w && dims.h && dims.w > dims.h) { toast('That one is sideways. Takeover clips need to be vertical.'); continue; }
    if (kind === 'reel' && dims.secs > 90) { toast('A Reel can be up to 90 seconds.'); continue; }
    const id = crypto.randomUUID(), path = `${T.pid}/${m.id}/${id}.${ext}`;
    const up = await sb.storage.from('takeovers').upload(path, f, { contentType: f.type });
    if (up.error) { toast("That upload didn't go through. Try again."); continue; }
    const x = await sb.rpc('collabist_takeover_clip_add', { tid: m.id, c: { id, path, type: f.type.startsWith('video') ? 'video' : 'image', kind, w: dims.w || null, h: dims.h || null, secs: dims.secs || null } });
    if (x.error) { await sb.storage.from('takeovers').remove([path]); err(x.error); }
  }
  T.busy = ''; await reload();
}
async function act(a, el) {
  const id = el.dataset.id, val = k => document.getElementById(k)?.value.trim() ?? '';
  if (a === 'again') return reload();
  if (a === 'back') { T.pick = T.redo = T.note = T.edit = T.ask = null; return draw(); }
  if (a === 'planAsk') { T.ask = id; draw(); return document.getElementById('toAsk')?.focus({ preventScroll: true }); }
  if (a === 'edit') { T.edit = id; draw(); return document.getElementById('toIdea')?.focus({ preventScroll: true }); }
  if (a === 'pick') { T.pick = `${id}/${el.dataset.rep}`; draw(); return document.getElementById('toBrief')?.focus({ preventScroll: true }); }
  if (a === 'redo') { T.redo = id; draw(); return document.getElementById('toRedo')?.focus({ preventScroll: true }); }
  if (a === 'cnote') { T.note = id; draw(); return document.getElementById('toNote')?.focus({ preventScroll: true }); }
  if (T.busy) return;
  T.busy = id || 'x'; let ok = true;
  if (a === 'planOk' || a === 'planSend') { const n = a === 'planSend' ? val('toAsk') : null; if (a === 'planSend' && !n) { toast('Say what to change first.'); ok = false; } else { const x = await rpc('collabist_takeover_plan_answer', { tid: id, ok: a === 'planOk', note: n }, a === 'planOk' ? 'Thanks! The brand can see that.' : 'Sent. The brand gets your note.'); ok = !!x; if (x && typeof x === 'object') { T.plans[id] = x; T.ask = null; } } }
  else if (a === 'signup') ok = await rpc('collabist_takeover_signup', { tid: id, want: true, note: val('toIdea') || null }, "You're signed up.");
  else if (a === 'unsign') ok = await rpc('collabist_takeover_signup', { tid: id, want: false, note: null }, 'Your name is off that date.');
  else if (a === 'cnoteSave') ok = await rpc('collabist_takeover_clip_edit', { cid: T.note, caption: val('toNote'), sort: null }, 'Saved.');
  else if (a === 'crm') { const p = await rpc('collabist_takeover_clip_remove', { cid: id }); if (p && typeof p === 'string') await sb.storage.from('takeovers').remove([p]); ok = !!p; }
  else if (a === 'submit') { if (!confirm(`Send your clips to ${brandName()}? You can't change them after this unless they ask for a redo.`)) ok = false; else ok = await rpc('collabist_takeover_submit', { tid: T.d.mine.id }, 'Sent. Thank you!'); }
  else if (a === 'pickYes') ok = await rpc('collabist_takeover_pick', { tid: id, rep: el.dataset.rep, brief: val('toBrief') || null }, 'Picked. They get a note now.');
  else if (a === 'skip') { if (!confirm('Skip this month? A picked rep gets a note, and any clips they added are deleted.')) ok = false; else ok = await rpc('collabist_takeover_skip', { tid: id, skip: true }, 'Skipped.'); }
  else if (a === 'unskip') ok = await rpc('collabist_takeover_skip', { tid: id, skip: false }, 'Back on the calendar.');
  else if (a === 'ok') ok = await rpc('collabist_takeover_review', { cid: id, ok: true, note: null });
  else if (a === 'redoYes') { const n = val('toRedo'); if (!n) { toast('Say what to change first.'); ok = false; } else ok = await rpc('collabist_takeover_review', { cid: id, ok: false, note: n }, 'Sent. They get your note.'); }
  else if (a === 'okAll') ok = await rpc('collabist_takeover_approve_all', { tid: id }, 'Every clip is approved.');
  else if (a === 'hand') {
    const t = T.d.takeovers.find(x => x.id === id);
    if (!confirm(`Send ${stories(t.clips).length} Stories${reelOf(t.clips) ? ' and the Reel' : ''} to The Contentist for ${day(t.sunday)}? They're added as drafts, and nothing posts until you OK each one there.`)) ok = false;
    else { const x = await sb.functions.invoke('collabist-takeover-handoff', { body: { takeover_id: id } }); if (x.error) { let m = ''; try { m = (await x.error.context?.json())?.error || ''; } catch {} toast(m || "We couldn't send them. Try again in a minute."); ok = false; } else toast(x.data?.note || 'Sent to The Contentist.'); }
  }
  T.busy = ''; if (ok) T.pick = T.redo = T.note = T.edit = null; await reload();
}
async function settings(patch) { T.busy = 'set'; draw(); const x = await rpc('collabist_takeover_settings_save', { p: T.pid, s: patch }); if (x && typeof x === 'object') { const p = S.programs.find(q => q.id === T.pid); if (p) p.settings = { ...p.settings, takeovers: x }; } T.busy = ''; await reload(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b && S.tab === TAB) act(b.dataset.to, b); });
document.addEventListener('change', e => { if (S.tab !== TAB) return; const t = e.target;
  if (t.id === 'toStory') upload([...t.files], 'story'); else if (t.id === 'toReel') upload([...t.files], 'reel');
  else if (t.id === 'to_on') settings({ on: t.checked }); else if (t.id === 'to_reel') settings({ reel: t.checked });
  else if (t.dataset.grid) rpc('collabist_takeover_grid', { tid: t.dataset.grid, on_grid: t.checked }).then(reload);
  else if (t.id === 'toProg') { T.pid = t.value; T.d = null; draw(); reload(); } });
})();
