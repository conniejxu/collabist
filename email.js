/* The Collabist: Email (brand dashboard tab, under Campaigns).
   Brands design emails to their reps from ready-made templates (email-kit.js), customize everything
   (blocks, copy, colors, fonts, corners, logo), pick who gets it, send a test to themselves, then send or schedule.
   Also: brand email settings (from name, reply-to, mailing address, brand look), Klaviyo and Mailchimp sync,
   a CSV of reps for any other tool, and nudges for invited reps who haven't signed in (shown on the Reps tab).
   Drafts, templates, and settings are read and written directly (row level security: owners only).
   Sending, scheduling, nudges, and integrations go through the collabist-email Edge Function.
   Loaded by index.html, which exposes window.CB (its client, state and helpers). */
(() => {
const CB = window.CB, K = window.CBEmail; if (!CB || !K) return;
const { sb, S, h, kept, toast } = CB;
const E = S.em = { pid: null, view: 'list', list: [], saved: [], kit: null, ints: [], unsubs: 0, loaded: false, draft: null, tab: 'content', open: 0, device: 'desktop', as: 'sample', count: null, busy: null, saveState: '', connect: null, kitDraft: null, lists: {}, nudgeBusy: null };
const on = () => S.tab === 'email';
const redraw = () => { if (on()) { const y = scrollY; CB.render(); scrollTo(0, y); } };
const pidNow = () => (S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : (S.programs.some(p => p.id === E.pid) ? E.pid : S.programs[0]?.id)) || null;
const prog = () => S.programs.find(p => p.id === E.pid) || {};
const dt = v => v ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const day = v => v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const opt = (list, cur) => list.map(([v, l]) => `<option value="${h(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${h(l)}</option>`).join('');
const tagNames = Object.fromEntries(K.MERGE.map(m => [m[0], '[' + m[1].toLowerCase() + ']']));
const pretty = s => K.mergeText(s, tagNames);
const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
const clone = o => JSON.parse(JSON.stringify(o));
const ASSET = path => CB.URL_ + '/storage/v1/object/public/email-assets/' + path.split('/').map(encodeURIComponent).join('/');

async function fn(body) {
  const r = await sb.functions.invoke('collabist-email', { body });
  if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch {} return { error: m }; }
  return r.data || {};
}

// ---------------------------------------------------------------- data
async function loadAll() {
  const pid = E.pid = pidNow(); if (!pid) return;
  const [c, t, k, i, u] = await Promise.all([
    sb.from('email_campaigns').select('id,subject,preheader,status,send_at,sent_at,started_at,recipients,sent,failed,skipped,audience,template,updated_at,created_at,error,test_sent_at').eq('program_id', pid).order('created_at', { ascending: false }).limit(100),
    sb.from('email_templates').select('*').eq('program_id', pid).order('updated_at', { ascending: false }),
    sb.from('email_kits').select('*').eq('program_id', pid).maybeSingle(),
    sb.from('email_integrations').select('id,provider,key_hint,account_name,list_id,list_name,settings,status,last_synced_at,last_result,last_error').eq('program_id', pid),
    sb.from('email_unsubs').select('email', { count: 'exact', head: true }).eq('program_id', pid),
  ]);
  if (pid !== E.pid) return;
  E.missing = !!c.error && /relation|does not exist|schema cache/i.test(c.error.message || '');
  E.list = c.data || []; E.saved = t.data || []; E.kit = k.data || null; E.ints = i.data || []; E.unsubs = u.count || 0;
  E.loaded = true;
}
async function load() {
  const m = location.hash.match(/^#email=([0-9a-f-]{36})$/i); if (m) S.tab = 'email';
  await loadAll();
  if (m) await openDraft(m[1]);
}
const kitStyle = () => E.kit?.style || {};
const hasKit = () => Object.keys(kitStyle()).length > 0;

// Merge values for the preview: sample rep, or one of the brand's real reps.
function varsFor(as) {
  const p = prog(), base = { ...K.SAMPLE, brand: p.name || 'Your brand', brand_handle: p.instagram_handle ? '@' + String(p.instagram_handle).replace(/^@/, '') : K.SAMPLE.brand_handle, app_link: 'https://apps.apple.com/app/id6843147248' };
  if (!as || as === 'sample') return base;
  const m = S.members.find(x => x.rep_id === as && x.program_id === E.pid), r = S.reps[as] || {}, d = S.dogs.find(x => x.rep_id === as);
  const pts = S.points.filter(x => x.rep_id === as && x.program_id === E.pid).reduce((a, x) => a + x.points, 0);
  const tiers = p.settings?.tiers || [{ name: 'Rising', min: 0 }, { name: 'Insider', min: 600 }, { name: 'Icon', min: 1500 }]; let tier = tiers[0]; for (const t of tiers) if (pts >= t.min) tier = t;
  return { ...base, first_name: r.first_name || '', last_initial: r.last_initial || '', code: m?.discount_code || '', link: m?.referral_link || '', points: String(pts), tier: tier?.name || '', dog_name: d?.name || '', handle: r.handle ? '@' + String(r.handle).replace(/^@/, '') : '', email: S.priv[as]?.email || '' };
}
const activeReps = () => [...new Set(S.members.filter(m => m.program_id === E.pid && m.status === 'active').map(m => m.rep_id))];
const tiers = () => (prog().settings?.tiers || [{ name: 'Rising' }, { name: 'Insider' }, { name: 'Icon' }]).map(t => t.name);

// ---------------------------------------------------------------- list page
function thumb(design, label, sub, act, id, extra = '') {
  const html = K.render(design, { vars: varsFor('sample'), preview: true, address: E.kit?.address || '', reason: ' ' }).html;
  return `<button type="button" class="emt" data-em="${act}" data-id="${h(id)}"><span class="emt-frame"><iframe title="${h(label)}" srcdoc="${h(html)}" tabindex="-1" sandbox></iframe></span><b>${h(label)}</b><span>${h(sub)}</span>${extra}</button>`;
}
const STATUS = { draft: ['Draft', ''], scheduled: ['Scheduled', 'ok'], sending: ['Sending', ''], sent: ['Sent', 'ok'], failed: ["Didn't send", 'warn'], cancelled: ['Cancelled', 'warn'] };
function audLabel(a) {
  a = a || {}; return { team: 'Whole team', tier: (a.tier || 'A tier') + ' reps', quiet: 'Quiet this month', new: 'Joined in the last 30 days', people: `${(a.rep_ids || []).length} picked reps`, invited: 'Invited, not joined yet' }[a.kind] || 'Whole team';
}
function campRow(c) {
  const [l, cls] = STATUS[c.status] || [c.status, ''];
  const when = c.status === 'sent' ? `${people(c.sent)} · ${dt(c.sent_at)}${c.skipped ? ` · ${c.skipped} skipped` : ''}${c.failed ? ` · ${c.failed} failed` : ''}` : c.status === 'scheduled' ? `for ${dt(c.send_at)} · ${audLabel(c.audience)}` : c.status === 'failed' ? (c.error || '') : `${audLabel(c.audience)} · edited ${day(c.updated_at)}`;
  const acts = c.status === 'draft' ? `<button class="b sm" data-em="edit" data-id="${c.id}">Edit</button><button class="lnk meta" data-em="del" data-id="${c.id}">Delete</button>`
    : c.status === 'scheduled' ? `<button class="b sm ghost" data-em="unschedule" data-id="${c.id}">Unschedule</button>`
    : `<button class="b sm ghost" data-em="dup" data-id="${c.id}">Send again</button>`;
  return `<li><div style="flex:1 1 260px"><div class="who">${h(pretty(c.subject) || 'Untitled email')}</div><div class="meta"><span class="pill ${cls}">${l}</span> ${h(when)}</div></div><div class="row">${acts}</div></li>`;
}
function vList() {
  const p = prog(), drafts = E.list.filter(c => ['draft', 'scheduled', 'sending'].includes(c.status)), sent = E.list.filter(c => !['draft', 'scheduled', 'sending'].includes(c.status));
  const kit = hasKit() ? kitStyle() : null;
  const tpls = K.TEMPLATES.map(t => { const d = K.fromTemplate(t.key, kit); return thumb(d.design, t.name, t.blurb, 'tpl', t.key); }).join('');
  const mine = E.saved.map(t => thumb(t.design, t.name, 'Your design', 'saved', t.id, `<span class="emt-x" data-em="delSaved" data-id="${t.id}" role="button" aria-label="Delete design">×</span>`)).join('');
  const needAddr = !String(E.kit?.address || '').trim();
  const ints = ['klaviyo', 'mailchimp'].map(pv => { const i = E.ints.find(x => x.provider === pv); const nm = pv === 'klaviyo' ? 'Klaviyo' : 'Mailchimp';
    return `<li><div><div class="who">${nm}</div><div class="meta">${i ? (i.list_name ? `Reps go to ${h(i.list_name)}${i.last_synced_at ? ' · synced ' + day(i.last_synced_at) : ''}` : 'Pick where reps go') : 'Not connected'}</div></div>${i ? `<span class="pill ${i.status === 'error' ? 'warn' : 'ok'}">${i.status === 'error' ? 'Needs a look' : 'Connected'}</span>` : `<button class="b sm ghost" data-em="connect" data-p="${pv}">Connect</button>`}</li>`; }).join('');
  return `${brandPick()}<div class="row sp"><div><h2>Email your <em>team</em></h2><p class="lead">${kept('Designed emails to your reps, ready to send as they are or made completely your own. Replies come straight to you.')}</p></div>
    <div class="row"><button class="b ghost" data-em="kit">Email settings</button></div></div>
  ${needAddr ? `<section class="panel" style="margin-bottom:18px;border-color:var(--warn)"><p style="margin:0"><span class="pill warn">One step first</span> ${kept('Add your mailing address in Email settings. US law requires it at the bottom of every email, and you can send tests until then.')}</p><button class="b sm mt" data-em="kit">Add it now</button></section>` : ''}
  <section class="panel"><div class="row sp"><h3>Start from a template</h3><span class="meta">${kit ? kept('Shown with your brand look. Change anything once you open one.') : kept('Set your logo and colors in Email settings and every template picks them up.')}</span></div>
    <div class="emts ${K.TEMPLATES.length % 3 ? '' : 'nine'}">${tpls}</div>
    ${mine ? `<h3 class="mt">Your saved designs</h3><div class="emts nine">${mine}</div>` : ''}</section>
  <div class="grid2 mt">
    <section class="panel"><h3>Drafts and scheduled</h3>${drafts.length ? `<ul class="list">${drafts.map(campRow).join('')}</ul>` : `<p class="meta">${kept('Nothing in progress. Pick a template above to start one.')}</p>`}
      <h3 class="mt">Sent</h3>${sent.length ? `<ul class="list">${sent.map(campRow).join('')}</ul>` : `<p class="meta">${kept('Emails you send will be listed here with how many people got them.')}</p>`}</section>
    <div style="display:grid;gap:16px;align-content:start">
      <section class="panel"><h3>Your email tools</h3><p class="meta">${kept('Already use Klaviyo or Mailchimp? Connect it and your reps are kept in sync there as contacts, so you can email them from the tool you know too.')}</p><ul class="list">${ints}</ul>
        <p class="meta mt">Something else, like Omnisend, Kit, Flodesk, or Shopify&nbsp;Email? <button class="lnk" data-em="csv">Download your reps as a CSV</button> and import it&nbsp;there.</p>
        ${E.ints.length ? `<button class="b sm ghost mt" data-em="connect" data-p="${E.ints[0].provider}">Manage connections</button>` : ''}</section>
      <section class="panel"><h3>Unsubscribes</h3><p class="meta">${kept(E.unsubs ? `${people(E.unsubs)} unsubscribed from your emails. They're skipped automatically, and also kept out of Klaviyo and Mailchimp.` : 'Every email has a one-click unsubscribe link. Anyone who uses it is skipped automatically.')}</p></section>
    </div></div>`;
}
function brandPick() {
  return S.programs.length > 1 && S.brand === 'all' ? `<div class="f2" style="max-width:420px;margin-bottom:6px"><label>Brand<select data-emk="brand">${opt(S.programs.map(p => [p.id, p.name]), E.pid)}</select></label></div>` : '';
}

// ---------------------------------------------------------------- editor
const F = { // field editors per block: [key, label, kind, options]
  masthead: [['name', 'Name shown when there\'s no logo', 'text'], ['tagline', 'Small line under it', 'text'], ['look', 'Look', 'select', [['plain', 'On the card'], ['band', 'Color band']]]],
  hero: [['src', 'Image', 'image'], ['alt', 'Describe the image (for screen readers)', 'text'], ['link', 'Link when tapped', 'url'], ['edge', 'Edge to edge', 'toggle']],
  heading: [['eyebrow', 'Small line above', 'text'], ['text', 'Headline', 'text', null, 'Wrap a word in *stars* to set it in italic.'], ['size', 'Size', 'select', [['xl', 'Extra large'], ['l', 'Large'], ['m', 'Medium'], ['s', 'Small']]], ['align', 'Alignment', 'select', [['', 'Same as the style'], ['center', 'Centered'], ['left', 'Left']]]],
  text: [['text', 'Text', 'area', null, 'A blank line starts a new paragraph. **Bold**, *italic*, and [words](https://link) work too.'], ['align', 'Alignment', 'select', [['', 'Same as the style'], ['center', 'Centered'], ['left', 'Left']]]],
  button: [['label', 'Button words', 'text'], ['url', 'Link', 'url', null, 'Use {{app_link}} for The Collabist app, or {{link}} for their referral link.'], ['look', 'Look', 'select', [['solid', 'Filled'], ['outline', 'Outline']]], ['align', 'Alignment', 'select', [['', 'Same as the style'], ['center', 'Centered'], ['left', 'Left']]]],
  image: [['src', 'Image', 'image'], ['alt', 'Describe the image (for screen readers)', 'text'], ['caption', 'Caption', 'text'], ['link', 'Link when tapped', 'url']],
  gallery: [['items', 'Images', 'items', [['src', 'Image', 'image'], ['caption', 'Caption', 'text'], ['link', 'Link', 'url']], 3]],
  stats: [['items', 'Numbers', 'items', [['value', 'Number', 'text'], ['label', 'Label', 'text']], 3]],
  steps: [['title', 'Small title', 'text'], ['items', 'Steps', 'items', [['title', 'Step', 'text'], ['text', 'Details', 'text']], 6]],
  rows: [['title', 'Small title', 'text'], ['items', 'Rows', 'items', [['left', 'Left', 'text'], ['right', 'Right', 'text']], 12]],
  callout: [['label', 'Small title', 'text'], ['text', 'Text', 'area']],
  quote: [['text', 'Quote', 'area'], ['by', 'Who said it', 'text']],
  event: [['month', 'Month', 'text'], ['day', 'Day', 'text'], ['title', 'What', 'text'], ['details', 'Time and place', 'text']],
  code: [['label', 'Small title', 'text'], ['code', 'Code', 'text', null, '{{code}} fills in each rep\'s own code.'], ['note', 'Note', 'text']],
  divider: [['look', 'Look', 'select', [['line', 'Thin line'], ['ornament', 'Three stars'], ['short', 'Short accent line']]]],
  spacer: [['size', 'Height', 'select', [[12, 'Small'], [24, 'Medium'], [48, 'Large'], [80, 'Extra large']]]],
  signoff: [['text', 'Closing line', 'text'], ['name', 'Name', 'text'], ['role', 'Title (optional)', 'text'], ['script', 'Handwritten name', 'toggle']],
  social: [['instagram', 'Instagram', 'text'], ['tiktok', 'TikTok', 'text'], ['website', 'Website', 'url']],
  answers: [['text', 'Line above the buttons', 'text'], ['pass', 'First button', 'text'], ['defer', 'Second button', 'text']],
};
const summary = b => { const t = b.text || b.name || b.label || b.title || b.code || (b.items && b.items.map(i => i.value || i.title || i.left || i.caption).filter(Boolean).join(', ')) || ''; return K.mergeText(String(t).replace(/[*[\]]/g, ''), varsFor(E.as)).slice(0, 60); };

function field(path, f, val) {
  const [k, label, kind, opts, hint] = f, id = 'emf-' + path.join('-');
  const hn = hint ? `<span class="meta" style="display:block;margin-top:4px;font-weight:400">${h(hint)}</span>` : '';
  const dp = `data-emp="${h(path.join('.'))}"`;
  if (kind === 'area') return `<label for="${id}">${h(label)}<textarea id="${id}" ${dp} rows="5">${h(val ?? '')}</textarea>${hn}</label>`;
  if (kind === 'select') return `<label for="${id}">${h(label)}<select id="${id}" ${dp} data-redraw="1">${opt(opts, val)}</select></label>`;
  if (kind === 'toggle') return `<label class="emtog"><input type="checkbox" ${dp} ${val ? 'checked' : ''}> ${h(label)}</label>`;
  if (kind === 'image') return `<label for="${id}">${h(label)}<span class="row" style="margin-top:5px;flex-wrap:nowrap"><input id="${id}" ${dp} type="url" placeholder="https://" value="${h(val ?? '')}" style="flex:1"><span class="b sm ghost emup" role="button" tabindex="0">Upload<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-emup="${h(path.join('.'))}" hidden></span></span></label>`;
  return `<label for="${id}">${h(label)}<input id="${id}" ${dp} ${kind === 'url' ? 'inputmode="url"' : ''} value="${h(val ?? '')}" maxlength="400">${hn}</label>`;
}
function blockForm(b, i) {
  const fs = F[b.type] || [];
  return fs.map(f => {
    if (f[2] !== 'items') return field(['blocks', i, f[0]], f, b[f[0]]);
    const items = b[f[0]] || [];
    return `<div class="emitems">${items.map((it, j) => `<div class="emitem"><div class="row sp"><b class="meta">${h(f[1].replace(/s$/, ''))} ${j + 1}</b><button type="button" class="lnk meta" data-em="itemDel" data-i="${i}" data-j="${j}">Remove</button></div>${f[3].map(sf => field(['blocks', i, f[0], j, sf[0]], sf, it[sf[0]])).join('')}</div>`).join('')}
      ${items.length < f[4] ? `<button type="button" class="addb" data-em="itemAdd" data-i="${i}">Add ${h(f[1].replace(/s$/, '').toLowerCase())}</button>` : ''}</div>`;
  }).join('');
}
function contentTab() {
  const d = E.draft.design, n = d.blocks.length;
  return `<ol class="emblocks">${d.blocks.map((b, i) => `<li class="${E.open === i ? 'open' : ''}"><div class="emb-head"><button type="button" class="emb-t" data-em="open" data-i="${i}"><b>${h((K.BLOCKS[b.type] || [b.type])[0])}</b><span>${h(summary(b))}</span></button>
      <span class="emb-acts"><button type="button" data-em="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button type="button" data-em="down" data-i="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button type="button" data-em="copyB" data-i="${i}" aria-label="Duplicate">⧉</button><button type="button" data-em="delB" data-i="${i}" aria-label="Remove">×</button></span></div>
      ${E.open === i ? `<div class="emb-body">${blockForm(b, i)}</div>` : ''}</li>`).join('')}</ol>
    <label class="mt">Add a block<select data-emk="add"><option value="">Choose one…</option>${K.BLOCK_ORDER.map(t => `<option value="${t}">${h(K.BLOCKS[t][0])}</option>`).join('')}</select></label>
    <details class="mt"><summary class="who">Personal touches <span class="meta" style="font-weight:400">· fill in for each rep</span></summary><p class="meta">${kept('Type these anywhere and each rep sees their own. Add a fallback after a bar for anyone missing it, like {{first_name|friend}}.')}</p>
      <div class="chips">${K.MERGE.filter(m => !['email'].includes(m[0])).map(m => `<button type="button" class="chip" data-em="tag" data-t="{{${m[0]}}}">${h(m[1])}</button>`).join('')}</div></details>`;
}
function styleTab() {
  const st = { ...K.DEFAULT_STYLE, ...E.draft.design.style };
  const sw = p => `<button type="button" class="empal" data-em="pal" data-k="${p.key}" aria-pressed="${st.palette === p.key}" title="${h(p.label)}"><span style="background:${p.bg}"><i style="background:${p.accent}"></i><i style="background:${p.button}"></i><i style="background:${p.tint}"></i></span>${h(p.label)}</button>`;
  return `<span class="sub2">Colors</span><div class="empals">${K.PALETTES.map(sw).join('')}</div>
    <details class="mt"><summary class="who">Fine-tune each color</summary><div class="emcolors mt">${K.COLOR_KEYS.map(([k, l]) => `<label class="emcol"><input type="color" data-ems="${k}" value="${h(st[k])}"> ${h(l)}</label>`).join('')}</div></details>
    <span class="sub2">Type</span><div class="emst"><label>Headlines<select data-ems="headingFont" data-redraw="1">${opt(K.HEADING_FONTS.map(k => [k, K.FONTS[k].label]), st.headingFont)}</select><small class="meta emhint">Big titles</small></label>
      <label>Body text<select data-ems="bodyFont" data-redraw="1">${opt(K.BODY_FONTS.map(k => [k, K.FONTS[k].label]), st.bodyFont)}</select><small class="meta emhint">Paragraphs</small></label></div>
    <span class="sub2">Size and layout</span><div class="emst"><label>Text size<select data-ems="size">${opt([['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], st.size)}</select><small class="meta emhint">All the text</small></label>
      <label>Alignment<select data-ems="align">${opt([['center', 'Centered'], ['left', 'Left']], st.align)}</select><small class="meta emhint">Titles and paragraphs</small></label>
      <label>Shape<select data-ems="layout">${opt([['card', 'Card'], ['full', 'Full width']], st.layout)}</select><small class="meta emhint">Card on a background, or edge to edge</small></label>
      <label>Corners<select data-ems="radius">${opt([['square', 'Square'], ['soft', 'Soft'], ['round', 'Round']], st.radius)}</select><small class="meta emhint">Buttons, images, and the card</small></label></div>
    <span class="sub2">Logo</span>${field(['style', 'logo'], ['logo', 'Logo image (PNG with a clear background looks best)', 'image'], st.logo)}
    <label>Logo width<input type="range" min="60" max="220" step="5" data-ems="logoWidth" value="${h(st.logoWidth)}"></label>
    <div class="row mt"><button type="button" class="b sm ghost" data-em="saveLook">Use this look for all my emails</button>${E.draft.template ? `<button type="button" class="lnk meta" data-em="resetLook">Back to the template's look</button>` : ''}</div>`;
}
function audienceTab() {
  const a = E.draft.audience || { kind: 'team' }, reps = activeReps();
  const kinds = [['team', 'Whole team'], ['tier', 'One tier'], ['quiet', 'No post yet this month'], ['new', 'Joined in the last 30 days'], ['people', 'Reps I pick'], ['invited', 'Invited, not joined yet']];
  const c = E.count;
  return `<label>Who gets it<select data-emk="aud" data-redraw="1">${opt(kinds, a.kind)}</select></label>
    ${a.kind === 'tier' ? `<label>Tier<select data-emk="tier" data-redraw="1">${opt(tiers().map(t => [t, t]), a.tier || tiers()[0])}</select></label>` : ''}
    ${a.kind === 'people' ? `<div class="empeople">${reps.length ? reps.map(id => `<button type="button" class="req" data-em="person" data-id="${id}" aria-pressed="${(a.rep_ids || []).includes(id)}">${h(CB.repName ? CB.repName(id) : (S.reps[id]?.first_name || 'Rep'))}</button>`).join('') : '<p class="meta">No active reps yet.</p>'}</div>` : ''}
    <p class="meta mt">${c == null ? 'Counting…' : c.error ? h(c.error) : kept(c.count ? `${people(c.count)} will get this${c.names?.length ? ': ' + c.names.join(', ') + (c.count > c.names.length ? ', and more' : '') : ''}.` : 'Nobody in this group can get email yet.')}
      ${c && !c.error && (c.unsubscribed || c.no_email) ? `<br>${kept([c.unsubscribed ? `${c.unsubscribed} unsubscribed` : '', c.no_email ? `${c.no_email} without an email on file` : ''].filter(Boolean).join(' and ') + ' will be skipped.')}` : ''}</p>
    ${a.kind === 'invited' ? `<p class="meta">${kept('For a reminder with sign-in steps and a polite way to pass, use Nudge on the Reps tab instead.')}</p>` : ''}`;
}
function vEdit() {
  const d = E.draft, locked = d.status !== 'draft';
  const reps = activeReps();
  return `<div class="row sp" style="margin-bottom:12px"><button class="lnk" data-em="back">${d.nudgeMode ? '← Email settings' : '← All emails'}</button><span class="meta">${h(E.saveState)}</span></div>
  ${locked ? `<section class="panel" style="margin-bottom:14px"><p style="margin:0"><span class="pill ok">${h((STATUS[d.status] || [d.status])[0])}</span> ${kept(d.status === 'scheduled' ? `Goes out ${dt(d.send_at)}. Unschedule it to make changes.` : 'This email has been sent, so it can\'t change. Send it again to make a copy.')}</p></section>` : ''}
  <div class="emed ${locked ? 'locked' : ''}">
    <div class="emside">
      <section class="panel"><label>Subject line<input data-emd="subject" maxlength="200" value="${h(d.subject)}" placeholder="What it's about, in a few words"></label>
        <label style="margin-bottom:0">Preview line <span class="meta" style="font-weight:400">· shown after the subject in the inbox</span><input data-emd="preheader" maxlength="200" value="${h(d.preheader)}"></label></section>
      <nav class="emtabs" aria-label="Edit">${[['content', 'Content'], ['style', 'Style'], ...(d.nudgeMode ? [] : [['audience', 'Who gets it']])].map(([k, l]) => `<button type="button" data-em="tab" data-k="${k}" aria-current="${E.tab === k}">${l}</button>`).join('')}</nav>
      <section class="panel">${E.tab === 'style' ? styleTab() : E.tab === 'audience' ? audienceTab() : contentTab()}</section>
      ${d.nudgeMode ? `<section class="panel"><p class="meta">${kept('This is the email invited reps get when you tap Nudge. Their sign-in email, code, and answer buttons fill in for each person.')}</p><div class="row"><button type="button" class="b" data-em="nudgeDone">Done</button></div></section>` : locked ? '' : `<section class="panel"><h3 style="margin-bottom:6px">Send <em>it</em></h3>
        <div class="row"><button type="button" class="b" data-em="send" ${E.busy ? 'disabled' : ''}>${E.busy === 'send' ? 'Sending…' : 'Send now'}</button><button type="button" class="b ghost" data-em="test" ${E.busy ? 'disabled' : ''}>${E.busy === 'test' ? 'Sending…' : 'Send me a test'}</button></div>
        <div class="row mt" style="align-items:flex-end"><label style="flex:1 1 200px;margin:0">Or schedule it<input type="datetime-local" data-emk="when"></label><button type="button" class="b ghost" data-em="schedule" ${E.busy ? 'disabled' : ''}>Schedule</button></div>
        <p class="meta mt" style="margin-bottom:0">${kept(d.test_sent_at ? `Test sent ${dt(d.test_sent_at)}. ` : '')}${kept('Replies go to ' + (E.kit?.reply_to || 'your sign-in email') + '.')} <button class="lnk meta" data-em="saveDesign">Save as a design</button></p></section>`}
    </div>
    <div class="emprev"><div class="row sp" style="margin-bottom:10px"><div class="chips" role="group" aria-label="Preview size">${[['desktop', 'Desktop'], ['phone', 'Phone']].map(([k, l]) => `<button type="button" class="chip" data-em="device" data-k="${k}" aria-pressed="${E.device === k}">${l}</button>`).join('')}</div>
      <label style="margin:0;min-width:180px">Preview as<select data-emk="as">${opt([['sample', 'A sample rep (Cami)'], ...reps.slice(0, 200).map(id => [id, S.reps[id]?.first_name ? S.reps[id].first_name + (S.reps[id].last_initial ? ' ' + S.reps[id].last_initial + '.' : '') : 'Rep'])], E.as)}</select></label></div>
      <div class="eminbox"><b>${h(K.mergeText(d.subject, varsFor(E.as)) || 'Subject line')}</b><span>${h(K.mergeText(d.preheader, varsFor(E.as)))}</span><span class="meta">From ${h((E.kit?.from_name || prog().name || 'Your brand') + ' via The Collabist')}</span></div>
      <div class="emframe ${E.device}"><iframe id="emPreview" title="Email preview" sandbox="allow-same-origin"></iframe></div></div>
  </div>`;
}
function paintPreview() {
  const f = document.getElementById('emPreview'); if (!f || !E.draft) return;
  const html = K.render(E.draft.design, { vars: varsFor(E.as), preview: true, address: E.kit?.address || 'Your mailing address', subject: E.draft.subject, preheader: E.draft.preheader,
    reason: E.draft.audience?.kind === 'invited' ? `You're getting this because you're part of the\n${prog().name} rep team on The Collabist.` : undefined }).html;
  f.srcdoc = html;
  f.onload = () => { try { f.style.height = Math.max(600, f.contentDocument.documentElement.scrollHeight + 4) + 'px'; } catch {} if (E.pulseNext) { const n = E.pulseNext; E.pulseNext = null; pulse(n); } };
}
// Points at the part of the preview a control changes (preview-only data-cb tags from email-kit.js).
const TARGET = { bg: 'bg', card: 'card', text: 'body', muted: 'body', accent: 'heading,link', button: 'button', buttonText: 'button', line: 'card', headingFont: 'heading', bodyFont: 'body', size: 'heading,body', layout: 'card,bg', radius: 'button,image,card', align: 'heading,body', logoWidth: 'image', palette: 'card,heading,button' };
function pulse(names) {
  const f = document.getElementById('emPreview'), doc = f?.contentDocument; if (!doc || !names) return;
  if (!doc.getElementById('cbp')) doc.head?.insertAdjacentHTML('beforeend', '<style id="cbp">.cbp{outline:3px solid #e8a3b4!important;outline-offset:3px;transition:outline-color .4s}.cbp.cbo{outline-color:transparent!important}</style>');
  const els = names.split(',').flatMap(n => [...doc.querySelectorAll(`[data-cb="${n}"]`)]); if (!els.length) return;
  els.forEach(el => el.classList.remove('cbp', 'cbo')); void doc.body.offsetWidth; els.forEach(el => el.classList.add('cbp'));
  const r = els[0].getBoundingClientRect(), fr = f.getBoundingClientRect(), y = fr.top + r.top; if (y < 80 || y > innerHeight - 80) scrollBy({ top: y - innerHeight / 3, behavior: 'smooth' });
  clearTimeout(pulse.t); pulse.t = setTimeout(() => { els.forEach(el => el.classList.add('cbo')); setTimeout(() => els.forEach(el => el.classList.remove('cbp', 'cbo')), 400); }, 1600);
}
document.addEventListener('focusin', e => { if (!on()) return; const t = e.target; if (t.dataset?.ems) pulse(TARGET[t.dataset.ems]); else if (/^blocks\.\d+/.test(t.dataset?.emp || '')) pulse('block-' + t.dataset.emp.split('.')[1]); });
const paintSoon = () => { clearTimeout(paintSoon.t); paintSoon.t = setTimeout(paintPreview, 120); };

// ---------------------------------------------------------------- drafts
async function openDraft(id) {
  const { data, error } = await sb.from('email_campaigns').select('*').eq('id', id).maybeSingle();
  if (error || !data) return toast(error?.message || 'That email is gone.');
  E.draft = { ...data, design: { style: data.design?.style || {}, blocks: data.design?.blocks || [] }, audience: data.audience || { kind: 'team' } };
  E.view = 'edit'; E.tab = 'content'; E.open = 0; E.saveState = ''; E.count = null; scrollTo(0, 0); redraw(); countSoon();
}
async function createDraft(payload) {
  const { data, error } = await sb.from('email_campaigns').insert({ program_id: E.pid, status: 'draft', audience: { kind: 'team' }, ...payload }).select('id').single();
  if (error) return toast(error.message);
  E.list.unshift({ id: data.id, status: 'draft', subject: payload.subject, audience: { kind: 'team' }, updated_at: new Date().toISOString() });
  await openDraft(data.id);
}
function saveSoon() {
  if (!E.draft || E.draft.status !== 'draft') return;
  E.saveState = 'Saving…'; const s = document.querySelector('.emed')?.parentElement?.querySelector('.row.sp .meta'); if (s) s.textContent = 'Saving…';
  clearTimeout(saveSoon.t); saveSoon.t = setTimeout(save, 700);
}
async function save() {
  const d = E.draft; if (!d || d.status !== 'draft') return true;
  if (d.nudgeMode) { // the nudge email lives in the brand's email settings, not in a campaign
    E.kitDraft = E.kitDraft || { from_name: E.kit?.from_name || '', reply_to: E.kit?.reply_to || '', address: E.kit?.address || '', social: { ...(E.kit?.social || {}) }, style: { ...(E.kit?.style || {}) } };
    E.kitDraft.nudge = { subject: d.subject, preheader: d.preheader, design: d.design }; E.saveState = 'Kept. Tap Done, then Save settings.'; return true;
  }
  const { error } = await sb.from('email_campaigns').update({ subject: d.subject, preheader: d.preheader, design: d.design, audience: d.audience }).eq('id', d.id).eq('status', 'draft');
  E.saveState = error ? "Couldn't save. Check your connection." : 'Saved';
  const s = document.querySelector('.emed')?.parentElement?.querySelector('.row.sp .meta'); if (s) s.textContent = E.saveState;
  const row = E.list.find(c => c.id === d.id); if (row) Object.assign(row, { subject: d.subject, audience: d.audience, updated_at: new Date().toISOString() });
  return !error;
}
function countSoon() { clearTimeout(countSoon.t); countSoon.t = setTimeout(async () => { if (!E.draft) return; E.count = await fn({ action: 'count', program_id: E.pid, audience: E.draft.audience }); if (on() && E.view === 'edit' && E.tab === 'audience') redraw(); }, 300); }
const setPath = (obj, path, v) => { const ks = path.split('.'); let o = obj; for (const k of ks.slice(0, -1)) o = o[k]; o[ks.at(-1)] = v; };

// ---------------------------------------------------------------- email settings (brand kit)
function vKit() {
  const k = E.kitDraft || (E.kitDraft = { from_name: E.kit?.from_name || '', reply_to: E.kit?.reply_to || '', address: E.kit?.address || '', social: { ...(E.kit?.social || {}) }, style: { ...(E.kit?.style || {}) }, nudge: E.kit?.nudge || null });
  const st = { ...K.DEFAULT_STYLE, ...k.style };
  const sw = p => `<button type="button" class="empal" data-em="kpal" data-k="${p.key}" aria-pressed="${k.style.palette === p.key}" title="${h(p.label)}"><span style="background:${p.bg}"><i style="background:${p.accent}"></i><i style="background:${p.button}"></i><i style="background:${p.tint}"></i></span>${h(p.label)}</button>`;
  return `<div class="row sp" style="margin-bottom:12px"><button class="lnk" data-em="back">← All emails</button></div>
  <h2>Email <em>settings</em></h2><p class="lead">${kept(`How emails from ${prog().name || 'your brand'} look and where replies go. Templates pick up your look automatically.`)}</p>
  <div class="emed"><div class="emside">
    <section class="panel"><h3>The <em>basics</em></h3>
      <label>From name<input data-emkit="from_name" maxlength="60" value="${h(k.from_name)}" placeholder="${h(prog().name || '')}"><span class="meta" style="display:block;margin-top:4px;font-weight:400">${h(`Reps see "${(k.from_name || prog().name || 'Your brand')} via The Collabist".`)}</span></label>
      <label>Replies go to<input type="email" data-emkit="reply_to" maxlength="120" value="${h(k.reply_to)}" placeholder="you@yourbrand.com"></label>
      <label>Mailing address<textarea data-emkit="address" rows="2" maxlength="200" placeholder="Street, city, state, ZIP">${h(k.address)}</textarea><span class="meta" style="display:block;margin-top:4px;font-weight:400">${kept('Shown in small print at the bottom of every email, as US law requires. A PO box or registered agent address works.')}</span></label>
      <div class="f2"><label>Instagram<input data-emkit="social.instagram" value="${h(k.social.instagram || '')}" placeholder="@yourbrand"></label><label>TikTok<input data-emkit="social.tiktok" value="${h(k.social.tiktok || '')}" placeholder="@yourbrand"></label></div>
      <label>Website<input data-emkit="social.website" inputmode="url" value="${h(k.social.website || '')}" placeholder="https://"></label></section>
    <section class="panel"><h3>Your brand <em>look</em></h3><p class="meta">${kept('Set it once and every template uses it. You can still change any single email.')}</p>
      ${field(['kit', 'logo'], ['logo', 'Logo', 'image'], st.logo)}
      <label>Logo width<input type="range" min="60" max="220" step="5" data-emkit="style.logoWidth" value="${h(st.logoWidth)}"></label>
      <span class="sub2">Colors</span><div class="empals">${K.PALETTES.map(sw).join('')}</div>
      <details class="mt"><summary class="who">Use your exact brand colors</summary><div class="emcolors mt">${K.COLOR_KEYS.map(([c, l]) => `<label class="emcol"><input type="color" data-emkit="style.${c}" value="${h(st[c])}"> ${h(l)}</label>`).join('')}</div></details>
      <div class="f2 mt"><label>Headlines<select data-emkit="style.headingFont">${opt([['', 'Keep each template\'s'], ...K.HEADING_FONTS.map(f => [f, K.FONTS[f].label])], k.style.headingFont || '')}</select></label>
        <label>Body text<select data-emkit="style.bodyFont">${opt([['', 'Keep each template\'s'], ...K.BODY_FONTS.map(f => [f, K.FONTS[f].label])], k.style.bodyFont || '')}</select></label>
        <label>Corners<select data-emkit="style.radius">${opt([['', 'Keep each template\'s'], ['square', 'Square'], ['soft', 'Soft'], ['round', 'Round']], k.style.radius || '')}</select></label></div>
      <button type="button" class="lnk meta" data-em="kitClear">Clear my look and use each template's own</button></section>
    <section class="panel"><h3>Nudge <em>email</em></h3><p class="meta">${kept('What invited reps get when you tap Nudge on the Reps tab: how to sign in, their code, and a polite way to pass or wait until next season.')}</p>
      <div class="row"><button type="button" class="b sm ghost" data-em="nudgeEdit">${k.nudge ? 'Edit your nudge email' : 'Customize it'}</button><button type="button" class="b sm ghost" data-em="nudgeTest" ${E.busy ? 'disabled' : ''}>Send me a test</button>${k.nudge ? `<button type="button" class="lnk meta" data-em="nudgeReset">Use the standard one</button>` : ''}</div></section>
    <div class="row"><button type="button" class="b" data-em="kitSave" ${E.busy ? 'disabled' : ''}>${E.busy === 'kit' ? 'Saving…' : 'Save settings'}</button><button type="button" class="b ghost" data-em="back">Cancel</button></div>
  </div><div class="emprev"><span class="sub2" style="margin-top:0">Preview</span><div class="emframe desktop"><iframe id="emPreview" title="Email preview" sandbox="allow-same-origin"></iframe></div></div></div>`;
}
function paintKit() {
  const f = document.getElementById('emPreview'); if (!f || !E.kitDraft) return;
  const d = K.fromTemplate('welcome', E.kitDraft.style);
  if (E.kitDraft.social?.instagram || E.kitDraft.social?.website) d.design.blocks.push({ type: 'social', ...E.kitDraft.social });
  f.srcdoc = K.render(d.design, { vars: { ...varsFor('sample') }, preview: true, address: E.kitDraft.address || 'Your mailing address' }).html;
  f.onload = () => { try { f.style.height = Math.max(600, f.contentDocument.documentElement.scrollHeight + 4) + 'px'; } catch {} if (E.pulseNext) { const n = E.pulseNext; E.pulseNext = null; pulse(n); } };
}

// ---------------------------------------------------------------- Klaviyo / Mailchimp
const HOW = {
  klaviyo: ['Klaviyo', ['In Klaviyo, open Settings, then API keys.', 'Choose Create Private API Key. Give it Full access to Lists and Profiles, and Read access to Accounts.', 'Copy the key (it starts with pk_) and paste it here.'], 'pk_…'],
  mailchimp: ['Mailchimp', ['In Mailchimp, open your profile, then Extras, then API keys.', 'Choose Create A Key and name it The Collabist.', 'Copy the key (it ends in something like -us21) and paste it here.'], '…-us21'],
};
function intCard(pv) {
  const i = E.ints.find(x => x.provider === pv), [nm, steps, ph] = HOW[pv], lists = E.lists[pv];
  if (!i) return `<section class="panel"><h3>${nm}</h3><ol class="steps">${steps.map(s => `<li>${h(s)}</li>`).join('')}</ol>
    <form data-emform="connect" data-p="${pv}" class="row" style="align-items:flex-end"><label style="flex:1 1 240px;margin:0">${nm} API key<input name="key" autocomplete="off" spellcheck="false" placeholder="${h(ph)}" required></label><button class="b" ${E.busy ? 'disabled' : ''}>${E.busy === pv ? 'Checking…' : 'Connect'}</button></form>
    <p class="meta mt" style="margin-bottom:0">${kept('Your key is stored encrypted and is only used to add and update your reps. You can disconnect any time.')}</p></section>`;
  const r = i.last_result || {};
  return `<section class="panel"><div class="row sp"><h3>${nm}</h3><span class="pill ${i.status === 'error' ? 'warn' : 'ok'}">${i.status === 'error' ? 'Needs a look' : 'Connected'}</span></div>
    <p class="meta">${h(i.account_name || '')} · key ending ${h(i.key_hint || '')}</p>
    ${i.last_error ? `<p class="meta" style="color:var(--warn)">${h(i.last_error)}</p>` : ''}
    <label>${pv === 'klaviyo' ? 'List for your reps' : 'Audience'}<select data-emint="list" data-id="${i.id}">${lists ? opt([['', 'Choose one…'], ...(pv === 'klaviyo' ? [['__new', 'Make a new list: Collabist reps']] : []), ...lists.map(l => [l.id, l.name + (l.count != null ? ` (${l.count})` : '')])], i.list_id || '') : `<option>${h(i.list_name || 'Loading…')}</option>`}</select>
      <span class="meta" style="display:block;margin-top:4px;font-weight:400">${kept(pv === 'klaviyo' ? 'A list just for reps keeps them apart from your shoppers. Each rep gets their tier, points, code, link, Instagram, and dog\'s name as profile details.' : 'Reps are added with the tag "Collabist rep" so you can send to them as a segment. Their code, tier, points, Instagram, and dog\'s name fill in as fields.')}</span></label>
    ${i.list_id ? `<div class="row"><button type="button" class="b sm" data-em="sync" data-id="${i.id}" ${E.busy ? 'disabled' : ''}>${E.busy === 'sync' + i.id ? 'Syncing…' : 'Sync now'}</button><span class="meta">${i.last_synced_at ? kept(`Last synced ${dt(i.last_synced_at)}: ${r.added || 0} added, ${r.updated || 0} updated, ${r.removed || 0} removed.`) : 'Not synced yet.'}</span></div>` : ''}
    <div class="f2 mt"><label>Keep it in sync<select data-emint="auto" data-id="${i.id}">${opt([['1', 'Every day, automatically'], ['0', 'Only when I tap Sync now']], i.settings?.auto === false ? '0' : '1')}</select></label>
      <label>When a rep leaves<select data-emint="left" data-id="${i.id}">${opt([['remove', pv === 'klaviyo' ? 'Take them off the list' : 'Remove the rep tag'], ['keep', 'Leave them there']], i.settings?.left || 'remove')}</select></label></div>
    <button type="button" class="lnk meta" data-em="disconnect" data-id="${i.id}">Disconnect ${nm}</button></section>`;
}
function vConnect() {
  return `<div class="row sp" style="margin-bottom:12px"><button class="lnk" data-em="back">← All emails</button></div>
  <h2>Your email <em>tools</em></h2><p class="lead">${kept('Connect the tool you already use and your active reps are kept in sync there. Reps who unsubscribe from your emails here are never added.')}</p>
  <div class="grid2">${intCard('klaviyo')}${intCard('mailchimp')}</div>
  <section class="panel mt"><h3>Any other <em>tool</em></h3><p class="meta">${kept('Omnisend, Kit, Flodesk, Brevo, Shopify Email, and others can import a CSV. This file has every active rep who can get email, with their code, tier, and points.')}</p><button type="button" class="b sm ghost" data-em="csv">Download CSV</button></section>`;
}
async function loadLists(pv) { const i = E.ints.find(x => x.provider === pv); if (!i) return; const r = await fn({ action: 'lists', id: i.id }); E.lists[pv] = r.error ? [] : r.lists; if (r.error) toast(r.error); redraw(); }

// ---------------------------------------------------------------- nudges (Reps tab, invited reps)
CB.nudgeList = waiting => {
  const pid = S.brand !== 'all' ? S.brand : null;
  const now = Date.now(), gap = 3 * 86400_000;
  const status = i => i.response === 'pass' ? ['Passing this season', 'warn'] : i.response === 'defer' ? ['Ask next season', ''] : i.last_nudged_at ? [`Nudged ${i.nudge_count > 1 ? i.nudge_count + ' times, last ' : ''}${day(i.last_nudged_at)}`, ''] : ['Waiting', ''];
  const canNudge = i => !i.response && (i.nudge_count || 0) < 5 && (!i.last_nudged_at || now - new Date(i.last_nudged_at).getTime() >= gap);
  const why = i => i.response ? 'They answered' : (i.nudge_count || 0) >= 5 ? 'Nudged 5 times' : 'Nudged recently';
  const ready = waiting.filter(i => canNudge(i) && !(CB.invOnTeam && CB.invOnTeam(i)));
  return `<h3 class="mt">Waiting to sign in</h3><p class="meta">${kept('A nudge emails them how to sign in, with their code, and a polite way to pass or wait until next season. You can nudge each rep once every three days.')}${waiting.some(i => i.expires_at) ? ' ' + kept('Invites end on the date shown. We send a last reminder 2 days before.') : ''}</p>
    <ul class="list">${waiting.map(i => { const [l, c] = status(i); return `<li><div style="flex:1 1 220px"><div class="who">${h(i.first_name)}${i.last_initial ? ' ' + h(i.last_initial) + '.' : ''}${i.discount_code ? ` <span class="meta">· ${h(i.discount_code)}</span>` : ''}</div><div class="meta">${h(i.email)} · <span class="pill ${c}">${h(l)}</span>${CB.exp ? CB.exp.invEnds(i) : ''}${i.response_note ? ` <i>“${h(i.response_note)}”</i>` : ''}${CB.invTeamNote ? CB.invTeamNote(i) : ''}</div></div>
      <div class="row" style="flex-wrap:nowrap">${CB.invOnTeam && CB.invOnTeam(i) ? '' : canNudge(i) ? `<button class="b sm ghost" data-emn="one" data-id="${i.id}" ${E.nudgeBusy ? 'disabled' : ''}>${E.nudgeBusy === i.id ? 'Sending…' : 'Nudge'}</button>` : `<span class="meta">${h(why(i))}</span>`}${CB.invDismissBtn ? CB.invDismissBtn(i) : ''}</div></li>`; }).join('')}</ul>
    <div class="row mt">${ready.length > 1 ? `<button class="b sm" data-emn="all" ${E.nudgeBusy ? 'disabled' : ''}>${E.nudgeBusy === 'all' ? 'Sending…' : `Nudge all ${ready.length}`}</button>` : ''}<button class="b sm ghost" data-emn="preview">See the nudge email</button><button class="b sm ghost" data-act="copyWelcome">Copy the welcome email</button></div>`;
};
async function nudge(ids) {
  const byProg = {}; for (const id of ids) { const i = S.invites.find(x => x.id === id); if (i) (byProg[i.program_id] ||= []).push(id); }
  let sent = 0; const skipped = [];
  for (const [program_id, invite_ids] of Object.entries(byProg)) {
    const r = await fn({ action: 'nudge', program_id, invite_ids });
    if (r.error) { toast(r.error); return; }
    sent += r.sent || 0; skipped.push(...(r.skipped || []));
  }
  const { data } = await sb.from('rep_invites').select('*').in('id', ids);
  for (const x of data || []) { const j = S.invites.findIndex(y => y.id === x.id); if (j >= 0) S.invites[j] = x; }
  toast(sent ? `Nudged ${people(sent)}.${skipped.length ? ` ${skipped.length} skipped.` : ''}` : skipped.length ? `Not sent: ${skipped[0].name}, ${skipped[0].why}.` : 'Nothing to send.');
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-emn]'); if (!t) return;
  const a = t.dataset.emn;
  if (a === 'preview') { S.tab = 'email'; try { localStorage.setItem('collabist-web-tab', 'email'); } catch {} E.view = 'kit'; E.kitDraft = null; scrollTo(0, 0); CB.render(); return; }
  const ids = a === 'all' ? S.invites.filter(i => !i.claimed_at && !(CB.exp && CB.exp.invExpired(i)) && CB.inBrand(i.program_id) && !(CB.invOnTeam && CB.invOnTeam(i)) && !i.response && (i.nudge_count || 0) < 5 && (!i.last_nudged_at || Date.now() - new Date(i.last_nudged_at).getTime() >= 3 * 86400_000)).map(i => i.id) : [t.dataset.id];
  const first = S.invites.find(i => i.id === ids[0]);
  if (!confirm(ids.length > 1 ? `Email a sign-in nudge to ${ids.length} invited reps?` : `Email ${first?.first_name || 'this rep'} a sign-in nudge at ${first?.email || 'their email'}?`)) return;
  E.nudgeBusy = a === 'all' ? 'all' : ids[0]; { const y = scrollY; CB.render(); scrollTo(0, y); }
  await nudge(ids); E.nudgeBusy = null; { const y = scrollY; CB.render(); scrollTo(0, y); }
});

// ---------------------------------------------------------------- page
const fitThumbs = () => document.querySelectorAll('.emt-frame').forEach(f => f.style.setProperty('--s', (f.clientWidth / 640).toFixed(4)));
addEventListener('resize', () => { if (on()) fitThumbs(); });
function view() {
  if (!S.programs.length) return '<p class="lead">Loading…</p>';
  if (!E.loaded) return '<p class="lead">Loading…</p>';
  if (E.missing) return `<div class="empty"><h2>Email is <em>almost here</em></h2><p>${kept('This part of The Collabist is being set up. Check back soon.')}</p></div>`;
  setTimeout(() => { if (E.view === 'edit') paintPreview(); if (E.view === 'kit') paintKit(); fitThumbs(); }, 0);
  if (E.view === 'edit' && E.draft) return vEdit();
  if (E.view === 'kit') return vKit();
  if (E.view === 'connect') return vConnect();
  return vList();
}

// ---------------------------------------------------------------- events
document.addEventListener('input', e => {
  if (!on()) return; const t = e.target, d = E.draft;
  if (t.dataset.emd && d) { d[t.dataset.emd] = t.value; saveSoon(); const ib = document.querySelector('.eminbox b'); if (ib && t.dataset.emd === 'subject') ib.textContent = K.mergeText(t.value, varsFor(E.as)) || 'Subject line'; paintSoon(); return; }
  if (t.dataset.emp === 'kit.logo') { if (E.kitDraft) { E.kitDraft.style.logo = t.value; paintSoon2(); } return; }
  if (t.dataset.emp && d && t.type !== 'checkbox' && t.tagName !== 'SELECT') { setPath(d.design, t.dataset.emp, t.value); saveSoon(); paintSoon(); const s = t.closest('li')?.querySelector('.emb-t span'); const bi = +t.dataset.emp.split('.')[1]; if (s && d.design.blocks[bi]) s.textContent = summary(d.design.blocks[bi]); return; }
  if (t.dataset.ems && d && t.tagName !== 'SELECT') { E.pulseNext = TARGET[t.dataset.ems]; d.design.style[t.dataset.ems] = t.type === 'range' ? Number(t.value) : t.value; if (t.type === 'color') d.design.style.palette = 'custom'; saveSoon(); paintSoon(); return; }
  if (t.dataset.emkit && E.kitDraft && t.tagName !== 'SELECT') { setPath(E.kitDraft, t.dataset.emkit, t.type === 'range' ? Number(t.value) : t.value); if (t.type === 'color') E.kitDraft.style.palette = 'custom'; paintSoon2(); return; }
});
const paintSoon2 = () => { clearTimeout(paintSoon2.t); paintSoon2.t = setTimeout(paintKit, 150); };
document.addEventListener('change', async e => {
  if (!on()) return; const t = e.target, d = E.draft;
  if (t.dataset.emk === 'brand') { E.pid = t.value; E.loaded = false; E.view = 'list'; redraw(); await loadAll(); return redraw(); }
  if (t.dataset.emk === 'add' && d && t.value) { const b = K.newBlock(t.value); const at = E.open != null && E.open >= 0 ? E.open + 1 : d.design.blocks.length; d.design.blocks.splice(at, 0, b); E.open = at; saveSoon(); return redraw(); }
  if (t.dataset.emk === 'aud' && d) { d.audience = { kind: t.value, ...(t.value === 'tier' ? { tier: tiers()[0] } : {}), ...(t.value === 'people' ? { rep_ids: [] } : {}) }; E.count = null; saveSoon(); countSoon(); return redraw(); }
  if (t.dataset.emk === 'tier' && d) { d.audience.tier = t.value; E.count = null; saveSoon(); countSoon(); return redraw(); }
  if (t.dataset.emk === 'as') { E.as = t.value; return redraw(); }
  if (t.dataset.emp && d && (t.type === 'checkbox' || t.tagName === 'SELECT')) { const v = t.type === 'checkbox' ? t.checked : (/^\d+$/.test(t.value) ? Number(t.value) : t.value); setPath(d.design, t.dataset.emp, v); saveSoon(); return t.dataset.redraw ? redraw() : paintSoon(); }
  if (t.dataset.ems && d && t.tagName === 'SELECT') { E.pulseNext = TARGET[t.dataset.ems]; d.design.style[t.dataset.ems] = t.value; saveSoon(); return paintSoon(); }
  if (t.dataset.emkit && E.kitDraft && t.tagName === 'SELECT') { const k = t.dataset.emkit.split('.').pop(); if (t.value) E.kitDraft.style[k] = t.value; else delete E.kitDraft.style[k]; return paintSoon2(); }
  if (t.dataset.emup) {
    const f = t.files?.[0]; if (!f) return; if (f.size > 5 * 1024 * 1024) return toast('Images can be up to 5 MB.');
    const path = `${E.pid}/${Date.now()}-${f.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-60)}`;
    toast('Uploading…'); const up = await sb.storage.from('email-assets').upload(path, f, { contentType: f.type, cacheControl: '31536000' });
    if (up.error) return toast(up.error.message);
    const url = ASSET(path);
    if (t.dataset.emup === 'kit.logo') { E.kitDraft.style.logo = url; } else { setPath(d.design, t.dataset.emup, url); saveSoon(); }
    toast('Added'); return redraw();
  }
  if (t.dataset.emint) {
    const i = E.ints.find(x => x.id === t.dataset.id); if (!i) return;
    if (t.dataset.emint === 'list') {
      if (!t.value) return; E.busy = 'list'; const r = await fn(t.value === '__new' ? { action: 'pick_list', id: i.id, create_name: 'Collabist reps' } : { action: 'pick_list', id: i.id, list_id: t.value }); E.busy = null;
      if (r.error) { toast(r.error); return redraw(); }
      Object.assign(i, { list_id: r.list.id, list_name: r.list.name }); if (t.value === '__new') await loadLists(i.provider);
      toast(`Reps will go to ${r.list.name}. Tap Sync now to add them.`); return redraw();
    }
    const s = { auto: i.settings?.auto !== false, left: i.settings?.left || 'remove' }; if (t.dataset.emint === 'auto') s.auto = t.value === '1'; else s.left = t.value;
    const r = await fn({ action: 'settings', id: i.id, settings: s }); if (r.error) return toast(r.error); i.settings = r.settings; toast('Saved');
  }
});
document.addEventListener('submit', async e => {
  const f = e.target; if (f.dataset?.emform !== 'connect' || !on()) return; e.preventDefault();
  const pv = f.dataset.p, key = f.key.value.trim(); E.busy = pv; redraw();
  const r = await fn({ action: 'connect', program_id: E.pid, provider: pv, key }); E.busy = null;
  if (r.error) { toast(r.error); return redraw(); }
  E.lists[pv] = r.lists || []; await loadAll(); toast(`Connected to ${r.account_name}. Now pick where reps go.`); redraw();
});
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-em]'); if (!t || !on()) return;
  const a = t.dataset.em, d = E.draft, i = t.dataset.i != null ? +t.dataset.i : null;
  if (t.classList.contains('emup')) return;
  if ((a === 'back' || a === 'nudgeDone') && d?.nudgeMode) { await save(); E.draft = null; E.view = 'kit'; scrollTo(0, 0); return redraw(); }
  if (a === 'back') { if (E.view === 'edit') await save(); E.view = 'list'; E.draft = null; E.kitDraft = null; scrollTo(0, 0); await loadAll(); return redraw(); }
  if (a === 'tpl') { const x = K.fromTemplate(t.dataset.id, hasKit() ? kitStyle() : null); if (E.kit?.social && x.design.blocks.some(b => b.type === 'social')) x.design.blocks.forEach(b => { if (b.type === 'social') Object.assign(b, E.kit.social); }); return createDraft({ subject: x.subject, preheader: x.preheader, design: x.design, template: x.template }); }
  if (a === 'saved') { const s = E.saved.find(x => x.id === t.dataset.id); if (s) return createDraft({ subject: s.subject, preheader: s.preheader, design: s.design, template: null }); return; }
  if (a === 'delSaved') { e.stopPropagation(); if (!confirm('Delete this saved design?')) return; await sb.from('email_templates').delete().eq('id', t.dataset.id); E.saved = E.saved.filter(x => x.id !== t.dataset.id); return redraw(); }
  if (a === 'edit') return openDraft(t.dataset.id);
  if (a === 'del') { if (!confirm('Delete this draft?')) return; const r = await sb.from('email_campaigns').delete().eq('id', t.dataset.id); if (r.error) return toast(r.error.message); E.list = E.list.filter(c => c.id !== t.dataset.id); return redraw(); }
  if (a === 'dup') { const { data } = await sb.from('email_campaigns').select('subject,preheader,design,audience,template').eq('id', t.dataset.id).single(); if (data) return createDraft({ ...data }); return; }
  if (a === 'unschedule') { const r = await fn({ action: 'unschedule', id: t.dataset.id || d?.id }); if (r.error) return toast(r.error); toast('Back to drafts.'); await loadAll(); if (d) return openDraft(d.id); return redraw(); }
  if (a === 'kit') { E.view = 'kit'; E.kitDraft = null; scrollTo(0, 0); return redraw(); }
  if (a === 'connect') { E.view = 'connect'; scrollTo(0, 0); redraw(); for (const x of E.ints) if (!E.lists[x.provider]) loadLists(x.provider); return; }
  if (a === 'csv') return csv();
  // editor
  if (a === 'tab') { E.tab = t.dataset.k; if (E.tab === 'audience') countSoon(); return redraw(); }
  if (a === 'device') { E.device = t.dataset.k; return redraw(); }
  if (a === 'open') { E.open = E.open === i ? -1 : i; return redraw(); }
  if (d && ['up', 'down', 'copyB', 'delB', 'itemAdd', 'itemDel'].includes(a)) {
    const bl = d.design.blocks;
    if (a === 'up' && i > 0) { [bl[i - 1], bl[i]] = [bl[i], bl[i - 1]]; E.open = i - 1; }
    if (a === 'down' && i < bl.length - 1) { [bl[i + 1], bl[i]] = [bl[i], bl[i + 1]]; E.open = i + 1; }
    if (a === 'copyB') { bl.splice(i + 1, 0, clone(bl[i])); E.open = i + 1; }
    if (a === 'delB') { bl.splice(i, 1); E.open = -1; }
    if (a === 'itemAdd') { const f = F[bl[i].type].find(x => x[2] === 'items'); (bl[i][f[0]] ||= []).push(Object.fromEntries(f[3].map(sf => [sf[0], '']))); }
    if (a === 'itemDel') { const f = F[bl[i].type].find(x => x[2] === 'items'); bl[i][f[0]].splice(+t.dataset.j, 1); }
    saveSoon(); return redraw();
  }
  if (a === 'tag') { navigator.clipboard?.writeText(t.dataset.t).then(() => toast(`Copied ${t.dataset.t}. Paste it into any text.`), () => toast(t.dataset.t)); return; }
  if (a === 'pal' && d) { E.pulseNext = TARGET.palette; const p = K.PALETTES.find(x => x.key === t.dataset.k); for (const [k] of K.COLOR_KEYS) d.design.style[k] = p[k]; d.design.style.palette = p.key; saveSoon(); return redraw(); }
  if (a === 'person' && d) { const ids = new Set(d.audience.rep_ids || []); ids.has(t.dataset.id) ? ids.delete(t.dataset.id) : ids.add(t.dataset.id); d.audience.rep_ids = [...ids]; t.setAttribute('aria-pressed', ids.has(t.dataset.id)); E.count = null; saveSoon(); countSoon(); return; }
  if (a === 'saveLook' && d) { const style = {}; for (const k of K.KIT_KEYS) if (d.design.style[k] != null && d.design.style[k] !== '') style[k] = d.design.style[k];
    const r = await sb.from('email_kits').upsert({ program_id: E.pid, ...(E.kit ? {} : {}), style: { ...(E.kit?.style || {}), ...style } }, { onConflict: 'program_id' }).select('*').single();
    if (r.error) return toast(r.error.message); E.kit = r.data; return toast('Saved as your brand look. New emails start with it.'); }
  if (a === 'resetLook' && d) { const tp = K.fromTemplate(d.template, hasKit() ? kitStyle() : null); d.design.style = tp.design.style; saveSoon(); return redraw(); }
  if (a === 'saveDesign' && d) { const name = prompt('Name this design', d.subject.replace(/\{\{[^}]+\}\}/g, '').trim().slice(0, 60) || 'My design'); if (!name) return;
    const r = await sb.from('email_templates').insert({ program_id: E.pid, name: name.slice(0, 80), subject: d.subject, preheader: d.preheader, design: d.design }).select('*').single();
    if (r.error) return toast(r.error.message); E.saved.unshift(r.data); return toast('Saved. Find it under Your saved designs.'); }
  if (a === 'test' && d) { if (!(await save())) return; E.busy = 'test'; redraw(); const r = await fn({ action: 'test', id: d.id }); E.busy = null; if (!r.error) d.test_sent_at = new Date().toISOString(); toast(r.error || `Test sent to ${r.to}.`); return redraw(); }
  if (a === 'send' && d) { if (!(await save())) return; const c = await fn({ action: 'count', program_id: E.pid, audience: d.audience }); if (c.error) return toast(c.error);
    if (!c.count) return toast('Nobody in this group can get email yet.');
    if (!confirm(`Send "${K.mergeText(d.subject, varsFor('sample'))}" to ${people(c.count)} now? It can't be taken back.`)) return;
    E.busy = 'send'; redraw(); const r = await fn({ action: 'send', id: d.id }); E.busy = null;
    if (r.error) { toast(r.error); return redraw(); }
    toast(r.ok ? `Sent to ${people(r.sent)}.` : "It didn't send. Check the email list for details."); E.view = 'list'; E.draft = null; await loadAll(); return redraw(); }
  if (a === 'schedule' && d) { const w = document.querySelector('[data-emk="when"]')?.value; if (!w) return toast('Pick a date and time first.'); if (!(await save())) return;
    E.busy = 'send'; redraw(); const r = await fn({ action: 'schedule', id: d.id, send_at: new Date(w).toISOString() }); E.busy = null;
    if (r.error) { toast(r.error); return redraw(); }
    toast(`Scheduled for ${dt(r.scheduled)} to ${people(r.count)}.`); E.view = 'list'; E.draft = null; await loadAll(); return redraw(); }
  // email settings
  if (a === 'kpal' && E.kitDraft) { const p = K.PALETTES.find(x => x.key === t.dataset.k); for (const [k] of K.COLOR_KEYS) E.kitDraft.style[k] = p[k]; E.kitDraft.style.palette = p.key; return redraw(); }
  if (a === 'kitClear' && E.kitDraft) { E.kitDraft.style = E.kitDraft.style.logo ? { logo: E.kitDraft.style.logo, logoWidth: E.kitDraft.style.logoWidth } : {}; return redraw(); }
  if (a === 'kitSave' && E.kitDraft) {
    const k = E.kitDraft; if (k.reply_to && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(k.reply_to.trim())) return toast('Check the reply email.');
    E.busy = 'kit'; redraw();
    const r = await sb.from('email_kits').upsert({ program_id: E.pid, from_name: k.from_name.trim() || null, reply_to: k.reply_to.trim() || null, address: k.address.trim() || null, social: k.social, style: k.style, nudge: k.nudge }, { onConflict: 'program_id' }).select('*').single();
    E.busy = null; if (r.error) { toast(r.error.message); return redraw(); }
    E.kit = r.data; E.kitDraft = null; E.view = 'list'; toast('Email settings saved.'); return redraw();
  }
  if (a === 'nudgeEdit') { // edit the nudge email as a design; saved into the brand kit, not as a campaign
    const k = E.kitDraft; const base = k?.nudge?.design?.blocks?.length ? k.nudge : (() => { const x = K.fromTemplate('nudge', { ...(E.kit?.style || {}), ...(k?.style || {}) }); return { subject: x.subject, preheader: x.preheader, design: x.design }; })();
    E.draft = { id: 'nudge', status: 'draft', template: 'nudge', subject: base.subject, preheader: base.preheader, design: clone(base.design), audience: { kind: 'invited' }, nudgeMode: true };
    E.view = 'edit'; E.tab = 'content'; E.open = 0; scrollTo(0, 0); return redraw();
  }
  if (a === 'nudgeReset' && E.kitDraft) { E.kitDraft.nudge = null; return redraw(); }
  if (a === 'nudgeTest') { E.busy = 'nt'; redraw(); const r = await fn({ action: 'nudge_test', program_id: E.pid }); E.busy = null; toast(r.error || `Test sent to ${r.to}. Save settings first to test your latest changes.`); return redraw(); }
  if (a === 'sync') { E.busy = 'sync' + t.dataset.id; redraw(); const r = await fn({ action: 'sync', id: t.dataset.id }); E.busy = null; toast(r.error || kept(`Synced: ${r.added} added, ${r.updated} updated, ${r.removed} removed.`)); await loadAll(); return redraw(); }
  if (a === 'disconnect') { const x = E.ints.find(y => y.id === t.dataset.id); if (!confirm(`Disconnect ${x?.provider === 'klaviyo' ? 'Klaviyo' : 'Mailchimp'}? Reps already there stay there.`)) return; const r = await fn({ action: 'disconnect', id: t.dataset.id }); if (r.error) return toast(r.error); await loadAll(); return redraw(); }
});
function csv() {
  const reps = activeReps(), gone = new Set(), rows = [['email', 'first_name', 'last_initial', 'instagram', 'code', 'referral_link', 'tier', 'points', 'dog_name', 'brand']];
  sb.from('email_unsubs').select('email').eq('program_id', E.pid).then(({ data }) => {
    for (const u of data || []) gone.add(u.email);
    for (const id of reps) { const em = (S.priv[id]?.email || '').toLowerCase(); if (!em || gone.has(em)) continue; const v = varsFor(id); rows.push([em, v.first_name, v.last_initial, v.handle, v.code, v.link, v.tier, v.points, v.dog_name, prog().name]); }
    const q = c => /[",\n]/.test(String(c ?? '')) ? `"${String(c).replace(/"/g, '""')}"` : String(c ?? '');
    const blob = new Blob([rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${(prog().name || 'reps').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-reps.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`${rows.length - 1} reps in the file.`);
  });
}

CB.views.email = view;
CB.loaders.push(load);
})();
