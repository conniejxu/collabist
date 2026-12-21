/* The Collabist: points for using our other apps (Dec 21, 2026).
   Loaded by rep.html (rep's "Earn with our apps" card on Home) and index.html (owner "App challenge" panel on Challenges).
   Server side: backend/drafts/app-rewards-20261221/1-up.sql (rep_app_rewards, challenges.app_goal). Only brands with
   settings.app_rewards turned on (Fur Elise and Elise Galleria) see any of this. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, toast, fmt } = CB;
const APPS = {
  furplay: { name: 'Furplay', line: 'Playdates and friends for your dog.', start: "Make your pup's profile", url: 'https://apps.apple.com/app/id6842365030',
    actions: { join: ['Make a pup profile', 'pup profile', 'pup profiles', 'Make a pup profile in Furplay'], match: ['Get a match', 'match', 'matches', 'Get {n} matches in Furplay'], playdate: ['Plan a playdate', 'playdate', 'playdates', 'Plan {n} playdates in Furplay'] } },
  contentist: { name: 'The Contentist', line: 'Plan, shoot, and post your content in one place.', start: 'Open a free account', url: 'https://apps.apple.com/app/id6842286868',
    actions: { join: ['Open an account', 'account', 'accounts', 'Open an account in The Contentist'], post: ['Plan a post', 'planned post', 'planned posts', 'Plan {n} posts in The Contentist'] } },
  fe_shop: { name: 'Fur Elise app', line: 'Shop Fur Elise toys, walk gear, and spa-worthy care.', start: 'Sign in to the app', url: 'https://apps.apple.com/app/id6842868018',
    actions: { join: ['Sign in to the app', 'sign-in', 'sign-ins', 'Sign in to the Fur Elise app'] } },
  eg_shop: { name: 'Elise Galleria app', line: 'Shop curated pet brands in one place.', start: 'Sign in to the app', url: 'https://apps.apple.com/app/id6842867578',
    actions: { join: ['Sign in to the app', 'sign-in', 'sign-ins', 'Sign in to the Elise Galleria app'] } },
};
const tip = (what, text) => `<details class="tip"><summary aria-label="${h(what)}">i</summary><p>${h(text)}</p></details>`;
const SAME = 'Use the same email you use in The Collabist, so we know it\u2019s you.';

/* ---------- rep page ---------- */
if (CB.rep) {
  const A = S.appRewards = { rows: [], loaded: false };
  CB.loaders.push(async () => { const r = await sb.rpc('rep_app_rewards'); if (!r.error) { A.rows = r.data || []; A.loaded = true; if (S.tab === 'home' && A.rows.length) CB.render(); } });
  CB.appsCard = () => {
    const row = A.rows.find(x => x.program_id === S.brand); if (!row || !row.apps.length) return '';
    const open = row.apps.filter(a => !a.done), chs = row.challenges.filter(c => !c.done);
    if (!open.length && !chs.length) return '';
    const appLi = a => { const x = APPS[a.app]; if (!x) return '';
      return `<li><div class="grow"><div class="who">${h(x.name)} ${tip(x.name, x.line)}</div><div class="meta">${h(x.start)} for ${a.points} points toward your tier.</div></div>
      ${a.done ? '<b class="who" aria-label="Done">\u2713</b>' : `<a class="b sm ghost" href="${h(x.url)}" target="_blank" rel="noopener">Get it</a>`}</li>`; };
    const chLi = c => { const x = APPS[c.app] || { name: c.app, actions: {} }, a = x.actions[c.action] || ['', 'time', 'times'], unit = c.count === 1 ? a[1] : a[2];
      return `<li><div class="grow"><div class="who">${h(c.title)}</div><div class="meta">In ${h(x.name)}: ${Math.min(c.progress, c.count)} of ${c.count} ${h(unit)} \u00b7 ${c.points} points \u00b7 ${c.due_on ? 'due ' + h(fmt(c.due_on)) : 'no due date'}</div>${c.brief ? `<div class="meta">${h(c.brief)}</div>` : ''}</div>
      <a class="b sm ghost" href="${h(x.url || '#')}" target="_blank" rel="noopener">Open</a></li>`; };
    return `<section class="panel"><h3>Earn with our <em>apps</em> ${tip('Earn with our apps', 'Points from joining an app count toward your tier. They don\u2019t add store credit. App challenges count on their own, with no link to send. ' + SAME)}</h3>
      ${chs.length ? `<p class="meta">App challenges</p><ul class="list">${chs.map(chLi).join('')}</ul>` : ''}
      ${open.length ? `<ul class="list">${row.apps.map(appLi).join('')}</ul>` : ''}<p class="meta mt">${h(SAME)}</p></section>`;
  };
}

