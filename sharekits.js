/* The Collabist: share kits (Dec 24, 2026). Loaded by index.html (owners) and rep.html (reps).
   A brand sends reps a ready-to-post pack before a sale or a launch: Story graphics, a caption with each rep's own code
   and link filled in, the dates, and a posting plan. Launch kits tell reps to keep the product private until the drop.
   Server: backend/drafts/share-kits-20261224/1_up.sql (collabist_share_kit_*, bucket share-kits).
   Until it's live the RPCs fail and nothing shows: the owner tab says "almost here", reps see no card. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, toast } = CB;
const kept = CB.kept || (s => String(s ?? ''));
const BUCKET = 'share-kits';
const missing = e => e && (e.code === 'PGRST202' || /Could not find the function/i.test(e.message || ''));
const say = (e, d) => e?.code === 'P0001' || /\.$/.test(e?.message || '') && !/function|relation|column/i.test(e?.message || '') ? e.message : d;
const ET = { timeZone: 'America/New_York' };
const dayName = d => new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const timeName = t => new Date(t).toLocaleTimeString('en-US', { ...ET, hour: 'numeric', minute: '2-digit' }).replace(':00', '') + ' ET';
const whenName = t => new Date(t).toLocaleDateString('en-US', { ...ET, weekday: 'short', month: 'short', day: 'numeric' }) + ' at ' + timeName(t);
const todayET = () => new Date().toLocaleDateString('en-CA', ET);
const KIND = { sale: 'Sale kit', launch: 'Launch kit' };

if (!document.getElementById('skCss')) {
  const st = document.createElement('style'); st.id = 'skCss';
  st.textContent = `label.b{font:inherit;font-weight:600;font-size:13px;border-radius:999px;padding:5px 12px;min-height:32px;box-sizing:border-box;align-items:center;border:1px solid var(--line);background:var(--card);color:var(--ink)}label.b:focus-within{outline:2px solid var(--ink);outline-offset:2px}.skgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px;margin:10px 0}
  .skgrid figure{margin:0;display:flex;flex-direction:column;gap:6px}.skgrid img,.skgrid video{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:10px;border:1px solid var(--line);background:var(--line)}
  .skcap{white-space:pre-wrap;border:1px solid var(--line);border-radius:10px;padding:12px;margin:8px 0;background:var(--card,#fff)}
  .skplan{list-style:none;padding:0;margin:8px 0}.skplan li{display:flex;gap:12px;padding:10px 0;border-top:1px solid var(--line)}.skplan li:first-child{border-top:0}
  .skplan .d{min-width:92px;font-weight:600}.skplan li.past{opacity:.55}.skplan li.now .d{color:var(--ink)}
  .skquiet{border:1px solid var(--ink);border-radius:10px;padding:10px 12px;margin:8px 0}
  .skform .grid2{gap:10px}.skchips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}`;
  document.head.appendChild(st);
}

// Signed links for a kit's files, kept for 50 minutes.
const urls = {};
async function sign(files) {
  const need = (files || []).map(f => f.path).filter(p => !urls[p] || urls[p].t < Date.now());
  if (!need.length) return;
  const r = await sb.storage.from(BUCKET).createSignedUrls(need, 3600);
  (r.data || []).forEach(x => { if (x.signedUrl) urls[x.path] = { u: x.signedUrl, t: Date.now() + 50 * 60e3 }; });
}
const src = p => urls[p]?.u || '';

// One kit, the way a rep sees it. preview = the owner's look at it (sample code, no buttons that count).
function kitHtml(k, preview) {
  const today = todayET(), plan = k.plan || [], next = plan.findIndex(s => s.day >= today);
  const quiet = k.quiet_until && new Date(k.quiet_until) > new Date();
  const files = (k.files || []).map((f, i) => `<figure>${f.type === 'video' ? `<video src="${h(src(f.path))}" controls playsinline preload="metadata" aria-label="Video ${i + 1}"></video>` : `<img src="${h(src(f.path))}" alt="Story graphic ${i + 1}" loading="lazy">`}
      ${preview ? '' : `<button class="b sm ghost" data-sk="save" data-k="${k.id}" data-p="${h(f.path)}">Save</button>`}</figure>`).join('');
  return `<section class="panel mb" id="kit-${k.id}"><span class="eyebrow">${KIND[k.kind]}</span><h3>${h(k.title)}</h3>
    <p class="meta">${h(kept([k.offer, k.kind === 'launch' ? 'Drops ' + whenName(k.starts_at) : k.dates].filter(Boolean).join(' · ')))}</p>
    ${quiet ? `<p class="skquiet"><b>Keep it to yourself until ${h(whenName(k.quiet_until))}.</b> ${h(kept('Tease it with a countdown, but please don\'t show the product before the drop.'))}</p>` : ''}
    ${files ? `<h4>Story graphics</h4><div class="skgrid">${files}</div>${preview || (k.files || []).length < 2 ? '' : `<button class="b ghost sm" data-sk="saveAll" data-k="${k.id}">Save all</button>`}` : ''}
    <h4 class="mt">Caption</h4><div class="skcap" data-raw>${h(k.caption)}</div>
    ${preview ? '' : `<div class="row" style="gap:8px"><button class="b" data-sk="copy" data-k="${k.id}">Copy caption</button>${k.code ? `<button class="b ghost" data-sk="copyCode" data-k="${k.id}">Copy code ${h(k.code)}</button>` : ''}${k.link ? `<button class="b ghost" data-sk="copyLink" data-k="${k.id}">Copy link</button>` : ''}</div>`}
    ${k.needs_code && !preview ? `<p class="meta">${h(kept('Your code isn\'t live yet, so the caption leaves it out.'))} <button class="lnk" data-tab="code">Set up your code</button></p>` : ''}
    ${k.notes ? `<h4 class="mt">From ${h(k.brand)}</h4><p>${h(kept(k.notes))}</p>` : ''}
    <h4 class="mt">When to post</h4><ol class="skplan">${plan.map((s, i) => `<li class="${s.day < today ? 'past' : i === next ? 'now' : ''}"><span class="d">${h(dayName(s.day))}${s.at ? `<br><span class="meta">${h(timeName(s.at))}</span>` : ''}</span>
      <span><b>${h(s.title)}</b><br><span class="meta">${h(kept(s.body))}</span>${s.link ? `<br><span class="meta" data-raw>${h(s.link)}</span> ${preview ? '' : `<button class="lnk" data-sk="copyEarly" data-k="${k.id}">Copy early link</button>`}` : ''}</span></li>`).join('')}</ol>
    ${preview ? '' : k.mine?.shared ? `<p class="meta">✓ ${h(kept('You shared it. Submit your Story on the Post tab for your usual points.'))}</p>`
      : `<div class="row" style="gap:8px"><button class="b" data-sk="shared" data-k="${k.id}">I shared it</button><button class="b ghost" data-tab="post">Submit my Story for points</button></div>`}
  </section>`;
}

/* ---------- rep page ---------- */
if (CB.rep) {
  const R = S.kits = { by: {}, off: false };
  const list = () => R.by[S.brand] || [];
  async function load(pid) {
    if (!pid) return; const r = await sb.rpc('collabist_share_kits_mine', { p: pid });
    if (r.error) { if (missing(r.error)) R.off = true; return; }
    R.by[pid] = r.data || []; await sign(R.by[pid].flatMap(k => k.files || []));
  }
  const draw = () => { if (['home', 'kits'].includes(S.tab)) { const y = scrollY; CB.render(); scrollTo(0, y); } };
  CB.loaders.push(async () => { await load(S.brand); draw(); });
  document.addEventListener('click', () => setTimeout(() => { if (S.brand && !(S.brand in R.by) && !R.off) { R.by[S.brand] = []; load(S.brand).then(draw); } }, 0));
  const mark = (id, what) => sb.rpc('collabist_share_kit_mark', { kid: id, what }).then(r => { const k = list().find(x => x.id === id); if (!r.error && k?.mine) k.mine[what] = true; });

  CB.kitCard = () => {
    const ks = list(); if (!ks.length) return '';
    return ks.slice(0, 2).map(k => {
      const quiet = k.quiet_until && new Date(k.quiet_until) > new Date();
      return `<section class="panel brief mb"><span class="eyebrow">${KIND[k.kind]}</span><h3>${h(k.title)}</h3>
      <p class="meta">${h(kept(k.kind === 'launch' ? `Drops ${whenName(k.starts_at)}. ${quiet ? 'Graphics, caption, your code, and the plan. Keep the product to yourself until then.' : ''}` : `${k.offer ? k.offer + ', ' : ''}${k.dates}. Graphics, a caption with your code, and when to post.`))}</p>
      <button class="b" data-sk="open" data-k="${k.id}">${k.mine?.shared ? 'Open kit' : 'Share it in a minute'}</button></section>`;
    }).join('');
  };
  CB.views.kits = () => {
    const ks = list();
    const head = `<h2>Share <em>kits</em></h2><p class="lead">${h(kept(`Ready-to-post packs from ${S.programs.find(p => p.id === S.brand)?.name || 'your brand'}. Your code and link are already in the caption.`))}</p>`;
    if (!ks.length) return head + `<section class="panel"><p class="meta">${h(kept('No kits right now. When the brand sends one before a sale or a launch, it shows up here and on Home.'))}</p></section>`;
    ks.forEach(k => { if (!k.mine?.opened) { k.mine = k.mine || {}; k.mine.opened = true; mark(k.id, 'opened'); } });
    return head + ks.map(k => kitHtml(k, false)).join('');
  };

  async function save(path, name) {
    const r = await sb.storage.from(BUCKET).createSignedUrl(path, 600, { download: name });
    if (!r.data?.signedUrl) return toast("We couldn't save that. Try again in a minute.");
    const a = document.createElement('a'); a.href = r.data.signedUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  const copy = async (t, w) => { try { await navigator.clipboard.writeText(t); toast(`${w} copied.`); } catch { prompt('Copy this:', t); } };
  document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-sk]'); if (!b) return; const k = list().find(x => x.id === b.dataset.k); if (!k) return;
    const go = b.dataset.sk, slug = k.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kit';
    if (go === 'open') { S.tab = 'kits'; CB.render(); setTimeout(() => document.getElementById('kit-' + k.id)?.scrollIntoView({ block: 'start' }), 0); }
    else if (go === 'copy') { await copy(k.caption, 'Caption'); mark(k.id, 'copied'); }
    else if (go === 'copyCode') copy(k.code, 'Code');
    else if (go === 'copyLink') copy(k.link, 'Link');
    else if (go === 'copyEarly') copy(k.early_link, 'Early link');
    else if (go === 'save') { const i = k.files.findIndex(f => f.path === b.dataset.p); await save(b.dataset.p, `${slug}-${i + 1}.${b.dataset.p.split('.').pop()}`); mark(k.id, 'saved'); }
    else if (go === 'saveAll') { for (const [i, f] of k.files.entries()) { await save(f.path, `${slug}-${i + 1}.${f.path.split('.').pop()}`); await new Promise(r => setTimeout(r, 400)); } mark(k.id, 'saved'); }
    else if (go === 'shared') { b.disabled = true; await mark(k.id, 'shared'); toast('Thank you for sharing.'); draw(); }
  });
}

