/* The Collabist: season check-ins (Dec 24, 2026). Loaded by rep.html and index.html.
   Reps rate the brand's program halfway through and at the end of each season, for points, and can rate
   The Collabist itself any time (points once a season). After either, an optional App Store link that earns
   nothing: Apple's App Review Guidelines (3.2.2(x), 5.6.1, 5.6.3) don't allow rewarding App Store ratings or reviews.
   Server: backend/drafts/season-checkins-20261224/1_up.sql. Until it's live the RPCs fail and nothing shows. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, toast, fmt } = CB;
const kept = CB.kept || (s => String(s ?? ''));
const APP_STORE = 'https://apps.apple.com/app/id6843147248?action=write-review';
const MOMENT = { mid: 'Halfway', end: 'End of season', app: 'About the app' };
const stars = n => `<span role="img" aria-label="${n} of 5 stars" style="color:var(--ink);letter-spacing:2px;white-space:nowrap">${'★'.repeat(Math.round(n))}<span style="color:var(--line)">${'★'.repeat(5 - Math.round(n))}</span></span>`;
/* Rep ratings on brand pages (Dec 24, 2026). Server: backend/drafts/brand-ratings-20261224/1_up.sql.
   The average of each rep's latest halfway or end check-in from the past year, shown once 3 reps have rated. Brands can't hide it. */
const RATINGS_ON = true;    // flip after brand-ratings 1_up.sql is live: the sheet then asks the three extra ratings
const PARTS = [['overall', 'stars', 'The program overall'], ['easy', 'easy', 'Easy to work with'], ['clear', 'clear', 'Clear about what they want'], ['rewards', 'rewards', 'Gifts and rewards']];
const TIP = "How reps on the team rate the program in their halfway and end of season check-ins. We count each rep's latest rating from the past year and show the average once 3 reps have rated. Names and written answers stay private, and reps earn the same points for any rating.";
const tip = `<details class="tip"><summary aria-label="What are rep ratings?">i</summary><p>${h(TIP)}</p></details>`;
CB.repRatings = (r, name, owner) => {
  if (!r) return '';
  const rows = r.state === 'shown' ? `<ul class="list">${PARTS.filter(([k]) => r[k] != null).map(([k, , l]) => `<li><span>${l}</span><b class="who" aria-label="${Number(r[k]).toFixed(1)} of 5">★ ${Number(r[k]).toFixed(1)}</b></li>`).join('')}</ul>
      <p class="meta">${h(kept(owner ? `Reps see this when they find you in brand search. From ${r.reps} reps in the past year.` : `From ${r.reps} reps in the past year. Reps earn the same points for any rating.`))}</p>`
    : `<p class="meta">${h(kept(owner ? (r.state === 'off' ? "Turn check-ins on below so reps can rate your program. Until then, your brand page says you don't ask reps for ratings." : `Your rep ratings show on your brand page once ${r.needed || 3} reps have rated. ${r.rated || 0} of ${r.needed || 3} so far.`)
        : r.state === 'off' ? `${name} doesn't ask its reps for ratings yet.` : 'Not enough rep ratings yet. They show once 3 reps have rated.'))}</p>`;
  const gone = r.removed ? `<p class="meta">${h(kept('1 rating removed by the brand.'))}</p>` : '';
  return `<section class="panel${owner ? ' mt' : ''}"><h3>${owner ? 'On your brand <em>page</em>' : 'Rep <em>ratings</em>'} ${tip}</h3>${rows}${owner ? '' : gone}</section>`;
};
CB.repRatingLine = r => r?.state === 'shown' && r.overall != null ? `<br><span class="meta">★ ${Number(r.overall).toFixed(1)} from ${r.reps} reps</span>` : '';
const say = (e, d) => e?.code === 'P0001' || /\.$/.test(e?.message || '') ? e.message : d;

