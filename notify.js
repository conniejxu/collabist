/* The Collabist: Send a notification (brand dashboard tab, under Campaigns).
   One announcement for the Fur Elise and Elise Galleria iPhone apps: a push to shoppers who opted in,
   plus an Instagram channel message to copy and a newsletter plan to keep beside it.
   Talks only to the shop-push Edge Function,
   which checks the signed-in person owns the brand.
   Loaded by index.html, which exposes window.CB (its client, state and helpers). */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const APPS = [[/^fur\s*elise/i, 'furelise', 'Fur Elise'], [/^elise\s*galleria/i, 'elisegalleria', 'Elise Galleria']];
const appOf = p => APPS.find(a => a[0].test(p?.name || ''));
const brands = () => S.programs.filter(appOf);
const AUD = [['offers', 'Everyone with offers on'], ['early_access', 'Early access list'], ['vip', 'VIPs'], ['rep', 'Brand reps']];
const OPENS = [['new', 'New arrivals'], ['shop', 'Home, where drops show'], ['collection', 'A collection'], ['product', 'A product'], ['brand', 'A brand'], ['url', 'A page on the website']];
const NAME_ASK = { collection: ['Collection handle', 'holiday-gift-shop'], product: ['Product handle', 'elise-harness-sand'], brand: ['Brand name', ''], url: ['Page link', 'https://'] };
const blank = () => ({ audience: 'offers', title: '', body: '', opens: 'new', name: '', when: 'now', at: '', channel: '', subject: '', preview: '', lists: 'none' });
const N = S.nt = { pid: null, f: blank(), counts: {}, owner: null, list: [], loaded: false, busy: null, pair: null, more: false, focus: null };

const on = () => S.tab === 'notify';
const redraw = () => { if (on()) { const y = scrollY; CB.render(); scrollTo(0, y); } };
const pidNow = () => { const bs = brands(); return (S.brand !== 'all' && bs.some(p => p.id === S.brand) ? S.brand : (bs.some(p => p.id === N.pid) ? N.pid : bs[0]?.id)) || null; };
const dt = v => v ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const phones = n => n == null ? '' : `${Number(n).toLocaleString('en-US')} ${n === 1 ? 'phone' : 'phones'}`;
const copy = (txt, ok) => navigator.clipboard?.writeText(txt).then(() => toast(ok), () => toast(txt)) ?? toast(txt);

async function fn(body) {
  const r = await sb.functions.invoke('shop-push', { body });
  if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch {} return { error: m }; }
  return r.data || {};
}

