// Time limits for rep invites and gift picks (Dec 25, 2026). Loaded by index.html (owners).
// Connie's defaults: invites end 14 days after they're sent, gifts must be picked within 7 days.
// One last reminder goes out 2 days before either ends. After that the invite can't be used to join
// and the gift can't be claimed. Re-inviting or offering again is always the owner's call.
// Server: backend/drafts/rep-expiry-20261225/ (rep_invites.expires_at, collabist_reinvite,
// collabist-gifts pick_by + 'expire' action). Until that's live, invites show no end date and the
// "Invite again" button says it's almost here.
(() => {
const CB = window.CB; if (!CB) return;
const { sb, S, h, kept, toast } = CB;
const DEF = { invite_days: 14, gift_days: 7 };
const CHOICES = { invite_days: [7, 14, 30, 0], gift_days: [3, 7, 14, 0] };
const DAY = 86400_000, WARN = 2 * DAY;
const date = v => new Date(v).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** Days for one brand. 0 means no limit. */
const days = (pid, k) => { const v = S.programs.find(p => p.id === pid)?.settings?.expiry?.[k]; return Number.isInteger(v) && v >= 0 ? v : DEF[k]; };
const past = v => !!v && Date.parse(v) <= Date.now();
const soon = v => !!v && !past(v) && Date.parse(v) - Date.now() <= WARN;

// ---------------------------------------------------------------- invites
const invExpired = i => !i.claimed_at && past(i.expires_at);
/** A short pill for the Waiting list: "Ends Fri, Jan 8", warm when it's 2 days or less away. */
const invEnds = i => i.claimed_at || !i.expires_at || past(i.expires_at) ? '' : ` <span class="pill ${soon(i.expires_at) ? 'warn' : ''}">${h('Ends ' + date(i.expires_at))}</span>`;
function expiredPanel(list) {
  if (!list.length) return '';
  return `<details class="mt"><summary><b>Invite ended</b> <span class="meta">· ${list.length}</span></summary>
    <p class="meta">${kept("These reps didn't sign in before their invite ended, so it can't be used to join anymore. Invite again to give them a fresh window.")}</p>
    <ul class="list">${list.map(i => `<li><div style="flex:1 1 220px"><div class="who">${h(i.first_name)}${i.last_initial ? ' ' + h(i.last_initial) + '.' : ''}</div><div class="meta">${h(i.email || '')} · <span class="pill">${h('Ended ' + date(i.expires_at))}</span>${i.nudge_count ? ` · ${h(`nudged ${i.nudge_count} time${i.nudge_count === 1 ? '' : 's'}`)}` : ''}</div></div>
      <div class="row" style="flex-wrap:nowrap"><button class="b sm ghost" data-exp="reinvite" data-id="${h(i.id)}" aria-label="Invite ${h(i.first_name)} again">Invite again</button>${CB.invDismissBtn ? CB.invDismissBtn(i) : ''}</div></li>`).join('')}</ul></details>`;
}

// ---------------------------------------------------------------- gifts
/** When an offered gift has to be picked by, or null when it has no limit. */
const pickBy = g => g?.rules?.pick_by || g?.pick_by || null;
const giftExpired = g => g.status === 'expired' || (g.status === 'offered' && past(pickBy(g)));
const giftDue = g => g.status === 'offered' && pickBy(g) && !past(pickBy(g)) ? `Pick by ${date(pickBy(g))}` : '';
/** The pick-by time for a new offer: the end of the last day, in the owner's time zone. */
const pickByFor = n => { if (!n) return null; const d = new Date(Date.now() + n * DAY); d.setHours(23, 59, 0, 0); return d.toISOString(); };
const giftWindowField = (pid, cur) => { const n = cur ?? days(pid, 'gift_days');
  return `<label class="mt">Time to pick<select id="sg_pick">${CHOICES.gift_days.map(v => `<option value="${v}" ${v === +n ? 'selected' : ''}>${v ? `${v} days${v === days(pid, 'gift_days') ? ' (your usual)' : ''}` : 'No limit'}</option>`).join('')}</select></label>
  <p class="meta">${kept(+n ? `Reps pick by ${date(pickByFor(+n))}. We remind them 2 days before. After that the gift ends, and you can offer it again if you like.` : 'Reps can pick whenever they like.')}</p>`; };

// ---------------------------------------------------------------- brand settings
const settingsBlock = p => `<p style="margin:0 0 4px"><b>Time limits</b></p>
  <div class="f2"><label>Invites end after<select name="exp_inv">${CHOICES.invite_days.map(v => `<option value="${v}" ${v === days(p.id, 'invite_days') ? 'selected' : ''}>${v ? v + ' days' : 'Never'}</option>`).join('')}</select></label>
  <label>Reps pick gifts within<select name="exp_gift">${CHOICES.gift_days.map(v => `<option value="${v}" ${v === days(p.id, 'gift_days') ? 'selected' : ''}>${v ? v + ' days' : 'No limit'}</option>`).join('')}</select></label></div>
  <p class="meta" style="margin:0 0 12px">${kept("Reps see the end date in every invite, nudge, and gift, and get one last reminder 2 days before. Changes apply to new invites and gifts.")}</p>`;
const settingsRead = f => f.exp_inv && f.exp_gift ? { invite_days: +f.exp_inv.value, gift_days: +f.exp_gift.value } : null;

// Lazily end gifts whose time is up, the same way held orders are released on load.
async function sweep(list, fn) { const due = (list || []).filter(g => g.status === 'offered' && past(pickBy(g)));
  if (!due.length) return false; const r = await Promise.all(due.map(g => fn({ action: 'expire', gift_id: g.id }))); return r.some(x => x && !x.error); }

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-exp]'); if (!t) return;
  if (t.dataset.exp === 'reinvite') {
    const i = S.invites.find(x => x.id === t.dataset.id); if (!i) return;
    const n = days(i.program_id, 'invite_days');
    if (!confirm(`Invite ${i.first_name} again?\n\nTheir invite opens for ${n ? n + ' more days, until ' + date(Date.now() + n * DAY) : 'good, with no end date'}, and nudges start over. Nothing is emailed until you nudge.`)) return;
    t.disabled = true;
    const r = await sb.rpc('collabist_reinvite', { p_invite: i.id });
    if (r.error) { t.disabled = false; return toast(/function|does not exist|schema cache/i.test(r.error.message || '') ? 'Invite again is almost here.' : "Couldn't save: " + (r.error.message || 'try again')); }
    if (r.data) Object.assign(i, r.data);
    toast(`${i.first_name}'s invite is open again.`); const y = scrollY; CB.render(); scrollTo(0, y);
  }
});

Object.assign(CB, { exp: { DEF, days, past, soon, date, invExpired, invEnds, expiredPanel, pickBy, giftExpired, giftDue, pickByFor, giftWindowField, settingsBlock, settingsRead, sweep } });
})();
