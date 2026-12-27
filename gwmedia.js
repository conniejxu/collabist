/* The Collabist: giveaway results downloads, shared by the dashboard (giveaways.js) and the results page (gw.html).
   Results card (PNG and a one-page PDF), entries spreadsheet (CSV), and the drawing video (9:16, about 12 seconds,
   canvas + MediaRecorder). Drawn with plain shapes and text in the brand colors, no AI images. The app makes the same
   files natively (Collabist/GiveawayMedia.swift). */
(function (root) {
'use strict';
const C = { red: '#6a0d12', deep: '#4e0a0e', ivory: '#fcf6f1', blush: '#ecc9cb', pink: '#f5e1e2', mute: '#c9a9a9' };
const SERIF = '"Instrument Serif", Georgia, serif', SANS = '-apple-system, "SF Pro Text", Inter, Helvetica, Arial, sans-serif';
const at = u => '@' + String(u || '').replace(/^@/, '');
const when = v => v ? new Date(v).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

function wrap(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  // No stragglers: pull a word down so the last line isn't one word alone.
  if (lines.length > 1 && !lines[lines.length - 1].includes(' ')) { const prev = lines[lines.length - 2].split(' '); if (prev.length > 2) { lines[lines.length - 1] = prev.pop() + ' ' + lines[lines.length - 1]; lines[lines.length - 2] = prev.join(' '); } }
  return lines;
}
function text(ctx, s, x, y, { size = 40, font = SANS, weight = 400, color = C.ivory, align = 'left', maxW = 940, lh = 1.15, italic = false } = {}) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'top';
  const lines = wrap(ctx, s, maxW); lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * lh)); return y + lines.length * size * lh;
}
function mark(ctx, x, y, s) { // the two-ring Collabist mark, simplified
  ctx.save(); ctx.lineWidth = s * 0.12; ctx.strokeStyle = C.ivory; ctx.beginPath(); ctx.arc(x + s * 0.38, y + s * 0.5, s * 0.25, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = C.blush; ctx.beginPath(); ctx.arc(x + s * 0.62, y + s * 0.5, s * 0.25, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}

/** The results card, 1080 x 1350. d: {title, host, prizes[], winners:[{label, username, backups[]}], entrants, entries, drawn_at, code, link}. */
function card(d) {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; const ctx = cv.getContext('2d');
  ctx.fillStyle = C.red; ctx.fillRect(0, 0, 1080, 1350);
  mark(ctx, 70, 64, 56); text(ctx, 'The Collabist', 140, 76, { size: 34, font: SERIF });
  let y = text(ctx, 'Giveaway results', 70, 170, { size: 30, color: C.blush, weight: 600 });
  y = text(ctx, d.title, 70, y + 10, { size: 84, font: SERIF, maxW: 940, lh: 1.02 });
  y = text(ctx, 'Hosted by ' + d.host, 70, y + 14, { size: 32, color: C.pink });
  if (d.prizes?.length) y = text(ctx, d.prizes.join(' · '), 70, y + 14, { size: 30, color: C.pink, maxW: 940 });
  y += 40; ctx.fillStyle = 'rgba(252,246,241,.10)'; const boxTop = y;
  const rows = (d.winners || []).slice(0, 6);
  const boxH = 70 + rows.length * 112; ctx.beginPath(); ctx.roundRect(60, boxTop, 960, boxH, 36); ctx.fill();
  y = boxTop + 34;
  for (const w of rows) {
    text(ctx, w.label, 100, y, { size: 26, color: C.blush, weight: 600 });
    text(ctx, at(w.username), 100, y + 32, { size: 50, font: SERIF });
    if (w.backups?.length) text(ctx, 'Backups: ' + w.backups.map(at).join(', '), 1000, y + 2, { size: 24, color: C.pink, align: 'right', maxW: 480 });
    y += 112;
  }
  y = boxTop + boxH + 44;
  const kp = [[String(d.entrants ?? ''), 'entrants'], [String(d.entries ?? ''), 'entries'], [d.code || '', 'verify code']];
  kp.forEach(([v, l], i) => { const x = 70 + i * 320; text(ctx, v, x, y, { size: 56, font: SERIF }); text(ctx, l, x, y + 64, { size: 26, color: C.blush }); });
  text(ctx, 'Drawn ' + when(d.drawn_at) + '. Weighted random draw with a saved seed. Anyone can re-run it on the results page.', 70, 1180, { size: 24, color: C.pink, maxW: 940 });
  text(ctx, d.link || '', 70, 1262, { size: 24, color: C.ivory, weight: 600, maxW: 940 });
  return cv;
}
const blob = (cv, type, q) => new Promise(r => cv.toBlob(r, type, q));
const png = d => blob(card(d), 'image/png');

/** One-page PDF holding the card as a JPEG (no library: a tiny hand-written PDF). */
async function pdf(d) {
  const jpg = new Uint8Array(await (await blob(card(d), 'image/jpeg', 0.92)).arrayBuffer());
  const W = 576, H = 720, enc = s => new TextEncoder().encode(s), parts = [], offs = []; let len = 0;
  const push = b => { parts.push(b); len += b.length; };
  const obj = (n, body, stream) => { offs[n] = len; push(enc(`${n} 0 obj\n${body}\n`)); if (stream) { push(enc('stream\n')); push(stream); push(enc('\nendstream\n')); } push(enc('endobj\n')); };
  push(enc('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, `<< /Type /XObject /Subtype /Image /Width 1080 /Height 1350 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  const content = enc(`q ${W} 0 0 ${H} 0 0 cm /Im1 Do Q`);
  obj(5, `<< /Length ${content.length} >>`, content);
  const xref = len; let x = 'xref\n0 6\n0000000000 65535 f \n'; for (let i = 1; i <= 5; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  push(enc(x + `trailer\n<< /Size 6 /Root 1 0 R /Info << /Title (${String(d.title).replace(/[()\\]/g, '')} results) /Producer (The Collabist) >> >>\nstartxref\n${xref}\n%%EOF\n`));
  return new Blob(parts, { type: 'application/pdf' });
}

/** Entries spreadsheet. rows: gw_results entrants (or giveaway_entries rows), n: GWR.rules(...). */
function csv(rows, n) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['username', 'entries', 'tags', 'comments', 'story', 'save', 'repost', 'email', 'referral', 'host_bonus', 'excluded', 'why'];
  const lines = [head.join(',')].concat(rows.map(r => { const x = r.extra || {}; return [r.username, r.entries, r.tags, r.comments, x.story || (r.story_share ? 1 : 0), x.save || 0, x.repost || 0, x.email || (r.email ? 1 : 0), x.referral || 0, r.bonus || 0, r.excluded || '', root.GWR ? root.GWR.explain(r, n) : ''].map(q).join(','); }));
  return new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' });
}

/** The drawing video: 1080 x 1920, 12 seconds. Handles roll fast then slow, the winner is revealed, then the results link. */
function videoType() {
  const ok = t => root.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t);
  return ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(ok) || '';
}
function frame(ctx, t, d, names) {
  const W = 1080, H = 1920; ctx.fillStyle = C.red; ctx.fillRect(0, 0, W, H);
  mark(ctx, 70, 90, 60); text(ctx, 'The Collabist', 146, 104, { size: 36, font: SERIF });
  const a = Math.min(1, t / 0.8);
  ctx.globalAlpha = a; let y = text(ctx, d.title, 540, 300, { size: 92, font: SERIF, align: 'center', maxW: 940, lh: 1.02 });
  text(ctx, 'Hosted by ' + d.host, 540, y + 20, { size: 34, color: C.pink, align: 'center' }); ctx.globalAlpha = 1;
  const winner = d.winners?.[0]?.username || '';
  if (t >= 1.5 && t < 8) { // the roll: fast at first, slowing toward 8 s, landing on the winner
    const p = (t - 1.5) / 6.5, ease = 1 - Math.pow(1 - p, 3), steps = 60, i = Math.floor(ease * steps);
    const name = i >= steps - 1 ? winner : names[(i * 7 + 3) % names.length];
    ctx.fillStyle = 'rgba(252,246,241,.10)'; ctx.beginPath(); ctx.roundRect(90, 820, 900, 220, 48); ctx.fill();
    text(ctx, at(name), 540, 870, { size: 86, font: SERIF, align: 'center', maxW: 860 });
    text(ctx, d.entrants + ' entrants · ' + d.entries + ' entries', 540, 1100, { size: 32, color: C.blush, align: 'center' });
  }
  if (t >= 8) { // the reveal
    const s = Math.min(1, (t - 8) / 0.6), r = 0.85 + 0.15 * s;
    text(ctx, d.winners?.length > 1 ? 'And the winners are' : 'And the winner is', 540, 700, { size: 40, color: C.blush, align: 'center', weight: 600 });
    ctx.save(); ctx.translate(540, 900); ctx.scale(r, r); ctx.globalAlpha = s; text(ctx, at(winner), 0, -60, { size: 120, font: SERIF, align: 'center', maxW: 900 }); ctx.restore(); ctx.globalAlpha = 1;
    let yy = 1060; for (const w of (d.winners || []).slice(1, 5)) { text(ctx, w.label + ': ' + at(w.username), 540, yy, { size: 44, font: SERIF, align: 'center', color: C.pink }); yy += 64; }
    const b = d.winners?.[0]?.backups; if (b?.length && t >= 9) text(ctx, 'Backups: ' + b.map(at).join(', '), 540, yy + 20, { size: 30, color: C.blush, align: 'center', maxW: 900 });
    // a few confetti dots in the brand blush, placed by a fixed pattern
    for (let k = 0; k < 40; k++) { const fx = (k * 263) % W, fy = ((k * 457) % 600) + 300 + (t - 8) * 120 * ((k % 5) + 1) / 3; ctx.fillStyle = k % 2 ? C.blush : C.pink; ctx.fillRect(fx, fy % H, 14, 26); }
  }
  if (t >= 10.5) {
    const s = Math.min(1, (t - 10.5) / 0.5); ctx.globalAlpha = s; ctx.fillStyle = C.deep; ctx.fillRect(0, 1450, W, 470);
    text(ctx, 'Check the draw yourself', 540, 1510, { size: 40, align: 'center', weight: 600 });
    text(ctx, d.link || '', 540, 1580, { size: 30, align: 'center', color: C.blush, maxW: 980 });
    text(ctx, 'Verify code ' + (d.code || ''), 540, 1700, { size: 44, align: 'center', font: SERIF }); ctx.globalAlpha = 1;
  }
}
async function video(d, onProgress) {
  const type = videoType(); if (!type) throw new Error('This browser can\'t record video. Try Chrome, Edge, or Safari.');
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const ctx = cv.getContext('2d');
  const names = (d.handles || []).filter(Boolean); if (!names.length) names.push(d.winners?.[0]?.username || 'entrant');
  const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 }), chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(r => { rec.onstop = r; });
  const total = 12, fps = 30; frame(ctx, 0, d, names); rec.start(250);
  const t0 = performance.now();
  await new Promise(res => { const tick = () => { const t = (performance.now() - t0) / 1000; frame(ctx, Math.min(t, total), d, names); onProgress?.(Math.min(1, t / total)); if (t >= total) return res(); setTimeout(tick, 1000 / fps); }; tick(); });
  rec.stop(); await done;
  return new Blob(chunks, { type: type.split(';')[0] });
}
function download(b, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
const slug = s => String(s || 'giveaway').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '') || 'giveaway';

/** Card and video data from gw_results for one day (index i). link: the results page; code: GWR.verifyCode. */
function fromResults(res, i, link, code) {
  const day = res.days[i], ws = (day.winners || []).filter(w => w.status !== 'skipped').sort((a, b) => a.slot - b.slot || a.backup_no - b.backup_no);
  const slots = [...new Set(ws.map(w => w.slot))], ps = (res.partners || []).filter(p => !p.day_id || p.day_id === day.id);
  const prizeOf = id => { const p = (res.partners || []).find(x => x.id === id); return p ? (p.prize ? p.prize + ' from ' + p.name : p.name) : ''; };
  const winners = slots.map((s, k) => { const list = ws.filter(w => w.slot === s); const w = list[0];
    return { username: w.username, label: w.prize_partner_id ? prizeOf(w.prize_partner_id) : slots.length > 1 ? 'Winner ' + (k + 1) : 'Winner', backups: list.slice(1).map(x => x.username) }; });
  return { title: res.title + (res.days.length > 1 ? ': ' + day.title : ''), host: res.host, prizes: ps.map(p => p.prize ? p.prize + ' from ' + p.name : p.name).slice(0, 4),
    winners, entrants: day.draw?.entrants ?? 0, entries: day.draw?.entries ?? 0, drawn_at: day.draw?.drawn_at, code, link, handles: (day.draw?.pool || []).map(([u]) => u).slice(0, 400) };
}

root.GWM = { fromResults, card, png, pdf, csv, video, videoType, download, slug, frame };
})(window);
