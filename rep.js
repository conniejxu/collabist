/* The Collabist: the rep's own page (rep.html). The same account, points, posts, and messages as the iPhone app.
   Every read and write here uses a table or function the app already uses; row level security decides what each rep sees.
   Messages and Updates come from messages.js and updates.js, shared with the brand dashboard. Dec 19, 2026. */
(() => {
const URL_ = 'https://bkrhwgffmqufqlpgsssj.supabase.co';
const KEY = 'sb_publishable_-LWGYK6tH8J8PkJgu-_YEw_-Fl0L4aG'; // publishable: safe in a web page
const sb = supabase.createClient(URL_, KEY, { auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true } });
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kept = s => String(s ?? ''); // tidy.js keeps the last words together
const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const day = d => new Date(String(d).slice(0, 10) + 'T12:00:00');
const fmt = d => { if (!d) return ''; const x = String(d).length > 10 ? new Date(d) : day(d); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const num = n => Number(n || 0).toLocaleString('en-US'), plural = (n, a, b = a + 's') => `${num(n)} ${n === 1 ? a : b}`;
const info = (what, text, title) => `<details class="tip"><summary aria-label="${h(what)}">i</summary><p>${title ? `<b class="tipT">${h(title)}</b>` : ''}${h(text)}</p></details>`;
const REVIEW_EMAILS = ['review.rep@thecollabist.app'];
const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

const S = { user: null, tab: 'home', brand: null, programs: [], members: [], reps: {}, dogs: [], me: null, priv: null, pets: [], mine: {}, subs: [], points: [], challenges: [], season: null, status: null, notes: [], offers: [], gifts: [], optins: [], lib: null, page: null, refs: null };
const CB = window.CB = { rep: true, views: {}, loaders: [], ready() { if (S.user && S.programs.length) Promise.all(CB.loaders.map(f => f().catch(() => {}))).then(() => ['messages', 'updates'].includes(S.tab) ? render() : renderChrome()); } };
// Find brands (brands.js). On once backend/drafts/brand-search-20261220 is live.
const BRAND_SEARCH = window.BRAND_SEARCH = true;
const GROUPS_ALL = [['Home', ['home', 'team']], ['Post', ['post', 'library', 'sent', 'takeover']], ['Rewards', ['points', 'code', 'page', 'history', 'invite']], ['Messages', ['messages', 'updates']], ['Me', ['profile', 'gifts', 'guide', 'season', ...(BRAND_SEARCH ? ['brands'] : []), 'notify', 'account']]];
const NAMES = { home: 'Home', team: 'Standings', post: 'Send a post', library: 'Library', sent: 'What you sent', takeover: 'Sunday Takeover', points: 'Points and tier', code: 'Code and link', page: 'Shop page', history: 'Rewards history', invite: 'Invite', messages: 'Messages', updates: 'Updates', profile: 'Profile and pets', gifts: 'Gifts', guide: 'How it works', season: 'Season and teams', brands: 'Find brands', notify: 'Notifications', account: 'Account' };
const TYPES = [['reel', 'A reel', 100], ['carousel', 'A carousel', 100], ['story', 'A Story', 10], ['comment_on_brand', "A comment on the brand's post", 5], ['share', 'A share', 10]];
const TNAME = { reel: 'Reel', carousel: 'Carousel', story: 'Story', comment_on_brand: 'Comment', share: 'Share', challenge: 'Challenge', content_reused: 'Your content was used', upload: 'Library upload', welcome: 'Welcome bonus', bonus: 'Bonus', referral: 'Invite' };

const prog = () => S.programs.find(p => p.id === S.brand), set = () => prog()?.settings || {}, brand = () => prog()?.name || 'your brand';
// A brand says whether its reps have pets (settings.pets). Missing: we guess, the same way the app and the gift form do (Dec 21).
const PET_SHOPS = ['7deaa58d-9f3a-4f2a-adc3-65c21cb272a1', '449a077f-4f27-4277-883a-072a24f97db2'];
const PET_WORDS = /\b(dogs?|cats?|pets?|pups?|pupp(y|ies)|kitt(en|y)s?|paws?|leash(es)?|collars?|harness(es)?)\b/i;
const hasPets = p => !p ? false : typeof p.settings?.pets === 'boolean' ? p.settings.pets : PET_SHOPS.includes(p.id) || [p.name, p.instagram_handle, p.settings?.about, p.settings?.storefront_url].some(x => x && PET_WORDS.test(x));
/** The brand on screen asks about pets. The rep has pets here when any brand they're on asks. */
const petsHere = () => hasPets(prog()), repPets = () => S.programs.some(hasPets);
const contact = () => set().contact_name || brand();
const pts = (k, d = 0) => set().points?.[k] ?? set().rules?.points?.[k] ?? d;
const repName = id => { const r = S.reps[id]; return r ? r.first_name + (r.last_initial ? ' ' + r.last_initial + '.' : '') : null; };
const progName = id => S.programs.find(p => p.id === id)?.name || '', inBrand = id => id === S.brand;
// A brand name that ends in a period ("Pet Co.") never gets a second one at the end of a sentence.
const oneDot = s => S.programs.reduce((x, p) => p.name.endsWith('.') ? x.replaceAll(p.name + '.', p.name).replaceAll(h(p.name) + '.', h(p.name)) : x, String(s));
function toast(m) { const t = $('#toast'); t.textContent = oneDot(m); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3600); }
const say = (e, d) => e?.code === 'P0001' || e?.hint === 'show' ? e.message : d || "That didn't save. Check your connection and try again.";
const ok = r => { if (r.error) throw r.error; return r.data; };
async function fn(name, body) { const r = await sb.functions.invoke(name, { body }); if (!r.error) { if (r.data?.error) throw { code: 'P0001', message: r.data.error }; return r.data; }
  let m = ''; try { m = (await r.error.context?.json())?.error || ''; } catch {} throw m ? { code: 'P0001', message: m } : r.error; }
async function copy(t, what) { try { await navigator.clipboard.writeText(t); toast(`${what} copied.`); } catch { prompt('Copy this:', t); } }
function ask(title, text, yes) { const d = document.createElement('dialog'); d.className = 'sheet'; d.setAttribute('aria-labelledby', 'askT');
  d.innerHTML = `<form method="dialog"><h3 id="askT">${h(title)}</h3><p class="meta">${h(oneDot(text))}</p><div class="row end"><button class="b ghost" value="">Cancel</button><button class="b" value="yes">${h(yes)}</button></div></form>`;
  document.body.appendChild(d); d.showModal(); return new Promise(r => d.addEventListener('close', () => { r(d.returnValue === 'yes'); d.remove(); })); }

/* ---------- photos: redrawn smaller, which also leaves out where they were taken ---------- */
async function jpeg(file, side, q) { const i = new Image(), src = URL.createObjectURL(file);
  try { i.src = src; await i.decode(); } catch { URL.revokeObjectURL(src); throw { code: 'P0001', message: "That photo didn't open. Try a JPEG or PNG." }; }
  const out = draw(i, i.naturalWidth, i.naturalHeight, side, q); const b = await out; URL.revokeObjectURL(src); return b; }
function draw(i, w, hh, side, q) { const k = Math.min(1, side / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
  return new Promise((r, no) => c.toBlob(b => b ? r(b) : no({ code: 'P0001', message: "That photo didn't save. Try another one." }), 'image/jpeg', q)); }
async function pagePhoto(file) { const path = `${S.user.id}/${crypto.randomUUID()}.jpg`, b = await jpeg(file, 1400, .82);
  ok(await sb.storage.from('rep-pages').upload(path, b, { contentType: 'image/jpeg', upsert: true })); return sb.storage.from('rep-pages').getPublicUrl(path).data.publicUrl; }

/* ---------- sign in ---------- */
function bare() { $('#tabs').hidden = $('#subtabs').hidden = $('#side').hidden = true; $('#side').innerHTML = $('#subtabs').innerHTML = $('#topRight').innerHTML = ''; $('#shell').classList.remove('hasSide'); $('#acct').textContent = 'For reps'; }
const APPLE = '<button type="button" class="b" id="apple" style="width:100%;background:#000;border-color:#000;color:#fff">Sign in with Apple</button>';
function signInView(msg) {
  S.user = null; bare(); const em = store.get('collabist-rep-email');
  $('#view').innerHTML = `<div class="signin panel"><span class="eyebrow">For reps</span><h2>Welcome <em>back</em></h2><p class="lead">Sign in with the email you applied with. It's the same account as the iPhone app.</p>
  <form id="pw"><label>Email<input id="em" type="email" autocomplete="username" required value="${h(em)}"></label><label>Password<input id="pass" type="password" autocomplete="current-password"></label>
    <div class="row"><button class="b">Sign in</button><button type="button" class="b ghost" id="sendCode">Email a code</button></div></form>
  <form id="cf" class="mt" hidden><label>Code from the email<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></label><button class="b">Sign in with the code</button></form>
  <p class="meta mt" id="msg" role="alert">${h(msg || '')}</p><p class="meta mt">No password yet? Get a code by email. You can set a password once you're in.</p>
  <hr>${APPLE}<p class="meta mt">Do you run the brand? <a href="index.html">Open the brand dashboard</a></p></div>`;
  const msgTo = t => { $('#msg').textContent = t; }, email = () => { const v = $('#em').value.trim().toLowerCase(); store.set('collabist-rep-email', v); return v; };
  $('#pw').onsubmit = async e => { e.preventDefault(); if (!$('#pass').value) return msgTo('Type your password, or get a code by email.');
    const { error } = await sb.auth.signInWithPassword({ email: email(), password: $('#pass').value }); if (error) msgTo("That email and password don't match. Try again, or get a code by email."); };
  $('#sendCode').onclick = async () => { if (!$('#em').reportValidity()) return; const em = email();
    const { error } = REVIEW_EMAILS.includes(em) ? {} : await sb.auth.signInWithOtp({ email: em, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
    msgTo(error ? error.message : 'Check your email and type the code here.'); if (!error) { $('#cf').hidden = false; $('#sendCode').textContent = 'Send a new code'; $('#code').focus(); } };
  $('#cf').onsubmit = async e => { e.preventDefault(); const em = email(), code = $('#code').value.trim(); let error;
    if (REVIEW_EMAILS.includes(em)) { const r = await sb.functions.invoke('collabist-review-login', { body: { email: em, code } }); error = r.error || (r.data?.token_hash ? (await sb.auth.verifyOtp({ token_hash: r.data.token_hash, type: 'magiclink' })).error : true); }
    else ({ error } = await sb.auth.verifyOtp({ email: em, token: code, type: 'email' }));
    if (error) msgTo("That code didn't work. Check it, or send a new one."); };
  $('#apple').onclick = async () => { const { error } = await sb.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: location.origin + location.pathname } }); if (error) msgTo(error.message); };
}
async function signOut() { await sb.auth.signOut({ scope: 'local' }); signInView(); }

/* ---------- load ---------- */
const OPEN = ['active', 'paused', 'away'];
async function load() {
  const uid = S.user.id;
  const [pr, ad, me, pv, pets, mem] = await Promise.all([
    sb.from('programs').select('id,account_id,name,instagram_handle,settings').order('name'), sb.from('account_admins').select('account_id').eq('user_id', uid),
    sb.from('reps').select('*').eq('id', uid).maybeSingle(), sb.from('rep_private').select('*').eq('rep_id', uid).maybeSingle(),
    sb.from('dogs').select('*').eq('rep_id', uid).order('name'), sb.from('memberships').select('*').eq('rep_id', uid)]);
  for (const r of [pr, me, pv, pets, mem]) ok(r);
  S.owner = (ad.data || []).length > 0; S.me = me.data; S.priv = pv.data; S.pets = pets.data || [];
  S.mine = Object.fromEntries(mem.data.filter(m => OPEN.includes(m.status)).map(m => [m.program_id, m]));
  S.programs = pr.data.filter(p => S.mine[p.id] && p.settings?.kind !== 'app_referral');
  NAMES.profile = repPets() ? 'Profile and pets' : 'Profile';
  if (S.owner && !S.programs.length) { location.replace('index.html?brand=1'); return false; }
  if (!S.me) { newRepView(); return false; }
  if (!S.programs.length) { await waitingView(); return false; }
  const want = S.brand || store.get('collabist-rep-brand'); S.brand = S.programs.some(p => p.id === want) ? want : S.programs[0].id;
  await loadBrand(); return true;
}
async function loadBrand() {
  const uid = S.user.id, p = S.brand, q = (t, c) => sb.from(t).select(c).eq('program_id', p);
  const [sea, mem, pt, subs, ch, st, wk, notes, offers, gifts, po] = await Promise.all([
    q('seasons', 'name,ends_on,renew_by').order('starts_on', { ascending: false }).limit(1), q('memberships', 'rep_id,program_id,status').in('status', OPEN),
    q('rep_points', '*'), q('submissions', '*').eq('rep_id', uid).order('created_at', { ascending: false }).limit(100),
    q('challenges', 'id,program_id,title,brief,points,due_on,status,kind,product,requirements,questions').eq('status', 'open').order('due_on', { ascending: true }),
    sb.rpc('rep_status', { p }), sb.rpc('collabist_rep_of_week', { p }), sb.from('notifications').select('id,kind,body,read,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(30),
    sb.rpc('collabist_optin_offers'), sb.rpc('collabist_my_gifts'), sb.rpc('my_gift_offers')]);
  if (p !== S.brand) return;
  for (const r of [mem, pt, subs, ch]) ok(r);
  S.season = sea.data?.[0] || null; S.members = mem.data; S.points = pt.data; S.subs = subs.data.filter(s => s.status !== 'removed'); S.challenges = ch.data;
  S.status = st.error ? null : st.data; S.week = (wk.data || []).find(w => (w.status || 'live') === 'live') || null; S.notes = notes.data || [];
  S.offers = (offers.data || []).filter(o => !o.member && o.optin); if (gifts.error) S.giftErr = true; else { S.giftErr = false; S.gifts = gifts.data || []; } S.gifts = S.gifts || []; S.partner = (po.data || []).filter(x => x.program_id === p);
  const ids = S.members.map(m => m.rep_id);
  const [reps, dogs, opt] = await Promise.all([ids.length ? sb.from('reps').select('id,first_name,last_initial,handle,photo_path').in('id', ids) : { data: [] }, ids.length ? sb.from('dogs').select('rep_id,name,breed').in('rep_id', ids).order('name') : { data: [] }, sb.from('rep_optins').select('program_id,terms_version,committed_at').eq('rep_id', uid)]);
  S.reps = Object.fromEntries((reps.data || []).map(r => [r.id, r])); S.dogs = dogs.data || []; S.optins = opt.data || [];
  S.lib = S.page = S.refs = S.pay = null; S.draft = null;
  await Promise.all(CB.loaders.map(f => f().catch(() => {})));
}
async function reload(msg) { try { await loadBrand(); render(); } catch { } if (msg) toast(msg); }

function newRepView() {
  bare(); topRight();
  $('#view').innerHTML = `<div class="signin panel"><span class="eyebrow">For reps</span><h2>Nice to <em>meet you</em></h2><p class="lead">Your brand sees your first name and Instagram handle. If you were invited, your team opens right after this.</p>
  <form id="newRep"><div class="f2"><label>First name<input name="first" required maxlength="40" autocomplete="given-name"></label><label>Last initial<input name="last" maxlength="1" autocomplete="off"></label></div>
  <label>Instagram handle<input name="handle" maxlength="40" autocapitalize="none" placeholder="@yourpet"></label><button class="b">Continue</button><p class="meta perr" role="alert"></p></form>
  <p class="meta mt">Here to run a brand? <a href="index.html?brand=1">Open the brand side</a></p></div>`;
  $('#newRep').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target), uid = S.user.id, b = e.target.querySelector('button'); b.disabled = true;
    try { ok(await sb.from('reps').upsert({ id: uid, first_name: f.get('first').trim(), last_initial: f.get('last').trim() || null, handle: f.get('handle').trim() || null }, { onConflict: 'id', ignoreDuplicates: true }));
      ok(await sb.from('rep_private').upsert({ rep_id: uid, email: S.user.email }, { onConflict: 'rep_id', ignoreDuplicates: true })); await go(); }
    catch (x) { b.disabled = false; e.target.querySelector('.perr').textContent = say(x); } };
}
async function waitingView() {
  bare(); topRight(); const [a, d] = await Promise.all([sb.from('applications').select('program_id,status,created_at').eq('user_id', S.user.id).order('created_at', { ascending: false }), sb.from('brand_directory').select('*').order('name')]);
  const apps = a.data || [], dir = d.data || [], nm = id => dir.find(x => x.id === id)?.name || 'the brand', st = apps.map(x => x.status);
  const wait = apps.filter(x => ['new', 'waitlist'].includes(x.status)), had = new Set(apps.map(x => x.program_id));
  const free = dir.filter(x => !had.has(x.id));
  $('#view').innerHTML = `<div class="empty"><h2>${wait.length ? "You're on <em>the list</em>" : apps.length ? 'No open <em>team</em>' : 'Find your <em>team</em>'}</h2>
  <p>${h(wait.length ? `${wait.map(x => nm(x.program_id)).join(' and ')} has your application. This page opens as soon as you're approved.` : st.includes('declined') ? "Your application wasn't picked this time. You can apply to another brand here." : "This email isn't on a team yet. Signed up with another email? Sign out and use that one.")}</p>
  ${free.length ? `<form id="applyTo" class="narrow"><label>Apply to a brand<select name="p" required><option value="">Choose a brand</option>${free.map(x => `<option value="${h(x.id)}">${h(x.name)}</option>`).join('')}</select></label><button class="b">Send my application</button></form>` : ''}
  <p class="row mid mt"><button class="b ghost" data-go="check">Check again</button><button class="b ghost" data-go="out">Sign out</button></p><p class="meta">Here to run a brand? <a href="index.html?brand=1">Open the brand side</a></p></div>`;
  const f = $('#applyTo'); if (f) f.onsubmit = async e => { e.preventDefault(); const me = S.me; try { ok(await sb.from('applications').insert({ program_id: f.p.value, email: S.user.email, name: me.first_name + (me.last_initial ? ` ${me.last_initial}.` : ''), answers: { handle: me.handle || '' } })); toast('Application sent.'); waitingView(); } catch (x) { toast(say(x)); } };
  clearTimeout(waitingView.t); waitingView.t = setTimeout(() => { if (S.user && !S.programs.length && !document.hidden && !document.activeElement?.closest('#applyTo')) go(); }, 30000);
}

/* ---------- chrome ---------- */
const ICONS = { Home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', Post: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>', Rewards: '<path d="M12 4l2.3 4.9 5.2.7-3.8 3.7.9 5.3L12 16l-4.6 2.6.9-5.3-3.8-3.7 5.2-.7z"/>',
  Messages: '<path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16h-6l-4.5 3.5V16H7a2.5 2.5 0 0 1-2.5-2.5z"/>', Me: '<circle cx="12" cy="8.5" r="3.7"/><path d="M5 19.5c.8-3.4 3.5-5.2 7-5.2s6.2 1.8 7 5.2"/>' };
const icon = l => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[l]}</svg>`;
const cnt = n => n ? ` <span class="cnt" aria-label="${n} new">${n}</span>` : '';
// An offered gift past its pick-by date has ended, even before the server marks it.
const giftEnded = g => g.status === 'expired' || (g.status === 'offered' && !!g.rules?.pick_by && Date.parse(g.rules.pick_by) <= Date.now());
const giftOpen = g => g.status === 'offered' && !giftEnded(g);
const pickByTxt = g => giftOpen(g) && g.rules?.pick_by ? 'Pick by ' + new Date(g.rules.pick_by).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
const giftsOpen = () => S.gifts.filter(giftOpen).length;
const count = k => k === 'messages' ? S.msgUnread || 0 : k === 'updates' ? S.updUnread || 0 : k === 'gifts' ? giftsOpen() : k === 'notify' ? S.notes.filter(n => !n.read).length : k === 'guide' ? (guide(prog()) && !accepted(prog()) ? 1 : 0) : 0;
const brandSel = c => S.programs.length > 1 ? `<label class="mchip ${c}"><span class="sr">Brand</span><select data-nav="brand">${S.programs.map(p => `<option value="${p.id}" ${p.id === S.brand ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>` : '';
function topRight(full) { $('#topRight').innerHTML = `${full ? `<span id="brandBox">${brandSel('')}</span>` : ''}<details class="more"><summary aria-label="More"><svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg></summary><div class="menu">${S.owner ? '<a href="index.html">Brand dashboard</a><hr>' : ''}<button type="button" data-go="out">Sign out</button></div></details>`; }
function renderChrome() {
  // Takeover tab shows only when takeovers.js says this rep can see it (Dec 25, 2026).
  const GROUPS = GROUPS_ALL.map(([l, ks]) => [l, ks.filter(k => k !== 'takeover' || (CB.takeoverVisible && CB.takeoverVisible()))]);
  const g = GROUPS.find(([, k]) => k.includes(S.tab)) || GROUPS[0], one = k => `<button data-tab="${k}" aria-current="${S.tab === k}">${NAMES[k]}${cnt(count(k))}</button>`;
  $('#tabs').hidden = $('#subtabs').hidden = $('#side').hidden = false; $('#shell').classList.add('hasSide');
  $('#tabs').innerHTML = GROUPS.map(([l, ks]) => `<button data-tab="${ks[0]}" aria-current="${g[0] === l}">${icon(l)}<span class="lbl">${l}</span>${cnt(ks.reduce((n, k) => n + count(k), 0))}</button>`).join('');
  $('#subtabs').innerHTML = brandSel('mobBrand') + `<label class="mchip subpick"><span class="sr">Page in ${g[0]}</span><select data-nav="tab">${g[1].map(k => `<option value="${k}" ${k === S.tab ? 'selected' : ''}>${NAMES[k]}${count(k) ? ` (${count(k)})` : ''}</option>`).join('')}</select></label>`;
  $('#side').innerHTML = `<p class="sideh">${g[0]}</p>` + g[1].map(one).join(''); topRight(true);
  $('#acct').textContent = S.programs.length > 1 ? 'Rep page' : `${brand()} rep`;
}
function render() { if (!S.user || !S.programs.length) return; renderChrome(); const v = { home: vHome, team: vTeam, post: vPost, library: vLibrary, sent: vSent, points: vPoints, code: vCode, page: vPage, history: vHistory, invite: vInvite, profile: vProfile, gifts: vGifts, guide: vGuide, season: vSeason, notify: vNotify, account: vAccount, ...CB.views }[S.tab]; $('#view').innerHTML = oneDot(v ? v() : loading); after(); maybeAsk(); }
function goTab(k) { S.tab = k; store.set('collabist-rep-tab', k); render(); scrollTo(0, 0); }
const loading = '<p class="lead">Loading…</p>';
function after() { const l = { library: loadLib, page: loadPage, history: loadPay, invite: loadRefs }[S.tab]; if (l) l(); if (S.tab === 'notify' && S.notes.some(n => !n.read)) sb.from('notifications').update({ read: true }).eq('user_id', S.user.id).eq('read', false).then(r => { if (!r.error) { S.notes.forEach(n => n.read = true); renderChrome(); } }); }

/* ---------- home ---------- */
const due = d => { if (!d) return 'No due date'; const n = Math.round((day(d) - day(today())) / 864e5); return n < 0 ? 'Overdue' : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : n < 7 ? `Due in ${n} days` : `Due ${fmt(d)}`; };
const isSurvey = c => ['survey', 'product_test'].includes(c.kind) && (c.questions || []).length > 0;
const todo = () => S.challenges.filter(c => c.kind !== 'app' && !S.subs.some(s => s.challenge_id === c.id && ['pending', 'approved'].includes(s.status)));
const myRank = () => { const a = board(); return a.findIndex(x => x.id === S.user.id) + 1; };
const board = () => S.members.filter(m => S.reps[m.rep_id]).map(m => { const p = S.points.find(x => x.rep_id === m.rep_id); return { id: m.rep_id, points: p?.points || 0, posts: p?.posts || 0 }; }).sort((a, b) => b.points - a.points || repName(a.id).localeCompare(repName(b.id)));
const myPts = () => S.points.find(p => p.rep_id === S.user.id)?.points || 0;
const chRow = c => `<li><div class="grow"><div class="who">${h(c.title)}</div><div class="meta">${h(due(c.due_on))} · ${plural(c.points, 'point')}</div></div><button class="b sm" data-go="${isSurvey(c) ? 'survey' : 'forCh'}" data-id="${c.id}">${isSurvey(c) ? 'Answer' : 'Open'}</button></li>`;
/* ---------- sharing nudge (Jan 1, 2027): the same card and sheet as ContentSharing.swift in the app ---------- */
// Shown only when the rep's choice has loaded and is off. "Not now" hides it for 14 days on this browser.
const SHARE_SNOOZE = 'collabist-sharing-snooze', SHARE_DAYS = 14;
const TAKEOVER_TIP = "On the first Sunday of each month, one rep shares their day on the brand's Instagram Stories. The brand reviews every clip first and posts them from its own account, so no one shares a login.";
const UNLOCKS = [
  ['repost', 'Your posts on their page', 'Your brands can share the posts you make for them on their own accounts.'],
  ['sun', 'Sunday Takeovers', "You can sign up to take over a brand's Stories for a Sunday and earn points if you're picked."],
  ['star', 'Your reviews, featured', 'Your brands can feature the product reviews you write for their shop.']];
const UICON = { repost: '<path d="M4 7h10l-3-3M16 13H6l3 3"/>', sun: '<circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>', star: '<path d="M10 3l2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.8 5.8 16l.8-4.7L3.2 8l4.7-.7z"/>' };
const uicon = k => `<span class="uico" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${UICON[k]}</svg></span>`;
const shareSnoozed = () => Date.now() < (+store.get(SHARE_SNOOZE) || 0);
// Jan 1, 2027 (later): the agreement page asks first, so the card and pop-up wait until every brand's agreement is accepted.
const shareReady = () => !!S.priv && !S.priv.content_consent && S.programs.every(p => accepted(p));
const SHARE_BODY = () => kept(`Turn on sharing so ${brand()} can share what you make, feature your reviews, and pick you for a Sunday Takeover.`);
const askedKey = () => 'collabist-sharing-asked.' + (S.user?.id || '');
async function saveConsent() { const at = new Date().toISOString(), r = await sb.from('rep_private').update({ content_consent: true, consent_at: at }).eq('rep_id', S.user.id);
  if (r.error) return false; Object.assign(S.priv, { content_consent: true, consent_at: at }); if (S.form) S.form.consent = true; store.set(askedKey(), '1'); return true; }
/* The one-time pop-up for reps who already accepted and still have sharing off: on Home, once nothing else is open. */
let askTried = false;
async function maybeAsk() {
  if (askTried || S.tab !== 'home' || !shareReady() || store.get(askedKey())) return; askTried = true;
  await new Promise(r => setTimeout(r, 1500));
  for (let i = 0; i < 40 && document.querySelector('dialog[open]'); i++) await new Promise(r => setTimeout(r, 1500));
  if (S.tab !== 'home' || !shareReady() || document.querySelector('dialog[open]')) { askTried = false; return; }
  store.set(askedKey(), '1');
  const d = document.createElement('dialog'); d.className = 'sheet shareAsk'; d.setAttribute('aria-labelledby', 'shareAskT');
  d.innerHTML = `<form method="dialog">${uicon('repost')}<span class="eyebrow">Sharing</span><h3 id="shareAskT">Let your brands <em>share your posts</em></h3><p class="meta">${h(SHARE_BODY())}</p>
  <p class="shareErr" role="alert" hidden>${kept("Couldn't save. Check your connection and try again.")}</p><button type="button" class="b wide" data-askon>Turn on sharing</button>
  <button class="b ghost wide" value="later">Not now</button><p class="meta small">${kept('You can turn it off anytime in Edit profile.')}</p></form>`;
  d.querySelector('[data-askon]').onclick = async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Turning on'; d.querySelector('.shareErr').hidden = true;
    if (!await saveConsent()) { b.disabled = false; b.textContent = 'Turn on sharing'; d.querySelector('.shareErr').hidden = false; return; }
    await Promise.all(CB.loaders.map(f => f().catch(() => {}))); d.close(); render(); shareSheet(); };
  d.addEventListener('close', () => { if (d.returnValue === 'later') store.set(SHARE_SNOOZE, String(Date.now() + SHARE_DAYS * 864e5)); d.remove(); if (d.returnValue === 'later') render(); });
  document.body.appendChild(d); d.showModal();
}
function shareCard() {
  if (!shareReady() || shareSnoozed()) return '';
  return `<section class="panel mb shareCard" aria-labelledby="shareH"><div class="row sp"><span class="eyebrow">Sharing</span><button type="button" class="notnow" data-go="shareLater">Not now</button></div>
  <h3 id="shareH">Let your brands <em>share your posts</em></h3><p class="meta">${h(SHARE_BODY())}</p>
  ${S.shareErr ? `<p class="shareErr" role="alert">${kept("Couldn't save. Check your connection and try again.")}</p>` : ''}<button type="button" class="b" data-go="shareOn">Turn on sharing</button><p class="meta small">${kept('You can turn it off anytime in Edit profile.')}</p></section>`;
}
async function shareOn(t) {
  t.disabled = true; t.textContent = 'Turning on'; S.shareErr = false;
  if (!await saveConsent()) { S.shareErr = true; return render(); }
  await Promise.all(CB.loaders.map(f => f().catch(() => {}))); // takeovers.js shows the Sunday Takeover tab once sharing is on
  render(); shareSheet();
}
function shareSheet() {
  const d = document.createElement('dialog'); d.className = 'sheet shareSheet'; d.setAttribute('aria-labelledby', 'shareOnT');
  const canTakeover = CB.takeoverVisible && CB.takeoverVisible();
  d.innerHTML = `<form method="dialog"><svg class="shareTick" viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fffdfb" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <h3 id="shareOnT">Sharing <em>is on</em></h3><p class="meta">${kept("Here's what it opens up for you.")}</p>
  <ul class="unlocks">${UNLOCKS.map(([k, ti, li]) => `<li>${uicon(k)}<div><div class="who">${h(ti)}${ti === 'Sunday Takeovers' ? info('What is a Sunday Takeover?', TAKEOVER_TIP, 'Sunday Takeover') : ''}</div><p class="meta">${h(kept(li))}</p></div></li>`).join('')}</ul>
  ${canTakeover ? '<button type="button" class="b wide" data-sharego="takeover">See Sunday Takeover dates</button>' : ''}
  <p class="meta small">${kept('You can turn sharing off anytime in Edit profile.')}</p><div class="row end"><button class="b ghost" value="">Done</button></div></form>`;
  d.addEventListener('click', e => { if (e.target.closest('[data-sharego]')) { d.close(); goTab('takeover'); } });
  document.body.appendChild(d); d.showModal(); d.addEventListener('close', () => d.remove());
}
function vHome() {
  const st = S.status, t = todo(), g = S.gifts.filter(giftOpen), gd = guide(prog()), m = st?.month;
  const ships = S.gifts.filter(x => x.status !== 'offered' && !giftEnded(x) && x.program_id === S.brand && (x.tracking_url || x.order_name));
  return `<h2>Hi, <em>${h(S.me.first_name)}</em></h2><p class="lead">${h(S.season ? `${S.season.name} with ${brand()}, through ${fmt(S.season.ends_on)}.` : `Your ${brand()} page.`)}</p>
  ${g.map(x => `<section class="panel brief mb"><h3>A gift from <em>${h(x.brand)}</em></h3><p>Pick what you'd like and tell us where to send it.${pickByTxt(x) ? ` <b>${h(pickByTxt(x))}.</b>` : ''}</p><a class="b" href="gift.html">Choose your gift</a></section>`).join('')}
  ${CB.kitCard ? CB.kitCard() : ''}
  ${CB.dropsCard ? CB.dropsCard() : ''}
  ${CB.checkinCard ? CB.checkinCard() : ''}
  ${gd && !accepted(prog()) ? `<section class="panel mb"><h3>How the program <em>works</em></h3><p class="meta">See how ${h(brand())} counts points, rewards, and codes, then tap I accept.</p><button class="b" data-tab="guide">Read and accept</button></section>` : ''}
  ${shareCard()}
  <div class="kpis"><div class="kpi"><b>${num(myPts())}</b><span>points this season</span></div>${st ? `<div class="kpi"><b>${h(st.tier)}</b><span>${st.next_tier ? `${num(st.points_to_next)} points to ${h(st.next_tier)}` : 'your tier, the top one'}</span></div>` : ''}${myRank() ? `<div class="kpi"><b>#${myRank()}</b><span>of ${plural(S.members.length, 'rep')} on the team</span></div>` : ''}</div>
  <div class="grid2"><section class="panel"><h3>What's <em>next</em></h3>${t.length ? `<ul class="list">${t.map(chRow).join('')}</ul>` : `<p class="meta">No open challenges right now. New ones from ${h(brand())} show up here.</p>`}<button class="b ghost mt" data-tab="post">Send a post</button></section>
  <section class="panel"><h3>This <em>month</em></h3>${m ? `<ul class="list"><li><span>${m.unlocked ? 'Credit unlocked' : 'Post once to unlock credit'}</span><b class="who">${m.unlocked ? '✓' : ''}</b></li><li><span>Reels and carousels</span><b class="who">${num(m.posts)}</b></li><li><span>Stories, shares, and comments</span><b class="who">${num(m.low_used)} of ${num(m.low_cap)}</b></li></ul>` : '<p class="meta">Your month shows up here once your numbers are ready.</p>'}</section>
  ${CB.appsCard ? CB.appsCard() : ''}
  ${S.week ? `<section class="panel"><h3>Rep of the <em>week</em></h3><p class="who">${h(S.week.first_name)}${S.week.last_initial ? ' ' + h(S.week.last_initial) + '.' : ''}${S.week.dog && petsHere() ? ` and ${h(S.week.dog)}` : ''}</p><p class="meta">${plural(S.week.points, 'point')} from ${plural(S.week.posts, 'post')} last week</p>${S.week.note ? `<p data-raw>${h(S.week.note)}</p>` : ''}</section>` : ''}
  ${ships.length ? `<section class="panel"><h3>On the <em>way</em></h3><ul class="list">${ships.slice(0, 3).map(x => `<li><span>${h(x.order_name ? 'Order ' + x.order_name : x.brand)}</span>${/^https:/.test(x.tracking_url || '') ? `<a href="${h(x.tracking_url)}" target="_blank" rel="noopener">Track it</a>` : '<span class="meta">Being packed</span>'}</li>`).join('')}</ul></section>` : ''}
  ${S.offers.map(o => `<section class="panel"><h3>Join <em>${h(o.brand)}</em> too</h3><p class="meta">${h(o.optin.intro || `${o.brand} has a team open to you.`)}</p><button class="b" data-tab="season">See the team</button></section>`).join('')}</div>`;
}
function vTeam() { const b = board(), top = Math.max(1, b[0]?.points || 1);
  return `<h2>Team <em>standings</em></h2><p class="lead">Approved points for ${h(S.season?.name || 'this season')}. They start fresh each season.</p><section class="panel"><ul class="list rank">${b.map((x, i) => `<li${x.id === S.user.id ? ' class="me"' : ''}><b class="pos">${i + 1}</b><div class="grow"><div class="who">${h(repName(x.id))}${x.id === S.user.id ? ' (you)' : ''}</div><div class="meta two">${[petsHere() ? S.dogs.filter(d => d.rep_id === x.id).map(d => d.name).join(' and ') : '', S.reps[x.id].handle && '@' + S.reps[x.id].handle.replace(/^@/, '')].filter(Boolean).map(v => `<span>${h(v)}</span>`).join('')}</div><div class="track"><div class="fill" style="width:${Math.max(0, 100 * x.points / top)}%"></div></div></div><div class="num"><b class="who">${num(x.points)}</b><div class="meta">${plural(x.posts, 'post')}</div></div></li>`).join('')}</ul></section>`; }

/* ---------- post ---------- */
const CH_TYPES = ['reel', 'carousel', 'story'];
/** Dec 28: the challenge a sent post counts for, including ones the server matched. */
const chName = id => id ? (S.challenges.find(c => c.id === id)?.title || '') : '';
function vPost() {
  // Dec 28: stories count toward challenges too. Like the app, a post starts on the challenge the rep opened, else the next one open; "Match it for me" leaves it to the server's auto-match.
  const d = S.draft ||= { type: 'reel', ch: null, link: '' }, big = CH_TYPES.includes(d.type), shot = ['story', 'share'].includes(d.type), open = todo().filter(c => !isSurvey(c)), sv = todo().filter(isSurvey);
  if (d.ch == null || (d.ch && !open.some(x => x.id === d.ch))) d.ch = open[0]?.id || '';
  const c = open.find(x => x.id === d.ch);
  return `<h2>Send a <em>post</em></h2><p class="lead">Add your link and ${h(brand())} reviews it. Points count once it's approved.</p>
  <div class="grid2"><section class="panel"><form id="postForm"><label>What did you post?<select name="type">${TYPES.map(([k, l, p]) => `<option value="${k}" ${d.type === k ? 'selected' : ''}>${h(l)} · ${plural(pts(k, p), 'point')}</option>`).join('')}</select></label>
  ${big && open.length ? `<label>Is it for a challenge?<select name="ch"><option value="" ${d.ch ? '' : 'selected'}>Match it for me</option>${open.map(x => `<option value="${x.id}" ${x.id === d.ch ? 'selected' : ''}>${h(x.title)}</option>`).join('')}</select></label>` : ''}
  ${big && c ? `<div class="note"><p class="who">${h(c.title)}</p>${c.brief ? `<p>${h(c.brief)}</p>` : ''}${(c.requirements || []).length ? `<ul>${c.requirements.map(r => `<li>${h(typeof r === 'string' ? r : r.text || '')}</li>`).join('')}</ul>` : ''}<p class="meta">${h(due(c.due_on))}. Worth ${plural(c.points, 'more point', 'more points')} when it's approved.</p></div>` : ''}
  <label>${shot ? 'Link (or add a screenshot below)' : 'Link to the post'}<input name="link" inputmode="url" autocapitalize="none" value="${h(d.link)}" placeholder="https://www.instagram.com/…"></label>
  ${shot ? `<label>Screenshot<input type="file" name="shot" accept="image/*"></label>` : ''}<button class="b">Send for approval</button><p class="meta perr" role="alert"></p></form></section>
  <section class="panel"><h3>Make it <em>count</em></h3><ul class="plain">${prog().instagram_handle ? `<li>Tag @${h(prog().instagram_handle.replace(/^@/, ''))} in your caption.</li>` : ''}<li>Use the link to the post, not your profile.</li><li>For a Story, a screenshot works.</li><li>Say it's a gift or a partnership when it is.</li></ul></section>
  ${sv.length ? `<section class="panel"><h3>Questions for <em>you</em></h3><ul class="list">${sv.map(chRow).join('')}</ul></section>` : ''}</div>`;
}
async function sendPost(f) {
  const d = S.draft, err = f.querySelector('.perr'), b = f.querySelector('button'), file = f.shot?.files[0]; let link = f.link.value.trim(); err.textContent = '';
  if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
  if (!link && !file) return err.textContent = f.shot ? 'Add your link or a screenshot.' : 'Add the link to your post.';
  if (link) try { const u = new URL(link); if (!u.hostname.includes('.')) throw 0; if (/(^|\.)instagram\.com$/.test(u.hostname) && u.pathname.split('/').filter(Boolean).length < 2 && d.type !== 'share') return err.textContent = "That's a profile link. Open the post, tap Share, and copy its link."; } catch { return err.textContent = "That link doesn't look right. Copy it from the post and paste it here."; }
  b.disabled = true; b.textContent = 'Sending…'; let path = null;
  try { if (file) { const img = await jpeg(file, 1600, .8); path = `${S.brand}/${S.user.id}/${crypto.randomUUID()}.jpg`; ok(await sb.storage.from('proofs').upload(path, img, { contentType: 'image/jpeg' })); }
    const big = CH_TYPES.includes(d.type); ok(await sb.from('submissions').insert({ rep_id: S.user.id, program_id: S.brand, type: d.type, link: link || null, points: pts(d.type, TYPES.find(t => t[0] === d.type)[2]), proof_path: path, challenge_id: big && d.ch || null, status: 'pending', source: 'rep' }));
    S.draft = null; S.tab = 'sent'; await reload(`Sent to ${brand()}.`); }
  catch (x) { if (path) sb.storage.from('proofs').remove([path]); b.disabled = false; b.textContent = 'Send for approval'; err.textContent = say(x, "That didn't send. Check your connection and try again."); }
}
const STAT = { pending: ['Waiting for approval', ''], approved: ['Approved', 'ok'], rejected: ['Not approved', 'warn'] };
function vSent() { return `<h2>What you <em>sent</em></h2><p class="lead">Everything you've sent ${h(brand())}, newest first.</p>${S.subs.length ? `<section class="panel"><ul class="list">${S.subs.map(s => { const [l, c] = STAT[s.status] || [s.status, '']; return `<li><div class="grow"><div class="who">${h(TNAME[s.type] || 'Post')}${chName(s.challenge_id) ? ' · ' + h(chName(s.challenge_id)) : ''}</div><div class="meta">${h(fmt(s.posted_on || s.created_at))} · ${plural(s.points, 'point')}${/^https:/.test(s.link || '') ? ` · <a href="${h(s.link)}" target="_blank" rel="noopener">Open</a>` : ''}</div>${s.status === 'rejected' && s.review_note ? `<div class="meta">${h(contact())}: <span data-raw>${h(s.review_note)}</span></div>` : ''}</div><div class="row"><span class="pill ${c}">${h(l)}</span>${s.source === 'rep' && s.status === 'pending' ? `<button class="b sm ghost" data-go="unsend" data-id="${s.id}">Remove</button>` : ''}</div></li>`; }).join('')}</ul></section>` : `<div class="empty"><h2>Nothing <em>yet</em></h2><p>Your posts and their points show up here.</p><button class="b" data-tab="post">Send a post</button></div>`}`; }
function survey(id) {
  const c = S.challenges.find(x => x.id === id); if (!c) return; const d = document.createElement('dialog'); d.className = 'sheet wide';
  const field = q => { const n = `q_${q.id}`, o = q.options || []; if (q.type === 'scale') { const lo = q.max === 10 ? 0 : 1, l = []; for (let i = lo; i <= (q.max || 5); i++) l.push(i); return `<div class="scale">${l.map(i => `<label><input type="radio" name="${h(n)}" value="${i}"><span>${i}</span></label>`).join('')}</div>${o.length === 2 ? `<div class="row sp meta"><span>${h(o[0])}</span><span>${h(o[1])}</span></div>` : ''}`; }
    if (q.type === 'single' || q.type === 'multi') return o.map(x => `<label class="opt"><input type="${q.type === 'single' ? 'radio' : 'checkbox'}" name="${h(n)}" value="${h(x)}">${h(x)}</label>`).join(''); return `<textarea name="${h(n)}" aria-label="${h(q.text)}" maxlength="2000"></textarea>`; };
  d.innerHTML = `<form><h3>${h(c.title)}</h3>${c.brief ? `<p class="meta">${h(c.brief)}</p>` : ''}${c.questions.map(q => `<fieldset><legend>${h(q.text)}</legend>${field(q)}</fieldset>`).join('')}<p class="meta">Answers go only to ${oneDot(h(brand()) + '.')} Skip anything you'd rather not answer.</p><p class="meta perr" role="alert"></p><div class="row end"><button type="button" class="b ghost" data-x>Close</button><button class="b">Send answers</button></div></form>`;
  document.body.appendChild(d); d.showModal(); d.querySelector('[data-x]').onclick = () => d.close(); d.onclose = () => d.remove();
  d.querySelector('form').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target), answers = {}; for (const q of c.questions) { const v = f.getAll(`q_${q.id}`).map(x => String(x).trim()).filter(Boolean); if (v.length) answers[q.id] = v; }
    const p = d.querySelector('.perr'); if (!Object.keys(answers).length) return p.textContent = 'Answer at least one question first.'; const b = d.querySelector('.b:not(.ghost)'); b.disabled = true;
    try { ok(await sb.from('survey_responses').upsert({ challenge_id: c.id, rep_id: S.user.id, answers })); ok(await sb.from('submissions').insert({ rep_id: S.user.id, program_id: S.brand, type: 'challenge', challenge_id: c.id, points: c.points, status: 'pending', source: 'rep' })); d.close(); reload('Thanks. Your answers are in.'); } catch (x) { b.disabled = false; p.textContent = say(x); } };
}

