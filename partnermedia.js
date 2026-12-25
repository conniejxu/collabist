/* The Collabist: partner media (Dec 25, 2026). Loaded by index.html (owners).
   Brands you carry share their photos and videos through a private link (media.html?k=...), and choose how you may use
   each file: your social posts, your emails and website, or paid ads, with a credit and an optional end date.
   This tab makes the links and shows what came in. A brand that is itself a partner sees the stores using its media.
   Server: collabist-partner-media 1_up.sql (collabist_partner_media_*, bucket partner-media).
   Until it's live the RPCs fail and the tab says "almost here". */
(() => {
const CB = window.CB; if (!CB || CB.rep) return;
const { sb, S, h, toast } = CB;
const kept = CB.kept || (s => String(s ?? ''));
const BUCKET = 'partner-media';
const missing = e => e && (e.code === 'PGRST202' || /Could not find the function/i.test(e.message || ''));
const say = (e, d) => e?.code === 'P0001' || /\.$/.test(e?.message || '') && !/function|relation|column|permission/i.test(e?.message || '') ? e.message : d;
const linkOf = key => `${location.origin}/media.html?k=${key}`;
const dayName = d => new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const USE = { social: 'Social posts', email_web: 'Emails and website', ads: 'Paid ads' };
const STATE = { withdrawn: ['Withdrawn', 'warn'], expired: ['Past its date', 'warn'], hidden: ['Not in use', ''] };

if (!document.getElementById('pmCss')) {
  const st = document.createElement('style'); st.id = 'pmCss';
  st.textContent = `.pmgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin-top:12px}
  .pmcard{border:1px solid var(--line);border-radius:16px;background:var(--card);overflow:hidden;display:flex;flex-direction:column}
  .pmcard .th{aspect-ratio:4/5;background:var(--card2,#f8f0eb);position:relative}.pmcard .th img,.pmcard .th video{width:100%;height:100%;object-fit:cover;display:block}
  .pmcard .th .tag{position:absolute;top:8px;left:8px;background:rgb(58 30 30/.7);color:#fff;font-size:11px;font-weight:600;border-radius:999px;padding:2px 8px}
  .pmcard.off .th{opacity:.45}.pmcard .bd{padding:12px;display:flex;flex-direction:column;gap:6px;flex:1}
  .pmuses{display:flex;flex-wrap:wrap;gap:4px}.pmuse{font-size:11px;font-weight:600;border-radius:999px;padding:2px 8px;background:var(--sage,#e6ece3);color:var(--ok,#3d6050)}
  .pmuse.no{background:transparent;border:1px solid var(--line);color:var(--mute);font-weight:500;text-decoration:line-through}
  .pmcard details{font-size:12px;color:var(--mute)}.pmcard summary{cursor:pointer}
  .pmfolder{display:grid;place-items:center;height:100%;padding:16px;text-align:center;color:var(--ink);font-weight:600}
  .pmlinks li{align-items:center}.pmfilters{display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin-top:6px}.pmfilters label{margin:0}`;
  document.head.appendChild(st);
}

const M = { pid: null, links: null, files: null, mine: [], off: false, err: '', loading: false, form: false, partner: 'all', use: 'all', urls: {} };
const pidNow = () => S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : (S.programs.some(p => p.id === M.pid) ? M.pid : S.programs[0]?.id);
const brandName = () => S.programs.find(p => p.id === M.pid)?.name || 'your brand';
const draw = () => { if (S.tab === 'media') { const y = scrollY; CB.render(); scrollTo(0, y); } };

async function load() {
  const want = pidNow(); if (!want) return; if (want !== M.pid) Object.assign(M, { pid: want, links: null, files: null, mine: [], partner: 'all' });
  const [l, f, m] = await Promise.all([sb.rpc('collabist_partner_media_links', { p: want }), sb.rpc('collabist_partner_media_brand', { p: want }), sb.rpc('collabist_partner_media_mine', { p: want })]);
  if (M.pid !== want) return;
  if (l.error || f.error) { M.off = missing(l.error || f.error); M.err = M.off ? '' : "We couldn't load partner media. Try again in a minute."; return; }
  M.off = false; M.err = ''; M.links = l.data || []; M.files = f.data || []; M.mine = m.error ? [] : (m.data || []);
  const need = M.files.filter(x => x.path).map(x => x.path).filter(p => !M.urls[p] || M.urls[p].t < Date.now());
  if (need.length) { const r = await sb.storage.from(BUCKET).createSignedUrls(need, 3600); (r.data || []).forEach(x => { if (x.signedUrl) M.urls[x.path] = { u: x.signedUrl, t: Date.now() + 50 * 60e3 }; }); }
}
const reload = async () => { await load(); draw(); };
CB.loaders.push(async () => { if (S.tab === 'media') await load(); });
const src = p => M.urls[p]?.u || '';

const uses = u => `<div class="pmuses">${Object.entries(USE).map(([k, l]) => `<span class="pmuse ${u[k] ? '' : 'no'}">${l}</span>`).join('')}</div>`;
function card(f) {
  const st = STATE[f.state], name = f.kind === 'folder' ? 'Folder link' : f.name || (f.kind === 'video' ? 'Video' : 'Photo');
  return `<article class="pmcard ${f.state === 'ok' ? '' : 'off'}"><div class="th">${f.kind === 'folder' ? `<div class="pmfolder">Folder link<br><a class="lnk" href="${h(f.folder_url)}" target="_blank" rel="noopener noreferrer">Open folder</a></div>`
      : f.kind === 'video' ? `<video src="${h(src(f.path))}${src(f.path) && !src(f.path).startsWith('data:') ? '#t=0.1' : ''}" muted playsinline controls preload="metadata" aria-label="${h(name)}"></video><span class="tag">Video${f.seconds ? ' · ' + Math.round(f.seconds) + 's' : ''}</span>` : `<img src="${h(src(f.path))}" alt="${h(name)} from ${h(f.partner)}" loading="lazy">`}</div>
    <div class="bd"><div class="row sp" style="gap:6px"><b style="font-size:14px">${h(f.partner)}</b>${st ? `<span class="pill ${st[1]}">${st[0]}</span>` : ''}</div>
      <span class="meta" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${h(name)}">${h(name)}</span>
      ${uses(f.uses)}
      <span class="meta">${h(['Credit ' + (f.credit || f.handle || f.partner), f.use_until ? 'until ' + dayName(f.use_until) : 'no end date'].join(', '))}</span>
      ${f.notes ? `<span class="meta">“${h(f.notes)}”</span>` : ''}
      <details><summary>What ${h(f.partner)} agreed to</summary><p data-raw>${h(f.agreed_text)}</p><p>${h(dayName(f.agreed_at))}</p></details>
      <div class="row" style="gap:6px;margin-top:auto">${f.path && f.state !== 'withdrawn' ? `<button class="b sm ghost" data-pm="dl" data-id="${f.id}">Download</button>` : ''}
        ${f.state === 'withdrawn' ? '' : `<button class="b sm ghost" data-pm="${f.hidden_at ? 'unhide' : 'hide'}" data-id="${f.id}">${f.hidden_at ? 'Use again' : 'Don\'t use'}</button>`}
        <button class="b sm ghost" data-pm="del" data-id="${f.id}">Delete</button></div></div></article>`;
}
function linkRow(l) {
  return `<li class="pmlinks"><div style="flex:1 1 260px"><div class="who">${h(l.partner_name)}${l.partner_handle ? ` <span class="meta">${h(l.partner_handle)}</span>` : ''}</div>
    <div class="meta">${h([l.files + (l.files === 1 ? ' file' : ' files') + (l.folders ? ` and ${l.folders} folder link${l.folders === 1 ? '' : 's'}` : ''), l.usable + ' you can use now', l.listing_ok ? 'listing photos OK for social' : 'listing photos not confirmed', l.last_used_at ? 'opened ' + dayName(l.last_used_at) : 'not opened yet'].join(' · '))}</div></div>
    <div class="row" style="gap:6px"><button class="b sm" data-pm="copy" data-id="${l.id}">Copy link</button><button class="b sm ghost" data-pm="rekey" data-id="${l.id}">New link</button><button class="b sm ghost" data-pm="off" data-id="${l.id}">Turn off</button></div></li>`;
}

CB.views.media = () => {
  if (S.programs.length && !M.links && !M.loading && !M.off && !M.err || (S.brand !== 'all' && S.brand !== M.pid && !M.loading)) { M.loading = true; load().finally(() => { M.loading = false; draw(); }); }
  const head = `<h2>Partner <em>media</em></h2><p class="lead">${h(kept('Brands you carry can share their photos and videos with you here, and choose how you may use each one. Make a private link for each brand and send it to them. No account needed on their side.'))}</p>`;
  if (M.off) return head + `<section class="panel"><p class="meta">${h(kept('Partner media is almost here. This page turns on as soon as it\'s ready.'))}</p></section>`;
  if (M.err && !M.links) return head + `<p class="meta">${h(M.err)}</p><button class="b" data-pm="retry">Try again</button>`;
  if (!M.links) return head + '<p class="lead">Loading…</p>';
  const partners = [...new Set(M.files.map(f => f.partner))].sort();
  const shown = M.files.filter(f => (M.partner === 'all' || f.partner === M.partner) && (M.use === 'all' || (M.use === 'ok' ? f.state === 'ok' : f.state === 'ok' && f.uses[M.use])));
  return head + `${S.programs.length > 1 ? `<p class="meta">Showing ${h(brandName())}. Pick a brand at the top to switch.</p>` : ''}
    ${M.mine.length ? `<section class="panel mb"><h3>Stores using <em>your</em> media</h3><p class="meta">${h(kept('These stores carry your products and asked for your photos and videos. Open your page to add files or change how they can be used.'))}</p>
      <ul class="list mt">${M.mine.map(x => `<li><div style="flex:1"><div class="who">${h(x.store)}</div><div class="meta">${x.files} ${x.files === 1 ? 'file' : 'files'} shared</div></div><a class="b sm" href="${h(linkOf(x.key))}" target="_blank" rel="noopener">Open your page</a></li>`).join('')}</ul></section>` : ''}
    <section class="panel mb"><div class="row sp"><div><h3 style="margin:0">Partner links</h3><p class="meta">${h(kept('Each brand gets its own link. Anyone with it can add files for that brand, so send it only to them.'))}</p></div>
      ${M.form ? '' : `<button class="b sm" data-pm="new">New link</button>`}</div>
      ${M.form ? `<form id="pmForm" class="upform mt"><div class="grid2"><label>Brand name<input name="partner_name" maxlength="80" required placeholder="Furlou"></label>
        <label>Instagram handle <span class="meta">(optional)</span><input name="partner_handle" maxlength="31" placeholder="@furlou"></label></div>
        <label>Their email <span class="meta">(optional, for your records)</span><input name="contact_email" type="email" placeholder="hello@brand.com"></label>
        <div class="row mt" style="gap:8px"><button class="b">Make link</button><button type="button" class="b ghost" data-pm="cancel">Cancel</button></div><p class="meta perr" role="alert"></p></form>` : ''}
      ${M.links.length ? `<ul class="list mt">${M.links.map(linkRow).join('')}</ul>` : M.form ? '' : `<p class="meta mt">${h(kept('No links yet. Make one for each brand whose photos and videos you would love to feature.'))}</p>`}</section>
    <section class="panel"><h3 style="margin:0">What partners shared</h3>
      ${M.files.length ? `<div class="pmfilters"><label>Brand<select data-pmf="partner"><option value="all">All brands</option>${partners.map(p => `<option ${M.partner === p ? 'selected' : ''}>${h(p)}</option>`).join('')}</select></label>
        <label>Show<select data-pmf="use">${[['all', 'Everything'], ['ok', 'Usable now'], ['social', 'Usable for social posts'], ['email_web', 'Usable for emails and website'], ['ads', 'Usable for paid ads']].map(([k, l]) => `<option value="${k}" ${M.use === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
        ${shown.length ? `<div class="pmgrid">${shown.map(card).join('')}</div>` : `<p class="meta mt">Nothing matches.</p>`}
        <p class="meta mt">${h(kept('Only use a file the way its brand ticked, with its credit. Withdrawn files and files past their date are greyed out, and The Contentist leaves them out.'))}</p>`
      : `<p class="meta mt">${h(kept('Nothing yet. Files show up here as soon as a brand shares them, and you get a notification.'))}</p>`}</section>`;
};

document.addEventListener('change', e => { const f = e.target.closest?.('[data-pmf]'); if (!f) return; M[f.dataset.pmf] = f.value; draw(); });
document.addEventListener('click', async e => {
  const b = e.target.closest?.('[data-pm]'); if (!b) return; const go = b.dataset.pm, id = b.dataset.id;
  if (go === 'retry') { M.err = ''; return reload(); }
  if (go === 'new') { M.form = true; draw(); setTimeout(() => document.querySelector('#pmForm [name=partner_name]')?.focus(), 0); return; }
  if (go === 'cancel') { M.form = false; return draw(); }
  const l = M.links?.find(x => x.id === id), f = M.files?.find(x => x.id === id);
  const copy = async (t, m) => { try { await navigator.clipboard.writeText(t); toast(m); } catch { prompt('Copy this link', t); } };
  if (go === 'copy' && l) return copy(linkOf(l.key), `Link for ${l.partner_name} copied`);
  if (go === 'rekey' && l) { if (!confirm(`Make a new link for ${l.partner_name}? The old link stops working, and their files stay.`)) return;
    const r = await sb.rpc('collabist_partner_media_link_off', { lid: id, new_key: true }); if (r.error) return toast(say(r.error, "That didn't save."));
    await copy(linkOf(r.data), 'New link copied'); return reload(); }
  if (go === 'off' && l) { if (!confirm(`Turn off ${l.partner_name}'s link? They won't be able to add files, and what they shared stays here.`)) return;
    const r = await sb.rpc('collabist_partner_media_link_off', { lid: id, new_key: false }); if (r.error) return toast(say(r.error, "That didn't save.")); toast('Link turned off.'); return reload(); }
  if (go === 'dl' && f) { const r = await sb.storage.from(BUCKET).createSignedUrl(f.path, 600, { download: f.name || true }); if (r.error) return toast("That didn't download. Try again."); location.href = r.data.signedUrl; return; }
  if ((go === 'hide' || go === 'unhide') && f) { const r = await sb.rpc('collabist_partner_media_hide', { mid: id, hide: go === 'hide' }); if (r.error) return toast(say(r.error, "That didn't save."));
    toast(go === 'hide' ? 'We\'ll leave it out of new posts.' : 'Back in use.'); return reload(); }
  if (go === 'del' && f) { if (!confirm(`Delete ${f.name || 'this file'} from ${f.partner}? This can't be undone.`)) return;
    const r = await sb.rpc('collabist_partner_media_delete', { mid: id }); if (r.error) return toast(say(r.error, "That didn't delete."));
    if (r.data) sb.storage.from(BUCKET).remove([r.data]); toast('Deleted.'); return reload(); }
});
document.addEventListener('submit', async e => {
  if (e.target?.id !== 'pmForm') return; e.preventDefault(); const fm = e.target, err = fm.querySelector('.perr');
  const r = await sb.rpc('collabist_partner_media_link_save', { p: M.pid, x: { partner_name: fm.partner_name.value, partner_handle: fm.partner_handle.value, contact_email: fm.contact_email.value } });
  if (r.error) { err.textContent = say(r.error, "That didn't save. Try again in a minute."); return; }
  M.form = false; await reload();
  try { await navigator.clipboard.writeText(linkOf(r.data.key)); toast('Link made and copied. Send it to the brand.'); } catch { toast('Link made. Copy it from the list.'); }
});
})();