/* ---------- owner dashboard ---------- */
if (!CB.rep) {
  const progs = () => S.programs.filter(p => p.settings?.app_rewards?.on && Object.values(p.settings.app_rewards.apps || {}).some(n => n > 0));
  const appsFor = pid => { const p = S.programs.find(x => x.id === pid); return Object.entries(p?.settings?.app_rewards?.apps || {}).filter(([, n]) => n > 0).map(([k]) => k).filter(k => APPS[k]); };
  const draft = () => { if (S.appCh) return S.appCh; const pid = (progs().find(p => p.id === S.brand) || progs()[0])?.id, app = appsFor(pid)[0] || 'furplay', action = Object.keys(APPS[app].actions).find(k => k !== 'join') || 'join';
    return S.appCh = { pid, app, action, count: 1, points: 25, due: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), title: '', brief: '', dirty: false }; };
  const autoTitle = d => { const a = APPS[d.app].actions[d.action]; return d.count > 1 ? a[3].replace('{n}', d.count) : d.action === 'join' ? a[3] : `${a[0]} in ${APPS[d.app].name}`; };
  CB.appChallengePanel = () => {
    if (!progs().length) return '';
    const d = draft(); if (!d.dirty) d.title = autoTitle(d);
    const acts = Object.entries(APPS[d.app].actions);
    return `<section class="panel mt"><h3>App <em>challenge</em> ${tip('App challenge', 'Reps finish it inside one of our apps, and it counts on its own. No link to send and nothing for you to approve.')}</h3>
    <form id="aprForm">
    <div class="f2"><label>Brand<select data-apr="pid">${progs().map(p => `<option value="${p.id}" ${p.id === d.pid ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>
    <label>App<select data-apr="app">${appsFor(d.pid).map(k => `<option value="${k}" ${k === d.app ? 'selected' : ''}>${h(APPS[k].name)}</option>`).join('')}</select></label></div>
    <div class="f2"><label>What reps do<select data-apr="action">${acts.map(([k, [l]]) => `<option value="${k}" ${k === d.action ? 'selected' : ''}>${h(l)}</option>`).join('')}</select></label>
    ${d.action === 'join' ? '' : `<label>How many<input data-apr="count" type="number" min="1" max="10" value="${d.count}"></label>`}</div>
    <label>Title<input data-apr="title" required value="${h(d.title)}"></label>
    <label>Note for reps (optional)<textarea data-apr="brief" placeholder="Why it matters, or a tip">${h(d.brief)}</textarea></label>
    <p class="meta mt">Bonus points</p><div class="chips">${[10, 15, 25, 40, 50, 100].map(n => `<button type="button" class="chip" data-apr-pts="${n}" aria-pressed="${d.points === n}">${n}</button>`).join('')}</div>
    <div class="f2 mt"><label>Due<input data-apr="due" type="date" value="${h(d.due)}"></label></div>
    <p class="meta">${h('Counts what reps do from today until the due date. Joining counts even if they joined before.')}</p>
    <button class="b">Post app challenge</button></form></section>`;
  };
  const rerender = () => { const y = scrollY; CB.render(); scrollTo(0, y); };
  document.addEventListener('change', e => { const k = e.target?.dataset?.apr; if (!k || !S.appCh) return; const d = S.appCh;
    if (k === 'pid') { d.pid = e.target.value; const a = appsFor(d.pid); if (!a.includes(d.app)) d.app = a[0]; d.action = Object.keys(APPS[d.app].actions)[0]; }
    else if (k === 'app') { d.app = e.target.value; d.action = Object.keys(APPS[d.app].actions).find(x => x !== 'join') || 'join'; d.count = 1; }
    else if (k === 'action') { d.action = e.target.value; if (d.action === 'join') d.count = 1; }
    else if (k === 'count') d.count = Math.max(1, Math.min(10, +e.target.value || 1));
    else if (k === 'due') d.due = e.target.value;
    if (['pid', 'app', 'action', 'count'].includes(k)) rerender(); });
  document.addEventListener('input', e => { const k = e.target?.dataset?.apr; if (!S.appCh) return; if (k === 'title') { S.appCh.title = e.target.value; S.appCh.dirty = true; } if (k === 'brief') S.appCh.brief = e.target.value; });
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-apr-pts]'); if (!b || !S.appCh) return; S.appCh.points = +b.dataset.aprPts; rerender(); });
  document.addEventListener('submit', async e => { if (e.target?.id !== 'aprForm') return; e.preventDefault(); const d = S.appCh, btn = e.target.querySelector('button.b:not(.chip)');
    if (!d?.title.trim()) return toast('Add a title.'); btn.disabled = true;
    const r = await sb.from('challenges').insert({ program_id: d.pid, title: d.title.trim(), brief: d.brief.trim() || null, kind: 'app', points: d.points,
      opens_on: new Date().toISOString().slice(0, 10), due_on: d.due || null, requirements: [], questions: [], status: 'open',
      app_goal: { app: d.app, action: d.action, count: d.action === 'join' ? 1 : d.count } });
    btn.disabled = false; if (r.error) return toast('That didn\u2019t post. Try again.');
    S.appCh = null; await CB.load(); toast('App challenge posted. Reps see it now.'); });
}
})();