/* ---------- library ---------- */
async function loadLib(again) { if (S.lib && !again) return; const p = S.brand, r = await sb.from('content_assets').select('*').eq('rep_id', S.user.id).eq('program_id', p).is('removed_at', null).order('created_at', { ascending: false }).limit(300); if (p !== S.brand) return;
  const rows = r.data || [], paths = rows.map(a => a.thumb_path || (a.kind === 'video' ? null : a.storage_path)).filter(Boolean), u = paths.length ? (await sb.storage.from('content').createSignedUrls(paths, 3600)).data || [] : [];
  S.lib = { err: !!r.error, rows, url: Object.fromEntries(u.map(x => [x.path, x.signedUrl])), pick: new Set(), busy: S.lib?.busy || 0 }; if (S.tab === 'library') render(); }
const aState = a => a.used ? ['Used', 'ok'] : a.approved_at ? ['Approved', 'ok'] : a.declined_at ? ['Not picked', 'warn'] : a.sent_at ? ['Sent', ''] : ['Not sent', ''];
function vLibrary() { const L = S.lib; if (!L) return loading; const n = L.pick.size, sel = L.rows.filter(a => L.pick.has(a.id)), unsent = sel.filter(a => !a.sent_at);
  return `<h2>Your <em>library</em></h2><p class="lead">Add photos and videos ${h(brand())} may share. Approved uploads earn ${plural(pts('upload', 25), 'point')}, and ${num(pts('content_reused', 50))} more when the brand uses one.</p>
  <section class="panel"><div class="row sp mb"><label class="b filebtn">Add photos or videos<input type="file" id="libFile" accept="image/*,video/mp4,video/quicktime" multiple></label><span class="meta" id="libBusy">${L.busy ? `Adding ${L.busy}…` : 'Up to 50 MB each'}</span></div>
  ${L.err ? '<p class="meta">Your library didn\'t load. Check your connection, then open this again.</p>' : L.rows.length ? `<p class="meta">Tap the ones you want to send or delete.</p><div class="lib">${L.rows.map(a => { const [l, c] = aState(a), src = L.url[a.thumb_path || a.storage_path]; return `<label class="tile"><input type="checkbox" data-asset="${a.id}" ${L.pick.has(a.id) ? 'checked' : ''}>${src ? `<img src="${h(src)}" alt="${a.kind === 'video' ? 'Video' : 'Photo'}${a.label ? ': ' + h(a.label) : ''}" loading="lazy">` : `<span class="noimg">${a.kind === 'video' ? 'Video' : 'Photo'}</span>`}<span class="cap"><span class="pill ${c}">${l}</span>${a.kind === 'video' ? '<span class="meta">Video</span>' : ''}</span></label>`; }).join('')}</div>` : '<p class="meta">Nothing here yet. What you add stays private until you send it.</p>'}
  ${n ? `<form id="libSend" class="bar2"><label>Label (optional)<input name="label" maxlength="80" placeholder="Product, prompt, or campaign"></label><div class="row">${unsent.length ? `<button class="b">Send ${num(unsent.length)} to ${h(brand())}</button>` : ''}<button type="button" class="b ghost" data-go="libDel">Delete ${num(n)}</button></div></form>` : ''}
  <p class="meta mt">We take the location out of photos. A video keeps what your phone saved with it.</p></section>`; }