/* ---------- owner dashboard ---------- */
if (!CB.rep) {
  const K = { pid: null, rows: null, off: false, err: '', edit: null, preview: {}, busy: false, sched: null };
  const pidNow = () => S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : (S.programs.some(p => p.id === K.pid) ? K.pid : S.programs[0]?.id);
  async function load() {
    const want = pidNow(); if (!want) return; if (want !== K.pid) Object.assign(K, { pid: want, rows: null, edit: null, preview: {} });
    const r = await sb.rpc('collabist_share_kits_brand', { p: want }); if (K.pid !== want) return;
    if (r.error) { K.off = missing(r.error); K.err = K.off ? '' : "We couldn't load your kits. Try again in a minute."; return; }
    K.off = false; K.err = ''; K.rows = r.data || []; await sign(K.rows.flatMap(k => k.files || []));
  }
  const draw = () => { if (S.tab === 'kits') { const y = scrollY; CB.render(); scrollTo(0, y); } };
  const reload = async () => { await load(); draw(); };
  CB.loaders.push(async () => { if (S.tab === 'kits') await load(); });

  const brandName = () => S.programs.find(p => p.id === K.pid)?.name || 'your brand';
  const CAPTION = {
    sale: 'The {brand} sale is on: {offer}, {dates}. Shop with my link {link} or use my code {code} at checkout.',
    launch: 'Something new from {brand} drops {drop}. Set a reminder so you don\'t miss it. Shop with my link {link} and my code {code}.' };
  const pad = n => String(n).padStart(2, '0');
  const local = t => { if (!t) return ''; const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  // A launch defaults to a Thursday at 7 PM about three weeks out, with the early link at 6 PM.
  function fresh(kind) {
    const d = new Date(); d.setDate(d.getDate() + (kind === 'launch' ? 21 : 8)); if (kind === 'launch') while (d.getDay() !== 4) d.setDate(d.getDate() + 1);
    d.setHours(kind === 'launch' ? 19 : 0, 0, 0, 0); const e = new Date(d); kind === 'launch' ? e.setHours(18) : (e.setDate(e.getDate() + 3), e.setHours(23, 59));
    return { id: crypto.randomUUID(), kind, title: '', offer: '', starts_at: d.toISOString(), ends_at: kind === 'sale' ? e.toISOString() : null, early_at: kind === 'launch' ? e.toISOString() : null,
      early_link: '', link: '', caption: CAPTION[kind], notes: '', hashtags: '', files: [], fresh: true };
  }
  const status = k => k.status === 'sent' ? `<span class="pill ok">Sent ${h(CB.fmt(k.released_at))}</span>` : k.status === 'scheduled' ? `<span class="pill">Sends ${h(whenName(k.send_at))}</span>` : '<span class="pill warn">Draft</span>';

  function editor(k) {
    const sale = k.kind === 'sale', chips = ['{code}', '{link}', '{brand}', sale ? '{offer}' : null, sale ? '{dates}' : '{drop}'].filter(Boolean);
    return `<section class="panel mb skform"><h3>${k.fresh ? 'New' : 'Edit'} ${sale ? 'sale' : 'launch'} <em>kit</em></h3>
    <form id="skForm" class="upform">
      <label>Name<input name="title" maxlength="80" required placeholder="${sale ? 'Winter sale' : 'Furi mini plush'}" value="${h(k.title)}"></label>
      ${sale ? `<label>Offer <span class="meta">(optional)</span><input name="offer" maxlength="120" placeholder="25% off everything" value="${h(k.offer || '')}"></label>` : ''}
      <div class="grid2"><label>${sale ? 'Starts' : 'Drops (public)'}<input type="datetime-local" name="starts_at" required value="${local(k.starts_at)}"></label>
      ${sale ? `<label>Ends<input type="datetime-local" name="ends_at" required value="${local(k.ends_at)}"></label>` : `<label>Early link opens <span class="meta">(optional)</span><input type="datetime-local" name="early_at" value="${local(k.early_at)}"></label>`}</div>
      ${sale ? '' : `<label>Early link <span class="meta">(optional, for reps' Close Friends)</span><input name="early_link" type="url" inputmode="url" placeholder="https://" value="${h(k.early_link || '')}"></label>`}
      <label>Shop link for reps without their own <span class="meta">(optional)</span><input name="link" type="url" inputmode="url" placeholder="https://" value="${h(k.link || '')}"></label>
      <label>Caption<textarea name="caption" rows="4" maxlength="2200">${h(k.caption)}</textarea></label>
      <p class="meta">${h(kept('Each rep\'s code and link fill in where you put these. Tap one to add it.'))}</p><div class="skchips">${chips.map(c => `<button type="button" class="chip" data-ska="ins" data-v="${c}">${c}</button>`).join('')}</div>
      <label>Hashtags and tags <span class="meta">(optional)</span><input name="hashtags" maxlength="300" placeholder="#furelisepets @furelisepets" value="${h(k.hashtags || '')}"></label>
      <label>Notes for your reps <span class="meta">(optional)</span><textarea name="notes" rows="2" maxlength="1000" placeholder="Tag us so we can reshare.">${h(k.notes || '')}</textarea></label>
      <h4 class="mt">Story graphics and videos</h4><p class="meta">${h(kept('Up to 10. 1080 by 1920 works best. JPEG, PNG, MP4, or MOV, up to 50 MB each.'))}</p>
      ${(k.files || []).length ? `<div class="skgrid">${k.files.map((f, i) => `<figure>${f.type === 'video' ? `<video src="${h(src(f.path))}" muted playsinline preload="metadata"></video>` : `<img src="${h(src(f.path))}" alt="Graphic ${i + 1}">`}<button type="button" class="b sm ghost" data-ska="rm" data-p="${h(f.path)}">Remove</button></figure>`).join('')}</div>` : ''}
      ${(k.files || []).length < 10 ? `<label class="b ghost sm" style="display:inline-flex;cursor:pointer">${K.busy === 'up' ? 'Uploading…' : 'Add graphics'}<input type="file" id="skFiles" accept="image/jpeg,image/png,video/mp4,video/quicktime" multiple class="sr"></label>` : ''}
      ${sale ? '' : `<p class="meta">${h(kept('Reps are told to keep the product to themselves until the drop, and get a plan with a countdown from 7 days out, a reminder the day before, the early link, and the drop.'))}</p>`}
      <div class="row mt" style="gap:8px"><button class="b" ${K.busy ? 'disabled' : ''}>Save</button><button type="button" class="b ghost" data-ska="cancel">Cancel</button></div>
      <p class="meta perr" role="alert"></p>
    </form></section>`;
  }
  const read = f => ({ ...K.edit, title: f.title.value, offer: f.offer?.value || '', caption: f.caption.value, hashtags: f.hashtags.value, notes: f.notes.value, link: f.link.value,
    early_link: f.early_link?.value || '', starts_at: f.starts_at.value ? new Date(f.starts_at.value).toISOString() : null,
    ends_at: f.ends_at?.value ? new Date(f.ends_at.value).toISOString() : null, early_at: f.early_at?.value ? new Date(f.early_at.value).toISOString() : null });

  function row(k) {
    const pv = K.preview[k.id];
    return `<section class="panel mb"><div class="row sp" style="align-items:flex-start;gap:10px"><div><span class="eyebrow">${KIND[k.kind]}</span><div class="who">${h(k.title)}</div>
      <div class="meta">${h(kept([k.offer, k.kind === 'launch' ? 'Drops ' + whenName(k.starts_at) : k.dates].filter(Boolean).join(' · ')))}</div></div>${status(k)}</div>
      ${k.status === 'sent' ? `<p class="meta">${h(kept(`${k.opened} of ${k.team} reps opened it · ${k.copied} copied the caption · ${k.saved} saved graphics · ${k.shared} shared it`))}${k.shared_by.length ? `<br>${h(kept('Shared: ' + k.shared_by.join(', ')))}` : ''}</p>` : ''}
      ${K.sched === k.id ? `<form id="skSched" class="row" style="gap:8px;align-items:flex-end"><label>Send on<input type="datetime-local" name="at" required value="${local(suggest(k))}"></label><button class="b sm">Schedule</button><button type="button" class="b sm ghost" data-ska="schedCancel">Cancel</button></form>
        <p class="meta">${h(kept(k.kind === 'sale' ? 'About a week before the sale gives reps time to plan.' : 'About two weeks before the drop, with the seed box, gives reps time for the countdown.'))}</p>` : ''}
      <div class="row mt" style="gap:8px;flex-wrap:wrap"><button class="b sm ghost" data-ska="preview" data-k="${k.id}" aria-expanded="${!!pv}">${pv ? 'Hide preview' : 'Preview'}</button>
        <button class="b sm ghost" data-ska="edit" data-k="${k.id}">Edit</button>
        ${k.status === 'draft' ? `<button class="b sm" data-ska="send" data-k="${k.id}">Send now</button><button class="b sm ghost" data-ska="sched" data-k="${k.id}">Schedule</button>` : ''}
        ${k.status === 'scheduled' ? `<button class="b sm" data-ska="send" data-k="${k.id}">Send now</button><button class="b sm ghost" data-ska="unsched" data-k="${k.id}">Back to draft</button>` : ''}
        <button class="b sm ghost" data-ska="del" data-k="${k.id}">Delete</button></div>
      ${pv ? `<div class="mt"><p class="meta">${h(kept('What a rep sees. YOURCODE and your-link become each rep\'s own.'))}</p>${kitHtml(pv, true)}</div>` : ''}</section>`;
  }
  const suggest = k => { const d = new Date(k.starts_at); d.setDate(d.getDate() - (k.kind === 'sale' ? 7 : 14)); d.setHours(10, 0, 0, 0); return d < new Date() ? new Date(Date.now() + 5 * 60e3) : d; };

  CB.views.kits = () => {
    if (S.programs.length && !K.rows && !K.loading && !K.off && !K.err || (S.brand !== 'all' && S.brand !== K.pid && !K.loading)) { K.loading = true; load().finally(() => { K.loading = false; draw(); }); }
    const head = `<h2>Share <em>kits</em></h2><p class="lead">${h(kept('Send reps a ready-to-post pack before a sale or a launch: Story graphics, a caption with each rep\'s own code and link, and when to post.'))}</p>`;
    if (K.off) return head + `<section class="panel"><p class="meta">${h(kept('Share kits are almost here. This page turns on as soon as they\'re ready.'))}</p></section>`;
    if (K.err && !K.rows) return head + `<p class="meta">${h(K.err)}</p><button class="b" data-ska="retry">Try again</button>`;
    if (!K.rows) return head + '<p class="lead">Loading…</p>';
    return head + `${S.programs.length > 1 ? `<p class="meta">Showing ${h(brandName())}. Pick a brand at the top to switch.</p>` : ''}
      ${K.edit ? editor(K.edit) : `<div class="row mb" style="gap:8px"><button class="b" data-ska="new" data-v="sale">New sale kit</button><button class="b ghost" data-ska="new" data-v="launch">New launch kit</button></div>`}
      ${K.rows.length ? K.rows.map(row).join('') : K.edit ? '' : `<section class="panel"><p class="meta">${h(kept('No kits yet. Send a sale kit about a week before a sale, and a launch kit with the seed box about two weeks before a drop.'))}</p></section>`}`;
  };

  async function upload(files) {
    const k = K.edit, room = 10 - k.files.length, pick = [...files].slice(0, room);
    if (files.length > room) toast(`A kit holds 10 files. We added the first ${room}.`);
    K.busy = 'up'; draw();
    for (const f of pick) {
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov' }[f.type];
      if (!ext) { toast(`${f.name} isn't a JPEG, PNG, MP4, or MOV.`); continue; }
      if (f.size > 50 * 1024 * 1024) { toast(`${f.name} is over 50 MB.`); continue; }
      const path = `${K.pid}/${k.id}/${crypto.randomUUID()}.${ext}`;
      const r = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type, cacheControl: '3600' });
      if (r.error) { toast(`${f.name} didn't upload. Try again.`); continue; }
      k.files.push({ path, type: ext === 'mp4' || ext === 'mov' ? 'video' : 'image' });
    }
    await sign(k.files); K.busy = false; draw();
  }
  async function save(f) {
    const k = read(f), err = f.querySelector('.perr'); K.busy = true; err.textContent = '';
    const r = await sb.rpc('collabist_share_kit_save', { p: K.pid, k: { ...k, fresh: undefined } }); K.busy = false;
    if (r.error) { err.textContent = say(r.error, "That didn't save. Try again in a minute."); f.querySelector('button.b').disabled = false; return; }
    K.edit = null; toast('Saved. Preview it, then send it or schedule it.'); await reload();
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-ska]'); if (!b) return; const go = b.dataset.ska, k = K.rows?.find(x => x.id === b.dataset.k);
    if (go === 'retry') return reload();
    if (go === 'new') { K.edit = fresh(b.dataset.v); return draw(); }
    if (go === 'cancel') {
      // Files uploaded for a kit that was never saved are removed again.
      const saved = K.rows?.find(x => x.id === K.edit?.id), extra = (K.edit?.files || []).map(f => f.path).filter(p => !(saved?.files || []).some(f => f.path === p));
      if (extra.length) sb.storage.from(BUCKET).remove(extra);
      K.edit = null; return draw(); }
    if (go === 'ins') { const t = document.querySelector('#skForm textarea[name=caption]'); const a = t.selectionStart ?? t.value.length; t.value = t.value.slice(0, a) + b.dataset.v + t.value.slice(t.selectionEnd ?? a); t.focus(); t.selectionStart = t.selectionEnd = a + b.dataset.v.length; return; }
    if (go === 'rm') { const f = document.getElementById('skForm'); K.edit = { ...read(f), files: K.edit.files.filter(x => x.path !== b.dataset.p) }; return draw(); }
    if (go === 'edit') { K.edit = JSON.parse(JSON.stringify(k)); scrollTo(0, 0); return draw(); }
    if (go === 'preview') { if (K.preview[k.id]) { delete K.preview[k.id]; return draw(); } const r = await sb.rpc('collabist_share_kit_preview', { kid: k.id }); if (r.error) return toast("We couldn't load the preview."); K.preview[k.id] = r.data; await sign(r.data.files); return draw(); }
    if (go === 'send') {
      if (!confirm(`Send "${k.title}" to your ${brandName()} reps now? Everyone on the team gets a notification.`)) return;
      b.disabled = true; const r = await sb.rpc('collabist_share_kit_send', { kid: k.id, at: null });
      if (r.error) { b.disabled = false; return toast(say(r.error, "That didn't send. Try again in a minute.")); }
      toast(`Sent to ${r.data} rep${r.data === 1 ? '' : 's'}.`); return reload(); }
    if (go === 'sched') { K.sched = k.id; return draw(); }
    if (go === 'schedCancel') { K.sched = null; return draw(); }
    if (go === 'unsched') { const r = await sb.rpc('collabist_share_kit_unschedule', { kid: k.id }); if (r.error) return toast(say(r.error, "That didn't save.")); toast('Back to a draft.'); return reload(); }
    if (go === 'del') {
      if (!confirm(k.status === 'sent' ? `Delete "${k.title}"? Your reps lose it too.` : `Delete "${k.title}"?`)) return;
      const r = await sb.rpc('collabist_share_kit_delete', { kid: k.id }); if (r.error) return toast(say(r.error, "That didn't delete."));
      if (r.data?.length) sb.storage.from(BUCKET).remove(r.data); toast('Deleted.'); return reload(); }
  });
  document.addEventListener('change', e => { if (e.target?.id === 'skFiles' && e.target.files.length) { K.edit = read(document.getElementById('skForm')); upload(e.target.files); } });
  document.addEventListener('submit', async e => {
    if (e.target?.id === 'skForm') { e.preventDefault(); return save(e.target); }
    if (e.target?.id === 'skSched') { e.preventDefault(); const at = new Date(e.target.at.value);
      if (!(at > new Date())) return toast('Pick a time in the future.');
      const r = await sb.rpc('collabist_share_kit_send', { kid: K.sched, at: at.toISOString() });
      if (r.error) return toast(say(r.error, "That didn't save. Try again in a minute."));
      K.sched = null; toast(`Scheduled for ${whenName(at)}.`); reload(); }
  });
}
})();