async function loadCounts() {
  const pid = pidNow(); if (!pid) return;
  const rows = await Promise.all(AUD.map(([k]) => fn({ action: 'count', program_id: pid, audience: k })));
  if (pid !== pidNow()) return;
  N.counts = Object.fromEntries(AUD.map(([k], i) => [k, rows[i].error ? null : rows[i].count]));
  N.owner = rows[0].error ? null : rows[0].owner_phones;
}
async function loadHistory() {
  const pid = pidNow(); if (!pid) return;
  const r = await fn({ action: 'history', program_id: pid });
  if (pid !== pidNow()) return;
  N.list = r.error ? [] : (r.campaigns || []);
}
async function load() {
  if (!brands().length) return;
  N.pid = pidNow();
  const m = location.hash.match(/^#notify=([0-9a-f-]{36})$/i); if (m) { N.focus = m[1]; S.tab = 'notify'; }
  await Promise.all([loadCounts(), loadHistory()]);
  N.loaded = true;
}

// ---------------------------------------------------------------- the page
const opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${h(l)}</option>`).join('');

function form() {
  const f = N.f, bs = brands(), n = N.counts[f.audience];
  const ask = NAME_ASK[f.opens];
  const opens = OPENS.filter(o => o[0] !== 'brand' || /galleria/i.test(bs.find(p => p.id === N.pid)?.name || ''));
  const listOpts = [['none', 'No newsletter'], ...bs.map(p => [appOf(p)[1], appOf(p)[2] + ' list']), ...(bs.length > 1 ? [['both', 'Both lists']] : [])];
  const go = f.when === 'later' ? 'Schedule it' : 'Send now';
  return `<section class="panel"><h3>New <em>announcement</em></h3>
  <form id="ntForm">
    <div class="f2">
      ${bs.length > 1 ? `<label>Brand<select data-nt="brand">${bs.map(p => `<option value="${p.id}" ${p.id === N.pid ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>` : ''}
      <label>Who gets it<select data-ntf="audience">${AUD.map(([k, l]) => `<option value="${k}" ${k === f.audience ? 'selected' : ''}>${h(l)}</option>`).join('')}</select></label>
    </div>
    <p class="meta" style="margin:-4px 0 14px">${n == null ? 'Counting phones…' : kept(n ? `${phones(n)} will get this. Only shoppers who turned these notes on.` : 'Nobody on this list yet. Shoppers join by turning the note on in the app.')}</p>
    <label>Title<input data-ntf="title" maxlength="80" value="${h(f.title)}" placeholder="The holiday edit is here" required></label>
    <label>Message<textarea data-ntf="body" maxlength="240" rows="3" placeholder="A short line that says what's new and why to tap." required>${h(f.body)}</textarea></label>
    <div class="f2">
      <label>Where it opens<select data-ntf="opens">${opt(opens, f.opens)}</select></label>
      ${ask ? `<label>${ask[0]}<input data-ntf="name" value="${h(f.name)}" placeholder="${h(ask[1])}" ${f.opens === 'url' ? 'type="url"' : ''} required></label>` : ''}
    </div>
    <div class="f2">
      <label>When<select data-ntf="when">${opt([['now', 'Send now'], ['later', 'Schedule for later']], f.when)}</select></label>
      ${f.when === 'later' ? `<label>Date and time<input type="datetime-local" data-ntf="at" value="${h(f.at)}" required></label>` : ''}
    </div>
    <details class="mt" data-nt="more" ${N.more ? 'open' : ''}><summary class="who">Also announce it <span class="meta" style="font-weight:400">· Instagram channel and newsletter</span></summary>
      <div class="mt">
        <label>Instagram channel message<textarea data-ntf="channel" maxlength="2000" rows="3" placeholder="What you'd say to your channel.">${h(f.channel)}</textarea></label>
        <div class="row" style="margin:-4px 0 14px"><button type="button" class="b sm ghost" data-nt="copyDraft">Copy</button><span class="meta">${kept('Instagram only allows channel posts from inside the Instagram app, so this is kept here for you to paste.')}</span></div>
        <div class="f2">
          <label>Newsletter<select data-ntf="lists">${opt(listOpts, f.lists)}</select></label>
          ${f.lists !== 'none' ? `<label>Subject<input data-ntf="subject" maxlength="150" value="${h(f.subject)}"></label>` : ''}
        </div>
        ${f.lists !== 'none' ? `<label>Preview line<input data-ntf="preview" maxlength="200" value="${h(f.preview)}"></label><p class="meta" style="margin:-4px 0 0">${kept('This saves the plan beside the push. The email itself is sent from Shopify Email.')}</p>` : ''}
      </div>
    </details>
    <div class="row mt"><button class="b" ${N.busy ? 'disabled' : ''}>${N.busy === 'send' ? 'Sending…' : go}</button>
      <button type="button" class="b ghost" data-nt="test" ${N.busy ? 'disabled' : ''}>${N.busy === 'test' ? 'Sending…' : 'Send a test to my phone'}</button></div>
    ${pairBox()}
  </form></section>`;
}

function pairBox() {
  if (N.pair) return `<div class="newkey"><b>Pair your phone</b><ol class="steps"><li>${kept('Open this page on your iPhone, with the app installed.')}</li><li>Tap <a href="${h(N.pair.link)}">Pair this phone</a>, then allow notifications.</li></ol><p class="meta">${kept(`The link works for ${N.pair.minutes} minutes and only marks your own phone for tests.`)}</p></div>`;
  if (N.owner === 0) return `<p class="meta mt">${kept('No test phone yet.')} <button type="button" class="lnk" data-nt="pair">Pair my phone</button></p>`;
  return '';
}

const PUSH = { scheduled: ['Scheduled', ''], sending: ['Sending', ''], sent: ['Sent', 'ok'], cancelled: ['Cancelled', 'warn'], failed: ["Didn't send", 'warn'] };
function item(c) {
  const [pl, pc] = PUSH[c.status] || [c.status, ''];
  const aud = AUD.find(a => a[0] === c.audience)?.[1] || c.audience;
  const push = c.status === 'sent' ? `to ${phones(c.sent_count)}, ${dt(c.sent_at)}` : c.status === 'scheduled' ? `for ${dt(c.send_at)}` : '';
  const lines = [`<div class="row"><span class="meta" style="min-width:5.5em">Push</span><span class="pill ${pc}">${pl}</span><span class="meta">${h(push)}</span>${c.status === 'scheduled' ? `<button class="lnk meta" data-nt="cancel" data-id="${c.id}">Cancel</button>` : ''}</div>`];
  if (c.email_status && c.email_status !== 'none') lines.push(`<div class="row"><span class="meta" style="min-width:5.5em">Newsletter</span><span class="pill ${c.email_status === 'scheduled' ? 'ok' : ''}">${c.email_status === 'scheduled' ? 'Scheduled' : 'Planned'}</span><span class="meta">${h(c.email_subject || '')}</span>${c.email_status === 'planned' ? `<button class="lnk meta" data-nt="emailDone" data-id="${c.id}">Mark scheduled</button>` : ''}</div>`);
  if (c.channel_text) lines.push(`<div class="row"><span class="meta" style="min-width:5.5em">Channel</span><span class="pill ${c.channel_copied_at ? 'ok' : ''}">${c.channel_copied_at ? 'Copied' : 'Ready to copy'}</span><button class="lnk meta" data-nt="copySaved" data-id="${c.id}">Copy message</button></div>`);
  return `<li ${N.focus === c.id ? 'style="background:var(--blush);border-radius:14px;padding:12px"' : ''}><div style="flex:1 1 100%"><div class="who">${h(c.title)}</div><div class="meta">${h(c.body)}</div><div class="meta" style="margin:2px 0 8px">${h(aud)}</div><div style="display:grid;gap:6px">${lines.join('')}</div></div></li>`;
}

function view() {
  const bs = brands();
  if (!bs.length) return `<div class="empty"><h2>No shop app <em>yet</em></h2><p>${kept('Notifications go to the Fur Elise and Elise Galleria iPhone apps. This sign-in does not own either brand.')}</p></div>`;
  if (!N.loaded) return '<p class="lead">Loading…</p>';
  return `<h2>Send a <em>notification</em></h2><p class="lead">${kept('One announcement for your app shoppers, with your Instagram channel message and newsletter plan kept beside it.')}</p>
  <div class="grid2">${form()}
  <section class="panel"><h3>Sent and <em>scheduled</em></h3>${N.list.length ? `<ul class="list">${N.list.map(item).join('')}</ul>` : `<p class="meta">${kept('Nothing yet. Your announcements will be listed here.')}</p>`}</section></div>`;
}

// ---------------------------------------------------------------- actions
function body(extra = {}) {
  const f = N.f, byUrl = f.opens === 'url';
  const lists = f.lists === 'both' ? brands().map(p => appOf(p)[1]) : f.lists === 'none' ? [] : [f.lists];
  return { action: 'send', program_id: N.pid, audience: f.audience, title: f.title.trim(), body: f.body.trim(),
    route: byUrl ? null : f.opens, name: byUrl || !NAME_ASK[f.opens] ? null : f.name.trim(), url: byUrl ? f.name.trim() : null,
    send_at: f.when === 'later' && f.at ? new Date(f.at).toISOString() : null,
    channel_text: f.channel.trim() || null, email_subject: lists.length ? f.subject.trim() || null : null,
    email_preview: lists.length ? f.preview.trim() || null : null, email_lists: lists, ...extra };
}

document.addEventListener('input', e => {
  const k = e.target.dataset?.ntf; if (!k || !on()) return;
  N.f[k] = e.target.value;
});
document.addEventListener('change', async e => {
  if (!on()) return;
  const t = e.target;
  if (t.dataset?.nt === 'brand') { N.pid = t.value; N.counts = {}; N.owner = null; N.list = []; N.pair = null; redraw(); await Promise.all([loadCounts(), loadHistory()]); return redraw(); }
  const k = t.dataset?.ntf; if (!k) return;
  N.f[k] = t.value;
  if (k === 'opens') N.f.name = '';
  if (['audience', 'opens', 'when', 'lists'].includes(k)) redraw();
});
document.addEventListener('toggle', e => { if (e.target.dataset?.nt === 'more') N.more = e.target.open; }, true);

document.addEventListener('submit', async e => {
  if (e.target.id !== 'ntForm') return;
  e.preventDefault();
  if (N.busy) return;
  const f = N.f, n = N.counts[f.audience];
  const ask = f.when === 'later' ? `Schedule this for ${dt(f.at)}?` : `Send this to ${phones(n || 0)} now? It can't be taken back.`;
  if (!confirm(ask)) return;
  N.busy = 'send'; redraw();
  const r = await fn(body());
  N.busy = null;
  if (r.error) { toast(r.error); return redraw(); }
  toast(r.scheduled ? 'Scheduled.' : `Sent to ${phones(r.campaign?.sent_count ?? 0)}.`);
  N.f = { ...blank(), audience: f.audience }; N.more = false;
  await loadHistory(); redraw();
});

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-nt]'); if (!t || !on()) return;
  const a = t.dataset.nt, id = t.dataset.id, c = N.list.find(x => x.id === id);
  if (a === 'copyDraft') { if (N.f.channel.trim()) copy(N.f.channel.trim(), 'Copied. Paste it in your Instagram channel.'); else toast('Write the channel message first.'); return; }
  if (a === 'copySaved' && c) { copy(c.channel_text, 'Copied. Paste it in your Instagram channel.'); await fn({ action: 'channel_copied', id }); c.channel_copied_at = new Date().toISOString(); return redraw(); }
  if (a === 'emailDone' && c) { const r = await fn({ action: 'email_status', id, status: 'scheduled' }); if (r.error) return toast(r.error); c.email_status = 'scheduled'; return redraw(); }
  if (a === 'cancel' && c) { if (!confirm('Cancel this scheduled announcement?')) return; const r = await fn({ action: 'cancel', id }); if (r.error) toast(r.error); await loadHistory(); return redraw(); }
  if (a === 'pair') { const r = await fn({ action: 'pair', program_id: N.pid }); if (r.error) return toast(r.error); N.pair = r; return redraw(); }
  if (a === 'test') {
    if (!N.f.title.trim() || !N.f.body.trim()) return toast('Add a title and a message first.');
    N.busy = 'test'; redraw();
    const r = await fn(body({ test_token: 'owner', send_at: null }));
    N.busy = null;
    toast(r.error || (r.sent ? 'Sent to your phone.' : "It didn't reach your phone. Check notifications are on for the app."));
    return redraw();
  }
});

CB.views.notify = view;
CB.loaders.push(load);
})();