async function videoThumb(file) { const v = document.createElement('video'), src = URL.createObjectURL(file); v.muted = true; v.playsInline = true; v.preload = 'auto'; try { await new Promise((r, no) => { v.onloadeddata = r; v.onerror = no; setTimeout(no, 8000); v.src = src; }); v.currentTime = Math.min(.5, (v.duration || 1) / 2); await new Promise(r => { v.onseeked = r; setTimeout(r, 3000); }); return await draw(v, v.videoWidth, v.videoHeight, 600, .75); } catch { return null; } finally { URL.revokeObjectURL(src); } }
async function addFiles(files) { const p = S.brand, uid = S.user.id; let good = 0, bad = []; S.lib.busy = files.length; render();
  for (const f of files) { const vid = f.type.startsWith('video/'), id = crypto.randomUUID(), base = `${uid}/${p}/${id}`, path = base + (vid ? '.mp4' : '.jpg'), up = [];
    try { if (vid && f.size > 50 * 1048576) throw { code: 'P0001', message: 'is over 50 MB' }; const body = vid ? f : await jpeg(f, 4096, .9), th = vid ? await videoThumb(f) : await jpeg(f, 600, .75);
      ok(await sb.storage.from('content').upload(path, body, { contentType: vid ? f.type : 'image/jpeg' })); up.push(path); let tp = null; if (th) { tp = base + '_t.jpg'; ok(await sb.storage.from('content').upload(tp, th, { contentType: 'image/jpeg' })); up.push(tp); }
      ok(await sb.from('content_assets').upsert({ id, rep_id: uid, program_id: p, storage_path: path, thumb_path: tp, kind: vid ? 'video' : 'photo' }, { onConflict: 'id', ignoreDuplicates: true })); good++; } catch (x) { if (up.length) sb.storage.from('content').remove(up); bad.push(`${f.name} ${x.message === 'is over 50 MB' ? x.message : "didn't upload"}`); }
    S.lib.busy--; const b = $('#libBusy'); if (b) b.textContent = S.lib.busy ? `Adding ${S.lib.busy}…` : ''; }
  await loadLib(true); toast(bad.length ? bad[0] + '.' : `Added ${good}. Pick what to send.`); }

