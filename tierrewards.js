/* The Collabist: tier rewards (Dec 25, 2026). Loaded by index.html (owners) and rep.html (reps).
   Reps see what the next tier unlocks (with photos) and early access drops; owners add drops in Brand > Early access.
   Tier-up gifts, the higher rep code rate, and the monthly Icon reminder all run on the server.
   Server: backend/drafts/tier-rewards-20261225/1_up.sql (collabist_drops_*). Until it's live the RPCs fail and nothing shows. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, toast } = CB;
const kept = CB.kept || (s => String(s ?? ''));
const missing = e => e && (e.code === 'PGRST202' || /Could not find the function/i.test(e.message || ''));
const say = (e, d) => e?.code === 'P0001' || /\.$/.test(e?.message || '') && !/function|relation|column/i.test(e?.message || '') ? e.message : d;
const ET = { timeZone: 'America/New_York' };
const whenName = t => new Date(t).toLocaleDateString('en-US', { ...ET, weekday: 'short', month: 'short', day: 'numeric' }) + ' at ' + new Date(t).toLocaleTimeString('en-US', { ...ET, hour: 'numeric', minute: '2-digit' }).replace(':00', '') + ' ET';

if (!document.getElementById('trCss')) {
  const st = document.createElement('style'); st.id = 'trCss';
  st.textContent = `.trimgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;margin:10px 0}.trimgs img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;border:1px solid var(--line);background:var(--line)}
  .trlist{list-style:none;padding:0;margin:8px 0}.trlist li{padding:6px 0 6px 22px;position:relative}.trlist li:before{content:"✦";position:absolute;left:0;color:var(--ink)}
  .trdrop{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}.trdrop:first-of-type{border-top:0}.trdrop img{width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid var(--line)}`;
  document.head.appendChild(st);
}

/* ---------- rep page ---------- */
if (CB.rep) {
  const D = S.drops = { by: {}, off: false };
  async function load(pid) {
    if (!pid) return; const r = await sb.rpc('collabist_drops_mine', { p: pid });
    if (r.error) { if (missing(r.error)) D.off = true; return; }
    D.by[pid] = r.data?.drops || [];
  }
  const draw = () => { if (['home', 'points'].includes(S.tab)) { const y = scrollY; CB.render(); scrollTo(0, y); } };
  CB.loaders.push(async () => { await load(S.brand); draw(); });
  document.addEventListener('click', () => setTimeout(() => { if (S.brand && !(S.brand in D.by) && !D.off) { D.by[S.brand] = []; load(S.brand).then(draw); } }, 0));

  // What the next tier unlocks. At the top tier it lists what you have. Hidden when the brand hasn't written unlocks.
  CB.tierCard = () => {
    const st = S.status; if (!st || !(st.tiers || []).length) return '';
    const warm = st.season?.kind === 'warmup';
    const name = st.next_tier || (warm ? st.tiers[1]?.name : st.tier), t = st.tiers.find(x => x.name === name);
    if (!t || !(t.unlocks || []).length) return '';
    const top = !st.next_tier && !warm;
    const sub = warm ? `Tiers start in January. Reach ${t.name} and these are yours.` : top ? 'Thank you for being one of our top reps.'
      : st.points_to_next != null ? `${Number(st.points_to_next).toLocaleString()} points to go. Your gift goes out the day you get there.` : `Reach ${t.name} to unlock these.`;
    return `<section class="panel mb"><h3>${top ? `Your ${h(t.name)} <em>perks</em>` : `What ${h(t.name)} <em>unlocks</em>`}</h3><p class="meta">${h(kept(sub))}</p>
      ${(t.images || []).length ? `<div class="trimgs">${t.images.slice(0, 3).map(u => /^https:\/\//.test(u) ? `<img src="${h(u)}" alt="" loading="lazy">` : '').join('')}</div>` : ''}
      <ul class="trlist">${t.unlocks.map(u => `<li>${h(kept(u))}</li>`).join('')}</ul></section>`;
  };

  CB.dropsCard = () => {
    const ds = D.by[S.brand] || []; if (!ds.length) return '';
    return `<section class="panel mb"><h3>Early <em>access</em></h3>${ds.map(d => `<div class="trdrop">${/^https:\/\//.test(d.image || '') ? `<img src="${h(d.image)}" alt="">` : ''}<div class="grow">
      <div class="who">${h(d.title)}</div>
      <div class="meta">${h(kept(d.open && d.early ? `Yours to shop before everyone, until ${whenName(d.public_at)}.` : d.open ? 'Out now for everyone.' : `${d.min_tier} reps are shopping this now. It opens for you ${whenName(d.public_at)}.`))}</div>
      ${d.note ? `<div class="meta">${h(kept(d.note))}</div>` : ''}
      ${d.open && /^https:\/\//.test(d.url || '') ? `<p class="mt"><a class="b sm" href="${h(d.url)}" target="_blank" rel="noopener">${d.early ? 'Shop it early' : 'Shop it'}</a></p>` : ''}</div></div>`).join('')}</section>`;
  };
}

/* ---------- owner dashboard: Brand > Early access ---------- */
if (!CB.rep) {
  const E = { pid: null, rows: null, off: false, err: '', edit: null, loading: false };
  const pidNow = () => S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : (S.programs.some(p => p.id === E.pid) ? E.pid : S.programs[0]?.id);
  const prog = () => S.programs.find(p => p.id === E.pid);
  const tiers = () => ((prog()?.settings?.tiers_v2 || prog()?.settings?.tiers || [{ name: 'Rising' }, { name: 'Insider' }, { name: 'Icon' }]).map(t => t.name)).filter(Boolean);
  async function load() {
    const want = pidNow(); if (!want) return; if (want !== E.pid) Object.assign(E, { pid: want, rows: null, edit: null });
    const r = await sb.rpc('collabist_drops_brand', { p: want }); if (E.pid !== want) return;
    if (r.error) { E.off = missing(r.error); E.err = E.off ? '' : "We couldn't load your drops. Try again in a minute."; return; }
    E.off = false; E.err = ''; E.rows = r.data || [];
  }
  const draw = () => { if (S.tab === 'drops') { const y = scrollY; CB.render(); scrollTo(0, y); } };
  const reload = async () => { await load(); draw(); };
  CB.loaders.push(async () => { if (S.tab === 'drops') await load(); });

  const localInput = t => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const editor = x => `<section class="panel mb"><h3>${x.id ? 'Edit this' : 'A new'} <em>drop</em></h3>
    <form id="trForm"><label>Product name<input name="title" required maxlength="80" value="${h(x.title || '')}" placeholder="Winter Plaid Coat"></label>
    <label>Link to the product<input name="url" required type="url" maxlength="500" value="${h(x.url || '')}" placeholder="https://furelisepets.com/products/..."></label>
    <p class="meta">${h(kept('Make the product active but leave it out of your collections, so only people with the link find it early.'))}</p>
    <label>Photo link (optional)<input name="image" type="url" maxlength="500" value="${h(x.image || '')}" placeholder="https://cdn.shopify.com/..."></label>
    <label>A line for reps (optional)<input name="note" maxlength="200" value="${h(x.note || '')}"></label>
    <div class="f2"><label>Everyone can shop it<input name="public_at" type="datetime-local" required value="${x.public_at ? localInput(x.public_at) : ''}"></label>
    <label>Reps get it early by<select name="early_hours">${[24, 48, 72, 168].map(n => `<option value="${n}" ${(x.early_hours ?? 48) === n ? 'selected' : ''}>${n === 168 ? 'A week' : n + ' hours'}</option>`).join('')}</select></label></div>
    <label>Early for<select name="min_tier">${tiers().slice(1).map(t => `<option ${(x.min_tier || 'Insider') === t ? 'selected' : ''}>${h(t)}</option>`).join('')}</select></label>
    <p class="meta">${h(kept('Reps at that tier and up get a notification when their early window opens. Everyone else sees it locked until it opens for all.'))}</p>
    <div class="row"><button class="b">Save</button><button type="button" class="b ghost" data-tr="cancel">Cancel</button></div><p class="meta perr" role="alert"></p></form></section>`;
  const row = d => `<section class="panel mb"><div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px"><div class="grow"><div class="who">${h(d.title)}</div>
    <div class="meta">${h(kept(`${d.min_tier} and up from ${whenName(d.early_at)}. Everyone from ${whenName(d.public_at)}.`))}</div>
    <div class="meta">${d.told ? 'Reps were told.' : new Date(d.early_at) > new Date() ? 'Reps are told when their early window opens.' : ''}</div></div>
    <div class="row tight"><button class="b sm ghost" data-tr="edit" data-id="${d.id}">Edit</button><button class="b sm ghost" data-tr="del" data-id="${d.id}">Delete</button></div></div></section>`;

  CB.views.drops = () => {
    if (S.programs.length && !E.rows && !E.loading && !E.off && !E.err || (S.brand !== 'all' && S.brand !== E.pid && !E.loading)) { E.loading = true; load().finally(() => { E.loading = false; draw(); }); }
    const head = `<h2>Early <em>access</em></h2><p class="lead">${h(kept('Let your higher-tier reps shop new products before everyone. Add the product link and when it opens to all.'))}</p>`;
    if (E.off) return head + `<section class="panel"><p class="meta">${h(kept('Early access is almost here. This page turns on as soon as it\'s ready.'))}</p></section>`;
    if (E.err && !E.rows) return head + `<p class="meta">${h(E.err)}</p><button class="b" data-tr="retry">Try again</button>`;
    if (!E.rows) return head + '<p class="lead">Loading…</p>';
    return head + (E.edit ? editor(E.edit) : `<div class="row mb"><button class="b" data-tr="new">Add a drop</button></div>`)
      + (E.rows.length ? E.rows.map(row).join('') : E.edit ? '' : `<section class="panel"><p class="meta">${h(kept('No drops yet. Add one a few days before your next launch.'))}</p></section>`);
  };

  document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-tr]'); if (!b) return; const go = b.dataset.tr, d = E.rows?.find(x => x.id === b.dataset.id);
    if (go === 'retry') return reload();
    if (go === 'new') { E.edit = {}; return draw(); }
    if (go === 'cancel') { E.edit = null; return draw(); }
    if (go === 'edit' && d) { E.edit = { ...d }; scrollTo(0, 0); return draw(); }
    if (go === 'del' && d) {
      if (!confirm(`Delete "${d.title}"? Reps stop seeing it.`)) return;
      const r = await sb.rpc('collabist_drop_delete', { p: E.pid, d: d.id }); if (r.error) return toast(say(r.error, "That didn't delete."));
      toast('Deleted.'); return reload(); }
  });
  document.addEventListener('submit', async e => {
    if (e.target?.id !== 'trForm') return; e.preventDefault();
    const f = e.target, err = f.querySelector('.perr'), at = new Date(f.public_at.value); err.textContent = '';
    if (!(at > new Date())) { err.textContent = 'Pick when everyone can shop it, in the future.'; return; }
    const d = { id: E.edit?.id || null, title: f.title.value.trim(), url: f.url.value.trim(), image: f.image.value.trim(), note: f.note.value.trim(),
      public_at: at.toISOString(), early_hours: +f.early_hours.value, min_tier: f.min_tier.value };
    if (!/^https:\/\//.test(d.url)) { err.textContent = 'The link starts with https://'; return; }
    f.querySelector('button.b').disabled = true;
    const r = await sb.rpc('collabist_drop_save', { p: E.pid, d });
    if (r.error) { f.querySelector('button.b').disabled = false; err.textContent = say(r.error, "That didn't save. Try again in a minute."); return; }
    E.edit = null; toast(r.data?.early === true && new Date(r.data.early_at) <= new Date() ? 'Saved. Reps at that tier were told.' : 'Saved. Reps are told when their early window opens.'); reload();
  });
}
})();
