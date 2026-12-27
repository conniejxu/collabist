/* The Collabist: giveaway rules, shared by the brand dashboard (giveaways.js) and the public pages (gw.html).
   One place for: the settings and their defaults, counting comments, how many entries a person has and why,
   and the official rules text. The server runs the same counting (backend/functions/giveaways, gw_entries_calc in SQL),
   and the iPhone, iPad, and Mac app port this file (Collabist/GiveawayRules.swift). Change all of them together. */
(function (root) {
'use strict';
const int = (v, d, lo, hi) => { const n = v === '' || v == null ? NaN : Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const optInt = (v, lo, hi) => v === '' || v == null || v === false ? null : int(v, null, lo, hi);
const pick = (v, list, d) => list.includes(v) ? v : d;
const clean = s => String(s ?? '').trim().replace(/^@/, '').toLowerCase();
const BONUS_KINDS = ['story', 'save', 'repost', 'email', 'referral'];

/** Every setting with its default. Old giveaways only have the first keys (tag_entries, story_bonus, ...); they map over. */
function rules(r) {
  r = r || {};
  const oldTags = r.tag_entries !== false;
  const b = r.bonuses || {};
  const bonus = (k, on, worth, cap, proof) => {
    const x = b[k] || {}, w = int(x.worth ?? worth, 1, 1, 10);
    return { on: x.on ?? on, worth: w, cap: int(x.cap ?? cap ?? w, w, 1, 50), proof: x.proof || proof };
  };
  const out = {
    // Winners and backups
    winners: int(r.winners, 1, 1, 50),
    winners_scope: pick(r.winners_scope, ['day', 'giveaway', 'prize'], 'day'),
    one_win: r.one_win !== false,
    backups: int(r.backups, 4, 0, 10),            // per winner
    claim_hours: int(r.claim_hours, 48, 1, 336),
    auto_next: r.auto_next !== false,             // offer the next backup when the claim window ends
    auto_link: r.auto_link !== false,             // send the claim link right after the draw
    // Qualifying
    require_comment: r.require_comment !== false,
    posts: pick(r.posts, ['own', 'every', 'any'], 'own'),
    tag_mode: pick(r.tag_mode, ['per_tag', 'per_comment', 'per_person'], oldTags ? 'per_tag' : 'per_person'),
    tags_required: int(r.tags_required, oldTags ? 1 : 0, 0, 10),
    max_tags_comment: optInt(r.max_tags_comment, 1, 50),
    max_tags: optInt(r.max_tags, 1, 1000),
    max_comments: optInt(r.max_comments, 1, 1000),
    unique_tags: r.unique_tags !== false,
    follow: pick(r.follow, ['none', 'host', 'all'], r.require_follow_host === false ? 'none' : 'host'),
    require_like: r.require_like !== false,
    exclude: (Array.isArray(r.exclude) ? r.exclude : []).map(clean).filter(Boolean),
    // Bonus entries
    bonuses: {
      story: bonus('story', r.story_bonus == null ? true : Number(r.story_bonus) > 0, r.story_bonus ?? 1, null, 'screenshot'),
      save: bonus('save', false, 1, null, 'screenshot'),
      repost: bonus('repost', false, 1, null, 'screenshot'),
      email: bonus('email', r.email_bonus == null ? true : Number(r.email_bonus) > 0, r.email_bonus ?? 1, null, 'auto'),
      referral: bonus('referral', false, 1, 5, 'auto')
    }
  };
  out.bonuses.story.proof = 'screenshot';         // automatic story mentions need Meta's messaging OK (flag giveaway_story_auto)
  for (const k of ['save', 'repost']) out.bonuses[k].proof = pick(out.bonuses[k].proof, ['screenshot', 'honor'], 'screenshot');
  out.bonuses.email.proof = 'auto'; out.bonuses.referral.proof = 'auto';
  return out;
}

/** What to save in giveaways.entry_rules: the new keys plus the old ones, so older app builds still count the same way. */
function toSaved(n, keep) {
  const r = { ...(keep || {}), ...n };
  r.tag_entries = n.tag_mode !== 'per_person';
  r.story_bonus = n.bonuses.story.on ? n.bonuses.story.worth : 0;
  r.email_bonus = n.bonuses.email.on ? n.bonuses.email.worth : 0;
  r.require_follow_host = n.follow !== 'none';
  return r;
}

/** Count one person's comments. comments: [{text, timestamp}], ctx: {self, brands:Set, opens, closes} (ms). */
function countComments(list, n, ctx) {
  const why = { comments_total: list.length, counted: 0, late: 0, short: 0, over_comments: 0, tags_counted: 0, ignored: { self: 0, brand: 0, dup: 0, over_comment_cap: 0 } };
  const seen = new Set(); let tags = 0, first = null, last = null;
  const sorted = list.slice().sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
  for (const c of sorted) {
    const t = new Date(c.timestamp).getTime();
    if ((ctx.opens && t < ctx.opens) || (ctx.closes && t > ctx.closes)) { why.late++; continue; }
    const mine = [];
    for (const m of String(c.text ?? '').matchAll(/@([A-Za-z0-9._]{1,30})/g)) {
      const tag = clean(m[1]).replace(/\.+$/, '');
      if (!tag || mine.includes(tag)) continue;
      if (tag === ctx.self) { why.ignored.self++; continue; }
      if (ctx.brands.has(tag)) { why.ignored.brand++; continue; }
      mine.push(tag);
    }
    let use = mine;
    if (n.max_tags_comment && mine.length > n.max_tags_comment) { why.ignored.over_comment_cap += mine.length - n.max_tags_comment; use = mine.slice(0, n.max_tags_comment); }
    if (use.length < n.tags_required) { why.short++; continue; }
    if (n.max_comments && why.counted >= n.max_comments) { why.over_comments++; continue; }
    why.counted++; first = first ?? t; last = t;
    for (const tag of use) { if (n.unique_tags && seen.has(tag)) { why.ignored.dup++; continue; } seen.add(tag); tags++; }
  }
  why.tags_counted = tags;
  return { tags, tagged: [...seen], comments: why.counted, first, last, why };
}

/** Entries for one row of giveaway_entries. Same math as gw_entries_calc in SQL. */
function entries(row, n) {
  const x = row.extra || {};
  const counts = { ...x };
  if (counts.story == null && row.story_share) counts.story = 1;
  if (counts.email == null && row.email) counts.email = 1;
  const base = n.tag_mode === 'per_tag' ? Math.min(row.tags || 0, n.max_tags ?? Infinity) : n.tag_mode === 'per_comment' ? (row.comments || 0) : ((row.comments || 0) > 0 ? 1 : 0);
  const bonus = {}; let bsum = 0;
  for (const k of BONUS_KINDS) { const b = n.bonuses[k]; const c = Number(counts[k] || 0); if (!b.on || !c) continue; bonus[k] = Math.min(c * b.worth, b.cap); bsum += bonus[k]; }
  const manual = Number(row.bonus || 0);
  const needsComment = n.require_comment && !(row.comments > 0);
  const total = row.excluded ? 0 : needsComment ? 0 : base + bsum + manual;
  return { base, bonus, manual, total, needsComment };
}

const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
const KIND_LABEL = { story: ['story share', 'story shares'], save: ['save', 'saves'], repost: ['repost', 'reposts'], email: ['email entry', 'email entries'], referral: ['friend referred', 'friends referred'] };
/** One plain line on how a person got their entries, for the dashboard, the results page, and the app. */
function explain(row, n) {
  const e = entries(row, n), parts = [];
  if (row.excluded) return 'Not counted: ' + row.excluded + '.';
  if (e.needsComment) return 'Not counted yet: a comment on the post is needed.';
  if (n.tag_mode === 'per_tag') parts.push(plural(e.base, 'friend tagged', 'friends tagged'));
  else if (n.tag_mode === 'per_comment') parts.push(plural(e.base, 'comment'));
  else if (e.base) parts.push('1 entry for commenting');
  for (const k of BONUS_KINDS) if (e.bonus[k]) parts.push('+' + e.bonus[k] + ' for ' + (row.extra?.[k] > 1 ? row.extra[k] + ' ' + KIND_LABEL[k][1] : KIND_LABEL[k][0]));
  if (e.manual) parts.push('+' + e.manual + ' from the host');
  const w = row.why || {}, ig = w.ignored || {}, left = [];
  if (ig.dup) left.push(plural(ig.dup, 'repeat tag'));
  if (ig.brand) left.push(plural(ig.brand, 'brand tag'));
  if (ig.self) left.push(plural(ig.self, 'self tag'));
  if (ig.over_comment_cap) left.push(plural(ig.over_comment_cap, 'tag') + ' over the per-comment limit');
  if (w.short) left.push(plural(w.short, 'comment') + ' without enough tags');
  if (w.late) left.push(plural(w.late, 'late comment'));
  if (w.over_comments) left.push(plural(w.over_comments, 'comment') + ' over the limit');
  if (n.tag_mode === 'per_tag' && n.max_tags && (row.tags || 0) > n.max_tags) left.push((row.tags - n.max_tags) + ' over the ' + n.max_tags + '-tag limit');
  return parts.join(', ') + ' = ' + plural(e.total, 'entry', 'entries') + '.' + (left.length ? ' Not counted: ' + left.join(', ') + '.' : '');
}

/** How winners are lined up for one draw: how many winners, and a prize per winner when it's one winner per prize. */
function plan(n, dayPartners) {
  const prizes = (dayPartners || []).filter(p => p.status !== 'declined');
  const winners = n.winners_scope === 'prize' ? Math.max(1, prizes.length) : n.winners;
  return { winners, picks: winners * (1 + n.backups), prizes: n.winners_scope === 'prize' ? prizes.map(p => p.id) : [] };
}
/** Pick k in the draw becomes: slot (which winner) and backup_no (0 = the winner, 1 = first backup for that winner). */
function slotOf(k, winners) { return k < winners ? { slot: k, backup_no: 0 } : { slot: (k - winners) % winners, backup_no: Math.floor((k - winners) / winners) + 1 }; }
/** The person currently up for each slot: the first one not skipped. */
function current(ws) {
  const by = new Map();
  for (const w of ws.slice().sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0) || (a.backup_no ?? a.rank) - (b.backup_no ?? b.rank))) {
    const s = w.slot ?? 0; if (by.has(s) || w.status === 'skipped') continue; by.set(s, w);
  }
  return [...by.values()];
}

/** Total retail value: a prize goes to each winner per day (times winners), once per prize, or once per winner for the whole giveaway. */
function prizeTotal(x, ds, ps) {
  const n = rules(x.entry_rules), days = Math.max(1, (ds || []).length), per = p => p.day_id ? 1 : days;
  return (ps || []).filter(p => p.status !== 'declined').reduce((s, p) => s + Number(p.prize_value || 0) * (n.winners_scope === 'giveaway' ? n.winners : n.winners_scope === 'prize' ? per(p) : per(p) * n.winners), 0);
}
const money = v => v == null || v === '' ? '' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const entr = k => k === 1 ? 'entry' : 'entries';
const list = a => a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1];