/* ---------- rewards ---------- */
function vPoints() { const st = S.status; if (!st) return `<h2>Points and <em>tier</em></h2><section class="panel"><p class="meta">Your numbers didn't load. Try again in a minute.</p><button class="b ghost" data-go="again">Try again</button></section>`;
  const per = pts('reel', 100), need = st.points_to_next || 0, life = st.tier_mode === 'lifetime', keep = { monthly: `Keep your tier with a post every month for ${brand()}.`, monthly_each_brand: `Keep your tier with a post every month for ${brand()}.`, two_monthly: `Keep your tier with two posts every month for ${brand()}.` }[st.keep_rule] || '';
  return `<h2>Points and <em>tier</em></h2><p class="lead">${h(st.season ? `${st.season.name}, through ${fmt(st.season.ends_on)}.` : '')}</p>
  ${CB.tierCard ? CB.tierCard() : ''}
  <div class="grid2"><section class="panel deep"><span class="eyebrow">Your tier</span><p class="huge">${h(st.tier)}</p>${st.perks ? `<p>${h(st.perks)}</p>` : ''}<p>${h(st.season?.kind === 'warmup' ? 'Warm-up season: points and credit count, and tiers start in January.' : st.next_tier ? `${num(need)} points to ${st.next_tier}: about ${plural(Math.ceil(need / per), 'post')}.` : "You're at the top tier.")}</p></section>
  <section class="panel"><h3>Your <em>numbers</em></h3><ul class="list"><li><span>Points this season</span><b class="who">${num(st.season_points)}</b></li>${life ? `<li><span>All-time points ${info('What are all-time points?', 'Every approved point since you joined. Your tier is based on these, so a new season never sets your tier back to zero.')}</span><b class="who">${num(st.lifetime_points)}</b></li>` : ''}<li><span>Posts this season</span><b class="who">${num(st.season_posts)}</b></li><li><span>Months in a row</span><b class="who">${num(st.streak_months)}</b></li>${st.month?.credit_estimate != null ? `<li><span>Credit this month, estimated</span><b class="who">$${Number(st.month.credit_estimate).toFixed(2)}</b></li>` : ''}</ul>${keep ? `<p class="meta mt">${h(keep)}</p>` : ''}</section>
  <section class="panel"><h3>The <em>tiers</em></h3><ul class="list">${(st.tiers || []).map(t => `<li><div class="grow"><div class="who">${h(t.name)}${t.name === st.tier ? ' (you)' : ''}</div><div class="meta">${h(t.min ? `From ${num(t.min)} points` : 'Where everyone starts')}${t.multiplier > 1 ? `. Credit is ${t.multiplier} times.` : ''}</div>${t.perks && !(t.unlocks || []).length ? `<div class="meta">${h(t.perks)}</div>` : ''}${(t.unlocks || []).length ? `<ul class="plain">${t.unlocks.map(u => `<li>${h(u)}</li>`).join('')}</ul>` : ''}</div></li>`).join('')}</ul></section>
  <section class="panel"><h3>What earns <em>points</em></h3><ul class="list">${TYPES.map(([k, l, d]) => `<li><span>${h(l)}</span><b class="who">${num(pts(k, d))}</b></li>`).join('')}<li><span>An approved library upload</span><b class="who">${num(pts('upload', 25))}</b></li></ul><p class="meta mt">Posts, uploads, and content the brand uses have no cap.</p></section></div>
  ${(st.badges || []).length ? `<section class="panel mt"><h3>Your <em>badges</em></h3><ul class="plain">${st.badges.map(b => `<li>${h(typeof b === 'string' ? b : b.name || b.title || '')}</li>`).join('')}</ul></section>` : ''}`; }
