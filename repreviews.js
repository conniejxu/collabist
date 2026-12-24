/* The Collabist: brands review reps, Airbnb style, and each brand's one rating removal (Dec 24, 2026). Loaded by rep.html and index.html after checkins.js.
   Server: backend/drafts/rep-reviews-20261224/1_up.sql and brand-ratings-20261224/3_removal_up.sql. Both flags stay false until their SQL is live.
   Reviews: at the end of each season the brand rates each rep (overall, Communication, Followed the brief, Posted on time, would work with them again),
   writes a public line and an optional private note. Neither side sees the other's until both are in or 14 days after the season ends. */
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, toast, fmt } = CB;
const kept = CB.kept || (s => String(s ?? ''));
const REVIEWS_ON = false;   // flip after rep-reviews 1_up.sql is live
const REMOVAL_ON = false;   // flip after brand-ratings 3_removal_up.sql is live
const PARTS = [['overall', 'Overall'], ['comms', 'Communication'], ['brief', 'Followed the brief'], ['on_time', 'Posted on time']];
const FIELDS = [['stars', 'Overall'], ['comms', 'Communication'], ['brief', 'Followed the brief'], ['on_time', 'Posted on time']];
const say = (e, d) => e?.code === 'P0001' || /\.$/.test(e?.message || '') ? e.message : d;
const TIP = 'Brands review each rep at the end of a season. Neither side sees the other\'s review until both are in, or 14 days after the season ends. Averages show once 3 brands have reviewed. Standout reps average 4.8 or more, post on time, and 90% of brands would work with them again.';
const tip = `<details class="tip"><summary aria-label="How do rep reviews work?">i</summary><p>${h(TIP)}</p></details>`;
const starPicker = (f, l) => `<fieldset style="border:0;padding:0;margin:8px 0"><legend class="meta">${l}</legend><div class="row" role="radiogroup">${[1, 2, 3, 4, 5].map(n => `<label style="min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:28px;margin:0"><input type="radio" name="${f}" value="${n}" class="sr" required><span aria-hidden="true" data-star="${n}" data-f="${f}" style="color:var(--line)">★</span><span class="sr">${n} star${n > 1 ? 's' : ''}</span></label>`).join('')}</div></fieldset>`;
const dialog = (id, html) => { const d = document.createElement('dialog'); d.className = 'sheet'; d.setAttribute('aria-labelledby', id);
  d.style.cssText = 'border:1px solid var(--line);border-radius:22px;background:var(--card,#fff);color:var(--text);padding:22px;width:min(460px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto';
  d.innerHTML = html; document.body.appendChild(d); d.showModal(); d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-rv="close"]')) d.close(); });
  d.addEventListener('change', e => { const f = e.target.name, v = +e.target.value; if (!FIELDS.some(([k]) => k === f)) return; d.querySelectorAll(`[data-f="${f}"]`).forEach(s => s.style.color = +s.dataset.star <= v ? 'var(--ink)' : 'var(--line)'); });
  return d; };

/* A rep's reviews: Standout badge, averages, % who'd work with them again, the reviews. Used by the brand's track record dialog and the rep's own page. */
CB.repReviewsBlock = (d, mine) => {
  if (!d) return '';
  const avg = PARTS.filter(([k]) => d[k] != null).map(([k, l]) => `<li><span>${l}</span><b class="who" aria-label="${Number(d[k]).toFixed(1)} of 5">★ ${Number(d[k]).toFixed(1)}</b></li>`).join('');
  const list = (d.list || []).map(x => `<li style="align-items:flex-start;display:block"><div class="who">★ ${x.stars} <span class="meta" style="font-weight:400">· ${h(x.when)}</span></div>
      <p style="margin:6px 0 0">${h(kept(x.words))}</p>
      ${x.note ? `<p class="meta" style="margin:6px 0 0"><b>Private note to you:</b> ${h(kept(x.note))}</p>` : ''}
      ${x.reply ? `<p class="meta" style="margin:6px 0 0"><b>${mine ? 'Your reply' : 'Their reply'}:</b> ${h(kept(x.reply))}</p>` : mine && x.id ? `<div class="row mt"><button type="button" class="b sm ghost" data-rv="reply" data-id="${h(x.id)}">Reply</button>${d.removal_used ? '' : `<button type="button" class="b sm ghost" data-rv="remove" data-id="${h(x.id)}">Remove</button>`}</div>` : ''}</li>`).join('');
  const lines = [
    d.again_pct != null ? `${d.again_pct}% of brands would work with ${mine ? 'you' : 'them'} again.` : '',
    d.reviews && d.reviews < (d.needed || 3) ? `Averages show once ${d.needed || 3} brands have reviewed. ${d.reviews} so far.` : '',
    d.removed ? `1 review removed by the rep.` : '',
    mine && d.waiting ? `${d.waiting === 1 ? 'A review is' : `${d.waiting} reviews are`} waiting. You'll see ${d.waiting === 1 ? 'it' : 'them'} once you send your end-of-season check-in, or 14 days after the season ends.` : ''].filter(Boolean);
  if (!d.reviews && !lines.length) return `<p class="meta">${h(kept(mine ? 'No reviews from brands yet. Brands review reps at the end of each season.' : 'No reviews from brands yet.'))}</p>`;
  return `${d.standout ? `<p style="margin:0 0 8px"><span style="display:inline-block;padding:4px 10px;border-radius:999px;background:var(--ink);color:var(--card,#fff);font-size:13px;font-weight:600">★ Standout rep</span></p>` : ''}
    ${avg ? `<ul class="list">${avg}</ul>` : ''}${lines.map(l => `<p class="meta">${h(kept(l))}</p>`).join('')}${list ? `<ul class="list mt">${list}</ul>` : ''}`;
};