/* ---------- rep page ---------- */
if (CB.rep) {
  const C = S.checkins = { by: {}, pick: 0 };
  const load = async pid => { if (!pid) return; const r = await sb.rpc('collabist_my_checkins', { p: pid }); if (!r.error) C.by[pid] = r.data; };
  CB.loaders.push(async () => { await load(S.brand); if (S.tab === 'home' || S.tab === 'account') CB.render(); });
  const mine = () => C.by[S.brand];
  // Switching brands: load that brand's check-ins once.
  document.addEventListener('click', () => setTimeout(() => { if (S.brand && !(S.brand in C.by)) { C.by[S.brand] = null; load(S.brand).then(() => (S.tab === 'home' || S.tab === 'account') && CB.render()); } }, 0));

  CB.checkinCard = () => {
    const m = mine(), o = m?.on && m.open; if (!o) return '';
    const name = S.programs.find(p => p.id === S.brand)?.name || 'the brand';
    return `<section class="panel brief mb"><h3>${o.moment === 'mid' ? `How's it <em>going?</em>` : `How did ${h(o.season)} <em>go?</em>`}</h3>
      <p class="meta">${h(kept(`Rate the ${name} program and tell them what's working and what to change. It takes a minute and earns ${m.points} points. Open until ${fmt(o.closes)}.`))}</p>
      <button class="b" data-ck="open" data-m="${h(o.moment)}">Rate the program</button></section>`;
  };
  CB.rateAppPanel = () => {
    const m = mine(), earns = m?.on && !m.app_paid ? m.app_points : 0;
    return `<section class="panel"><h3>Rate The <em>Collabist</em></h3>
      ${m?.on ? `<p class="meta">${h(kept(earns ? `Tell us what you think of the app and earn ${earns} points, once a season.` : 'Tell us what you think of the app, any time. We read every note.'))}</p><button class="b" data-ck="open" data-m="app">Rate The Collabist</button>`
        : `<p class="meta">${h(kept('A rating or review on the App Store helps other reps find us.'))}</p><a class="b ghost" href="${APP_STORE}" target="_blank" rel="noopener">Rate it on the App Store</a>`}</section>`;
  };

  function sheet(moment) {
    const m = mine(); if (!m?.on) return;
    const app = moment === 'app', name = S.programs.find(p => p.id === S.brand)?.name || 'the brand', pid = S.brand;
    const pts = app ? (m.app_paid ? 0 : m.app_points) : m.points, season = m.open?.season;
    const d = document.createElement('dialog'); d.className = 'sheet'; d.setAttribute('aria-labelledby', 'ckT');
    const form = () => `<form id="ckForm"><h3 id="ckT">${app ? 'Rate The <em>Collabist</em>' : `${moment === 'mid' ? 'Halfway' : 'Season'} <em>check-in</em>`}</h3>
      <p class="meta">${h(kept(app ? "What's working in the app, and what would make it better? We read every note." : `${season ? season + ': ' : ''}how is the ${name} program going for you? ${name} reads every answer.`))}</p>
      ${pts ? `<p class="meta"><b>${h(kept(app ? `Earn ${pts} points when you add a few words. Once a season.` : `Earn ${pts} points. The points are the same for one star as for five.`))}</b></p>` : ''}
      ${(app || !RATINGS_ON ? [['stars', 'Your rating']] : PARTS.map(([, f, l]) => [f, l])).map(([f, l]) => `<fieldset style="border:0;padding:0;margin:8px 0"><legend class="meta">${l}</legend><div class="row" role="radiogroup">${[1, 2, 3, 4, 5].map(n => `<label style="min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:28px;margin:0"><input type="radio" name="${f}" value="${n}" class="sr" required><span aria-hidden="true" data-star="${n}" data-f="${f}" style="color:var(--line)">★</span><span class="sr">${n} star${n > 1 ? 's' : ''}</span></label>`).join('')}</div></fieldset>`).join('')}
      ${app || !RATINGS_ON ? '' : `<p class="meta">${h(kept(`Your stars count toward the average on ${name}'s page once 3 reps have rated. Your name and words stay with ${name}.`))}</p>`}
      <label>What's working${app ? ' (optional)' : ''}<textarea name="l" rows="3" maxlength="1000" placeholder="${app ? 'What you like about the app' : 'Challenges, gifts, the team, anything'}"></textarea></label>
      <label>What would you change (optional)<textarea name="c" rows="3" maxlength="1000" placeholder="${app ? "What's missing or hard to find" : 'What would make the program better'}"></textarea></label>
      <p class="meta perr" role="alert"></p><div class="row end"><button type="button" class="b ghost" data-ck="close">Close</button><button class="b">Send</button></div></form>`;
    const thanks = got => `<h3 id="ckT">Thank <em>you</em></h3><p>${h(kept((got ? `We added ${got} points. ` : '') + (app ? 'We read every note about the app.' : `${name} will read what you wrote.`)))}</p>
      <section class="panel mt"><p class="who">Enjoying The Collabist?</p><p class="meta">${h(kept("A rating or review on the App Store helps other reps find us. It's optional and doesn't earn points."))}</p>
      <a class="b ghost" href="${APP_STORE}" target="_blank" rel="noopener">Rate it on the App Store</a></section><div class="row end mt"><button type="button" class="b" data-ck="close">Done</button></div>`;
    d.innerHTML = form(); document.body.appendChild(d); d.showModal();
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', e => { if (e.target.closest('[data-ck="close"]')) d.close(); });
    d.addEventListener('change', e => { const f = e.target.name; if (!['stars', 'easy', 'clear', 'rewards'].includes(f)) return; const v = +e.target.value; d.querySelectorAll(`[data-f="${f}"]`).forEach(s => s.style.color = +s.dataset.star <= v ? 'var(--ink)' : 'var(--line)'); });
    d.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, err = f.querySelector('.perr'), b = f.querySelector('button.b:not(.ghost)');
      const st = +(f.stars.value || 0), l = f.l.value.trim(), c = f.c.value.trim(), plain = app || !RATINGS_ON, x = k => plain ? undefined : +(f[k].value || 0);
      if (!st || (!plain && !(x('easy') && x('clear') && x('rewards')))) { err.textContent = 'Pick your stars to send.'; return; }
      if (!app && (l + c).length < 10) { err.textContent = "Add a sentence about what's working or what to change."; return; }
      b.disabled = true; b.textContent = 'Sending…';
      const r = await sb.rpc('collabist_checkin_save', Object.assign({ p: pid, p_moment: moment, p_stars: st, p_liked: l, p_change: c }, plain ? {} : { p_easy: x('easy'), p_clear: x('clear'), p_rewards: x('rewards') }));
      if (r.error) { b.disabled = false; b.textContent = 'Send'; err.textContent = say(r.error, "We couldn't send that. Try again in a minute."); return; }
      d.innerHTML = thanks(r.data?.points || 0); await load(pid); if (S.tab === 'home' || S.tab === 'account') CB.render(); });
  }
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-ck="open"]'); if (b) sheet(b.dataset.m); });
}

/* ---------- owner dashboard ---------- */
if (!CB.rep) {
  const K = { pid: null, d: null, err: '', show: 'program', busy: false };
  async function load() {
    const want = S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : S.programs.some(p => p.id === K.pid) ? K.pid : (S.programs.find(p => p.settings?.checkins?.on) || S.programs[0])?.id;
    if (!want) return; if (want !== K.pid) Object.assign(K, { pid: want, d: null, ratings: null });
    const [r, g] = await Promise.all([sb.rpc('collabist_brand_checkins', { p: want }), sb.rpc('collabist_my_brand_ratings', { p: want })]); if (K.pid !== want) return;
    K.ratings = g.error ? null : g.data;
    K.err = r.error ? "We couldn't load check-ins. Try again in a minute." : ''; if (r.data) K.d = r.data;
  }
  const draw = () => { if (S.tab === 'checkins') { const y = scrollY; CB.render(); scrollTo(0, y); } };
  const reload = async () => { await load(); draw(); };
  CB.loaders.push(async () => { if (S.tab === 'checkins') await load(); });
  CB.checkinsPid = () => K.pid; CB.checkinsReload = reload;
  CB.views.checkins = () => {
    if (S.programs.length && (!K.d || (S.brand !== 'all' && S.brand !== K.pid)) && !K.loading) { K.loading = true; load().finally(() => { K.loading = false; draw(); }); }
    const p = S.programs.find(x => x.id === K.pid);
    const head = `<h2>Season <em>check-ins</em></h2><p class="lead">${h(kept('How reps rate your program halfway through and at the end of each season, and what they would change.'))}</p>`;
    if (K.err && !K.d) return head + `<p class="meta">${h(K.err)}</p><button class="b" data-cka="retry">Try again</button>`;
    if (!K.d) return head + '<p class="lead">Loading…</p>';
    const app = K.show === 'app', rows = (K.d.answers || []).filter(a => app ? a.moment === 'app' : a.moment !== 'app'), sums = (K.d.summary || []).filter(s => app ? s.moment === 'app' : s.moment !== 'app');
    const e = K.d.rules || {};
    return head + `${S.programs.length > 1 ? `<p class="meta">Showing ${h(p?.name || '')}. Pick a brand at the top to switch.</p>` : ''}
      <div class="chips" role="group" aria-label="Show"><button class="chip" data-cka="show" data-v="program" aria-pressed="${!app}">Your program</button><button class="chip" data-cka="show" data-v="app" aria-pressed="${app}">The app</button></div>
      ${!app ? CB.repRatings(K.ratings, p?.name, true) + (CB.removedRatingNote ? CB.removedRatingNote(K.ratings) : '') : ''}
      ${!app && CB.reviewsPanel ? CB.reviewsPanel(K.pid) : ''}
      ${sums.length ? `<section class="panel mt"><h3>Averages</h3><ul class="list">${sums.map(s => `<li><span>${h(s.season)} · ${MOMENT[s.moment]}</span><b class="who">${Number(s.stars).toFixed(1)} from ${s.n}</b></li>`).join('')}</ul></section>` : ''}
      ${rows.length ? `<section class="panel mt"><ul class="list">${rows.map(a => `<li style="align-items:flex-start"><div class="grow"><div class="who">${h(a.rep_name)} ${a.stars != null ? stars(a.stars) : ''}</div><div class="meta">${h([a.season, MOMENT[a.moment]].filter(Boolean).join(' · '))}</div>
          ${a.liked ? `<p style="margin:6px 0 0"><b>Working:</b> ${h(kept(a.liked))}</p>` : ''}${a.change ? `<p style="margin:6px 0 0"><b>Change:</b> ${h(kept(a.change))}</p>` : ''}${CB.removeRatingBtn ? CB.removeRatingBtn(a, K.ratings) : ''}</div></li>`).join('')}</ul></section>`
        : `<section class="panel mt"><p class="meta">${h(kept(e.on ? 'No answers yet. Reps get a note the day each check-in opens and a reminder 3 days before it closes.' : 'Turn check-ins on below to ask reps halfway through and at the end of each season.'))}</p></section>`}
      <section class="panel mt"><h3>Check-in <em>settings</em></h3><form id="ckSet">
        <label style="display:flex;gap:10px;align-items:center;color:var(--text);min-height:44px"><input type="checkbox" name="on" style="width:20px;height:20px;flex:none;margin:0;accent-color:var(--ink)" ${e.on ? 'checked' : ''}>Ask reps halfway through and at the end of each season</label>
        <div class="grid2"><label>Points for each check-in<input name="points" type="number" inputmode="numeric" min="0" max="500" step="1" value="${h(e.points ?? 25)}"></label>
        <label>Points for rating The Collabist in the app, once a season<input name="app_points" type="number" inputmode="numeric" min="0" max="500" step="1" value="${h(e.app_points ?? 10)}"></label></div>
        <p class="meta">${h(kept("Points are the same for one star as for five. Rating the app on the App Store never earns points: Apple doesn't allow it."))}</p>
        <button class="b" ${K.busy ? 'disabled' : ''}>${K.busy ? 'Saving…' : 'Save check-in settings'}</button></form></section>`;
  };
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-cka]'); if (!b) return;
    if (b.dataset.cka === 'show') { K.show = b.dataset.v; draw(); } else if (b.dataset.cka === 'retry') reload(); });
  document.addEventListener('submit', async e => { if (e.target?.id !== 'ckSet') return; e.preventDefault(); const f = e.target;
    const a = +f.points.value, b = +f.app_points.value;
    if (![a, b].every(n => Number.isInteger(n) && n >= 0 && n <= 500)) return toast('Use whole numbers from 0 to 500.');
    K.busy = true; draw();
    const r = await sb.rpc('collabist_checkin_rules_save', { p: K.pid, r: { on: f.on.checked, points: a, app_points: b } });
    K.busy = false; if (r.error) { draw(); return toast("That didn't save. Try again in a minute."); }
    toast(f.on.checked ? 'Saved. Check-ins are on.' : 'Check-ins are off.'); await reload(); });
}
})();