function vCode() { const m = S.mine[S.brand], pct = set().code_rules?.percent ?? 15, live = m.discount_code && m.code_status === 'live';
  const pet = (petsHere() && S.pets[0]?.name || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), me = S.me.first_name.toUpperCase().replace(/[^A-Z0-9]/g, ''), ideas = [...new Set([pet, me].filter(x => x.length > 1).map(x => (x + pct).slice(0, 15)))].filter(x => x !== m.discount_code);
  return `<h2>Your <em>code</em> and link</h2><p class="lead">Shoppers get ${num(pct)}% off with your code. Your link adds it for them.</p>
  <div class="grid2"><section class="panel">${live ? `<span class="eyebrow">Your code</span><p class="huge" data-raw>${h(m.discount_code)}</p><div class="row"><button class="b" data-go="copy" data-t="${h(m.discount_code)}" data-w="Code">Copy code</button></div>${m.referral_link ? `<hr><span class="eyebrow">Your link</span><p class="who wrap" data-raw>${h(m.referral_link.replace(/^https:\/\//, ''))}</p><div class="row"><button class="b ghost" data-go="copy" data-t="${h(m.referral_link)}" data-w="Link">Copy link</button><a class="b ghost" href="${h(m.referral_link)}" target="_blank" rel="noopener">Open it</a></div>` : ''}` : `<h3>No code <em>yet</em></h3><p class="meta">We'll make one for you, or pick your own.</p><button class="b" data-go="makeCode">Make my code</button>`}
  ${m.code_status === 'pending' ? `<div class="note mt"><p>You asked for <b data-raw>${h(m.requested_code || 'a new link')}</b>. ${h(contact())} is looking at it${live ? ', and your current code still works' : ''}.</p></div>` : m.code_status === 'declined' ? `<div class="note mt"><p>${h(contact())} asked you to pick another one.${m.code_note ? ` <span data-raw>${h(m.code_note)}</span>` : ''}</p></div>` : ''}</section>
  <section class="panel"><h3>${live ? 'Change your' : 'Pick your'} <em>code</em></h3><form id="codeForm"><label>Code<input name="code" maxlength="15" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${h(S.codeTry?.code ?? '')}" placeholder="${h(ideas[0] || 'YOURPET15')}"></label>${ideas.length ? `<p class="meta">Ideas: ${ideas.map(x => `<button type="button" class="lnk" data-go="idea" data-t="${h(x)}">${h(x)}</button>`).join(' or ')}</p>` : ''}<p class="meta perr" data-for="code" role="alert"></p>
  <label>Link ending<input name="slug" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false" value="${h(m.link_slug || '')}" placeholder="yourpet"></label><p class="meta perr" data-for="slug" role="alert"></p><button class="b">Ask for this code</button></form><p class="meta mt">4 to 15 letters and numbers. ${live ? 'Your old code keeps working for 30 days after a change.' : ''}</p></section></div>`; }
async function sendCode(f) { const code = f.code.value.trim().toUpperCase() || S.mine[S.brand].discount_code || '', slug = f.slug.value.trim().toLowerCase() || S.mine[S.brand].link_slug || code.toLowerCase(), b = f.querySelector('button:not(.lnk)'), put = (k, t) => { f.querySelector(`[data-for=${k}]`).textContent = t; }; put('code', ''); put('slug', '');
  if (!/^[A-Z0-9]{4,15}$/.test(code)) return put('code', 'Use 4 to 15 letters and numbers.'); if (slug && !/^[a-z0-9-]{3,30}$/.test(slug)) return put('slug', 'Use 3 to 30 letters, numbers, or dashes.');
  b.disabled = true; try { const r = ok(await sb.rpc('request_code', { p: S.brand, code, slug })); if (r === 'approved') await fn('shopify', { action: 'sync_code', program_id: S.brand }); await remine(); render(); toast(r === 'approved' ? 'Your new code is live.' : `Sent to ${contact()}.`); }
  catch (x) { b.disabled = false; const t = say(x); if (/already has that code or link/i.test(t)) { put('code', t); put('slug', t); } else put(/link ending/i.test(t) ? 'slug' : 'code', t); } }
async function remine() { const r = await sb.from('memberships').select('*').eq('rep_id', S.user.id).eq('program_id', S.brand).maybeSingle(); if (r.data) S.mine[S.brand] = r.data; }

/* ---------- shop page ---------- */
async function loadPage() { if (S.page) return; const p = S.brand, r = await sb.from('rep_pages').select('rep_id,program_id,title,note,products,published,layout,sizes,cover_url').eq('rep_id', S.user.id).eq('program_id', p).maybeSingle(); if (p !== S.brand) return;
  S.page = r.error ? { err: true } : { row: { rep_id: S.user.id, program_id: p, title: '', note: '', products: [], layout: 'grid', ...(r.data || {}) }, found: null, dirty: false }; if (S.tab === 'page') render(); }
const LAY = [['grid', 'Grid'], ['editorial', 'Editorial'], ['list', 'List']];
function vPage() { const P = S.page; if (!P) return loading; if (P.err) return `<h2>Your <em>shop page</em></h2><section class="panel"><p class="meta">Your page didn't load, so there's nothing to edit yet. Nothing was changed.</p><button class="b ghost" data-go="pageAgain">Try again</button></section>`;
  const r = P.row, live = S.mine[S.brand].referral_link;
  return `<h2>Your <em>shop page</em></h2><p class="lead">Your favorites from ${h(brand())} on one page. Your link opens it with your code added.</p>
  <div class="grid2"><section class="panel"><form id="pageForm"><label>Page title<input name="title" maxlength="60" value="${h(r.title || '')}" placeholder="${h(((petsHere() && S.pets[0]?.name) || S.me.first_name) + "'s favorites")}"></label><label>A note to shoppers<textarea name="note" maxlength="400">${h(r.note || '')}</textarea></label>
  <label>Layout<select name="layout">${LAY.map(([k, l]) => `<option value="${k}" ${r.layout === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <div class="row mb">${r.cover_url ? `<img class="cover" src="${h(r.cover_url)}" alt="Your cover photo">` : ''}<label class="b ghost filebtn">${r.cover_url ? 'Change cover photo' : 'Add a cover photo'}<input type="file" id="coverFile" accept="image/*"></label>${r.cover_url ? '<button type="button" class="b ghost" data-go="noCover">Remove</button>' : ''}</div>
  <div class="row"><button class="b">${r.published ? 'Save and update' : 'Publish my page'}</button>${r.published && live ? `<a class="b ghost" href="${h(live)}" target="_blank" rel="noopener">See it live</a>` : ''}</div><p class="meta perr" role="alert"></p></form></section>
  <section class="panel"><h3>Your <em>picks</em></h3><p class="meta">${r.products.length} of 24</p>${r.products.length ? `<ul class="list">${r.products.map((x, i) => `<li>${x.photo || x.image ? `<img class="thumb" src="${h(x.photo || x.image)}" alt="">` : ''}<div class="grow"><div class="who">${h(x.title)}</div><input class="pnote" data-pnote="${i}" maxlength="140" value="${h(x.note || '')}" aria-label="Your note on ${h(x.title)}" placeholder="Why you love it"></div><div class="row tight"><button class="b sm ghost" data-go="pUp" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move ${h(x.title)} up">↑</button><button class="b sm ghost" data-go="pOut" data-i="${i}" aria-label="Remove ${h(x.title)}">Remove</button></div></li>`).join('')}</ul>` : '<p class="meta">Find products below and add your favorites.</p>'}
  <form id="findForm" class="search mt"><input name="q" aria-label="Find products" placeholder="Find products" value="${h(P.q || '')}"><button class="b">Find</button></form>${P.found ? P.found.length ? `<ul class="list">${P.found.slice(0, 20).map((x, i) => `<li>${x.image ? `<img class="thumb" src="${h(x.image)}" alt="">` : ''}<div class="grow"><div class="who">${h(x.title)}</div><div class="meta">${h(x.price ? (/^[\d.]+$/.test(x.price) ? '$' + x.price : x.price) : '')}</div></div>${r.products.some(y => y.handle === x.handle) ? '<span class="pill ok">Added</span>' : `<button class="b sm" data-go="pIn" data-i="${i}">Add</button>`}</li>`).join('')}</ul>` : '<p class="meta">No products match. Try another word.</p>' : ''}</section></div>`; }
const keepPage = () => { const f = $('#pageForm'); if (f) Object.assign(S.page.row, { title: f.title.value, note: f.note.value, layout: f.layout.value }); };
async function publish(f) { keepPage(); const r = S.page.row, b = f.querySelector('button.b'), e = f.querySelector('.perr'); if (!r.products.length) return e.textContent = 'Add at least one product first.'; b.disabled = true; b.textContent = 'Saving…';
  try { ok(await sb.from('rep_pages').upsert({ ...r, title: r.title.trim() || null, note: r.note.trim() || null })); await fn('shopify', { action: 'publish_page', program_id: S.brand }); await remine(); S.page = null; await loadPage(); toast('Your page is live. Your link opens it.'); } catch (x) { b.disabled = false; b.textContent = 'Try again'; e.textContent = say(x); } }

/* ---------- rewards history, invites ---------- */
async function loadPay() { if (S.pay) return; const p = S.brand, r = await sb.from('payouts').select('month,amount,method,status,created_at').eq('rep_id', S.user.id).eq('program_id', p).order('month', { ascending: false }); if (p !== S.brand) return; S.pay = r.data || []; if (S.tab === 'history') render(); }
const PAYW = { credit: 'Store credit', paypal: 'PayPal', venmo: 'Venmo' }; // the database's own words: credit, paypal, venmo
function vHistory() { const m = PAYW[S.priv?.payout_method] ? S.priv.payout_method : 'credit'; return `<h2>Rewards <em>history</em></h2><p class="lead">What ${h(brand())} has sent you, and how you'd like to get it.</p><div class="grid2"><section class="panel"><h3>How you get <em>rewards</em></h3><form id="payForm">${Object.entries(PAYW).map(([k, l]) => `<label class="opt"><input type="radio" name="m" value="${k}" ${m === k ? 'checked' : ''}>${l}</label>`).join('')}<label id="payH" ${m === 'credit' ? 'hidden' : ''}>PayPal email or Venmo name<input name="handle" autocapitalize="none" maxlength="80" value="${h(S.priv?.payout_handle || '')}"></label><button class="b mt">Save</button></form><p class="meta mt">Your brand decides which of these it offers.</p></section>
  <section class="panel"><h3>So <em>far</em></h3>${!S.pay ? '<p class="meta">Loading…</p>' : S.pay.length ? `<ul class="list">${S.pay.map(x => `<li><div><div class="who">$${Number(x.amount || 0).toFixed(2)}</div><div class="meta">${h(String(x.month || '').startsWith('tier:') ? String(x.month).split(':')[1] + ' reward' : x.month ? day(String(x.month).length === 7 ? x.month + '-01' : x.month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : fmt(x.created_at))} · ${h(PAYW[x.method] || (x.method === 'store_credit' ? 'Store credit' : 'Reward'))}</div></div><span class="pill ${/paid|sent|issued/.test(x.status) ? 'ok' : ''}">${h(/paid|sent|issued/.test(x.status) ? 'Sent' : x.status === 'ready' ? 'On the way' : x.status)}</span></li>`).join('')}</ul>` : '<p class="meta">Your rewards show up here once the first one is sent.</p>'}</section></div>`; }
async function loadRefs() { if (S.refs) return; const p = S.brand, [r, f] = await Promise.all([sb.from('referrals').select('id,kind,invitee_name,status,points').eq('referrer', S.user.id).eq('program_id', p), sb.from('application_forms').select('id,audience').eq('program_id', p).eq('status', 'open')]); if (p !== S.brand) return; const x = (f.data || []).find(y => y.audience === 'new') || (f.data || []).find(y => y.audience === 'everyone'); S.refs = { rows: r.data || [], link: x ? `https://thecollabist.app/apply.html?form=${x.id}&ref=${S.user.id}` : '' }; if (S.tab === 'invite') render(); }
function vInvite() { const R = S.refs; if (!R) return loading; return `<h2>Invite a <em>friend</em></h2><p class="lead">Know someone who'd love this? Earn ${plural(pts('referral', 50), 'point')} when they join, and ${num(pts('referral_post', 25))} more once they post.</p><div class="grid2"><section class="panel"><h3>A new <em>rep</em></h3>${R.link ? `<p class="meta">Send them your own link to apply.</p><button class="b" data-go="copy" data-t="${h(R.link)}" data-w="Link">Copy invite link</button>` : `<p class="meta">${h(brand())} isn't taking applications right now.</p>`}${R.rows.length ? `<ul class="list mt">${R.rows.map(x => `<li><span>${h(x.invitee_name || 'A friend')}</span><span class="pill ${/approved|posted|subscribed|rewarded/.test(x.status) ? 'ok' : ''}">${/approved|posted|subscribed|rewarded/.test(x.status) ? 'Joined' : x.status === 'applied' ? 'Applied' : 'Invited'}</span></li>`).join('')}</ul>` : ''}</section>
  <section class="panel"><h3>A <em>brand</em></h3><p class="meta">Tell us about a small brand that could use a rep team.</p><form id="brandInv"><label>Brand name<input name="n" required maxlength="80"></label><label>Instagram (optional)<input name="i" maxlength="60" autocapitalize="none"></label><label>Email (optional)<input name="e" type="email" maxlength="120"></label><button class="b">Send</button></form></section></div>`; }

/* ---------- me: profile and pets ---------- */
const KINDS = [['dog', 'Dog'], ['cat', 'Cat'], ['other', 'Other pet']], SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const names = new Intl.DisplayNames(['en'], { type: 'region' }), CC = 'AD AE AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BZ CA CD CF CG CH CI CK CL CM CN CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FK FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MK ML MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PT PY QA RE RO RS RW SA SB SC SE SG SI SK SL SM SN SR ST SV SX SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VC VG VI VN VU WF WS YT ZA ZM ZW'.split(' ').sort((a, b) => (b === 'US') - (a === 'US') || names.of(a).localeCompare(names.of(b)));
const REG = { US: 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|PR Puerto Rico|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|AA Armed Forces Americas|AE Armed Forces Europe|AP Armed Forces Pacific', CA: 'AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|NT Northwest Territories|NU Nunavut|ON Ontario|PE Prince Edward Island|QC Quebec|SK Saskatchewan|YT Yukon', AU: 'ACT Australian Capital Territory|NSW New South Wales|NT Northern Territory|QLD Queensland|SA South Australia|TAS Tasmania|VIC Victoria|WA Western Australia' };
for (const c in REG) REG[c] = REG[c].split('|').map(x => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]);
const region = (c, v) => { const t = String(v || '').trim().toLowerCase(); return (REG[c] || []).find(([k, n]) => k.toLowerCase() === t || n.toLowerCase() === t)?.[0] || ''; };
const AF = ['first_name', 'last_name', 'address1', 'address2', 'city', 'province', 'zip', 'country'];
function readAddr() { let a = null; const raw = S.priv?.address || ''; try { a = JSON.parse(raw); } catch {} if (!a || typeof a !== 'object') a = raw ? { address1: raw } : {}; if (/^\s*123\s+sample\s+st/i.test(a.address1 || '')) a = {}; const o = Object.fromEntries(AF.map(k => [k, String(a[k] || '')])); if (o.address1 && !o.country) o.country = 'US'; if (REG[o.country]) o.province = region(o.country, o.province) || o.province; return o; }
const form = () => S.form ||= { me: { first_name: S.me.first_name || '', last_initial: S.me.last_initial || '', handle: S.me.handle || '', city: S.me.city || '', bio: S.me.bio || '' }, colors: S.priv?.gift_colors || '', consent: !!S.priv?.content_consent, addr: readAddr(), addr0: JSON.stringify(readAddr()), pets: S.pets.map(p => ({ ...p })) };
const pic = p => /^https:/.test(p || '') ? p : '';
function vProfile() { const F = form(), a = F.addr, inp = (k, l, v, x = '') => `<label>${l}<input data-me="${k}" value="${h(v)}" ${x}></label>`, ad = (k, l, x = '') => `<label>${l}<input data-ad="${k}" value="${h(a[k])}" ${x}></label>`, reg = REG[a.country];
  const pets = repPets();
  return `<h2>${pets ? 'Profile and <em>pets</em>' : 'Your <em>profile</em>'}</h2><p class="lead">${pets ? 'Teammates see your name, handle, city, and pets.' : 'Teammates see your name, handle, and city.'} Only your brands see your address.</p><form id="profForm">
  <section class="panel mb"><h3>About <em>you</em></h3><div class="row mb">${pic(S.me.photo_path) ? `<img class="face" src="${h(S.me.photo_path)}" alt="Your photo">` : `<span class="face none" aria-hidden="true">${h(F.me.first_name.slice(0, 1))}</span>`}<label class="b ghost filebtn">${pic(S.me.photo_path) ? 'Change photo' : 'Add a photo'}<input type="file" id="meFile" accept="image/*"></label></div>
  <div class="f2">${inp('first_name', 'First name', F.me.first_name, 'required maxlength="40" autocomplete="given-name"')}${inp('last_initial', 'Last initial', F.me.last_initial, 'maxlength="1"')}${inp('handle', 'Instagram handle', F.me.handle, 'maxlength="40" autocapitalize="none"')}${inp('city', 'City', F.me.city, 'maxlength="60"')}</div><label>Bio<textarea data-me="bio" maxlength="300">${h(F.me.bio)}</textarea></label></section>
  ${pets ? `<section class="panel mb"><h3>Your <em>pets</em></h3><p class="meta">Sizes help your brand send gifts that fit.</p>${F.pets.map((p, i) => petHtml(p, i)).join('')}<button type="button" class="b ghost" data-go="addPet">Add a pet</button></section>` : ''}
  <section class="panel mb"><h3>Where gifts <em>go</em></h3><div class="f2">${ad('first_name', 'First name', 'autocomplete="shipping given-name"')}${ad('last_name', 'Last name', 'autocomplete="shipping family-name"')}</div><label>Country<select data-ad="country"><option value="">Choose your country</option>${CC.map(c => `<option value="${c}" ${a.country === c ? 'selected' : ''}>${h(names.of(c))}</option>`).join('')}</select></label>${ad('address1', 'Street address', 'autocomplete="shipping address-line1"')}${ad('address2', 'Apartment or unit (optional)', 'autocomplete="shipping address-line2"')}
  <div class="f2">${ad('city', 'City', 'autocomplete="shipping address-level2"')}${reg ? `<label>${a.country === 'CA' ? 'Province' : 'State'}<select data-ad="province"><option value="">Choose</option>${reg.map(([k, n]) => `<option value="${k}" ${a.province === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ad('province', 'Region (optional)')}${ad('zip', a.country === 'US' ? 'ZIP' : 'Postal code', 'maxlength="12" autocomplete="shipping postal-code"')}</div>
  <label>Colors you love<input id="colors" maxlength="200" value="${h(F.colors)}" placeholder="Blush, cream"></label></section>
  <section class="panel mb"><label class="opt"><input type="checkbox" id="consent" ${F.consent ? 'checked' : ''}><span><b class="who">My brands may share my content</b><br><span class="meta">They can repost what you send, with credit to you.</span></span></label><p class="meta small consentFoot">${kept('On lets your brands share your posts, feature your reviews, and pick you for a Sunday Takeover.')}</p></section>
  <div class="savebar"><button class="b">Save changes</button><p class="meta perr" role="alert"></p></div></form>`; }
const petHtml = (p, i) => { const f = (k, l, x = '') => `<label>${l}<input data-pet="${i}" data-k="${k}" value="${h(p[k] ?? '')}" ${x}></label>`, n = 'inputmode="decimal"'; return `<fieldset class="pet"><legend class="who">${h(p.name || 'New pet')}</legend><div class="f2">${f('name', 'Name', 'required maxlength="40"')}<label>Dog or cat<select data-pet="${i}" data-k="kind">${KINDS.map(([k, l]) => `<option value="${k}" ${(p.kind || 'dog') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${f('breed', 'Breed', 'maxlength="60"')}<label>Boy or girl (optional)<select data-pet="${i}" data-k="sex">${[['', 'Not saying'], ['boy', 'Boy'], ['girl', 'Girl']].map(([k, l]) => `<option value="${k}" ${(p.sex || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Usual size<select data-pet="${i}" data-k="size"><option value="">Not sure yet</option>${[...new Set([...SIZES, ...(p.size ? [p.size] : [])])].map(s => `<option ${p.size === s ? 'selected' : ''}>${h(s)}</option>`).join('')}</select></label></div><div class="f3">${f('neck_in', 'Neck (in)', n)}${f('chest_in', 'Chest (in)', n)}${f('back_in', 'Back (in)', n)}</div><button type="button" class="lnk" data-go="dropPet" data-i="${i}">Remove ${h(p.name || 'this pet')}</button></fieldset>`; };
async function saveProfile(f) { const F = form(), e = f.querySelector('.perr'), b = f.querySelector('.savebar .b'), uid = S.user.id, a = F.addr; e.textContent = '';
  if (!F.me.first_name.trim()) return e.textContent = 'Add your first name.'; if (F.pets.some(p => !String(p.name || '').trim())) return e.textContent = 'Give each pet a name, or remove the empty one.';
  for (const p of F.pets) for (const k of ['neck_in', 'chest_in', 'back_in']) if (p[k] !== '' && p[k] != null && !(Number(p[k]) > 0 && Number(p[k]) < 100)) return e.textContent = `Check ${p.name}'s measurements. Use inches, like 14.5.`;
  const moved = JSON.stringify(a) !== F.addr0; if (moved && a.address1.trim()) { if (!a.country) return e.textContent = 'Choose your country.'; if (REG[a.country] && !region(a.country, a.province)) return e.textContent = a.country === 'CA' ? 'Choose your province.' : 'Choose your state.'; if (!a.city.trim()) return e.textContent = 'Add your city.'; if (a.country === 'US' && !/^\d{5}(-?\d{4})?$/.test(a.zip.trim())) return e.textContent = 'Add your ZIP code. It should be five numbers.'; }
  b.disabled = true; b.textContent = 'Saving…';
  try { const t = v => String(v ?? '').trim() || null;
    ok(await sb.from('reps').update({ first_name: F.me.first_name.trim(), last_initial: t(F.me.last_initial), handle: t(F.me.handle), city: t(F.me.city), bio: t(F.me.bio) }).eq('id', uid));
    const pv = { gift_colors: t(F.colors), content_consent: F.consent }; if (F.consent !== !!S.priv?.content_consent) pv.consent_at = F.consent ? new Date().toISOString() : null; if (moved) pv.address = a.address1.trim() ? JSON.stringify(Object.fromEntries(AF.map(k => [k, a[k].trim()]).filter(([, v]) => v))) : null;
    ok(await sb.from('rep_private').update(pv).eq('rep_id', uid));
    for (const p of F.pets) { const n = v => v === '' || v == null ? null : Number(v), row = { name: p.name.trim(), kind: p.kind || 'dog', ...('sex' in p ? { sex: p.sex || null } : {}), breed: t(p.breed), size: p.size || null, neck_in: n(p.neck_in), chest_in: n(p.chest_in), back_in: n(p.back_in) }; if (p.id) ok(await sb.from('dogs').update(row).eq('id', p.id).eq('rep_id', uid)); else p.id = ok(await sb.from('dogs').insert({ ...row, rep_id: uid }).select('id').single()).id; }
    S.form = null; await go(); toast('Saved.'); } catch (x) { b.disabled = false; b.textContent = 'Save changes'; e.textContent = say(x); } }

/* ---------- me: gifts ---------- */
function vGifts() { const g = S.gifts, L = { offered: 'Ready to choose', expired: 'Ended', chosen: 'Waiting for the brand', ordered: 'Ordered', sent: 'On the way', posted: 'Posted' };
  return `<h2>Your <em>gifts</em></h2><p class="lead">Pick your items, then follow them here.</p>${S.giftErr ? `<div class="empty mb"><p>${g.length ? "We couldn't refresh your gifts. These may be out of date." : "We couldn't load your gifts."}</p><button class="b sm" data-go="giftRetry">Try again</button></div>` : ''}${g.length ? `<section class="panel mb"><ul class="list">${g.map(x => `<li><div class="grow"><div class="who">${h(x.brand)}</div><div class="meta">${h((x.chosen || []).map(c => c.title).join(', ') || (giftEnded(x) ? 'This gift ended before it was picked.' : x.status === 'offered' ? `You haven't picked yet.${pickByTxt(x) ? ' ' + pickByTxt(x) + '.' : ''}` : ''))}</div></div><div class="row">${giftEnded(x) ? '<span class="pill">Ended</span>' : x.status === 'offered' ? '<a class="b sm" href="gift.html">Choose your gift</a>' : `<span class="pill ${x.status === 'chosen' ? '' : 'ok'}">${L[x.status] || h(x.status)}</span>${/^https:/.test(x.tracking_url || '') ? `<a href="${h(x.tracking_url)}" target="_blank" rel="noopener">Track it</a>` : ''}`}</div></li>`).join('')}</ul></section>` : S.giftErr ? '' : `<div class="empty mb"><h2>No gifts <em>yet</em></h2><p>When ${h(brand())} offers you one, you choose it here.</p></div>`}
  ${S.partner.length ? `<section class="panel"><h3>From partner <em>brands</em></h3><ul class="list">${S.partner.map(o => `<li><div class="grow"><div class="who">${h(o.title)}</div><div class="meta">${h(o.partner)} · ${plural(o.spots, 'spot')}${o.closes_on ? ` · picks by ${fmt(o.closes_on)}` : ''}</div>${o.details ? `<div class="meta">${h(o.details)}</div>` : ''}</div>${!o.my_status ? `<button class="b sm" data-go="hand" data-id="${o.id}">Raise your hand</button>` : o.my_status === 'interested' ? `<button class="b sm ghost" data-go="handDown" data-id="${o.id}">Take your hand down</button>` : o.post_link ? '<span class="pill ok">Posted</span>' : `<button class="b sm" data-go="giftPost" data-id="${o.id}">Add my post link</button>`}</li>`).join('')}</ul></section>` : ''}`; }

/* ---------- me: how it works (same wording and version as the app, so one "I accept" covers both) ---------- */
const gnum = n => String(+n), digest = s => { let x = 5381n; for (const b of new TextEncoder().encode(s)) x = (BigInt.asUintN(64, x * 33n)) ^ BigInt(b); return x.toString(16); };
function guide(p) { if (!p) return null; const s = p.settings || {}, hd = (p.instagram_handle || '').replaceAll('@', '').trim(), out = [], add = (id, title, lines, intro) => lines.length && out.push({ id, title, lines, intro });
  if (s.optin?.items?.length) add('ask', s.optin.title ?? `What ${p.name} reps do`, s.optin.items, s.optin.intro);
  add('posts', 'How your posts count', [...(hd ? [`Tag @${hd} in your caption so your reels and carousels count.`] : []), 'Add your Stories in the Post tab.', 'Your code and link are on the Rewards tab.']);
  const P = s.points; if (P && Object.keys(P).length) { const l = [['reel', 'A reel'], ['carousel', 'A carousel'], ['story', 'A Story'], ['share', 'A share'], ['comment_on_brand', "A comment on the brand's posts"]].filter(([k]) => P[k] != null).map(([k, n]) => `${n}: ${gnum(P[k])} points`); if (s.low_effort_cap != null && ['story', 'share', 'comment_on_brand'].some(k => P[k] != null)) l.push(`Stories, shares, and comments count up to ${s.low_effort_cap} points a month.`); if (P.sales_per_dollar > 0) l.push(`Each dollar sold with your code adds ${gnum(P.sales_per_dollar)} ${P.sales_per_dollar == 1 ? 'point' : 'points'} toward your tier.`); add('points', 'Points', l); }
  const R = []; if (s.points_per_dollar > 0) R.push(`Every ${gnum(s.points_per_dollar)} points earns $1 in store credit.`); if (s.unlock_requires_post === true) R.push('Credit unlocks in any month you post a reel or carousel.'); if (s.code_rules?.percent > 0) R.push(`Shoppers get ${s.code_rules.percent}% off with your code.`); add('rewards', 'Rewards', R);
  const T = (s.tiers_v2 || []).filter(t => t.name); add('tiers', 'Tiers', T.map(t => t.name + (t.min != null ? t.min === 0 ? ', where everyone starts' : `, from ${num(t.min)} points a season` : '') + (t.perks ? `: ${t.perks}` : '') + (t.multiplier > 1 ? `. Your credit is ${gnum(t.multiplier)} times.` : '.')));
  add('gives', 'What you get back', s.optin?.gives || []);
  const q = []; if (s.optin?.trial_days > 0) q.push(`Your first ${s.optin.trial_days} days are a trial.`); if (s.pause_after_days > 0) q.push(`After ${s.pause_after_days} days without a post, your perks pause. Your next post turns them back on.`); if (s.rotate_after_days > 0) q.push(`After ${s.rotate_after_days} days without a post, your spot moves to alumni. You're welcome to reapply, and your badges stay.`); add('quiet', 'Trial and quiet months', q);
  const all = [p.name, hd, ...out.flatMap(x => [x.title, x.intro || '', ...x.lines])].join('\n'); return { parts: out, version: (s.optin?.version ?? 'auto') + '.' + digest(all), about: s.about, shop: s.storefront_url }; }
const accepted = p => { const g = guide(p), o = S.optins.find(x => x.program_id === p?.id && x.terms_version === g?.version); return o || null; };
function vGuide() { const g = guide(prog()), o = accepted(prog()); return `<h2>How it <em>works</em></h2><p class="lead">${h(g.about || `What ${brand()} asks, and what you get back.`)}</p><div class="grid2">${g.parts.map(x => `<section class="panel"><h3>${h(x.title)}</h3>${x.intro ? `<p class="meta">${h(x.intro)}</p>` : ''}<ul class="plain">${x.lines.map(l => `<li>${h(l)}</li>`).join('')}</ul></section>`).join('')}</div><section class="panel mt">${o ? `<p class="who">You accepted this on ${h(fmt(o.committed_at))}.</p><p class="meta">If ${h(brand())} changes something, we'll ask you to read it again.</p>` : `${S.priv && !S.priv.content_consent ? guideShare() : ''}<p>Read it through, then tap I accept. ${h(brand())} sees that you did.</p><button class="b" data-go="accept">I accept</button>`}</section>`; }
// Jan 1, 2027: the sharing choice on the agreement page. Optional and off until the rep turns it on; saved only when on.
const guideShare = () => `<div class="guideShare"><span class="eyebrow">Sharing</span><h3>Let your brands <em>share your posts</em></h3><p class="meta">${h(SHARE_BODY())}</p>
  <label class="sw"><span><b class="who">Turn on sharing</b></span><input type="checkbox" role="switch" id="guideShare"></label><p class="meta small">${kept('Optional. You can join without it, and turn it on or off anytime in Edit profile.')}</p></div>`;

/* ---------- me: season, notifications, account ---------- */
function vSeason() { const s = S.season, by = s?.renew_by || s?.ends_on, last = by ? new Date(day(by) - 864e5) : null, away = S.mine[S.brand].status === 'away', r = S.mine[S.brand].renewal, left = by ? (day(by) - day(today())) / 864e5 : -1;
  return `<h2>Season and <em>teams</em></h2><p class="lead">${h(s ? `${s.name} with ${brand()}, through ${fmt(s.ends_on)}.` : brand())}</p><div class="grid2"><section class="panel"><h3>This <em>season</em></h3>${away ? `<p class="meta">You're taking a break. Your tier and seasons are saved, and you're welcome back any time.</p><button class="b" data-go="back">Come back this season</button>` : `<p class="meta">Step away this season and your tier and seasons are saved. No credit or gifts while you're away. Going quiet without saying so pauses your perks after ${num(set().pause_after_days || 30)} days.</p><button class="b ghost" data-go="away">Take a break</button>`}</section>
  ${left > 0 && left <= 45 ? `<section class="panel"><h3>Next <em>season</em></h3>${r ? `<p>${h(r === 'renewing' ? "You're renewed. Your spot and points head start are saved." : `Got it. You'll stay on the team until ${fmt(s.ends_on)}.`)}</p><button class="b ghost" data-go="renew" data-v="">Change your answer</button>` : `<p class="meta">Renew by ${h(fmt(ymd(last)))} to keep your spot and your points head start. You can change your answer until then.</p><div class="row"><button class="b" data-go="renew" data-v="renewing">Renew</button><button class="b ghost" data-go="renew" data-v="stepping_away">Step away</button></div>`}</section>` : ''}
  ${S.offers.map(o => `<section class="panel"><h3>${h(o.optin.title || `Join ${o.brand}`)}</h3>${o.optin.intro ? `<p class="meta">${h(o.optin.intro)}</p>` : ''}<ul class="plain">${(o.optin.items || []).map(i => `<li>${h(i)}</li>`).join('')}</ul>${(o.optin.gives || []).length ? `<p class="who">What you get back</p><ul class="plain">${o.optin.gives.map(i => `<li>${h(i)}</li>`).join('')}</ul>` : ''}${o.optin.trial_days ? `<p class="meta">Your first ${num(o.optin.trial_days)} days are a trial.</p>` : ''}<button class="b" data-go="join" data-id="${o.program_id}">Join ${h(o.brand)}</button></section>`).join('')}
  <section class="panel"><h3>Your <em>teams</em></h3><ul class="list">${S.programs.map(p => `<li><span class="who">${h(p.name)}</span>${p.id === S.brand ? '<span class="pill ok">Open now</span>' : `<button class="b sm ghost" data-go="brand" data-id="${p.id}">Open</button>`}</li>`).join('')}</ul></section></div>`; }
const PREFS = () => [['teamChat', 'Team chat'], ['messages', `Messages from ${contact()}`], ['approvals', 'Submissions and points'], ['prompts', 'Challenges and reminders'], ['rewards', 'Rewards and season'], ['giveaways', 'Giveaways and gifted collabs'], ['updates', 'Updates']];
function vNotify() { const pr = S.priv?.notification_prefs || {}; return `<h2>Your <em>notifications</em></h2><p class="lead">The latest news, and what your iPhone app tells you about.</p><div class="grid2"><section class="panel"><h3>Lately</h3>${S.notes.length ? `<ul class="list">${S.notes.map(n => `<li><div class="grow"><div ${n.read ? '' : 'class="who"'} data-raw>${h(n.body)}</div><div class="meta">${h(fmt(n.created_at))}</div></div></li>`).join('')}</ul>` : '<p class="meta">Nothing yet. Approvals, messages, and gifts show up here.</p>'}</section><section class="panel"><h3>Phone <em>alerts</em></h3><p class="meta">These turn alerts on or off in the iPhone app.</p>${PREFS().map(([k, l]) => `<label class="sw"><span>${h(l)}</span><input type="checkbox" role="switch" data-pref="${k}" ${pr[k] === false ? '' : 'checked'}></label>`).join('')}</section></div>`; }
function vAccount() { return `<h2>Your <em>account</em></h2><p class="lead">Signed in as <b data-raw>${h(S.user.email)}</b></p><div class="grid2"><section class="panel"><h3>Change your <em>email</em></h3><p class="meta">We'll email both addresses a link to confirm.</p><form id="emailForm"><label>New email<input name="e" type="email" required autocomplete="email"></label><button class="b">Send the link</button><p class="meta perr" role="alert"></p></form></section>
  <section class="panel"><h3>Set a <em>password</em></h3><p class="meta">Then you can sign in with your email and password, here and in the app.</p>${S.pwCode ? `<form id="passForm"><input type="hidden" autocomplete="username" value="${h(S.user.email)}"><label>Code from the email<input name="c" inputmode="numeric" autocomplete="one-time-code" required maxlength="8"></label><label>New password<input name="p" type="password" minlength="8" required autocomplete="new-password"></label><button class="b">Save password</button><p class="meta perr" role="alert"></p></form>` : '<button class="b" data-go="pwCode">Email a code</button>'}</section>
  ${CB.myReviewsPanel ? CB.myReviewsPanel() : ''}
  ${CB.rateAppPanel ? CB.rateAppPanel() : ''}
  <section class="panel"><h3>Sign <em>out</em></h3><p class="meta">You stay signed in on this browser until you sign out.</p><button class="b ghost" data-go="out">Sign out</button></section>
  <section class="panel"><h3>Delete your <em>account</em></h3><p class="meta">This removes your profile, ${repPets() ? 'pets, ' : ''}points, posts, photos, and messages for good. It can't be undone.</p><button class="b ghost" data-go="del">Delete my account</button></section></div>`; }
async function wipe() { const uid = S.user.id, rm = async (b, l) => { for (let i = 0; i < l.length; i += 100) await sb.storage.from(b).remove(l.slice(i, i + 100)).catch(() => {}); };
  const f = await sb.storage.from('rep-pages').list(uid, { limit: 1000 }); if (f.data?.length) await rm('rep-pages', f.data.map(x => `${uid}/${x.name}`));
  const c = await sb.from('content_assets').select('storage_path,thumb_path').eq('rep_id', uid); await rm('content', (c.data || []).flatMap(x => [x.storage_path, x.thumb_path]).filter(Boolean));
  const s = await sb.from('submissions').select('proof_path').eq('rep_id', uid).not('proof_path', 'is', null); await rm('proofs', (s.data || []).map(x => x.proof_path));
  const p = await sb.rpc('collabist_my_chat_photos'); if (p.data?.length) await rm('chat-photos', p.data);
  ok(await sb.rpc('collabist_delete_account')); await signOut(); toast('Your account is deleted.'); }

/* ---------- taps ---------- */
const GO = {
  shareLater: () => { store.set(SHARE_SNOOZE, String(Date.now() + SHARE_DAYS * 864e5)); render(); }, shareOn: t => shareOn(t),
  out: signOut, check: () => go(), again: () => reload(), forCh: t => { S.draft = { type: 'reel', ch: t.dataset.id, link: '' }; goTab('post'); }, survey: t => survey(t.dataset.id), copy: t => copy(t.dataset.t, t.dataset.w), brand: t => pickBrand(t.dataset.id),
  idea: t => { $('#codeForm').code.value = t.dataset.t; }, makeCode: async t => { t.disabled = true; try { await fn('shopify', { action: 'sync_code', program_id: S.brand }); await remine(); render(); toast('Your code is ready.'); } catch (x) { t.disabled = false; toast(say(x, "We couldn't make your code just now. Try again.")); } },
  unsend: async t => { if (!await ask('Remove this post?', `It comes off ${brand()}'s list. You can send it again.`, 'Remove')) return; const r = await sb.rpc('collabist_remove_submission', { s: t.dataset.id }); if (r.error) return toast(say(r.error)); if (r.data) sb.storage.from('proofs').remove([r.data]); reload('Removed.'); },
  libDel: async () => { const ids = [...S.lib.pick]; if (!await ask(`Delete ${plural(ids.length, 'file')}?`, "They come out of your library for good. Points you've earned stay.", 'Delete')) return; const r = await sb.rpc('collabist_remove_content', { ids }); if (r.error) return toast(say(r.error)); if (r.data?.length) sb.storage.from('content').remove(r.data); await loadLib(true); toast('Deleted.'); },
  pageAgain: () => { S.page = null; render(); }, noCover: () => { keepPage(); S.page.row.cover_url = null; render(); }, pOut: t => { keepPage(); S.page.row.products.splice(+t.dataset.i, 1); render(); }, pUp: t => { keepPage(); const l = S.page.row.products, i = +t.dataset.i; [l[i - 1], l[i]] = [l[i], l[i - 1]]; render(); },
  pIn: t => { keepPage(); const l = S.page.row.products; if (l.length >= 24) return toast('A page holds 24 products. Remove one first.'); const x = S.page.found[+t.dataset.i]; l.push({ handle: x.handle, title: x.title, image: x.image || null, price: x.price || null }); render(); },
  addPet: () => { form().pets.push({ name: '', kind: 'dog' }); render(); const l = $$('[data-k=name]'); l.at(-1)?.focus(); }, dropPet: async t => { const p = form().pets[+t.dataset.i]; if (p.id) { if (!await ask(`Remove ${p.name}?`, 'Their sizes and photo go too.', 'Remove')) return; const r = await sb.from('dogs').delete().eq('id', p.id).eq('rep_id', S.user.id); if (r.error) return toast(say(r.error)); S.pets = S.pets.filter(x => x.id !== p.id); } form().pets.splice(form().pets.indexOf(p), 1); render(); },
  giftRetry: () => reload(), hand: t => hand(t.dataset.id), handDown: async t => { const r = await sb.rpc('set_gift_interest', { p_offer: t.dataset.id, p_interested: false }); r.error ? toast(say(r.error)) : reload('Your hand is down.'); }, giftPost: async t => { const l = prompt('Paste the link to your post'); if (!l) return; const r = await sb.rpc('set_gift_interest', { p_offer: t.dataset.id, p_interested: true, p_post: l.trim() }); r.error ? toast(say(r.error)) : reload('Thanks. Your link is in.'); },
  accept: async t => { const g = guide(prog()), share = !!$('#guideShare')?.checked; t.disabled = true; const r = await sb.rpc('collabist_accept_terms', { p: S.brand, version: g.version, terms: Object.fromEntries(g.parts.map(x => [x.id, [...(x.intro ? [x.intro] : []), ...x.lines]])) }); if (r.error) { t.disabled = false; return toast(say(r.error)); }
    const shared = share && await saveConsent(); await reload(shared ? '' : share ? "You're all set. Sharing didn't save, so we'll ask again on Home." : 'Thanks. You\'re all set.'); if (shared) shareSheet(); },
  away: async () => { if (await ask('Take a break this season?', 'Your tier is saved. Come back any time.', 'Take a break')) step(true); }, back: () => step(false), renew: async t => { const r = await sb.rpc('set_renewal', { p: S.brand, choice: t.dataset.v || null }); if (r.error) return toast(say(r.error)); await remine(); render(); },
  join: async t => { const o = S.offers.find(x => x.program_id === t.dataset.id); t.disabled = true; const r = await sb.rpc('collabist_optin', { p: o.program_id, version: o.optin.version }); if (r.error) { t.disabled = false; return toast(say(r.error)); } S.brand = o.program_id; S.tab = 'home'; await go(); toast(`Welcome to ${o.brand}.`); },
  pwCode: async t => { t.disabled = true; const r = await sb.auth.reauthenticate(); if (r.error) { t.disabled = false; return toast("We couldn't send the code. Try again in a minute."); } S.pwCode = true; render(); toast('Check your email for a code.'); },
  del: () => { const d = document.createElement('dialog'); d.className = 'sheet'; d.innerHTML = `<form><h3>Delete your <em>account</em>?</h3><p class="meta">Everything goes, on every team. Type DELETE to confirm.</p><label>Type DELETE<input name="x" autocomplete="off" autocapitalize="characters"></label><p class="meta perr" role="alert"></p><div class="row end"><button type="button" class="b ghost" data-x>Keep my account</button><button class="b" disabled>Delete for good</button></div></form>`; document.body.appendChild(d); d.showModal(); d.onclose = () => d.remove(); d.querySelector('[data-x]').onclick = () => d.close(); const b = d.querySelector('.b:not(.ghost)'); d.querySelector('input').oninput = e => { b.disabled = e.target.value.trim().toUpperCase() !== 'DELETE'; }; d.querySelector('form').onsubmit = async e => { e.preventDefault(); if (b.disabled) return; b.disabled = true; b.textContent = 'Deleting…'; try { await wipe(); d.close(); } catch (x) { b.disabled = false; b.textContent = 'Delete for good'; d.querySelector('.perr').textContent = say(x, "That didn't work. Check your connection and try again."); } }; },
};
async function step(away) { const r = await sb.rpc('step_away', { p: S.brand, away }); if (r.error) return toast(say(r.error)); await remine(); reload(away ? 'Enjoy your break. Your tier is saved.' : 'Welcome back.'); }
async function hand(id) { const o = S.partner.find(x => x.id === id); if (!S.priv?.address) { toast('Add your address first, so they can send it.'); return goTab('profile'); } if (!await ask(`Raise your hand for ${o.title}?`, `If you're picked, ${o.partner} sees your name, handle, ${repPets() ? 'pet sizes' : 'sizes'}, and address to send it.`, 'Raise my hand')) return; const r = await sb.rpc('set_gift_interest', { p_offer: id, p_interested: true }); r.error ? toast(say(r.error)) : reload("Your hand is up. We'll tell you if you're picked."); }
async function pickBrand(id) { S.brand = id; S.form = null; store.set('collabist-rep-brand', id); $('#view').innerHTML = loading; await reload(); scrollTo(0, 0); }
document.addEventListener('click', e => { $$('details.more[open],details.tip[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.menu button,.menu a')) d.open = false; });
  const t = e.target.closest('[data-tab]'); if (t && !t.closest('select')) return goTab(t.dataset.tab); const g = e.target.closest('[data-go]'); if (g) GO[g.dataset.go]?.(g); });
document.addEventListener('change', e => { const t = e.target, d = t.dataset;
  if (d.nav === 'tab') return goTab(t.value); if (d.nav === 'brand') return pickBrand(t.value);
  if (t.closest('#postForm') && t.tagName === 'SELECT') { const f = t.form; S.draft = { type: f.type.value, ch: f.ch ? f.ch.value : S.draft.ch, link: f.link.value }; return render(); }
  if (d.asset) { S.lib.pick[t.checked ? 'add' : 'delete'](d.asset); const y = scrollY; render(); scrollTo(0, y); return $(`[data-asset="${d.asset}"]`)?.focus({ preventScroll: true }); }
  if (t.id === 'libFile' && t.files.length) return addFiles([...t.files]);
  if (t.id === 'coverFile' && t.files[0]) { keepPage(); return pagePhoto(t.files[0]).then(u => { S.page.row.cover_url = u; render(); }, x => toast(say(x))); }
  if (t.id === 'meFile' && t.files[0]) return pagePhoto(t.files[0]).then(async u => { ok(await sb.from('reps').update({ photo_path: u }).eq('id', S.user.id)); S.me.photo_path = u; render(); toast('Photo saved.'); }).catch(x => toast(say(x)));
  if (t.name === 'm' && t.closest('#payForm')) return void ($('#payH').hidden = t.value === 'credit');
  if (d.pref) { const pr = { ...(S.priv.notification_prefs || {}), [d.pref]: t.checked }; sb.from('rep_private').update({ notification_prefs: pr }).eq('rep_id', S.user.id).then(r => { if (r.error) { t.checked = !t.checked; toast(say(r.error)); } else S.priv.notification_prefs = pr; }); return; }
  if (d.ad === 'country') { const F = form(); F.addr.country = t.value; F.addr.province = ''; const y = scrollY; render(); scrollTo(0, y); $('[data-ad=country]').focus({ preventScroll: true }); }
  if (t.id === 'consent') form().consent = t.checked;
});
document.addEventListener('input', e => { const t = e.target, d = t.dataset; if (d.me) form().me[d.me] = t.value; else if (d.ad) form().addr[d.ad] = t.value; else if (d.pet) form().pets[+d.pet][d.k] = t.value; else if (t.id === 'colors') form().colors = t.value; else if (d.pnote) S.page.row.products[+d.pnote].note = t.value; });
document.addEventListener('submit', async e => { const f = e.target, id = f.id, q = { postForm: sendPost, codeForm: sendCode, pageForm: publish, profForm: saveProfile }[id];
  if (q) { e.preventDefault(); return q(f); } if (!['libSend', 'findForm', 'payForm', 'brandInv', 'emailForm', 'passForm'].includes(id)) return; e.preventDefault(); const b = f.querySelector('.b:not(.ghost)'); b.disabled = true;
  try { if (id === 'libSend') { const ids = S.lib.rows.filter(a => S.lib.pick.has(a.id) && !a.sent_at).map(a => a.id), n = ok(await sb.rpc('collabist_send_content', { ids, tag: f.label.value.trim() || null })); await loadLib(true); toast(`Sent ${num(n)} to ${brand()}.`); }
    if (id === 'findForm') { keepPage(); S.page.q = f.q.value; const r = await fn('shopify', { action: 'products', program_id: S.brand, q: f.q.value.trim() }); S.page.found = r.products || []; render(); }
    if (id === 'payForm') { const m = f.m.value, x = f.handle.value.trim(); if (m !== 'credit' && !x) { b.disabled = false; return toast('Add your PayPal email or Venmo name.'); } ok(await sb.from('rep_private').update({ payout_method: m, payout_handle: m === 'credit' ? null : x }).eq('rep_id', S.user.id)); Object.assign(S.priv, { payout_method: m, payout_handle: x }); b.disabled = false; toast('Saved.'); }
    if (id === 'brandInv') { ok(await sb.from('referrals').insert({ kind: 'brand', invitee_name: f.n.value.trim(), invitee_email: f.e.value.trim() || null, invitee_handle: f.i.value.trim() || null })); f.reset(); b.disabled = false; toast('Thanks. We\'ll take a look.'); }
    if (id === 'emailForm') { ok(await sb.auth.updateUser({ email: f.e.value.trim().toLowerCase() }, { emailRedirectTo: location.origin + location.pathname })); f.querySelector('.perr').textContent = 'Check both inboxes for the link.'; b.disabled = false; }
    if (id === 'passForm') { ok(await sb.auth.updateUser({ password: f.p.value, nonce: f.c.value.trim() })); S.pwCode = false; render(); toast('Password saved.'); } }
  catch (x) { b.disabled = false; const t = id === 'passForm' || id === 'emailForm' ? x.message : say(x); const p = f.querySelector('.perr'); p ? p.textContent = t : toast(t); } });

// Headings end in italics, the same as the brand dashboard.
const accent = root => root.querySelectorAll('h3').forEach(el => { if (el.children.length) return; const x = el.textContent.trim(), i = Math.max(x.lastIndexOf(' '), x.lastIndexOf('\u00a0')); el.innerHTML = i > 0 ? h(x.slice(0, i + 1)) + '<em>' + h(x.slice(i + 1)) + '</em>' : '<em>' + h(x) + '</em>'; });
new MutationObserver(() => accent($('#view'))).observe($('#view'), { childList: true, subtree: true });

async function go() { try { if (await load()) render(); } catch (e) { bare(); topRight(); $('#view').innerHTML = `<div class="empty"><h2>Couldn't <em>load</em></h2><p>Check your connection, then try again.</p><button class="b" data-go="check">Try again</button></div>`; } }
async function start(session) { if (!session) return signInView(); if (S.user?.id === session.user.id) return; S.user = session.user; await go(); }
(() => { const q = new URLSearchParams(location.search), t = q.get('tab') || store.get('collabist-rep-tab'); if (NAMES[t]) S.tab = t; if (q.has('tab')) history.replaceState(null, '', location.pathname); })();
Object.assign(CB, { sb, S, h, kept, toast, fmt, today, render, load, progName, inBrand, repName, URL_, KEY });
sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_IN' && !S.user) setTimeout(() => start(session), 0); if (ev === 'USER_UPDATED' && session && S.user) S.user = session.user; if (ev === 'SIGNED_OUT') signInView(); });
sb.auth.getSession().then(({ data }) => { if (location.hash.includes('error_description')) { const p = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, '', location.pathname); return signInView(p.get('error_description')); } start(data.session); });
})();