/* ---------- rep page: reviews from brands, reply once, remove one ---------- */
if (CB.rep) {
  const R = { d: undefined };
  const load = async () => { if (!REVIEWS_ON || !S.user) return; const r = await sb.rpc('collabist_rep_reviews', { r: S.user.id }); R.d = r.error ? null : r.data; };
  CB.loaders.push(async () => { await load(); if (S.tab === 'account') CB.render(); });
  CB.myReviewsPanel = () => REVIEWS_ON && R.d ? `<section class="panel mb"><h3>Reviews from <em>brands</em> ${tip}</h3>${CB.repReviewsBlock(R.d, true)}</section>` : '';
  document.addEventListener('click', async e => { const b = e.target.closest?.('[data-rv]'); if (!b || !REVIEWS_ON) return;
    if (b.dataset.rv === 'reply') {
      const d = dialog('rvT', `<form id="rvReply"><h3 id="rvT">Reply to this <em>review</em></h3><p class="meta">${h(kept('Brands who look at your track record see your reply. You can reply once, and it can\'t be changed.'))}</p>
        <label>Your reply<textarea name="t" rows="4" maxlength="500" required></textarea></label><p class="meta perr" role="alert"></p>
        <div class="row end"><button type="button" class="b ghost" data-rv="close">Cancel</button><button class="b">Post reply</button></div></form>`);
      d.addEventListener('submit', async ev => { ev.preventDefault(); const f = ev.target, t = f.t.value.trim(), err = f.querySelector('.perr');
        if (t.length < 2) { err.textContent = 'Write your reply first.'; return; }
        const r = await sb.rpc('collabist_review_reply', { p_review: b.dataset.id, p_reply: t });
        if (r.error) { err.textContent = say(r.error, "That didn't post. Try again in a minute."); return; }
        d.close(); toast('Reply posted.'); await load(); CB.render(); });
    } else if (b.dataset.rv === 'remove') {
      const d = dialog('rvT', `<h3 id="rvT">Remove this <em>review?</em></h3><p>${h(kept('You can remove one review, once. Your record will say a review was removed by you. This can\'t be undone.'))}</p>
        <p class="meta perr" role="alert"></p><div class="row end"><button type="button" class="b ghost" data-rv="close">Keep it</button><button type="button" class="b" data-rv="removeYes">Remove review</button></div>`);
      d.addEventListener('click', async ev => { if (!ev.target.closest('[data-rv="removeYes"]')) return;
        const r = await sb.rpc('collabist_review_remove', { p_review: b.dataset.id });
        if (r.error) { d.querySelector('.perr').textContent = say(r.error, "That didn't work. Try again in a minute."); return; }
        d.close(); toast('Review removed.'); await load(); CB.render(); });
    } });
  return;
}

/* ---------- owner dashboard ---------- */
const O = { by: {} };
const loadTo = async pid => { if (!REVIEWS_ON || !pid) return; const r = await sb.rpc('collabist_reviews_to_write', { p: pid }); O.by[pid] = r.error ? null : r.data; };
const redraw = () => { if (S.tab === 'checkins') { const y = scrollY; CB.render(); scrollTo(0, y); } };

