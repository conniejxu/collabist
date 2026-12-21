/* The Collabist: Collab Giveaways (brand dashboard tab).
   Plan a giveaway with partner brands, track entries from the Instagram post, draw fair winners,
   collect winner details, approve Shopify prize orders, and share results. Reps can ask to host one as a perk.
   Loaded by index.html, which exposes window.CB (its client, state and helpers). */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const SITE = location.origin + location.pathname.replace(/[^/]*$/, '');
const G = S.gw = { list: [], days: [], partners: [], winners: [], entries: {}, open: null, edit: null, busy: null, dir: null };
const OCC = { brand: 'Brand giveaway', birthday: 'Birthday', gotcha_day: 'Gotcha day', theme: 'Themed', holiday: 'Holiday', milestone: 'Follower milestone', exposure: 'Grow my reach' };
const KINDS = [['single', 'One post'], ['multi_day', 'Multi-day (like 12 Days)'], ['loop', 'Loop giveaway']];
const PSTAT = { invited: ['Invited', ''], joined: ['Joined', ''], approved: ['Approved', 'ok'], changes: ['Asked for changes', 'warn'], declined: ['Declined', 'warn'] };
// What the claim link did: sent by the draw (or "Send link again"), saved on the winner as checks.link_sent.
const LINKWAY = { app: 'in the app', email: 'by email', instagram: 'by Instagram message' };
const linkLine = ls => { if (!ls) return '';
  const when = new Date(ls.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return ls.sent?.length ? `Claim link sent ${new Intl.ListFormat('en').format(ls.sent.map(k => LINKWAY[k] || k))} · ${when}`
    : `Claim link not sent automatically (${(ls.missed || []).filter(m => m.channel !== 'instagram').map(m => m.why).join(', ') || 'no way to reach them'}). Use Message winner.`; };
const linkToast = (ls, who) => !ls ? '' : ls.sent?.length ? ` Claim link sent to @${who} ${new Intl.ListFormat('en').format(ls.sent.map(k => LINKWAY[k] || k))}.` : ` We couldn't reach @${who} automatically, so tap Message winner.`;
const WSTAT = { drawn: 'Drawn', contacted: 'Messaged us', claimed: 'Details in', verified: 'Verified', skipped: 'Skipped', shipped: 'Shipped' };
const money = n => n == null || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const dt = v => v ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const local = v => { if (!v) return ''; const d = new Date(v); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const iso = v => v ? new Date(v).toISOString() : null;
const handle = s => String(s || '').trim().replace(/^@/, '');
const igUrl = u => 'https://www.instagram.com/' + encodeURIComponent(handle(u)) + '/';
const copy = (txt, ok) => navigator.clipboard?.writeText(txt).then(() => toast(ok), () => toast(txt)) ?? toast(txt);
const gwOf = id => G.list.find(x => x.id === id);
const daysOf = gid => G.days.filter(d => d.giveaway_id === gid).sort((a, b) => a.day_no - b.day_no);
const partnersOf = gid => G.partners.filter(p => p.giveaway_id === gid);
const winnersOf = did => G.winners.filter(w => w.day_id === did).sort((a, b) => a.rank - b.rank);
const linkLabel = (u, i) => { try { const x = new URL(u); const last = decodeURIComponent(x.pathname.split('/').filter(Boolean).pop() || '').replace(/[-_]+/g, ' ').trim(); return last ? last.slice(0, 40) : x.hostname; } catch { return 'Product ' + (i + 1); } };
const ASSET_URL = path => CB.URL_ + '/storage/v1/object/public/giveaway-assets/' + path.split('/').map(encodeURIComponent).join('/');
const assetsView = x => { const list = G.assets?.[x.id];
  return `<section class="panel mt"><div class="row sp"><h3 style="margin:0">Graphics</h3><label class="b sm ghost" style="margin:0;cursor:pointer">${G.busy === 'up' + x.id ? 'Uploading…' : 'Upload files'}<input type="file" data-gwup="${x.id}" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" multiple hidden ${G.busy === 'up' + x.id ? 'disabled' : ''}></label></div>
  <p class="meta">${kept('Carousel slides, logos, and clips for this giveaway. Partners see these on their page and can add their own. Images and short videos, up to 25 MB each.')}</p>
  ${!list ? '<p class="meta">Loading…</p>' : !list.length ? '<p class="meta">Nothing uploaded yet.</p>' : `<div class="gwassets">${list.map(a => `<figure>${String(a.type || '').startsWith('image/') ? `<a href="${h(ASSET_URL(a.path))}" target="_blank" rel="noopener"><img src="${h(ASSET_URL(a.path))}" alt="${h(a.name || '')}" loading="lazy"></a>` : `<a class="vid" href="${h(ASSET_URL(a.path))}" target="_blank" rel="noopener">Video</a>`}<figcaption><span>${h(a.by || '')}</span><span><a href="${h(ASSET_URL(a.path))}?download=${encodeURIComponent(a.name || 'file')}">Download</a> · <button type="button" class="lnk" data-gw="assetDel" data-id="${a.id}" data-g="${x.id}">Remove</button></span></figcaption></figure>`).join('')}</div>`}</section>`; };
const loadAssets = async gid => { const r = await sb.rpc('gw_assets', { g: gid }); G.assets = { ...(G.assets || {}), [gid]: r.error ? [] : (r.data || []) }; redraw(); };
const isMine = pid => S.programs.some(p => p.id === pid);
const shopOf = pid => { const p = S.programs.find(x => x.id === pid); return p?.settings?.shop_domain || p?.shopify_domain || ''; };
/** The product's own page on its store, to see every photo and detail. */
const onStore = (u, t) => u && /^https:\/\//.test(u) ? `<a href="${h(u)}" target="_blank" rel="noopener" aria-label="See ${h(t)} on the store (opens a new tab)" style="display:inline-block;font-size:13px;font-weight:600;color:var(--ink);text-underline-offset:3px;padding:6px 0">See it on the store ↗</a>` : '';
const repLabel = id => { const r = S.reps[id]; return r ? r.first_name + (r.last_initial ? ' ' + r.last_initial + '.' : '') + (r.handle ? ' (@' + handle(r.handle) + ')' : '') : 'A rep'; };
const redraw = () => { if (S.tab === 'giveaways') { const y = scrollY; CB.render(); scrollTo(0, y); } };

async function fn(body) {
  const r = await sb.functions.invoke('giveaways', { body });
  if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch {} return { error: m }; }
  return r.data || {};
}

/* ---------- load ---------- */
async function load() {
  const ids = S.programs.map(p => p.id);
  if (!ids.length) return;
  const g = await sb.from('giveaways').select('*').in('program_id', ids).order('created_at', { ascending: false });
  if (g.error) { G.missing = /giveaways/.test(g.error.message || '') ; G.list = []; return; }
  G.missing = false; G.list = g.data || [];
  const gids = G.list.map(x => x.id);
  if (!gids.length) { G.days = []; G.partners = []; G.winners = []; return; }
  const [d, p] = await Promise.all([
    sb.from('giveaway_days').select('*').in('giveaway_id', gids),
    sb.from('giveaway_partners').select('*').in('giveaway_id', gids).order('created_at')
  ]);
  G.days = d.data || []; G.partners = p.data || [];
  const dids = G.days.map(x => x.id);
  G.winners = dids.length ? ((await sb.from('giveaway_winners').select('*').in('day_id', dids)).data || []) : [];
  for (const k of Object.keys(G.entries)) if (!dids.includes(k)) delete G.entries[k];
}
async function loadEntries(did) {
  const all = async page => { const out = []; for (;;) { const r = await page(out.length, out.length + 999); if (!r.data?.length) return out; out.push(...r.data); } }; // 1,000 rows at a time
  const [rows, emails] = await Promise.all([
    all((a, b) => sb.from('giveaway_entries').select('*').eq('day_id', did).order('entries', { ascending: false }).order('username').range(a, b)),
    all((a, b) => sb.from('giveaway_email_entries').select('email,instagram,marketing_ok,created_at').eq('day_id', did).order('created_at').order('email').range(a, b))
  ]);
  G.entries[did] = { rows, emails };
}
async function refresh() { await load(); redraw(); }

/* ---------- views ---------- */
function view() {
  if (G.missing) return `<h2>Collab <em>giveaways</em></h2><div class="empty"><p>${kept('Giveaways switch on once the giveaways database update is run in Supabase (backend/giveaways.sql).')}</p></div>`;
  if (G.edit) return editView();
  if (G.open && gwOf(G.open)) return detailView(gwOf(G.open));
  const list = G.list.filter(x => CB.inBrand(x.program_id));
  const asks = list.filter(x => x.status === 'requested');
  const active = list.filter(x => !['requested', 'declined', 'cancelled'].includes(x.status));
  const card = x => { const ps = partnersOf(x.id).filter(p => p.status !== 'declined'), ok = ps.filter(p => p.status === 'approved').length, ds = daysOf(x.id), drawn = ds.filter(d => d.draw).length;
    return `<li><div><div class="who">${h(x.title)}</div><div class="meta">${x.host_rep_id ? 'Hosted by ' + h(repLabel(x.host_rep_id)) + ' · ' + h(OCC[x.occasion]) + ' · ' : ''}${h(KINDS.find(k => k[0] === x.kind)?.[1] || '')}${x.starts_on ? ' · ' + h(CB.fmt(x.starts_on)) + (x.ends_on && x.ends_on !== x.starts_on ? ' to ' + h(CB.fmt(x.ends_on)) : '') : ''}${S.brand === 'all' && S.programs.length > 1 ? ' · ' + h(CB.progName(x.program_id)) : ''}</div>
      <div class="meta">${ps.length} partner${ps.length === 1 ? '' : 's'}${ps.length ? ` · ${ok} approved` : ''} · ${ds.length} ${ds.length === 1 ? 'post' : 'posts'}${drawn ? ` · ${drawn} drawn` : ''}</div></div>
      <div class="row"><span class="pill ${x.status === 'live' ? 'ok' : x.status === 'done' ? '' : 'warn'}">${h({ draft: 'Planning', live: 'Live', done: 'Done' }[x.status] || x.status)}</span><button class="b sm" data-gw="open" data-id="${x.id}">Open</button></div></li>`; };
  return `<div class="row sp" style="margin-bottom:18px"><div><h2>Collab <em>giveaways</em></h2><p class="lead">${kept('Run giveaways with partner brands from start to finish: partner sign-off, entries counted from the post, a fair draw everyone can check, winner details, and prize orders straight to Shopify. Partners join free.')}</p></div>
    ${active.length ? `<div class="row"><button class="b" data-gw="new">New giveaway</button></div>` : ''}</div>
  ${asks.length ? `<section class="panel" style="margin-bottom:18px"><h3>Rep requests</h3><ul class="list">${asks.map(x => `<li><div><div class="who">${h(repLabel(x.host_rep_id))} · ${h(OCC[x.occasion] || '')}</div><div class="meta">${h(x.title)}${x.starts_on ? ' · around ' + h(CB.fmt(x.starts_on)) : ''}</div>${x.request_note ? `<div class="meta">“${h(x.request_note)}”</div>` : ''}</div>
    <div class="row"><input id="gwr_${x.id}" placeholder="Note to the rep (optional)" style="min-width:200px;margin:0"><button class="b sm" data-gw="repYes" data-id="${x.id}">Approve</button><button class="b sm ghost" data-gw="repNo" data-id="${x.id}">Not this time</button></div></li>`).join('')}</ul></section>` : ''}
  ${active.length ? `<section class="panel"><ul class="list">${active.map(card).join('')}</ul></section>` : `<div class="empty"><h2>No giveaways <em>yet</em></h2><p>${kept('Start one for your next collab. Each partner gets a private page to approve their prize and draft, no account needed.')}</p><button class="b" data-gw="new">New giveaway</button></div>`}
  ${perkPanel()}`;
}

function perkPanel() {
  const ps = S.programs.filter(p => CB.inBrand(p.id)); if (!ps.length) return '';
  return `<section class="panel mt"><h3>Rep giveaways (a perk)</h3><p class="meta">${kept('Reps can ask to host a giveaway on their own Instagram for a birthday, a gotcha day, a theme, a follower milestone, or just more reach. You approve it and supply the prize. Hosting earns them points when the winner is drawn, so it never costs their rewards.')}</p>
  ${ps.map(p => { const st = { rep_perk: true, min_tier: 'Insider', per_season: 1, host_points: 75, prize_budget: 75, ...(p.settings?.giveaways || {}) }, tiers = (p.settings?.tiers_v2 || p.settings?.tiers || [{ name: 'Rising' }, { name: 'Insider' }, { name: 'Icon' }]).map(t => t.name);
    return `<form data-gwform="perk" data-id="${p.id}" class="mt">${ps.length > 1 ? `<p class="who">${h(p.name)}</p>` : ''}<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="on" ${st.rep_perk ? 'checked' : ''} style="width:auto;margin:0"> Reps can ask to host</label>
    <div class="f2"><label>Unlocks at<select name="tier">${tiers.map(t => `<option ${t === st.min_tier ? 'selected' : ''}>${h(t)}</option>`).join('')}</select></label><label>Per rep each season<input name="per" type="number" min="0" max="12" value="${h(st.per_season)}"></label>
    <label>Points for hosting<input name="pts" type="number" min="0" max="1000" value="${h(st.host_points)}"></label><label>Prize budget per giveaway ($)<input name="budget" type="number" min="0" max="5000" value="${h(st.prize_budget)}"></label></div><button class="b sm">Save</button></form>`; }).join('')}</section>`;
}

function editView() {
  const e = G.edit, x = e.id ? gwOf(e.id) : null, r = { tag_entries: true, max_tags: null, story_bonus: 1, email_bonus: 1, require_follow_host: true, require_like: true, backups: 4, exclude: [], ...(x?.entry_rules || {}) };
  const progs = S.programs;
  return `<section class="panel"><form data-gwform="basics"><div class="row sp"><h3>${x ? 'Edit giveaway' : 'New giveaway'}</h3><button type="button" class="b sm ghost" data-gw="cancelEdit">Cancel</button></div>
  ${!x && progs.length > 1 ? `<label>Hosted by<select name="prog">${progs.map(p => `<option value="${p.id}" ${S.brand === p.id ? 'selected' : ''}>${h(p.name)}${p.instagram_handle ? ' · @' + h(handle(p.instagram_handle)) : ''}</option>`).join('')}</select></label>` : ''}
  <label>Name<input name="title" required maxlength="120" value="${h(x?.title || '')}" placeholder="12 Days of Giving"></label>
  <p class="meta">Type</p><div class="chips" style="margin-bottom:12px">${KINDS.map(([k, l]) => `<label class="chip" style="margin:0"><input type="radio" name="kind" value="${k}" ${(x?.kind || 'single') === k ? 'checked' : ''} style="width:auto;margin:0 6px 0 0">${l}</label>`).join('')}</div>
  <div class="f2"><label>Starts<input name="starts" type="date" value="${h(x?.starts_on || '')}"></label><label>Ends<input name="ends" type="date" value="${h(x?.ends_on || '')}"></label>
  <label>Open to<select name="elig"><option value="us" ${x?.eligibility !== 'worldwide' ? 'selected' : ''}>U.S. residents</option>${x?.eligibility === 'worldwide' ? '<option value="worldwide" selected>Worldwide (no longer offered for new giveaways)</option>' : ''}</select></label><p class="meta">${kept('Giveaways are open to U.S. residents only. Other countries have their own giveaway rules, and some require registration first.')}</p>
  <label>Minimum age<input name="age" type="number" min="13" max="21" value="${h(x?.min_age ?? 18)}"></label></div>
  ${!x ? `<label>Number of posts<input name="ndays" type="number" min="1" max="31" value="1"><span class="meta">${kept('One post per day for a multi-day giveaway. You can add or remove days later.')}</span></label>` : ''}
  <p class="meta mt"><b>How entries count</b></p>
  <div class="f2"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="tags" ${r.tag_entries ? 'checked' : ''} style="width:auto;margin:0"> 1 entry per friend tagged</label>
  <label>Most tags that count (blank = no limit)<input name="max" type="number" min="1" value="${h(r.max_tags ?? '')}"></label>
  <label>Bonus for a story share<input name="story" type="number" min="0" max="10" value="${h(r.story_bonus)}"></label>
  <label>Bonus for email entry<input name="email" type="number" min="0" max="10" value="${h(r.email_bonus)}"></label>
  <label>Backup winners<input name="backups" type="number" min="0" max="10" value="${h(r.backups)}"></label></div>
  <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="follow" ${r.require_follow_host ? 'checked' : ''} style="width:auto;margin:0"> Winner must follow the host (checked when they message you)</label>
  <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="like" ${r.require_like ? 'checked' : ''} style="width:auto;margin:0"> Winner must like the post (you tick this off by hand: Instagram doesn't share likes)</label>
  <label>Never count these accounts (comma separated)<input name="excl" value="${h((r.exclude || []).join(', '))}" placeholder="@yourotherbrand, @teammate"><span class="meta">${kept('The host, every partner, and your own brands are left out automatically.')}</span></label>
  <label>How to enter (the steps in your caption)<textarea name="how" maxlength="2000" placeholder="1. Like this post&#10;2. Follow @host and every partner&#10;3. Tag friends in the comments (each tag is an entry)&#10;4. Share to your story and tag us for a bonus entry">${h(x?.how_to_enter || '')}</textarea></label>
  <button class="b">${x ? 'Save' : 'Create giveaway'}</button></form></section>`;
}

function detailView(x) {
  const ds = daysOf(x.id), ps = partnersOf(x.id), mine = isMine(x.program_id);
  const total = ps.filter(p => p.status !== 'declined').reduce((s, p) => s + Number(p.prize_value || 0) * (p.day_id ? 1 : Math.max(1, ds.length)), 0);
  const host = S.programs.find(p => p.id === x.program_id);
  return `<div class="row sp"><div><button class="b sm ghost" data-gw="back">← All giveaways</button><h2 class="mt">${h(x.title)}</h2>
    <p class="lead">${x.host_rep_id ? 'Hosted by ' + h(repLabel(x.host_rep_id)) + ' for ' + h(host?.name || '') + ' · ' + h(OCC[x.occasion]) : 'Hosted by ' + h(host?.name || '')}${host?.instagram_handle && !x.host_rep_id ? ' (@' + h(handle(host.instagram_handle)) + ')' : ''} · ${x.eligibility === 'us' ? 'U.S. only' : 'Worldwide'} · ${x.min_age}+${total ? ' · ' + money(total) + ' in prizes' : ''}</p></div>
    <div class="row">${mine ? `<button class="b sm ghost" data-gw="edit" data-id="${x.id}">Edit</button>` : ''}${x.status === 'draft' ? `<button class="b sm" data-gw="status" data-id="${x.id}" data-s="live">Go live</button>` : x.status === 'live' ? `<button class="b sm ghost" data-gw="status" data-id="${x.id}" data-s="done">Mark done</button>` : `<button class="b sm ghost" data-gw="status" data-id="${x.id}" data-s="live">Reopen</button>`}
    <button class="b sm ghost" data-gw="report" data-id="${x.id}">Copy results link</button></div></div>
  ${total >= 5000 ? `<section class="panel brief" style="margin-bottom:16px"><p><b>${money(total)} in prizes.</b> ${kept('Over $5,000, New York and Florida require the giveaway to be registered and bonded before it starts (filed at least 7 to 30 days ahead), and Rhode Island has rules for retail sweepstakes. Check with a lawyer before you go live.')}</p></section>` : ''}
  ${partnersView(x, ds, ps)}
  ${assetsView(x)}
  ${ds.map(d => dayView(x, d, ps)).join('')}
  <section class="panel mt"><div class="row sp"><h3 style="margin:0">Posts</h3><button class="b sm ghost" data-gw="addDay" data-id="${x.id}">Add a day</button></div><p class="meta">${kept('Each post gets its own entries and its own draw.')}</p></section>
  ${rulesView(x, ds, ps, total)}
  ${runnerUpView(x)}`;
}

function partnersView(x, ds, ps) {
  const dayOpts = sel => `<option value="">Every day</option>${ds.map(d => `<option value="${d.id}" ${sel === d.id ? 'selected' : ''}>Day ${d.day_no}: ${h(d.title)}</option>`).join('')}`;
  const past = [...new Map([...G.partners.filter(p => p.giveaway_id !== x.id), ...(S.partners || []).map(p => ({ name: p.name, instagram: p.instagram, contact_email: p.contact_email, website: p.website }))]
    .filter(p => !ps.some(q => q.name.toLowerCase() === p.name.toLowerCase())).map(p => [p.name.toLowerCase(), p])).values()].slice(0, 30);
  const link = p => SITE + 'gw.html?p=' + p.portal_key;
  const shopProg = p => p.shop_program_id ? S.programs.find(q => q.id === p.shop_program_id) : null;
  const row = p => { const [st, cls] = PSTAT[p.status] || [p.status, '']; const d = ds.find(y => y.id === p.day_id); const sp = shopProg(p);
    return `<li><div><div class="who">${h(p.name)}${p.instagram ? ` <a class="meta" href="${h(igUrl(p.instagram))}" target="_blank" rel="noopener">@${h(handle(p.instagram))}</a>` : ''}</div>
      <div class="meta">${d ? 'Day ' + d.day_no + ' · ' : ''}${h(p.prize || 'Prize to add')}${p.prize_value ? ' · ' + money(p.prize_value) : ''}${p.prize_options ? ' · winner picks ' + h(p.prize_options) : ''}${p.ships_prize ? '' : ' · host ships'}</div>
      ${(p.shop_items || []).length ? `<div class="meta">In ${h(sp?.name || 'their')} store: ${p.shop_items.map(i => h(i.title)).join(', ')}</div>` : ''}
      ${(p.product_links || []).length ? `<div class="meta">Products they picked: ${p.product_links.map((u, i) => `<a href="${h(u)}" target="_blank" rel="noopener">${h(linkLabel(u, i))}</a>`).join(', ')}</div>` : ''}
      ${p.note ? `<div class="meta" style="color:var(--warn)">“${h(p.note)}”</div>` : ''}</div>
      <div class="row"><span class="pill ${cls}">${st}</span><button class="b sm ghost" data-gw="pLink" data-id="${p.id}">Copy their link</button>${p.contact_email ? `<a class="b sm ghost" href="mailto:${h(p.contact_email)}?subject=${encodeURIComponent('Your giveaway page: ' + x.title)}&body=${encodeURIComponent(`Hi ${p.name} team,\n\nHere's your private page for ${x.title}. It has your prize, the draft caption and carousel, and the dates. Approve it or ask for changes there${p.status === 'invited' ? '' : ''}:\n\n${link(p)}\n\nThank you!`)}">Email</a>` : ''}
      ${sp && isMine(sp.id) ? `<button class="b sm ghost" data-gw="pickItems" data-id="${p.id}">${(p.shop_items || []).length ? 'Change store items' : 'Link store items'}</button>` : ''}<button class="b sm ghost" data-gw="pEdit" data-id="${p.id}">Edit</button></div>
      ${G.pick?.pid === p.id ? pickerView(p) : ''}${G.pEdit === p.id ? partnerForm(x, ds, p, dayOpts) : ''}</li>`; };
  return `<section class="panel"><div class="row sp"><h3 style="margin:0">Partners and prizes</h3><span class="meta">${ps.filter(p => p.status === 'approved').length} of ${ps.filter(p => p.status !== 'declined').length} approved</span></div>
  ${ps.length ? `<ul class="list mt">${ps.map(row).join('')}</ul>` : `<p class="meta">${kept('Add each brand in the giveaway, including your own. Each partner gets a private page with their day, prize, and draft to approve.')}</p>`}
  ${past.length ? `<details class="mt"><summary class="meta"><b>Add a past partner</b></summary><div class="chips mt">${past.map((p, i) => `<button class="chip" data-gw="pastAdd" data-i="${i}">${h(p.name)}</button>`).join('')}</div></details>` : ''}
  ${G.pEdit === 'new' ? partnerForm(x, ds, null, dayOpts) : `<button class="b sm mt" data-gw="pEdit" data-id="new">Add a partner</button>`}</section>`;
}
function partnerForm(x, ds, p, dayOpts) {
  const progs = S.programs.filter(q => shopOf(q.id));
  const dir = G.dir || [];
  return `<form data-gwform="partner" data-id="${p?.id || ''}" class="panel mt" style="background:var(--card2);box-shadow:none"><div class="f2">
    <label>Brand<input name="nm" required maxlength="80" value="${h(p?.name || '')}"></label><label>Instagram<input name="ig" maxlength="60" placeholder="@brand" value="${h(p?.instagram || '')}"></label>
    <label>Contact email<input name="em" type="email" maxlength="200" value="${h(p?.contact_email || '')}"></label><label>Day<select name="day">${dayOpts(p?.day_id)}</select></label>
    <label>Prize<input name="prize" maxlength="300" value="${h(p?.prize || '')}" placeholder="Dune Bed + Koko Maxi"></label><label>Retail value ($)<input name="val" type="number" step="0.01" min="0" value="${h(p?.prize_value ?? '')}"></label>
    <label>Winner picks<input name="opts" maxlength="200" value="${h(p?.prize_options || '')}" placeholder="Size and color"></label>
    <label>Prize ships from<select name="shop"><option value="">The partner, by hand (tracking on their page)</option>${progs.map(q => `<option value="${q.id}" ${p?.shop_program_id === q.id ? 'selected' : ''}>${h(q.name)}'s Shopify (automatic order)</option>`).join('')}${dir.filter(d => !isMine(d.id)).map(d => `<option value="${d.id}" ${p?.shop_program_id === d.id ? 'selected' : ''}>${h(d.name)}'s Shopify, on The Collabist (they approve)</option>`).join('')}</select></label></div>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="ships" ${p ? (p.ships_prize ? 'checked' : '') : 'checked'} style="width:auto;margin:0"> The partner ships this prize to the winner</label>
    <div class="row"><button class="b sm">${p ? 'Save' : 'Add partner'}</button><button type="button" class="b sm ghost" data-gw="pEditCancel">Cancel</button>${p ? `<button type="button" class="b sm ghost" data-gw="pDel" data-id="${p.id}">Remove</button>` : ''}</div></form>`;
}
function pickerView(p) {
  const pk = G.pick;
  return `<div class="panel mt" style="background:var(--card2);box-shadow:none;width:100%"><div class="row"><input id="gwq" placeholder="Search the store" value="${h(pk.q || '')}" style="flex:1;margin:0"><button class="b sm ghost" data-gw="pickSearch">Search</button></div>
  ${pk.err ? `<p class="meta" style="color:var(--warn)">${h(pk.err)}</p>` : ''}
  <ul class="list mt">${(pk.products || []).map(x => { const on = pk.items.some(i => i.product_id === x.product_id);
    return `<li><div class="row">${x.image ? `<img src="${h(x.image)}" alt="" width="44" height="44" style="border-radius:10px;object-fit:cover">` : ''}<div><div class="who">${h(x.title)}</div><div class="meta">${x.variants.length} option${x.variants.length === 1 ? '' : 's'}</div>${onStore(x.url, x.title)}</div></div>
      <button class="b sm ${on ? '' : 'ghost'}" data-gw="pickToggle" data-id="${h(x.product_id)}">${on ? 'Added' : 'Add'}</button></li>`; }).join('') || `<li><span class="meta">${pk.products ? 'No products matched.' : 'Loading…'}</span></li>`}</ul>
  <div class="row mt"><button class="b sm" data-gw="pickSave">Save ${pk.items.length} item${pk.items.length === 1 ? '' : 's'}</button><button class="b sm ghost" data-gw="pickClose">Cancel</button></div></div>`;
}

function dayView(x, d, ps) {
  const ent = G.entries[d.id], ws = winnersOf(d.id), dayPs = ps.filter(p => p.status !== 'declined' && (!p.day_id || p.day_id === d.id));
  const open = G.dayOpen === d.id;
  const kp = ent ? { n: ent.rows.filter(r => r.entries > 0).length, e: ent.rows.reduce((s, r) => s + r.entries, 0), st: ent.rows.filter(r => r.story_share && !r.excluded).length, em: ent.emails.length } : null;
  return `<section class="panel mt"><div class="row sp"><div><span class="eyebrow">Day ${d.day_no}</span><h3 style="margin:2px 0 4px">${h(d.title)}</h3>
    <p class="meta">${d.opens_at ? 'Opens ' + h(dt(d.opens_at)) : 'Set the dates'}${d.closes_at ? ' · closes ' + h(dt(d.closes_at)) : ''}${d.post_url ? ` · <a href="${h(d.post_url)}" target="_blank" rel="noopener">the post</a>` : ' · no post link yet'}${d.review_by ? ' · partner review by ' + h(CB.fmt(d.review_by)) : ''}</p>
    ${d.sync_note ? `<p class="meta">Last sync ${h(dt(d.synced_at))}: ${h(d.sync_note)}</p>` : ''}</div>
    <div class="row"><button class="b sm ghost" data-gw="dayEdit" data-id="${d.id}">${G.dayEdit === d.id ? 'Close' : 'Edit'}</button>${d.post_url ? `<button class="b sm" data-gw="sync" data-id="${d.id}" ${G.busy === 'sync' + d.id ? 'disabled' : ''}>${G.busy === 'sync' + d.id ? 'Counting…' : 'Count entries'}</button>` : ''}<button class="b sm ghost" data-gw="dayOpen" data-id="${d.id}">${open ? 'Hide entries' : 'Entries'}</button></div></div>
  ${G.dayEdit === d.id ? dayForm(x, d) : ''}
  ${open ? `<div class="mt">${!ent ? '<p class="meta">Loading…</p>' : `<div class="kpis"><div class="kpi"><b>${kp.n}</b><span>eligible entrants</span></div><div class="kpi"><b>${kp.e}</b><span>entries</span></div><div class="kpi"><b>${kp.st}</b><span>story shares</span></div><div class="kpi"><b>${kp.em}</b><span>email entries</span></div></div>
    <div class="row sp"><p class="meta">${kept('Entries are tags in comments before the close. Late comments, brand accounts, and self-tags are left out. Exclude or add a bonus by hand; a recount keeps your changes.')}</p><div class="row"><button class="b sm ghost" data-gw="entryLink" data-id="${d.id}">Copy email entry link</button>${ent.emails.length ? `<button class="b sm ghost" data-gw="emailCsv" data-id="${d.id}">Email list (CSV)</button>` : ''}</div></div>
    <div style="overflow:auto;max-height:420px"><table><thead><tr><th style="text-align:left">Entrant</th><th>Tags</th><th>Story</th><th>Email</th><th>Bonus</th><th>Entries</th><th></th></tr></thead><tbody>${ent.rows.map(r => `<tr><td><a href="${h(igUrl(r.username))}" target="_blank" rel="noopener">@${h(r.username)}</a>${r.excluded ? ` <span class="pill warn">${h(r.excluded)}</span>` : ''}</td><td style="text-align:center">${r.tags}</td><td style="text-align:center">${r.story_share ? '✓' : ''}</td><td style="text-align:center">${r.email ? '✓' : ''}</td><td style="text-align:center">${r.bonus || ''}</td><td style="text-align:center"><b>${r.entries}</b></td>
      <td><div class="row" style="flex-wrap:nowrap">${r.excluded ? `<button class="b sm ghost" data-gw="incl" data-id="${d.id}" data-u="${h(r.username)}">Count</button>` : `<button class="b sm ghost" data-gw="excl" data-id="${d.id}" data-u="${h(r.username)}">Exclude</button><button class="b sm ghost" data-gw="bonus" data-id="${d.id}" data-u="${h(r.username)}">+1</button>`}</div></td></tr>`).join('') || `<tr><td colspan="7" class="meta">${d.post_url ? 'Tap Count entries to pull the comments.' : 'Add the post link first.'}</td></tr>`}</tbody></table></div>`}</div>` : ''}
  ${drawView(x, d, ws, dayPs)}</section>`;
}
function dayForm(x, d) {
  return `<form data-gwform="day" data-id="${d.id}" class="mt"><div class="f2"><label>Title<input name="title" maxlength="120" value="${h(d.title)}"></label>
    <label>Entries open<input name="opens" type="datetime-local" value="${h(local(d.opens_at))}"></label><label>Entries close<input name="closes" type="datetime-local" value="${h(local(d.closes_at))}"></label>
    <label>Open to<select name="elig"><option value="">Same as the giveaway</option><option value="us" ${d.eligibility === 'us' ? 'selected' : ''}>U.S. residents</option>${d.eligibility === 'worldwide' ? '<option value="worldwide" selected>Worldwide (no longer offered)</option>' : ''}</select></label>
    <label>Instagram post link<input name="url" maxlength="300" placeholder="https://www.instagram.com/p/…" value="${h(d.post_url || '')}"></label><label>Carousel or assets link<input name="assets" maxlength="500" placeholder="https://…" value="${h(d.assets_url || '')}"></label>
    <label>Partner review by<input name="review" type="date" value="${h(d.review_by || '')}"></label></div>
    <label>Draft caption (partners see and approve this)<textarea name="cap" maxlength="2200">${h(d.caption || '')}</textarea></label>
    <p class="meta" style="margin-top:-6px"><button type="button" class="b sm ghost" data-gw="capTags" data-id="${d.id}">Add every brand's tag</button> ${kept('Adds the host and each partner on this post, once each.')}</p>
    <div class="row"><button class="b sm">Save day</button>${!d.draw ? `<button type="button" class="b sm ghost" data-gw="dayDel" data-id="${d.id}">Remove day</button>` : ''}</div></form>`;
}
function drawView(x, d, ws, dayPs) {
  const closed = !d.closes_at || Date.now() > new Date(d.closes_at).getTime();
  if (!d.draw) return `<div class="row sp mt"><p class="meta">${closed ? kept('Ready when you are: count the entries one last time, then draw.') : 'Draw after entries close.'}</p>${d.post_url ? `<button class="b sm" data-gw="draw" data-id="${d.id}" ${!closed || G.busy === 'draw' + d.id ? 'disabled' : ''}>${G.busy === 'draw' + d.id ? 'Drawing…' : 'Draw the winner'}</button>` : ''}</div>`;
  const shopPs = dayPs.filter(p => (p.shop_items || []).length);
  const msg = w => `Congratulations, you won ${x.title}${x.kind === 'multi_day' ? ': ' + d.title : ''}! 🎉 Please fill in your details here within 48 hours so we can send your prize: ${SITE}gw.html?c=${w.claim_key}`;
  const wRow = w => { const c = w.claim, cur = w.rank === ws.find(y => y.status !== 'skipped')?.rank;
    return `<li style="${w.status === 'skipped' ? 'opacity:.55' : ''}"><div><div class="who">${w.rank === 0 ? 'Winner' : 'Backup ' + w.rank}: <a href="${h(igUrl(w.username))}" target="_blank" rel="noopener">@${h(w.username)}</a> <span class="meta">· ${w.entries} entries</span></div>
      <div class="meta">${h(WSTAT[w.status] || w.status)}${w.follows_host === true ? ' · follows the host ✓' : w.follows_host === false ? ' · <b style="color:var(--warn)">doesn\'t follow the host</b>' : ''}${w.skip_reason ? ' · ' + h(w.skip_reason) : ''}</div>
      ${cur && !c && w.checks?.link_sent ? `<div class="meta">${h(linkLine(w.checks.link_sent))}</div>` : ''}
      ${c ? `<div class="meta">${h(c.name)} · ${h(c.email)} · ${h(c.address)}${c.us_resident ? ' · U.S. resident' : ''} · ${x.min_age}+ confirmed</div>${Object.entries(c.choices || {}).map(([pid, ch]) => { const p = dayPs.find(q => q.id === pid); return ch && (ch.text || (ch.variants || []).length) ? `<div class="meta">${h(p?.name || '')}: ${h([...(ch.variants || []).map(v => v.label), ch.text].filter(Boolean).join(' · '))}</div>` : ''; }).join('')}${c.note ? `<div class="meta">Swaps or notes: ${h(c.note)}</div>` : ''}` : ''}
      ${cur ? `<div class="chips mt">${[['liked', 'Liked the post'], ['follows_partners', 'Follows every partner'], ['story_ok', 'Entries look real']].map(([k, l]) => `<button class="chip" data-gw="check" data-id="${w.id}" data-k="${k}" aria-pressed="${!!w.checks?.[k]}">${l}</button>`).join('')}</div>` : ''}
      ${cur && shopPs.length && c ? `<div class="mt">${shopPs.map(p => { const s = w.shipping?.[p.id], sp = S.programs.find(q => q.id === p.shop_program_id);
        return `<div class="row meta">${h(p.name)}: ${s?.order_name ? `order ${h(s.order_name)}${s.tracking ? ' · shipped, tracking ' + (s.tracking_url ? `<a href="${h(s.tracking_url)}" target="_blank" rel="noopener">${h(s.tracking)}</a>` : h(s.tracking)) : s.cancelled ? ' · cancelled in Shopify' : ' · to pack'}` : sp ? `<button class="b sm" data-gw="order" data-id="${w.id}" data-p="${p.id}">Approve order in ${h(sp.name)}'s Shopify</button>` : `waiting on ${h(p.name)} to approve on their partner page`}</div>`; }).join('')}</div>` : ''}
      ${G.claimFor === w.id ? claimForm(x, d, w, dayPs) : ''}</div>
      <div class="row">${cur ? `<button class="b sm" data-gw="dmOpen" data-id="${w.id}">Message winner</button><button class="b sm ghost" data-gw="dmCopy" data-id="${w.id}">Copy DM</button><button class="b sm ghost" data-gw="claimLink" data-id="${w.id}">Copy claim link</button>${!c && ['drawn', 'contacted'].includes(w.status) ? `<button class="b sm ghost" data-gw="sendLink" data-id="${w.id}">${w.checks?.link_sent ? 'Send link again' : 'Send claim link'}</button>` : ''}<button class="b sm ghost" data-gw="claimFor" data-id="${w.id}">${c ? 'Edit details' : 'Enter details'}</button><button class="b sm ghost" data-gw="skip" data-id="${w.id}">Skip</button>` : ''}</div></li>`; };
  G._msg = msg;
  return `<div class="mt"><div class="row sp"><p class="meta"><b>Drawn ${h(dt(d.draw.drawn_at))}</b> · ${d.draw.entrants} entrants, ${d.draw.entries} entries · seed ${h(d.draw.seed)}${(d.draw.history || []).length ? ` · redrawn ${d.draw.history.length}×` : ''}</p>
    <div class="row"><button class="b sm ghost" data-gw="dmCheck" data-id="${d.id}" ${G.busy === 'dm' + d.id ? 'disabled' : ''}>${G.busy === 'dm' + d.id ? 'Checking…' : 'Check DMs and follows'}</button>${shopPs.length ? `<button class="b sm ghost" data-gw="tracking" data-id="${x.id}">Check Shopify for tracking</button>` : ''}<button class="b sm ghost" data-gw="redraw" data-id="${d.id}">Redraw</button></div></div>
    <ul class="list">${ws.map(wRow).join('')}</ul></div>`;
}
function claimForm(x, d, w, dayPs) {
  const c = w.claim || {}, a = c.addr || {};
  return `<form data-gwform="claim" data-id="${w.id}" class="panel mt" style="background:var(--card2);box-shadow:none"><p class="meta">${kept('Type in what the winner sent you. They can also fill this in themselves from the claim link.')}</p><div class="f2">
  <label>Full name<input name="name" required maxlength="120" value="${h(c.name || '')}"></label><label>Email<input name="email" type="email" required maxlength="200" value="${h(c.email || '')}"></label>
  <label>Address<input name="a1" required maxlength="200" value="${h(a.address1 || '')}"></label><label>Apt, suite<input name="a2" maxlength="100" value="${h(a.address2 || '')}"></label>
  <label>City<input name="city" required maxlength="100" value="${h(a.city || '')}"></label><label>State<input name="st" maxlength="40" placeholder="IL" value="${h(a.province || '')}"></label>
  <label>ZIP<input name="zip" maxlength="20" value="${h(a.zip || '')}"></label><label>Country<input name="ctry" maxlength="2" value="${h(a.country || 'US')}"></label>
  <label>Phone (for the carrier)<input name="phone" maxlength="40" value="${h(c.phone || '')}"></label></div>
  ${dayPs.map(p => { const ch = c.choices?.[p.id] || {}; return `<p class="who mt">${h(p.name)}: ${h(p.prize || '')}</p>${(p.shop_items || []).map(i => i.variants?.length > 1 ? `<label>${h(i.title)}<select name="v_${p.id}_${h(i.product_id)}"><option value="">Pick one</option>${i.variants.map(v => `<option value="${h(v.id)}" ${(ch.variants || []).some(y => y.variant_id === v.id) ? 'selected' : ''}>${h(v.title)}</option>`).join('')}</select></label>` : '').join('')}
    ${p.prize_options || !(p.shop_items || []).length ? `<label>${h(p.prize_options || 'Size, color, or other choices')}<input name="t_${p.id}" maxlength="300" value="${h(ch.text || '')}"></label>` : ''}`; }).join('')}
  <label>Swaps or notes<input name="note" maxlength="500" value="${h(c.note || '')}" placeholder="e.g. swap the pink for noir"></label>
  <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="us" ${c.us_resident ? 'checked' : ''} style="width:auto;margin:0"> The winner is a U.S. resident</label>
  <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="age" ${c.age_ok ? 'checked' : ''} style="width:auto;margin:0"> The winner confirmed they're ${x.min_age} or older</label>
  <div class="row"><button class="b sm">Save details</button><button type="button" class="b sm ghost" data-gw="claimFor" data-id="">Cancel</button></div></form>`;
}
function claimFrom(f, ps) {
  const v = n => (f[n]?.value || '').trim();
  const addr = { address1: v('a1'), address2: v('a2') || null, city: v('city'), province: v('st').toUpperCase() || null, zip: v('zip'), country: (v('ctry') || 'US').toUpperCase() };
  const choices = {};
  for (const p of ps) {
    const variants = (p.shop_items || []).flatMap(i => { if (i.variants?.length === 1) return [{ product_id: i.product_id, variant_id: i.variants[0].id, label: i.title }];
      const id = f['v_' + p.id + '_' + i.product_id]?.value; const vv = i.variants?.find(y => y.id === id); return vv ? [{ product_id: i.product_id, variant_id: vv.id, label: i.title + ' · ' + vv.title }] : []; });
    choices[p.id] = { variants, text: (f['t_' + p.id]?.value || '').trim() || null };
  }
  return { name: v('name'), email: v('email'), phone: v('phone') || null, addr, address: [addr.address1, addr.address2, addr.city + (addr.province ? ', ' + addr.province : '') + ' ' + addr.zip, addr.country].filter(Boolean).join(', '),
    us_resident: !!f.us?.checked, age_ok: !!f.age?.checked, choices, note: v('note') || null };
}

function rulesView(x, ds, ps, total) {
  return `<section class="panel mt"><div class="row sp"><h3 style="margin:0">Official rules</h3><button class="b sm ghost" data-gw="rulesGen" data-id="${x.id}">${x.rules_text ? 'Write them again' : 'Write them for me'}</button></div>
  <p class="meta">${kept('Filled in from this giveaway: sponsors, dates, who can enter, prizes and values, and “no purchase necessary.” Read them over, and have a lawyer check your template once.')}</p>
  ${x.rules_text ? `<form data-gwform="rules" data-id="${x.id}"><textarea name="t" style="min-height:260px">${h(x.rules_text)}</textarea><div class="row"><button class="b sm">Save rules</button><button type="button" class="b sm ghost" data-gw="rulesCopy" data-id="${x.id}">Copy</button></div></form>` : ''}</section>`;
}
function rulesText(x) {
  const ds = daysOf(x.id), ps = partnersOf(x.id).filter(p => p.status !== 'declined'), host = S.programs.find(p => p.id === x.program_id);
  const hostName = x.host_rep_id ? repLabel(x.host_rep_id) + ' with ' + (host?.name || '') : host?.name || '';
  const sponsors = [hostName, ...ps.map(p => p.name)].filter((v, i, a) => v && a.indexOf(v) === i);
  const d0 = ds[0], dN = ds[ds.length - 1], tz = x.timezone === 'America/Chicago' ? 'CT' : x.timezone;
  const when = d => d ? new Date(d).toLocaleString('en-US', { timeZone: x.timezone, month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ' + tz : '[date]';
  const total = ps.reduce((s, p) => s + Number(p.prize_value || 0) * (p.day_id ? 1 : Math.max(1, ds.length)), 0);
  const elig = x.eligibility === 'us' ? `legal residents of the 50 United States and the District of Columbia who are ${x.min_age} or older` : `people ${x.min_age} or older (or the age of majority where they live, if older), where giveaways like this are allowed by law`;
  const prizes = ds.map(d => { const dp = ps.filter(p => !p.day_id || p.day_id === d.id); return `${ds.length > 1 ? `Day ${d.day_no} (${d.title}): ` : ''}${dp.map(p => `${p.prize || 'a prize'} from ${p.name}${p.prize_value ? ` (approximate retail value ${money(p.prize_value)})` : ''}`).join('; ') || '[prize]'}.`; }).join('\n');
  const r = x.entry_rules || {};
  return `OFFICIAL RULES: ${x.title.toUpperCase()}

NO PURCHASE NECESSARY TO ENTER OR WIN. A PURCHASE WILL NOT INCREASE YOUR CHANCES OF WINNING. VOID WHERE PROHIBITED.

1. Sponsors. ${sponsors.join(', ')} (together, the "Sponsors"). This giveaway is in no way sponsored, endorsed, administered by, or associated with Instagram or Meta. By entering, you release Instagram and Meta from all liability.

2. Who can enter. Open to ${elig}. Employees of the Sponsors and their immediate families and households are not eligible.

3. Dates. ${ds.length > 1 ? `Each day is a separate giveaway with its own entries and winner. Day 1 opens ${when(d0?.opens_at)}; the last day closes ${when(dN?.closes_at)}. Each day's post states its own entry deadline.` : `Entries open ${when(d0?.opens_at)} and close ${when(d0?.closes_at)}.`} Our clock is the official clock.

4. How to enter. ${x.how_to_enter ? x.how_to_enter.replace(/\n+/g, ' ') : 'Follow the steps in the giveaway post on Instagram.'} ${r.tag_entries !== false ? `Each unique friend tagged in a comment on the post counts as one entry${r.max_tags ? `, up to ${r.max_tags} entries per person` : ''}. Tagging brand accounts or yourself does not count.` : 'One entry per person.'}${Number(r.story_bonus) ? ` Sharing the post to your Instagram story and tagging the host before the deadline earns ${r.story_bonus} bonus entr${Number(r.story_bonus) === 1 ? 'y' : 'ies'}.` : ''}${Number(r.email_bonus) ? ` Entering your email on the entry page linked from the post earns ${r.email_bonus} bonus entr${Number(r.email_bonus) === 1 ? 'y' : 'ies'}; agreeing to marketing emails is separate and not required.` : ''} Entries from fake, duplicate, or automated accounts, and comments after the deadline, are void. Your Instagram account must be public so we can see your entry.

5. Prizes. ${prizes}
Total approximate retail value of all prizes: ${money(total) || '[value]'}. ${ps.some(p => p.prize_options) ? 'Where a prize comes in sizes or colors, the winner picks, while supplies last. ' : ''}No cash or other substitution except by the Sponsor that provides the prize, which may substitute a prize of equal or greater value. Each prize is provided and shipped by the Sponsor named with it.

6. Winner selection. Within 3 days after entries close, the winner${ds.length > 1 ? ' for each day' : ''} is drawn at random from all eligible entries, weighted by the number of entries, by a computer draw with a recorded seed. ${r.backups ? `${r.backups} backup winners are drawn in order at the same time.` : ''} Odds of winning depend on the number of eligible entries received.

7. Winner notification. The winner is announced on Instagram and contacted by direct message from the host's official account, or with a private claim link from The Collabist by email or in the app. We will never ask for payment or passwords. The winner must reply and send their details within 48 hours${r.require_follow_host ? `, and must follow ${x.host_rep_id ? 'the host' : host?.name || 'the host'} on Instagram` : ''}${r.require_like ? ' and have liked the post' : ''}; otherwise the prize goes to the next backup. Prizes ship to ${x.eligibility === 'us' ? 'U.S. addresses only' : 'the winner\'s address; the winner pays any customs duties'}.

8. Taxes. The winner is responsible for any taxes on the prize. A winner of prizes worth $600 or more in a year from one Sponsor may be asked for tax information.

9. General. By entering you agree to these rules. The Sponsors may disqualify anyone who tampers with entries or breaks these rules, and may cancel or change the giveaway if it can't run as planned. By accepting a prize, the winner agrees the Sponsors may share their Instagram handle as the winner, except where prohibited.

10. Privacy. Winner details are used only to deliver the prize and are shared only with the Sponsor that ships it. Email entries are used as described on the entry page.

11. Winner list. For the winner's Instagram handle, message ${x.host_rep_id ? 'the host' : '@' + handle(host?.instagram_handle || '')} within 30 days after the giveaway ends.`;
}
function runnerUpView(x) {
  const r = x.runner_up || {};
  return `<section class="panel mt"><h3>Thank-you code for everyone who entered</h3><p class="meta">${kept('Turn entries into sales: share a code with everyone who didn\'t win. Make the code in your Shopify discounts, then add it here so it shows on the results page and in your reply to entrants.')}</p>
  <form data-gwform="runner" data-id="${x.id}" class="f2"><label>Code<input name="code" maxlength="40" value="${h(r.code || '')}" placeholder="THANKYOU15"></label><label>Percent off<input name="pct" type="number" min="1" max="90" value="${h(r.percent || '')}"></label><label>Ends<input name="ends" type="date" value="${h(r.ends_on || '')}"></label><label>&nbsp;<button class="b sm" style="display:block;margin-top:5px">Save code</button></label></form>
  ${x.runner_up?.code ? `<p class="meta">Reply to entrants: “Thank you for entering! Everyone who entered gets ${h(r.percent || '')}% off with code ${h(r.code)}${r.ends_on ? ' through ' + h(CB.fmt(r.ends_on)) : ''}.”</p>` : ''}</section>`;
}

/* ---------- actions ---------- */
const run = async (fnc, ok) => { try { const r = await fnc(); if (r && r.error) throw (r.error.message ? r.error : new Error(r.error)); ok && toast(ok); await refresh(); return true; } catch (e) { toast(kept("Couldn't save: " + (e.message || 'try again'))); return false; } };
const log = (gid, kind, detail, day_id = null) => sb.from('giveaway_log').insert({ giveaway_id: gid, day_id, kind, detail }).then(() => {});

document.addEventListener('click', e => {
  const t = e.target.closest('[data-gw]'); if (!t) return;
  const a = t.dataset.gw, id = t.dataset.id;
  if (a === 'new') { G.edit = { id: null }; return redraw(); }
  if (a === 'edit') { G.edit = { id }; return redraw(); }
  if (a === 'cancelEdit') { G.edit = null; return redraw(); }
  if (a === 'assetDel') { const gid = t.dataset.g, as = (G.assets?.[gid] || []).find(y => y.id === id); if (!as || !confirm('Remove this file for everyone?')) return;
    return (async () => { const r = await sb.storage.from('giveaway-assets').remove([as.path]); if (r.error) return toast(r.error.message); const d = await sb.from('giveaway_assets').delete().eq('id', id); if (d.error) return toast(d.error.message); toast('Removed'); loadAssets(gid); })(); }
  if (a === 'open') { loadAssets(id); G.open = id; G.dayOpen = null; scrollTo(0, 0); CB.render(); if (!G.dir) sb.from('brand_directory').select('id,name,instagram_handle').order('name').then(r => { G.dir = r.data || []; }); return; }
  if (a === 'back') { G.open = null; scrollTo(0, 0); return CB.render(); }
  if (a === 'status') return run(() => sb.from('giveaways').update({ status: t.dataset.s }).eq('id', id), { live: 'Live. Entries count from each post\'s open time.', done: 'Marked done', draft: 'Back to planning' }[t.dataset.s] || 'Saved');
  if (a === 'report') { const x = gwOf(id); return copy(SITE + 'gw.html?r=' + x.report_key, 'Results link copied. Partners can check every draw there.'); }
  if (a === 'repYes' || a === 'repNo') { const note = (document.getElementById('gwr_' + id)?.value || '').trim();
    return run(() => sb.rpc('gw_rep_decide', { g: id, yes: a === 'repYes', msg: note || null }), a === 'repYes' ? 'Approved. Add the prize next.' : 'Let them know. They can ask again later.').then(ok => { if (ok && a === 'repYes') { G.open = id; redraw(); } }); }
  if (a === 'addDay') { const ds = daysOf(id), n = (ds[ds.length - 1]?.day_no || 0) + 1;
    return run(() => sb.from('giveaway_days').insert({ giveaway_id: id, day_no: n, title: 'Day ' + n }), 'Day added'); }
  if (a === 'dayEdit') { G.dayEdit = G.dayEdit === id ? null : id; return redraw(); }
  if (a === 'dayDel') { if (!confirm('Remove this day and its entries?')) return; return run(() => sb.from('giveaway_days').delete().eq('id', id), 'Day removed'); }
  if (a === 'dayOpen') { G.dayOpen = G.dayOpen === id ? null : id; if (G.dayOpen && !G.entries[id]) loadEntries(id).then(redraw); return redraw(); }
  if (a === 'sync') { G.busy = 'sync' + id; redraw();
    return fn({ action: 'sync', day_id: id }).then(async r => { G.busy = null; toast(kept(r.error || r.note || 'Counted')); await load(); await loadEntries(id); G.dayOpen = id; redraw(); }); }
  if (a === 'excl' || a === 'incl' || a === 'bonus') { const u = t.dataset.u, row = G.entries[id]?.rows.find(r => r.username === u); if (!row) return;
    let patch; if (a === 'excl') { const why = prompt('Why exclude @' + u + '? (shows in the shared log)', 'doesn\'t follow the host'); if (why == null) return; patch = { excluded: why.slice(0, 80) || 'excluded by host', manual: true }; }
    else if (a === 'incl') patch = { excluded: null, manual: true }; else patch = { bonus: (row.bonus || 0) + 1, manual: true };
    const d = G.days.find(x => x.id === id);
    return (async () => { const r = await sb.from('giveaway_entries').update(patch).eq('day_id', id).eq('username', u); if (r.error) return toast(r.error.message);
      log(d.giveaway_id, a === 'excl' ? 'exclude' : a === 'incl' ? 'include' : 'bonus', { username: u, reason: patch.excluded || null }, id); await loadEntries(id); redraw(); })(); }
  if (a === 'entryLink') { const d = G.days.find(x => x.id === id); return copy(SITE + 'gw.html?e=' + d.entry_key, 'Email entry link copied. Put it in your bio or story.'); }
  if (a === 'emailCsv') { const ent = G.entries[id]; const rows = [['email', 'instagram', 'marketing_ok', 'entered_at'], ...ent.emails.map(m => [m.email, m.instagram, m.marketing_ok ? 'yes' : 'no', m.created_at])];
    const blob = new Blob([rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = 'giveaway-emails.csv'; l.click(); return; }
  if (a === 'draw' || a === 'redraw') { const reason = a === 'redraw' ? prompt('Why redraw? This goes in the shared log, and the first draw stays visible.', 'winner didn\'t respond in 48 hours') : null;
    if (a === 'redraw' && reason == null) return;
    G.busy = 'draw' + id; redraw();
    return fn({ action: 'draw', day_id: id, redo: a === 'redraw', reason }).then(async r => { G.busy = null; toast(r.error || `Winner: @${r.picks?.[0]}. Backups are lined up.` + linkToast(r.link_sent, r.picks?.[0])); await refresh(); }); }
  if (a === 'dmCheck') { G.busy = 'dm' + id; redraw();
    return fn({ action: 'dm_check', day_id: id }).then(async r => { G.busy = null; const w = r.winners || [];
      toast(r.error || (w.some(x => x.messaged) ? w.filter(x => x.messaged).map(x => '@' + x.username + (x.follows_host === true ? ' follows you' : x.follows_host === false ? ' doesn\'t follow you' : ' messaged')).join(' · ') : 'No messages from the winners yet.')); await refresh(); }); }
  if (a === 'capTags') { const d = G.days.find(y => y.id === id), x = gwOf(d.giveaway_id), ta = t.closest('form')?.querySelector('textarea[name=cap]'); if (!ta) return;
    const host = S.programs.find(q => q.id === x.program_id);
    const tags = [host?.instagram_handle, ...partnersOf(x.id).filter(q => q.status !== 'declined' && (!q.day_id || q.day_id === d.id)).map(q => q.instagram)].filter(Boolean).map(v => '@' + handle(v));
    const have = ta.value.toLowerCase(), add = [...new Set(tags)].filter(v => !new RegExp(v.replace(/[.]/g, '\\.') + '(?![a-z0-9._])', 'i').test(have));
    if (!tags.length) return toast('Add each partner\'s Instagram under Partners and prizes first');
    if (!add.length) return toast('Every brand is already tagged');
    ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + add.join(' '); return toast(add.length + (add.length === 1 ? ' tag' : ' tags') + ' added. Save the day to keep them.'); }
  if (a === 'dmOpen') { const w = G.winners.find(x => x.id === id); copy(G._msg(w), 'Message copied. Paste it into the chat that opens.'); window.open('https://ig.me/m/' + encodeURIComponent(handle(w.username)), '_blank', 'noopener'); return; }
  if (a === 'dmCopy') { const w = G.winners.find(x => x.id === id); return copy(G._msg(w), 'Message copied. Send it from the host account.'); }
  if (a === 'claimLink') { const w = G.winners.find(x => x.id === id); return copy(SITE + 'gw.html?c=' + w.claim_key, 'Claim link copied'); }
  if (a === 'sendLink') { const w = G.winners.find(x => x.id === id); t.disabled = true; t.textContent = 'Sending…';
    return fn({ action: 'send_link', winner_id: id }).then(async r => { toast(r.error || linkToast(r, w.username).trim()); await refresh(); }); }
  if (a === 'claimFor') { G.claimFor = G.claimFor === id ? null : id; return redraw(); }
  if (a === 'check') { const w = G.winners.find(x => x.id === id), k = t.dataset.k; return run(() => sb.from('giveaway_winners').update({ checks: { ...(w.checks || {}), [k]: !w.checks?.[k] } }).eq('id', id)); }
  if (a === 'skip') { const w = G.winners.find(x => x.id === id), why = prompt('Why skip @' + w.username + '? The next backup becomes the winner.', 'no reply in 48 hours'); if (why == null) return;
    const d = G.days.find(x => x.id === w.day_id); log(d.giveaway_id, 'skip', { username: w.username, reason: why }, d.id);
    return (async () => {
    const ok = await run(() => sb.from('giveaway_winners').update({ status: 'skipped', skip_reason: why.slice(0, 120) }).eq('id', id));
    if (!ok) return;
    // The next backup hears right away, the same way the winner did.
    const next = G.winners.filter(x => x.day_id === w.day_id && x.rank > w.rank && x.status !== 'skipped').sort((p, q) => p.rank - q.rank)[0];
    const x = gwOf(d.giveaway_id);
    if (!next || x?.entry_rules?.auto_link === false) return toast('Skipped. The next backup is up.');
    const r = await fn({ action: 'send_link', winner_id: next.id });
    toast('Skipped. @' + next.username + ' is up.' + (r.error ? ' ' + r.error : linkToast(r, next.username))); await refresh(); })(); }
  if (a === 'order') { if (!confirm('Create the $0 prize order in Shopify now? It ships like any other order.')) return; t.disabled = true; t.textContent = 'Creating…';
    return fn({ action: 'order', winner_id: id, partner_id: t.dataset.p }).then(async r => { toast(r.error || `Order ${r.order_name} is in Shopify, tagged Collabist giveaway.`); await refresh(); }); }
  if (a === 'tracking') return fn({ action: 'tracking', giveaway_id: id }).then(async r => { toast(r.error || (r.shipped ? `${r.shipped} prize${r.shipped === 1 ? '' : 's'} shipped.` : 'Nothing new has shipped yet.')); await refresh(); });
  if (a === 'pLink') { const p = G.partners.find(x => x.id === id); return copy(SITE + 'gw.html?p=' + p.portal_key, 'Their private page link is copied'); }
  if (a === 'pEdit') { G.pEdit = G.pEdit === id ? null : id; if (!G.dir) sb.from('brand_directory').select('id,name,instagram_handle').order('name').then(r => { G.dir = r.data || []; redraw(); }); return redraw(); }
  if (a === 'pEditCancel') { G.pEdit = null; return redraw(); }
  if (a === 'pDel') { if (!confirm('Remove this partner?')) return; G.pEdit = null; return run(() => sb.from('giveaway_partners').delete().eq('id', id), 'Removed'); }
  if (a === 'pastAdd') { const x = gwOf(G.open), ps = partnersOf(x.id);
    const past = [...new Map([...G.partners.filter(p => p.giveaway_id !== x.id), ...(S.partners || []).map(p => ({ name: p.name, instagram: p.instagram, contact_email: p.contact_email, website: p.website }))]
      .filter(p => !ps.some(q => q.name.toLowerCase() === p.name.toLowerCase())).map(p => [p.name.toLowerCase(), p])).values()].slice(0, 30);
    const p = past[+t.dataset.i]; if (!p) return;
    return run(() => sb.from('giveaway_partners').insert({ giveaway_id: x.id, name: p.name, instagram: p.instagram || null, contact_email: p.contact_email || null, website: p.website || null, shop_program_id: p.shop_program_id || null }), p.name + ' added. Add their prize next.'); }
  if (a === 'pickItems') { const p = G.partners.find(x => x.id === id); G.pick = { pid: id, prog: p.shop_program_id, q: '', items: [...(p.shop_items || [])], products: null }; redraw();
    return fn({ action: 'products', program_id: p.shop_program_id, q: '' }).then(r => { if (G.pick?.pid !== id) return; G.pick.products = r.products || []; G.pick.err = r.error || null; redraw(); }); }
  if (a === 'pickSearch') { const pk = G.pick; pk.q = document.getElementById('gwq')?.value || ''; pk.products = null; redraw();
    return fn({ action: 'products', program_id: pk.prog, q: pk.q }).then(r => { pk.products = r.products || []; pk.err = r.error || null; redraw(); }); }
  if (a === 'pickToggle') { const pk = G.pick, x = pk.products.find(y => y.product_id === id); const i = pk.items.findIndex(y => y.product_id === id);
    if (i >= 0) pk.items.splice(i, 1); else if (pk.items.length < 8) pk.items.push({ product_id: x.product_id, title: x.title, image: x.image, ...(x.url ? { url: x.url } : {}), variants: x.variants.map(v => ({ id: v.id, title: v.title })) }); return redraw(); }
  if (a === 'pickSave') { const pk = G.pick; G.pick = null; return run(() => sb.from('giveaway_partners').update({ shop_items: pk.items }).eq('id', pk.pid), 'Store items saved. The winner picks sizes and colors from these.'); }
  if (a === 'pickClose') { G.pick = null; return redraw(); }
  if (a === 'rulesGen') { const x = gwOf(id); return run(() => sb.from('giveaways').update({ rules_text: rulesText(x) }).eq('id', id), 'Rules written. Read them over before you post.'); }
  if (a === 'rulesCopy') { const x = gwOf(id); return copy(x.rules_text || '', 'Rules copied'); }
});

document.addEventListener('submit', e => {
  const f = e.target, k = f.dataset?.gwform; if (!k) return; e.preventDefault();
  const id = f.dataset.id, v = n => (f[n]?.value ?? '').trim();
  if (k === 'basics') {
    const x = G.edit?.id ? gwOf(G.edit.id) : null;
    const rules = { ...(x?.entry_rules || {}), tag_entries: f.tags.checked, max_tags: v('max') ? +v('max') : null, story_bonus: +v('story') || 0, email_bonus: +v('email') || 0, backups: Math.min(10, +v('backups') || 0),
      require_follow_host: f.follow.checked, require_like: f.like.checked, exclude: v('excl').split(/[,\s]+/).map(handle).filter(Boolean) };
    const row = { title: v('title'), kind: f.querySelector('[name=kind]:checked')?.value || 'single', starts_on: v('starts') || null, ends_on: v('ends') || null, eligibility: v('elig'), min_age: +v('age') || 18, entry_rules: rules, how_to_enter: v('how') || null };
    if (x) return run(() => sb.from('giveaways').update(row).eq('id', x.id), 'Saved').then(ok => { if (ok) { G.edit = null; redraw(); } });
    const prog = f.prog ? f.prog.value : (S.brand !== 'all' ? S.brand : S.programs[0].id), n = Math.max(1, Math.min(31, +v('ndays') || 1));
    return (async () => {
      const r = await sb.from('giveaways').insert({ ...row, program_id: prog }).select('id').single(); if (r.error) return toast(r.error.message);
      const base = row.starts_on ? new Date(row.starts_on + 'T10:00:00') : null;
      const days = Array.from({ length: n }, (_, i) => { const o = base ? new Date(base.getTime() + i * 86400000) : null, c = o ? new Date(o.getTime() + 23 * 3600000) : null;
        return { giveaway_id: r.data.id, day_no: i + 1, title: n === 1 ? row.title : 'Day ' + (i + 1), opens_at: o ? o.toISOString() : null, closes_at: c ? c.toISOString() : null }; });
      const d = await sb.from('giveaway_days').insert(days); if (d.error) toast(d.error.message);
      G.edit = null; G.open = r.data.id; toast('Created. Add your partners and their prizes.'); await refresh();
    })();
  }
  if (k === 'day') {
    const url = v('url'); if (url && !/^https:\/\/(www\.)?instagram\.com\//.test(url)) return toast('Paste the Instagram post link');
    const as = v('assets'); if (as && !/^https:\/\//.test(as)) return toast('The assets link starts with https://');
    const d = G.days.find(x => x.id === id);
    return run(() => sb.from('giveaway_days').update({ title: v('title') || d.title, opens_at: iso(v('opens')), closes_at: iso(v('closes')), eligibility: v('elig') || null, post_url: url || null, media_id: url === d.post_url ? d.media_id : null,
      assets_url: as || null, review_by: v('review') || null, caption: v('cap') || null }).eq('id', id), 'Day saved').then(ok => { if (ok) { G.dayEdit = null; redraw(); } });
  }
  if (k === 'partner') {
    const x = gwOf(G.open), ig = handle(v('ig'));
    const row = { name: v('nm'), instagram: ig ? '@' + ig : null, contact_email: v('em') || null, day_id: v('day') || null, prize: v('prize') || null, prize_value: v('val') ? +v('val') : null,
      prize_options: v('opts') || null, ships_prize: f.ships.checked, shop_program_id: v('shop') || null };
    const p = id ? G.partners.find(y => y.id === id) : null;
    if (p && p.shop_program_id !== row.shop_program_id) row.shop_items = [];
    return run(() => p ? sb.from('giveaway_partners').update(row).eq('id', id) : sb.from('giveaway_partners').insert({ ...row, giveaway_id: x.id }), p ? 'Saved' : 'Added. Copy their link and send it over.').then(ok => { if (ok) { G.pEdit = null; redraw(); } });
  }
  if (k === 'claim') {
    const w = G.winners.find(x => x.id === id), d = G.days.find(x => x.id === w.day_id), ps = partnersOf(d.giveaway_id).filter(p => p.status !== 'declined' && (!p.day_id || p.day_id === d.id));
    const c = claimFrom(f, ps);
    if (!c.name || !c.email || !c.addr.address1 || !c.addr.city) return toast('Name, email, and full address are needed');
    return run(() => sb.rpc('gw_host_claim', { wid: id, c }), 'Details saved').then(ok => { if (ok) { G.claimFor = null; redraw(); } });
  }
  if (k === 'rules') return run(() => sb.from('giveaways').update({ rules_text: f.t.value }).eq('id', id), 'Rules saved');
  if (k === 'runner') return run(() => sb.from('giveaways').update({ runner_up: v('code') ? { code: v('code').toUpperCase(), percent: +v('pct') || null, ends_on: v('ends') || null } : null }).eq('id', id), 'Saved');
  if (k === 'perk') { const p = S.programs.find(x => x.id === id);
    const giveaways = { rep_perk: f.on.checked, min_tier: v('tier'), per_season: +v('per') || 0, host_points: +v('pts') || 0, prize_budget: +v('budget') || 0 };
    return run(() => sb.from('programs').update({ settings: { ...(p.settings || {}), giveaways } }).eq('id', id), 'Saved').then(() => CB.load().then(redraw)); }
});

document.addEventListener('change', async e => {
  const inp = e.target.closest?.('[data-gwup]'); if (!inp || !inp.files?.length) return;
  const gid = inp.dataset.gwup, files = [...inp.files].slice(0, 20); let ok = 0, bad = '';
  G.busy = 'up' + gid; redraw();
  for (const f of files) {
    if (f.size > 25 * 1024 * 1024) { bad = f.name + ' is over 25 MB'; continue; }
    const slot = await sb.rpc('gw_host_asset_slot', { g: gid, fname: f.name }); if (slot.error) { bad = slot.error.message; break; }
    const up = await sb.storage.from('giveaway-assets').upload(slot.data, f, { contentType: f.type, cacheControl: '31536000' }); if (up.error) { bad = f.name + ": " + up.error.message; continue; }
    ok++;
  }
  G.busy = null; toast(bad ? (ok ? ok + ' uploaded. ' : '') + bad : ok + (ok === 1 ? ' file' : ' files') + ' uploaded'); loadAssets(gid);
});

CB.views.giveaways = view;
CB.loaders.push(load);
CB.ready();
})();