/** Official rules, written from every setting. x: the giveaway; ds: its days; ps: partners; host: {name, instagram, rep}. */
function rulesText(x, ds, ps, host) {
  ps = (ps || []).filter(p => p.status !== 'declined'); ds = (ds || []).slice().sort((a, b) => a.day_no - b.day_no);
  const n = rules(x.entry_rules), B = n.bonuses;
  const hostName = host?.rep ? host.rep + ' with ' + (host?.name || '') : host?.name || '';
  const sponsors = [hostName, ...ps.map(p => p.name)].filter((v, i, a) => v && a.indexOf(v) === i);
  const d0 = ds[0], dN = ds[ds.length - 1], tz = x.timezone === 'America/Chicago' ? 'CT' : x.timezone === 'America/New_York' ? 'ET' : (x.timezone || '');
  const when = d => d ? new Date(d).toLocaleString('en-US', { timeZone: x.timezone || 'America/Chicago', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(/[\u202f\u00a0]/g, ' ') + ' ' + tz : '[date]';
  const total = prizeTotal(x, ds, ps);
  const elig = x.eligibility === 'us' ? `legal residents of the 50 United States and the District of Columbia who are ${x.min_age} or older` : `people ${x.min_age} or older (or the age of majority where they live, if older), where giveaways like this are allowed by law`;
  const prizes = ds.map(d => { const dp = ps.filter(p => !p.day_id || p.day_id === d.id); return `${ds.length > 1 ? `Day ${d.day_no} (${d.title}): ` : ''}${dp.map(p => `${p.prize || 'a prize'} from ${p.name}${p.prize_value ? ` (approximate retail value ${money(p.prize_value)})` : ''}`).join('; ') || '[prize]'}.`; }).join('\n');

  // How to enter
  const enter = [];
  if (n.require_comment) {
    const tagReq = n.tags_required ? `tag at least ${n.tags_required} friend${n.tags_required === 1 ? '' : 's'} in a comment` : 'leave a comment';
    const postWord = ds.length > 1 ? (n.posts === 'every' ? `on every day's post (a draw counts only people who entered each day so far)` : n.posts === 'any' ? `on any post in this giveaway (a comment on one post counts toward every draw)` : `on that day's post`) : 'on the post';
    enter.push(`To enter, ${tagReq} ${postWord}.`);
  } else enter.push('A comment is not required to enter: each bonus entry method below is its own way to enter.');
  if (n.tag_mode === 'per_tag') enter.push(`Each ${n.unique_tags ? 'different ' : ''}friend tagged counts as one entry${n.unique_tags ? ' (tagging the same friend again does not add entries)' : ''}${n.max_tags_comment ? `, counting up to ${n.max_tags_comment} tags per comment` : ''}${n.max_tags ? `, up to ${n.max_tags} entries per person from tags` : ''}.`);
  else if (n.tag_mode === 'per_comment') enter.push(`Each comment that meets the requirement counts as one entry${n.max_comments ? `, up to ${n.max_comments} comments per person` : ''}.`);
  else enter.push('Each person gets one entry for commenting, no matter how many comments or tags.');
  if (n.tag_mode !== 'per_comment' && n.max_comments) enter.push(`Only a person's first ${n.max_comments} qualifying comments count.`);
  enter.push('Tags of the host, the partner brands, or yourself do not count.');
  const bon = [];
  if (B.story.on) bon.push(`sharing the post to your Instagram story and tagging the host, then uploading a screenshot on the bonus page linked from the post (the host checks each one): ${B.story.worth} bonus ${entr(B.story.worth)}${B.story.cap > B.story.worth ? `, up to ${B.story.cap} per person` : ''}`);
  if (B.save.on) bon.push(`saving the post${B.save.proof === 'honor' ? ' and telling us on the bonus page' : ', then uploading a screenshot on the bonus page'}: ${B.save.worth} bonus ${entr(B.save.worth)}${B.save.cap > B.save.worth ? `, up to ${B.save.cap} per person` : ''}`);
  if (B.repost.on) bon.push(`reposting the post${B.repost.proof === 'honor' ? ' and telling us on the bonus page' : ', then uploading a screenshot on the bonus page'}: ${B.repost.worth} bonus ${entr(B.repost.worth)}${B.repost.cap > B.repost.worth ? `, up to ${B.repost.cap} per person` : ''}`);
  if (B.email.on) bon.push(`entering your email on the entry page linked from the post: ${B.email.worth} bonus ${entr(B.email.worth)} (agreeing to marketing emails is separate and not required)`);
  if (B.referral.on) bon.push(`sharing your personal link from the entry page: ${B.referral.worth} bonus ${entr(B.referral.worth)} for each friend who enters through it, up to ${B.referral.cap} per person`);
  const howSteps = x.how_to_enter ? x.how_to_enter.replace(/\n+/g, ' ').trim() + ' ' : '';
  const follow = n.follow === 'all' ? `follow ${host?.rep ? 'the host' : host?.name || 'the host'} and every partner brand on Instagram` : n.follow === 'host' ? `follow ${host?.rep ? 'the host' : host?.name || 'the host'} on Instagram` : '';

  // Winners
  const scopeWord = n.winners_scope === 'prize' ? 'one winner for each prize' : n.winners_scope === 'giveaway' ? `${n.winners} winner${n.winners === 1 ? '' : 's'} for the whole giveaway${ds.length > 1 ? ', drawn once after the last day closes, from entries on every day combined' : ''}` : `${n.winners} winner${n.winners === 1 ? '' : 's'}${ds.length > 1 ? ' for each day' : ''}`;
  const pick = `Within 3 days after entries close, ${scopeWord} ${n.winners === 1 && n.winners_scope !== 'prize' ? 'is' : 'are'} drawn at random from all eligible entries, weighted by the number of entries, by a computer draw with a recorded seed that anyone can check on the results page.${n.backups ? ` ${n.backups} backup${n.backups === 1 ? '' : 's'} for each winner ${n.backups === 1 ? 'is' : 'are'} drawn in order at the same time.` : ''}${ds.length > 1 && n.one_win && n.winners_scope !== 'giveaway' ? ' A person can win only once in this giveaway; someone who already won is left out of later draws.' : ''} Odds of winning depend on the number of eligible entries received.`;

  return `OFFICIAL RULES: ${String(x.title || '').toUpperCase()}

NO PURCHASE NECESSARY TO ENTER OR WIN. A PURCHASE WILL NOT INCREASE YOUR CHANCES OF WINNING. VOID WHERE PROHIBITED.

1. Sponsors. ${sponsors.join(', ')} (together, the "Sponsors"). This giveaway is in no way sponsored, endorsed, administered by, or associated with Instagram or Meta. By entering, you release Instagram and Meta from all liability.

2. Who can enter. Open to ${elig}. Employees of the Sponsors and their immediate families and households are not eligible.${n.exclude.length ? ' Accounts run by the Sponsors are not eligible.' : ''}

3. Dates. ${ds.length > 1 ? `Each day has its own entries. Day 1 opens ${when(d0?.opens_at)}; the last day closes ${when(dN?.closes_at)}. Each day's post states its own entry deadline.` : `Entries open ${when(d0?.opens_at)} and close ${when(d0?.closes_at)}.`} Our clock is the official clock.

4. How to enter. ${howSteps}${enter.join(' ')}${bon.length ? ` Bonus entries: ${bon.length < 2 ? bon[0] : bon.slice(0, -1).join('; ') + '; and ' + bon[bon.length - 1]}. Bonus entries count only before the entry deadline${n.require_comment ? ', and only for people who also entered with a comment' : ''}.` : ''} Entries from fake, duplicate, or automated accounts, and comments after the deadline, are void. We may check email entries and referrals for repeats from one person, device, or network, and leave those out. Your Instagram account must be public so we can see your entry.

5. Prizes. ${prizes}
Total approximate retail value of all prizes: ${money(total) || '[value]'}. ${ps.some(p => p.prize_options) ? 'Where a prize comes in sizes or colors, the winner picks, while supplies last. ' : ''}No cash or other substitution except by the Sponsor that provides the prize, which may substitute a prize of equal or greater value. Each prize is provided and shipped by the Sponsor named with it.

6. Winner selection. ${pick}

7. Winner notification. The winner is announced on Instagram and contacted by direct message from the host's official account, or with a private claim link from The Collabist by email or in the app. We will never ask for payment or passwords. The winner must send their details within ${n.claim_hours} hours${follow ? `, and must ${follow}` : ''}${n.require_like ? `${follow ? ',' : ''} and have liked the post` : ''}${follow || n.require_like ? ' (checked after the draw)' : ''}; otherwise the prize goes to the next backup${n.auto_next ? ', who is offered the prize right away' : ''}. Prizes ship to ${x.eligibility === 'us' ? 'U.S. addresses only' : 'the winner\'s address; the winner pays any customs duties'}.

8. Taxes. The winner is responsible for any taxes on the prize. A winner of prizes worth $600 or more in a year from one Sponsor may be asked for tax information.

9. General. By entering you agree to these rules. The Sponsors may disqualify anyone who tampers with entries or breaks these rules, and may cancel or change the giveaway if it can't run as planned. By accepting a prize, the winner agrees the Sponsors may share their Instagram handle as the winner, except where prohibited.

10. Privacy. Winner details are used only to deliver the prize and are shared only with the Sponsor that ships it. Email entries are used as described on the entry page. Bonus screenshots are seen only by the host and are deleted after the giveaway.

11. Winner list. For the winner's Instagram handle, message ${host?.rep ? 'the host' : '@' + clean(host?.instagram || '')} within 30 days after the giveaway ends, or see the results page.`;
}

/** Just the "How to enter" part of the rules, for the results page. */
function entryText(x, ds, ps, host) { const m = rulesText(x, ds, ps, host).match(/4\. How to enter\. ([\s\S]*?)\n\n5\./); return m ? m[1].trim() : ''; }

/** A short code anyone can recompute from the saved seed and entry list: SHA-256 of "seed:handle:entries,...", first 8 hex, XXXX-XXXX. */
async function verifyCode(seed, pool) {
  const txt = String(seed) + ':' + (pool || []).map(([u, e]) => u + ':' + e).join(',');
  const c = (root.crypto && root.crypto.subtle) || (typeof require === 'function' ? require('crypto').webcrypto.subtle : null);
  const buf = await c.digest('SHA-256', new TextEncoder().encode(txt));
  const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 8).toUpperCase();
  return hex.slice(0, 4) + '-' + hex.slice(4);
}

const GWR = { rules, toSaved, countComments, entries, explain, plan, slotOf, current, rulesText, entryText, prizeTotal, verifyCode, clean, BONUS_KINDS, KIND_LABEL };
if (typeof module === 'object' && module.exports) module.exports = GWR; else root.GWR = GWR;
})(typeof window !== 'undefined' ? window : globalThis);