// Season check-ins tab: reps to review this season.
CB.reviewsPanel = pid => {
  if (!REVIEWS_ON || !pid) return '';
  if (!(pid in O.by)) { O.by[pid] = undefined; loadTo(pid).then(redraw); return ''; }
  const rows = O.by[pid]; if (!rows || !rows.length) return '';
  const todo = rows.filter(x => !x.done), s = rows[0];
  return `<section class="panel mt"><h3>Review your <em>reps</em> ${tip}</h3>
    <p class="meta">${h(kept(todo.length ? `Tell other brands what ${s.season} was like with each rep. Open until ${fmt(s.closes)}. Reps see your review once they send their end-of-season check-in.` : `You've reviewed every rep for ${s.season}. Thank you.`))}</p>
    <ul class="list">${rows.map(x => `<li><span class="who">${h(x.rep_name)}</span>${x.done ? `<span class="meta">★ ${x.stars} sent</span>` : `<button type="button" class="b sm" data-rv="write" data-p="${h(pid)}" data-r="${h(x.rep_id)}" data-s="${h(x.season_id)}" data-n="${h(x.rep_name)}" data-sn="${h(x.season)}">Review</button>`}</li>`).join('')}</ul></section>`;
};

// Track record dialog: reviews from brands.
CB.trReviews = async (rid, el) => {
  if (!REVIEWS_ON || !el) return;
  const r = await sb.rpc('collabist_rep_reviews', { r: rid }).then(x => x, () => null);
  el.innerHTML = r && !r.error && r.data ? `<h3 style="margin:20px 0 8px">Reviews from <em>brands</em> ${tip}</h3>${CB.repReviewsBlock(r.data, false)}` : '';
};

// One lifetime removal: a button on each halfway or end answer while it's unused.
CB.removeRatingBtn = (a, ratings) => REMOVAL_ON && ratings && !ratings.removal_used && (a.moment === 'mid' || a.moment === 'end')
  ? `<button type="button" class="b sm ghost mt" data-rv="rmRating" data-id="${h(a.id)}" data-n="${h(a.rep_name)}">Remove from your page</button>` : '';
CB.removedRatingNote = ratings => REMOVAL_ON && ratings?.removal_used ? `<p class="meta">${h(kept('You used your one rating removal. Your brand page says "1 rating removed by the brand."'))}</p>` : '';

document.addEventListener('click', async e => { const b = e.target.closest?.('[data-rv]'); if (!b) return;
  const pid = S.brand !== 'all' && S.programs.some(p => p.id === S.brand) ? S.brand : null;
  if (b.dataset.rv === 'write' && REVIEWS_ON) {
    const prog = b.dataset.p;
    const d = dialog('rvT', `<form id="rvForm"><h3 id="rvT">Review <em>${h(b.dataset.n)}</em></h3>
      <p class="meta">${h(kept(`How was ${b.dataset.sn} with ${b.dataset.n}? Other brands see your stars and your public line on their track record, without your brand's name. Reviews can't be changed once sent.`))}</p>
      ${FIELDS.map(([f, l]) => starPicker(f, l)).join('')}
      <fieldset style="border:0;padding:0;margin:8px 0"><legend class="meta">Would you work with ${h(b.dataset.n)} again?</legend><div class="row"><label style="display:inline-flex;gap:8px;align-items:center;min-height:44px;margin:0 16px 0 0"><input type="radio" name="again" value="yes" required>Yes</label><label style="display:inline-flex;gap:8px;align-items:center;min-height:44px;margin:0"><input type="radio" name="again" value="no">No</label></div></fieldset>
      <label>For other brands<textarea name="w" rows="3" maxlength="500" required placeholder="What was it like to work with them?"></textarea></label>
      <label>Private note to ${h(b.dataset.n)} (optional)<textarea name="n" rows="3" maxlength="1000" placeholder="Only they see this"></textarea></label>
      <p class="meta perr" role="alert"></p><div class="row end"><button type="button" class="b ghost" data-rv="close">Cancel</button><button class="b">Send review</button></div></form>`);
    d.addEventListener('submit', async ev => { ev.preventDefault(); const f = ev.target, err = f.querySelector('.perr'), btn = f.querySelector('button.b:not(.ghost)');
      const v = k => +(f[k].value || 0), w = f.w.value.trim();
      if (!FIELDS.every(([k]) => v(k))) { err.textContent = 'Pick stars for each one.'; return; }
      if (w.length < 10) { err.textContent = 'Write a sentence other brands can read.'; return; }
      btn.disabled = true; btn.textContent = 'Sending…';
      const r = await sb.rpc('collabist_review_rep', { p: prog, p_rep: b.dataset.r, p_season: b.dataset.s, p_stars: v('stars'), p_comms: v('comms'), p_brief: v('brief'), p_on_time: v('on_time'), p_words: w, p_note: f.n.value.trim() || null, p_again: f.again.value === 'yes' });
      if (r.error) { btn.disabled = false; btn.textContent = 'Send review'; err.textContent = say(r.error, "We couldn't send that. Try again in a minute."); return; }
      d.close(); toast(r.data?.open ? 'Review sent. They can see it now.' : 'Review sent. They\'ll see it after their end-of-season check-in.'); await loadTo(prog); redraw(); });
  } else if (b.dataset.rv === 'rmRating' && REMOVAL_ON) {
    const d = dialog('rvT', `<h3 id="rvT">Remove <em>${h(b.dataset.n)}'s</em> rating?</h3><p>${h(kept(`Their stars leave the average on your brand page. Your page will say "1 rating removed by the brand," and ${b.dataset.n} gets a note. They keep their points. Each brand can do this once, and it can't be undone.`))}</p>
      <p class="meta perr" role="alert"></p><div class="row end"><button type="button" class="b ghost" data-rv="close">Keep it</button><button type="button" class="b" data-rv="rmYes">Remove rating</button></div>`);
    d.addEventListener('click', async ev => { if (!ev.target.closest('[data-rv="rmYes"]')) return;
      const p = CB.checkinsPid?.() || pid;
      const r = await sb.rpc('collabist_rating_remove', { p, p_checkin: b.dataset.id });
      if (r.error) { d.querySelector('.perr').textContent = say(r.error, "That didn't work. Try again in a minute."); return; }
      d.close(); toast('Rating removed from your page.'); CB.checkinsReload?.(); });
  } });
})();
