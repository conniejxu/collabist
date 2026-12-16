/* The Collabist: brand email kit.
   One renderer for brand emails to reps, shared by the dashboard (live preview, email.js) and the
   collabist-email Edge Function (the real send), so what a brand sees is what reps get.
   A design is { style, blocks }: style is the look (colors, fonts, corners, layout, logo), blocks are the
   content in order. render(design, ctx) returns { html, text } for one recipient.
   Everything a brand types is escaped; links must be https or mailto; images must be https.
   Works in the browser (window.CBEmail) and in Deno (globalThis.CBEmail). */
(function (root) {
'use strict';

// ------------------------------------------------------------------ fonts
// Web fonts load in Apple Mail, iOS Mail, and most phone apps; Gmail and Outlook use the fallback,
// so every stack ends in a serif or sans that keeps the same mood.
const FONTS = {
  'instrument':  { label: 'Instrument Serif', css: 'Instrument+Serif:ital@0;1', stack: "'Instrument Serif',Georgia,'Times New Roman',serif", kind: 'serif' },
  'playfair':    { label: 'Playfair Display', css: 'Playfair+Display:ital,wght@0,400;0,600;1,400', stack: "'Playfair Display',Georgia,serif", kind: 'serif' },
  'cormorant':   { label: 'Cormorant Garamond', css: 'Cormorant+Garamond:ital,wght@0,500;0,600;1,500', stack: "'Cormorant Garamond',Garamond,Georgia,serif", kind: 'serif' },
  'dmserif':     { label: 'DM Serif Display', css: 'DM+Serif+Display:ital@0;1', stack: "'DM Serif Display',Georgia,serif", kind: 'serif' },
  'fraunces':    { label: 'Fraunces', css: 'Fraunces:ital,opsz,wght@0,9..144,400;1,9..144,400', stack: "Fraunces,Georgia,serif", kind: 'serif' },
  'bodoni':      { label: 'Bodoni Moda', css: 'Bodoni+Moda:ital,opsz,wght@0,6..96,400;1,6..96,400', stack: "'Bodoni Moda',Didot,'Bodoni 72',Georgia,serif", kind: 'serif' },
  'cardo':       { label: 'Cardo', css: 'Cardo:ital,wght@0,400;0,700;1,400', stack: "Cardo,Georgia,serif", kind: 'serif' },
  'lora':        { label: 'Lora', css: 'Lora:ital,wght@0,400;0,600;1,400', stack: "Lora,Georgia,serif", kind: 'serif' },
  'inter':       { label: 'Inter', css: 'Inter:wght@400;500;600', stack: "Inter,-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif", kind: 'sans' },
  'dmsans':      { label: 'DM Sans', css: 'DM+Sans:ital,wght@0,400;0,500;0,600;1,400', stack: "'DM Sans',-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif", kind: 'sans' },
  'worksans':    { label: 'Work Sans', css: 'Work+Sans:wght@400;500;600', stack: "'Work Sans',-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif", kind: 'sans' },
  'montserrat':  { label: 'Montserrat', css: 'Montserrat:wght@400;500;600', stack: "Montserrat,-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif", kind: 'sans' },
  'pinyon':      { label: 'Pinyon Script', css: 'Pinyon+Script', stack: "'Pinyon Script','Snell Roundhand','Apple Chancery',cursive", kind: 'script' },
};
const HEADING_FONTS = ['instrument', 'playfair', 'cormorant', 'dmserif', 'fraunces', 'bodoni', 'cardo', 'lora', 'inter', 'dmsans', 'montserrat'];
const BODY_FONTS = ['inter', 'dmsans', 'worksans', 'lora', 'cardo', 'cormorant'];
const font = k => (FONTS[k] || FONTS.inter).stack;

// ------------------------------------------------------------------ looks
// Palettes: each is a complete set, so swapping one never leaves a clash.
const PALETTES = [
  { key: 'wine',  label: 'Ivory and wine', bg: '#f6efe9', card: '#fffdfb', text: '#3a1e1e', muted: '#8e7272', accent: '#6a0d12', button: '#6a0d12', buttonText: '#fffdfb', line: '#eee1db', tint: '#f7e6e7', band: '#5a0b10', bandText: '#fcf6f1' },
  { key: 'blush', label: 'Blush', bg: '#fbefee', card: '#fffaf9', text: '#4a2c2f', muted: '#9a7b7e', accent: '#b0566a', button: '#2f1d20', buttonText: '#fffaf9', line: '#f1dcdc', tint: '#f9e3e5', band: '#f3d3d6', bandText: '#4a2c2f' },
  { key: 'sage',  label: 'Sage', bg: '#eef1ea', card: '#fbfcf8', text: '#2c3328', muted: '#76806f', accent: '#4c5d43', button: '#3c4a35', buttonText: '#fbfcf8', line: '#dfe5d8', tint: '#e4eadd', band: '#3c4a35', bandText: '#f1f4ec' },
  { key: 'noir',  label: 'Noir', bg: '#efece7', card: '#ffffff', text: '#1d1b19', muted: '#7a756e', accent: '#1d1b19', button: '#1d1b19', buttonText: '#ffffff', line: '#e4e0d9', tint: '#f3f0ea', band: '#1d1b19', bandText: '#f6f3ee' },
  { key: 'sand',  label: 'Sand and espresso', bg: '#f3ebe0', card: '#fffcf7', text: '#3b2c22', muted: '#8f7b6b', accent: '#7a5232', button: '#3b2c22', buttonText: '#fffcf7', line: '#eadfd1', tint: '#f1e5d5', band: '#e9dac6', bandText: '#3b2c22' },
  { key: 'lilac', label: 'Lilac', bg: '#f1edf6', card: '#fdfcff', text: '#2f2838', muted: '#857c90', accent: '#6b4f8a', button: '#2f2838', buttonText: '#fdfcff', line: '#e5dfee', tint: '#ebe4f4', band: '#6b4f8a', bandText: '#f7f3fb' },
  { key: 'butter', label: 'Butter', bg: '#f8f2dc', card: '#fffdf4', text: '#33301f', muted: '#8a8468', accent: '#8a6d12', button: '#33301f', buttonText: '#fffdf4', line: '#ece4c4', tint: '#f4ebc8', band: '#33301f', bandText: '#fbf6e2' },
  { key: 'navy',  label: 'Navy and cream', bg: '#f4f1ea', card: '#fffefb', text: '#1f2a3a', muted: '#76808e', accent: '#1f3352', button: '#1f3352', buttonText: '#fffefb', line: '#e5e1d7', tint: '#e9edf3', band: '#1f3352', bandText: '#f4f1ea' },
];
const COLOR_KEYS = [['bg', 'Background'], ['card', 'Card'], ['text', 'Text'], ['muted', 'Soft text'], ['accent', 'Headings and links'], ['button', 'Button'], ['buttonText', 'Button text'], ['line', 'Lines'], ['tint', 'Highlight boxes'], ['band', 'Color band'], ['bandText', 'Text on band']];
const DEFAULT_STYLE = Object.assign({}, PALETTES[0], { palette: 'wine', headingFont: 'instrument', bodyFont: 'inter', radius: 'soft', layout: 'card', align: 'center', logo: '', logoWidth: 120, size: 'm' });
const RADII = { square: [0, 0], soft: [14, 10], round: [26, 999] };

// ------------------------------------------------------------------ helpers
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isColor = c => /^#[0-9a-f]{6}$/i.test(String(c || ''));
const okUrl = u => { u = String(u || '').trim(); return /^https:\/\/[^\s"'<>]+$/i.test(u) || /^mailto:[^\s"'<>]+$/i.test(u) ? u : ''; };
const okImg = u => { u = String(u || '').trim(); return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
const MERGE = [
  ['first_name', 'First name', 'Maya'], ['last_initial', 'Last initial', 'R'], ['brand', 'Brand name', 'Your brand'], ['code', 'Discount code', 'MAYA15'],
  ['link', 'Referral link', 'https://shop.example.com/maya'], ['points', 'Points', '640'], ['tier', 'Tier', 'Insider'], ['dog_name', 'Dog name', 'Biscuit'],
  ['handle', 'Their Instagram', '@maya.and.biscuit'], ['brand_handle', 'Brand Instagram', '@yourbrand'], ['app_link', 'App link', 'https://thecollabist.app/app'], ['email', 'Their email', 'maya@example.com'],
  ['email_link', 'Change-email link', 'https://thecollabist.app/invite.html?t=test&a=email'],
];
const SAMPLE = Object.fromEntries(MERGE.map(m => [m[0], m[2]]));
// {{first_name}} or {{first_name|there}} (text after | is used when the value is empty).
function mergeText(s, vars) {
  return String(s == null ? '' : s).replace(/\{\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}\}/g, (m, k, d) => {
    const v = vars && vars[k] != null && String(vars[k]).trim() !== '' ? String(vars[k]) : (d != null ? d.trim() : '');
    return v;
  });
}
// Light formatting a brand can type: **bold**, *italic*, [words](https://link), blank line = new paragraph.
function inline(s, st, vars) {
  let t = esc(mergeText(s, vars));
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => { const u = okUrl(url.replace(/&amp;/g, '&')); return u ? `<a href="${esc(u)}" style="color:${st.accent};text-decoration:underline">${label}</a>` : label; });
  t = t.replace(/\*\*([^*]+)\*\*/g, '<b style="font-weight:600">$1</b>').replace(/\*([^*]+)\*/g, '<i style="font-style:italic">$1</i>');
  return t.replace(/\n/g, '<br>');
}
// No stragglers: the last two words of a line of copy stay together.
// No stragglers: glue the last word to the one before it (and the one before that when the tail is short).
// Long last words like emails stay free so they can take their own line. Only spaces outside tags are touched.
const keep = html => {
  html = String(html).replace(/The Collabist/g, 'The&nbsp;Collabist');
  const sp = []; let inTag = false;
  for (let i = 0; i < html.length; i++) { const ch = html[i]; if (ch === '<') inTag = true; else if (ch === '>') inTag = false; else if (ch === ' ' && !inTag) sp.push(i); }
  if (!sp.length) return html;
  const txt = (a, b) => html.slice(a, b).replace(/<[^>]*>|&nbsp;/g, ' ').trim();
  const n = sp.length, last = txt(sp[n - 1] + 1, html.length);
  if (last.length > 14) return html;
  const glue = [sp[n - 1]];
  if (n >= 3 && txt(sp[n - 2] + 1, sp[n - 1]).length + last.length < 12) glue.push(sp[n - 2]);
  for (const i of glue) html = html.slice(0, i) + '&nbsp;' + html.slice(i + 1);
  return html;
};
const paras = (s, st, vars, css) => String(s || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
  .map((p, i, a) => `<p style="margin:0 0 ${i === a.length - 1 ? 0 : 14}px;${css}">${keep(inline(p, st, vars))}</p>`).join('');
const plain = (s, vars) => mergeText(s, vars).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1');

function look(style) {
  const st = Object.assign({}, DEFAULT_STYLE, style || {});
  for (const [k] of COLOR_KEYS) if (!isColor(st[k])) st[k] = DEFAULT_STYLE[k];
  if (!FONTS[st.headingFont]) st.headingFont = DEFAULT_STYLE.headingFont;
  if (!FONTS[st.bodyFont]) st.bodyFont = DEFAULT_STYLE.bodyFont;
  if (!RADII[st.radius]) st.radius = 'soft';
  if (!['card', 'full'].includes(st.layout)) st.layout = 'card';
  if (!['left', 'center'].includes(st.align)) st.align = 'center';
  st.logoWidth = Math.max(40, Math.min(240, Number(st.logoWidth) || 120));
  st.H = font(st.headingFont); st.B = font(st.bodyFont);
  st.r = RADII[st.radius][0]; st.br = RADII[st.radius][1];
  st.scale = st.size === 's' ? 0.93 : st.size === 'l' ? 1.08 : 1;
  st.headingSerif = FONTS[st.headingFont].kind !== 'sans';
  return st;
}
const px = (st, n) => Math.round(n * st.scale);
const row = (inner, pad = '0 40px', extra = '') => `<tr><td class="px" style="padding:${pad};${extra}">${inner}</td></tr>`;

// ------------------------------------------------------------------ blocks
// Each block: [label, defaults, render(b, st, vars, ctx) -> html rows, text(b, vars) -> plain text]
const BLOCKS = {
  masthead: ['Logo and name', { name: '{{brand}}', tagline: '', look: 'plain' }, (b, st, v) => {
    const band = b.look === 'band', fg = band ? st.bandText : st.accent, al = st.align;
    const logo = okImg(st.logo);
    const mark = logo ? `<img src="${esc(logo)}" width="${st.logoWidth}" alt="${esc(mergeText(b.name, v))}" style="display:inline-block;width:${st.logoWidth}px;max-width:100%;height:auto;border:0">`
      : `<span style="font:400 ${px(st, 26)}px/1.1 ${st.H};color:${fg};letter-spacing:${st.headingSerif ? '0' : '.14em'};${st.headingSerif ? '' : 'text-transform:uppercase;font-size:' + px(st, 15) + 'px;font-weight:600'}">${inline(b.name || '{{brand}}', st, v)}</span>`;
    const tag = b.tagline ? `<div style="margin-top:8px;font:500 11px/1.4 ${st.B};letter-spacing:.16em;text-transform:uppercase;color:${band ? st.bandText : st.muted};opacity:${band ? .8 : 1}">${esc(mergeText(b.tagline, v))}</div>` : '';
    return row(`<div style="text-align:${al}">${mark}${tag}</div>`, band ? '30px 40px 28px' : '34px 40px 6px', band ? `background-color:${st.band}` : '');
  }, (b, v) => mergeText(b.name || '{{brand}}', v).toUpperCase()],

  hero: ['Big image', { src: '', alt: '', link: '', edge: true }, (b, st, v, ctx) => {
    const src = okImg(b.src); if (!src) return ctx.preview ? row(placeholder(st, 'Add an image'), b.edge ? '18px 0 0' : '18px 40px 0') : '';
    const img = `<img src="${esc(src)}" alt="${esc(mergeText(b.alt, v))}" width="${b.edge ? 600 : 520}" style="display:block;width:100%;height:auto;border:0;${b.edge ? '' : 'border-radius:' + st.r + 'px'}">`;
    const l = okUrl(mergeText(b.link, v));
    return row(l ? `<a href="${esc(l)}">${img}</a>` : img, b.edge ? '18px 0 0' : '18px 40px 0', '');
  }, () => ''],

  heading: ['Headline', { eyebrow: '', text: 'A headline with *style*', size: 'l', align: '' }, (b, st, v) => {
    const al = b.align || st.align, sz = { xl: 46, l: 36, m: 28, s: 22 }[b.size] || 36;
    const f = st.headingSerif ? `400 ${px(st, sz)}px/1.08 ${st.H}` : `600 ${px(st, sz * .78)}px/1.15 ${st.H}`;
    const eb = b.eyebrow ? `<div style="margin:0 0 12px;font:600 11px/1.4 ${st.B};letter-spacing:.18em;text-transform:uppercase;color:${st.muted}">${esc(mergeText(b.eyebrow, v))}</div>` : '';
    return row(`<div style="text-align:${al}">${eb}<h1 style="margin:0;font:${f};color:${st.accent};letter-spacing:${st.headingSerif ? '-.01em' : '-.005em'}">${keep(inline(b.text, st, v))}</h1></div>`, '30px 40px 0');
  }, (b, v) => [b.eyebrow && mergeText(b.eyebrow, v).toUpperCase(), plain(b.text, v)].filter(Boolean).join('\n')],

  text: ['Paragraph', { text: 'Write something warm here.', align: '' }, (b, st, v) => {
    const al = b.align || st.align;
    return row(`<div style="text-align:${al}">${paras(b.text, st, v, `font:400 ${px(st, 16)}px/1.65 ${st.B};color:${st.text}`)}</div>`, '18px 40px 0');
  }, (b, v) => plain(b.text, v)],

  button: ['Button', { label: 'Open the app', url: '{{app_link}}', look: 'solid', align: '' }, (b, st, v) => {
    const u = okUrl(mergeText(b.url, v)) || '#', al = b.align || st.align, out = b.look === 'outline';
    const css = `display:inline-block;padding:15px 30px;border-radius:${st.br}px;font:600 ${px(st, 15)}px/1 ${st.B};letter-spacing:.02em;text-decoration:none;` +
      (out ? `color:${st.button};border:1.5px solid ${st.button};background-color:transparent` : `color:${st.buttonText};background-color:${st.button};border:1.5px solid ${st.button}`);
    // Button color sits on the cell too (bgcolor), so clients that strip CSS backgrounds still show a filled button.
    const fill = out ? '' : ` bgcolor="${st.button}"`, cell = out ? '' : `background-color:${st.button};`;
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="${al}" style="text-align:${al}">` +
      `<table role="presentation" cellpadding="0" cellspacing="0"${al === 'center' ? ' align="center" style="margin:0 auto"' : ''}><tr><td align="center"${fill} style="${cell}border-radius:${st.br}px">` +
      `<a href="${esc(u)}" style="${css}">${esc(mergeText(b.label, v))}</a></td></tr></table></td></tr></table>`, '26px 40px 4px');
  }, (b, v) => `${mergeText(b.label, v)}: ${mergeText(b.url, v)}`],

  image: ['Image', { src: '', alt: '', link: '', caption: '' }, (b, st, v, ctx) => {
    const src = okImg(b.src); if (!src) return ctx.preview ? row(placeholder(st, 'Add an image'), '22px 40px 0') : '';
    const img = `<img src="${esc(src)}" alt="${esc(mergeText(b.alt, v))}" width="520" style="display:block;width:100%;height:auto;border:0;border-radius:${st.r}px">`;
    const l = okUrl(mergeText(b.link, v));
    const cap = b.caption ? `<div style="margin-top:10px;font:italic 400 ${px(st, 14)}px/1.5 ${st.B};color:${st.muted};text-align:${st.align}">${esc(mergeText(b.caption, v))}</div>` : '';
    return row((l ? `<a href="${esc(l)}">${img}</a>` : img) + cap, '22px 40px 0');
  }, (b, v) => b.caption ? mergeText(b.caption, v) : ''],

  gallery: ['Image row', { items: [{ src: '', caption: '', link: '' }, { src: '', caption: '', link: '' }] }, (b, st, v, ctx) => {
    const items = (b.items || []).slice(0, 3).filter(i => okImg(i.src) || ctx.preview);
    if (!items.length) return '';
    const w = Math.floor(100 / items.length);
    const cell = (i, n) => { const src = okImg(i.src), l = okUrl(mergeText(i.link, v));
      const img = src ? `<img src="${esc(src)}" alt="${esc(mergeText(i.caption, v))}" width="${Math.floor(520 / items.length)}" style="display:block;width:100%;height:auto;border:0;border-radius:${st.r}px">` : placeholder(st, 'Image', 150);
      return `<td class="stack" width="${w}%" valign="top" style="padding:0 ${n < items.length - 1 ? 6 : 0}px 0 ${n ? 6 : 0}px">${l ? `<a href="${esc(l)}">${img}</a>` : img}${i.caption ? `<div style="margin-top:8px;font:500 ${px(st, 13)}px/1.4 ${st.B};color:${st.text};text-align:center">${esc(mergeText(i.caption, v))}</div>` : ''}</td>`; };
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${items.map(cell).join('')}</tr></table>`, '22px 40px 0');
  }, (b, v) => (b.items || []).map(i => mergeText(i.caption, v)).filter(Boolean).join(' · ')],

  stats: ['Numbers', { items: [{ value: '150', label: 'points' }, { value: 'Dec 20', label: 'due' }, { value: '10', label: 'spots' }] }, (b, st, v) => {
    const items = (b.items || []).slice(0, 3); if (!items.length) return '';
    const w = Math.floor(100 / items.length);
    const cell = (i, n) => `<td class="stack" width="${w}%" align="center" valign="top" style="padding:18px 8px;${n ? `border-left:1px solid ${st.line};` : ''}">
      <div style="font:400 ${px(st, st.headingSerif ? 38 : 30)}px/1 ${st.H};color:${st.accent};${st.headingSerif ? '' : 'font-weight:600;'}">${esc(mergeText(i.value, v))}</div>
      <div style="margin-top:8px;font:600 11px/1.3 ${st.B};letter-spacing:.14em;text-transform:uppercase;color:${st.muted}">${esc(mergeText(i.label, v))}</div></td>`;
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${st.line};border-bottom:1px solid ${st.line}"><tr>${items.map(cell).join('')}</tr></table>`, '26px 40px 0');
  }, (b, v) => (b.items || []).map(i => `${mergeText(i.value, v)} ${mergeText(i.label, v)}`).join(' · ')],

  steps: ['Numbered steps', { title: '', items: [{ title: 'First', text: 'What to do first.' }, { title: 'Then', text: 'What comes next.' }] }, (b, st, v) => {
    const items = (b.items || []).slice(0, 6);
    const head = b.title ? `<div style="margin:0 0 6px;font:600 11px/1.4 ${st.B};letter-spacing:.18em;text-transform:uppercase;color:${st.muted};text-align:${st.align}">${esc(mergeText(b.title, v))}</div>` : '';
    const li = (i, n) => `<tr><td width="44" valign="top" style="padding:14px 0 0"><div style="width:32px;height:32px;line-height:32px;border-radius:${Math.min(st.br, 16)}px;background-color:${st.tint};color:${st.accent};text-align:center;font:400 ${st.headingSerif ? 19 : 14}px/32px ${st.H};${st.headingSerif ? '' : 'font-weight:600;'}">${n + 1}</div></td>
      <td valign="top" style="padding:14px 0 0;text-align:left;word-break:break-word;overflow-wrap:anywhere"><div style="font:600 ${px(st, 15)}px/1.4 ${st.B};color:${st.text}">${keep(inline(i.title, st, v)).replace(/(^|>)([^<]*)/g, (m, g, t) => g + t.replace(/(\w)@(\w)/g, '$1@<wbr>$2'))}</div>${i.text ? `<div style="margin-top:3px;font:400 ${px(st, 15)}px/1.55 ${st.B};color:${st.muted}">${keep(inline(i.text, st, v))}</div>` : ''}</td></tr>`;
    return row(`${head}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(li).join('')}</table>`, '24px 40px 0');
  }, (b, v) => [b.title && mergeText(b.title, v).toUpperCase(), ...(b.items || []).map((i, n) => `${n + 1}. ${plain(i.title, v)}${i.text ? ': ' + plain(i.text, v) : ''}`)].filter(Boolean).join('\n')],

  rows: ['List with values', { title: '', items: [{ left: 'Maya R.', right: '640 pts' }, { left: 'Ana P.', right: '520 pts' }] }, (b, st, v) => {
    const items = (b.items || []).slice(0, 12);
    const head = b.title ? `<div style="margin:0 0 4px;font:600 11px/1.4 ${st.B};letter-spacing:.18em;text-transform:uppercase;color:${st.muted};text-align:${st.align}">${esc(mergeText(b.title, v))}</div>` : '';
    const tr = (i, n) => `<tr><td style="padding:12px 0;${n ? `border-top:1px solid ${st.line};` : ''}font:500 ${px(st, 15)}px/1.4 ${st.B};color:${st.text};text-align:left">${inline(i.left, st, v)}</td><td align="right" style="padding:12px 0;${n ? `border-top:1px solid ${st.line};` : ''}font:400 ${px(st, 15)}px/1.4 ${st.B};color:${st.muted};text-align:right;white-space:nowrap">${inline(i.right, st, v)}</td></tr>`;
    return row(`${head}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(tr).join('')}</table>`, '24px 40px 0');
  }, (b, v) => [b.title && mergeText(b.title, v).toUpperCase(), ...(b.items || []).map(i => `${plain(i.left, v)}: ${plain(i.right, v)}`)].filter(Boolean).join('\n')],

  callout: ['Highlight box', { label: 'Good to know', text: 'Something worth a second look.' }, (b, st, v) => {
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background-color:${st.tint};border-radius:${st.r}px;padding:20px 24px;text-align:${st.align}">
      ${b.label ? `<div style="margin:0 0 6px;font:600 11px/1.4 ${st.B};letter-spacing:.16em;text-transform:uppercase;color:${st.accent}">${esc(mergeText(b.label, v))}</div>` : ''}
      ${paras(b.text, st, v, `font:400 ${px(st, 15)}px/1.6 ${st.B};color:${st.text}`)}</td></tr></table>`, '24px 40px 0');
  }, (b, v) => [b.label && mergeText(b.label, v).toUpperCase(), plain(b.text, v)].filter(Boolean).join('\n')],

  quote: ['Quote', { text: 'A line worth framing.', by: '' }, (b, st, v) => {
    return row(`<div style="text-align:${st.align}"><div style="font:${st.headingSerif ? 'italic 400' : '500'} ${px(st, st.headingSerif ? 26 : 20)}px/1.3 ${st.H};color:${st.accent}">${keep('“' + inline(b.text, st, v) + '”')}</div>
      ${b.by ? `<div style="margin-top:12px;font:600 11px/1.4 ${st.B};letter-spacing:.16em;text-transform:uppercase;color:${st.muted}">${esc(mergeText(b.by, v))}</div>` : ''}</div>`, '30px 48px 0');
  }, (b, v) => `"${plain(b.text, v)}"${b.by ? ' ' + mergeText(b.by, v) : ''}`],

  event: ['Date card', { month: 'Dec', day: '14', title: 'Launch day', details: '10 AM ET · on Instagram' }, (b, st, v) => {
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${st.line};border-radius:${st.r}px;border-collapse:separate"><tr>
      <td width="112" align="center" valign="middle" style="background-color:${st.band};border-radius:${st.r}px 0 0 ${st.r}px;padding:22px 10px">
        <div style="font:600 11px/1 ${st.B};letter-spacing:.2em;text-transform:uppercase;color:${st.bandText}">${esc(mergeText(b.month, v))}</div>
        <div style="margin-top:8px;font:400 46px/1 ${st.H};color:${st.bandText}">${esc(mergeText(b.day, v))}</div></td>
      <td valign="middle" style="padding:20px 24px;text-align:left"><div style="font:${st.headingSerif ? `400 ${px(st, 25)}px/1.15` : `600 ${px(st, 18)}px/1.3`} ${st.H};color:${st.accent}">${keep(inline(b.title, st, v))}</div>
        ${b.details ? `<div style="margin-top:6px;font:400 ${px(st, 14)}px/1.5 ${st.B};color:${st.muted}">${inline(b.details, st, v)}</div>` : ''}</td></tr></table>`, '26px 40px 0');
  }, (b, v) => `${mergeText(b.month, v)} ${mergeText(b.day, v)}: ${plain(b.title, v)}${b.details ? ' (' + plain(b.details, v) + ')' : ''}`],

  code: ['Discount code', { label: 'Your code', code: '{{code}}', note: 'Share it with your followers.' }, (b, st, v) => {
    const c = mergeText(b.code, v); if (!c.trim()) return '';
    const cs = c.length > 12 ? Math.max(13, Math.round(24 * 12 / c.length)) : 26, ls = c.length > 12 ? '.06em' : '.12em';
    // Centered three ways (align attr, margin:auto, full width) so Apple Mail, Gmail, and Outlook all keep it in the middle.
    return row(`<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:0 auto;border-collapse:separate"><tr><td align="center" style="border:1.5px dashed ${st.accent};border-radius:${st.r}px;padding:22px 20px;text-align:center">
      <div style="font:600 11px/1.4 ${st.B};letter-spacing:.18em;text-transform:uppercase;color:${st.muted}">${esc(mergeText(b.label, v))}</div>
      <div style="margin:10px 0 0;font:600 ${px(st, cs)}px/1.1 ${st.B};letter-spacing:${ls};color:${st.accent};word-break:break-all">${esc(c)}</div>
      ${b.note ? `<div style="margin-top:10px;font:400 ${px(st, 14)}px/1.5 ${st.B};color:${st.muted}">${keep(inline(b.note, st, v))}</div>` : ''}</td></tr></table>`, '26px 40px 0');
  }, (b, v) => `${mergeText(b.label, v)}: ${mergeText(b.code, v)}`],

  divider: ['Divider', { look: 'line' }, (b, st) => {
    if (b.look === 'ornament') return row(`<div style="text-align:center;font:400 16px/1 ${st.H};color:${st.accent};letter-spacing:.6em;padding-left:.6em">✦ ✦ ✦</div>`, '28px 40px 0');
    if (b.look === 'short') return row(`<div style="text-align:${st.align}"><span style="display:inline-block;width:48px;height:2px;background-color:${st.accent};vertical-align:middle"></span></div>`, '28px 40px 0');
    return row(`<div style="height:1px;line-height:1px;background-color:${st.line}">&nbsp;</div>`, '28px 40px 0');
  }, () => ''],

  spacer: ['Space', { size: 24 }, b => `<tr><td style="height:${Math.max(4, Math.min(96, Number(b.size) || 24))}px;line-height:1px;font-size:1px">&nbsp;</td></tr>`, () => ''],

  signoff: ['Sign-off', { text: 'With love,', name: 'The {{brand}} team', role: '', script: true }, (b, st, v) => {
    const al = st.align;
    const nm = b.script ? `<div style="margin-top:4px;font:400 ${px(st, 34)}px/1.15 ${FONTS.pinyon.stack};color:${st.accent}">${esc(mergeText(b.name, v))}</div>`
      : `<div style="margin-top:4px;font:600 ${px(st, 15)}px/1.4 ${st.B};color:${st.text}">${esc(mergeText(b.name, v))}</div>`;
    return row(`<div style="text-align:${al}"><div style="font:400 ${px(st, 15)}px/1.5 ${st.B};color:${st.muted}">${esc(mergeText(b.text, v))}</div>${nm}${b.role ? `<div style="font:400 13px/1.5 ${st.B};color:${st.muted}">${esc(mergeText(b.role, v))}</div>` : ''}</div>`, '30px 40px 0');
  }, (b, v) => `${mergeText(b.text, v)}\n${mergeText(b.name, v)}${b.role ? '\n' + mergeText(b.role, v) : ''}`],

  social: ['Social links', { instagram: '', tiktok: '', website: '' }, (b, st) => {
    const ln = [['Instagram', b.instagram ? 'https://instagram.com/' + String(b.instagram).replace(/^@/, '').replace(/[^\w.]/g, '') : ''], ['TikTok', b.tiktok ? 'https://tiktok.com/@' + String(b.tiktok).replace(/^@/, '').replace(/[^\w.]/g, '') : ''], ['Website', okUrl(b.website)]].filter(x => x[1]);
    if (!ln.length) return '';
    return row(`<div style="text-align:${st.align};font:600 12px/1.4 ${st.B};letter-spacing:.14em;text-transform:uppercase">${ln.map(([l, u]) => `<a href="${esc(u)}" style="color:${st.accent};text-decoration:none">${l}</a>`).join(`<span style="color:${st.line}">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`)}</div>`, '28px 40px 0');
  }, b => [b.instagram && 'Instagram: @' + String(b.instagram).replace(/^@/, ''), b.tiktok && 'TikTok: @' + String(b.tiktok).replace(/^@/, ''), b.website].filter(Boolean).join('\n')],
  answers: ['Not now buttons', { text: 'Not up for it right now? No hard feelings.\nJust let us know.', pass: 'Not this season', defer: 'Ask me next season' }, (b, st, v, ctx) => {
    const pl = okUrl(v.pass_link) || (ctx.preview ? '#' : ''), dl = okUrl(v.defer_link) || (ctx.preview ? '#' : '');
    if (!pl && !dl) return '';
    const btn = (u, l) => `<a href="${esc(u)}" style="display:inline-block;margin:4px 5px;padding:10px 18px;border-radius:${st.br}px;border:1px solid ${st.line};background-color:${st.card};color:${st.text};font:500 ${px(st, 14)}px/1 ${st.B};text-decoration:none">${esc(mergeText(l, v))}</a>`;
    return row(`<div style="text-align:center">${b.text ? `<div style="margin:0 0 10px;font:400 ${px(st, 14)}px/1.55 ${st.B};color:${st.muted}">${keep(inline(b.text, st, v))}</div>` : ''}${pl ? btn(pl, b.pass) : ''}${dl ? btn(dl, b.defer) : ''}</div>`, '28px 40px 0');
  }, (b, v) => v.pass_link ? `${plain(b.text, v)}\n${mergeText(b.pass, v)}: ${v.pass_link}\n${mergeText(b.defer, v)}: ${v.defer_link}` : ''],
};
const BLOCK_ORDER = ['masthead', 'heading', 'text', 'button', 'hero', 'image', 'gallery', 'stats', 'steps', 'rows', 'callout', 'quote', 'event', 'code', 'divider', 'spacer', 'signoff', 'social', 'answers'];
function placeholder(st, label, h = 240) {
  return `<div style="height:${h}px;border-radius:${st.r}px;background-color:${st.tint};border:1px dashed ${st.muted};color:${st.muted};font:500 13px/${h}px ${st.B};text-align:center">${esc(label)}</div>`;
}

// ------------------------------------------------------------------ the whole email
function render(design, ctx) {
  ctx = ctx || {};
  const v = Object.assign({}, ctx.vars || {});
  const st = look(design && design.style);
  const blocks = (design && Array.isArray(design.blocks) ? design.blocks : []).slice(0, 60);
  // Preview only: data-cb marks what each style control changes, so an editor can point at it. Sent HTML never has these.
  const mark = (h, b, i) => !ctx.preview || !h ? h : h.replace(/^<tr/, `<tr data-cb="block-${i}" data-cb-type="${esc(b.type)}"`)
    .replace(/<h1 /g, '<h1 data-cb="heading" ').replace(/<p /g, '<p data-cb="body" ').replace(/<img /g, '<img data-cb="image" ')
    .replace(/<a ([^>]*style="[^"]*background-color:)/g, '<a data-cb="button" $1').replace(/<a (?!data-cb)/g, '<a data-cb="link" ');
  const body = blocks.map((b, i) => { const def = BLOCKS[b && b.type]; if (!def) return ''; try { return mark(def[2](Object.assign({}, def[1], b), st, v, ctx), b, i); } catch (e) { return ''; } }).join('');
  const full = st.layout === 'full';
  const fonts = [...new Set([st.headingFont, st.bodyFont, blocks.some(b => b && b.type === 'signoff' && b.script !== false) ? 'pinyon' : null].filter(Boolean))].map(k => FONTS[k].css);
  const fontLink = fonts.length ? `<link href="https://fonts.googleapis.com/css2?${fonts.map(f => 'family=' + f).join('&')}&display=swap" rel="stylesheet">` : '';
  const addr = String(ctx.address || '').trim();
  const reason = ctx.reason || `You're getting this because you're part of the\n${v.brand || 'brand'} rep team on The Collabist.`;
  const unsub = ctx.unsubscribeUrl || '#';
  const foot = `<tr><td class="px" style="padding:30px 40px 36px;text-align:center;font:400 12px/1.6 ${st.B};color:${st.muted}">
    ${String(reason).split('\n').map(l => keep(esc(l))).join('<br>')}<br><a href="${esc(unsub)}" style="color:${st.muted};text-decoration:underline">Unsubscribe from ${esc(v.brand || 'these')} emails</a>${addr ? `<br>${esc(v.brand || '')}${v.brand ? ' · ' : ''}${esc(addr)}` : ''}
    <div style="margin-top:14px;font:400 11px/1.4 ${st.B};color:${st.muted};opacity:.8">Sent with The Collabist</div></td></tr>`;
  const pre = ctx.preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(mergeText(ctx.preheader, v))}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>` : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(mergeText(ctx.subject || '', v))}</title>${fontLink}
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}a{text-decoration-thickness:1px;text-underline-offset:2px}img{-ms-interpolation-mode:bicubic}
@media (max-width:620px){.px{padding-left:24px!important;padding-right:24px!important}.stack{display:block!important;width:100%!important;padding:0 0 12px!important;border-left:0!important}.outer{padding:0!important}.card{border-radius:0!important;border-left:0!important;border-right:0!important}h1{font-size:90%}}</style></head>
<body${ctx.preview ? ' data-cb="bg"' : ''} style="margin:0;padding:0;background-color:${st.bg}">${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${st.bg}"><tr><td class="outer" align="center" style="padding:${full ? '0' : '28px 14px'}">
<!--[if mso]><table role="presentation" align="center" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<div style="max-width:600px;margin:0 auto">
<table role="presentation" class="card"${ctx.preview ? ' data-cb="card"' : ''} align="center" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:0 auto;background-color:${full ? st.bg : st.card};${full ? '' : `border:1px solid ${st.line};border-radius:${st.r}px;`}overflow:hidden;border-collapse:separate">
${body}<tr><td style="height:40px;line-height:1px;font-size:1px">&nbsp;</td></tr></table>
<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:0 auto">${foot}</table>
</div>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  const text = blocks.map(b => { const def = BLOCKS[b && b.type]; if (!def) return ''; try { return def[3](Object.assign({}, def[1], b), v); } catch (e) { return ''; } }).filter(Boolean).join('\n\n')
    + `\n\n---\n${reason}\nUnsubscribe: ${unsub}${addr ? '\n' + (v.brand ? v.brand + ', ' : '') + addr : ''}\n`;
  return { html, text };
}

// ------------------------------------------------------------------ starter templates
// Ready to send as is: each has its own look (palette, fonts, layout) and copy that reads well with no edits.
// A brand kit (logo, colors, fonts) can be laid over any of them.
const P = k => { const p = PALETTES.find(x => x.key === k); const o = Object.assign({}, p, { palette: k }); delete o.key; delete o.label; return o; };
const TEMPLATES = [
  { key: 'welcome', name: 'Welcome to the team', blurb: 'Editorial and warm, with first steps and their code', subject: 'Welcome to the {{brand}} team, {{first_name}}', preheader: 'Your code, your first steps, and what happens next.',
    style: Object.assign(P('wine'), { headingFont: 'instrument', bodyFont: 'inter', radius: 'soft', layout: 'card', align: 'center' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: 'Rep team', look: 'plain' },
      { type: 'divider', look: 'ornament' },
      { type: 'heading', eyebrow: 'You’re in', text: 'Welcome to the *team*, {{first_name|friend}}', size: 'xl' },
      { type: 'text', text: 'We’re so glad you’re here. You’ll get early looks at new pieces, gifts to try, and rewards for every post that features us. Here’s how to get going.' },
      { type: 'steps', title: 'Your first week', items: [
        { title: 'Open The Collabist', text: 'Sign in with this email to see your challenges, points, and gifts.' },
        { title: 'Claim your welcome gift', text: 'Pick your sizes and confirm your address in the app.' },
        { title: 'Share your intro post', text: 'Tag us and add #ad so your followers know you’re part of the team.' }] },
      { type: 'code', label: 'Your code', code: '{{code}}', note: 'Every order with your code earns you points.' },
      { type: 'button', label: 'Open The Collabist', url: '{{app_link}}' },
      { type: 'signoff', text: 'So happy to have you,', name: 'The {{brand}} team', script: true },
    ] },
  { key: 'challenge', name: 'New challenge', blurb: 'Bold color band with the points, date, and spots up front', subject: 'New challenge: {{first_name}}, this one’s for you', preheader: 'Points, the due date, and how to enter.',
    style: Object.assign(P('noir'), { headingFont: 'bodoni', bodyFont: 'dmsans', radius: 'square', layout: 'card', align: 'left' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: 'New challenge', look: 'band' },
      { type: 'heading', eyebrow: 'Open now', text: 'Show us your *cozy* corner', size: 'xl', align: 'left' },
      { type: 'text', text: 'Style your favorite piece where your pup curls up most. A reel or a carousel both count, and the warmest light wins hearts.' },
      { type: 'stats', items: [{ value: '150', label: 'Points' }, { value: 'Dec 20', label: 'Due' }, { value: '10', label: 'Spots' }] },
      { type: 'callout', label: 'How to enter', text: 'Post, tag us, and submit the link in the app. We’ll approve it within a day.' },
      { type: 'button', label: 'Join the challenge', url: '{{app_link}}', align: 'left' },
      { type: 'social', instagram: '', tiktok: '', website: '' },
    ] },
  { key: 'recap', name: 'Monthly recap', blurb: 'Your team’s month in numbers, with the leaderboard', subject: 'Your {{brand}} month, at a glance', preheader: 'What the team made happen, and who led the way.',
    style: Object.assign(P('sage'), { headingFont: 'fraunces', bodyFont: 'inter', radius: 'round', layout: 'card', align: 'center' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: 'Monthly recap', look: 'plain' },
      { type: 'heading', eyebrow: 'This month', text: 'Look what *you* made happen', size: 'l' },
      { type: 'stats', items: [{ value: '48', label: 'Posts' }, { value: '126K', label: 'Reach' }, { value: '$3.2K', label: 'Sales' }] },
      { type: 'text', text: 'Every story, reel, and tag adds up. Thank you for showing up for us, {{first_name|friend}}. You have **{{points}} points** so far this season.' },
      { type: 'rows', title: 'Top of the leaderboard', items: [{ left: 'Maya R.', right: '640 pts' }, { left: 'Ana P.', right: '520 pts' }, { left: 'Jules K.', right: '470 pts' }] },
      { type: 'quote', text: 'The best part of every week is seeing your posts come in.', by: 'The {{brand}} team' },
      { type: 'button', label: 'See your standing', url: '{{app_link}}', look: 'outline' },
    ] },
  { key: 'brief', name: 'Launch brief', blurb: 'Clear and structured: the date, what to post, and the details', subject: 'Launch brief: everything you need for launch day', preheader: 'The date, what to post, and the hashtags.',
    style: Object.assign(P('navy'), { headingFont: 'playfair', bodyFont: 'worksans', radius: 'soft', layout: 'card', align: 'left' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: 'Launch brief', look: 'band' },
      { type: 'heading', eyebrow: 'For the team', text: 'Launch day is *almost* here', size: 'l', align: 'left' },
      { type: 'event', month: 'Dec', day: '15', title: 'The new collection goes live', details: '10 AM ET · post anytime that day' },
      { type: 'steps', title: 'What to post', items: [
        { title: 'One reel or carousel', text: 'Show the piece on your pup, in natural light.' },
        { title: 'Two stories', text: 'One teaser the day before, one link sticker on launch day.' },
        { title: 'Your code in the caption', text: 'Followers save with {{code}}, and you earn points.' }] },
      { type: 'callout', label: 'Tags and hashtags', text: 'Tag {{brand_handle|us}} and add #ad to every post and story.' },
      { type: 'text', text: 'Questions before launch? Just reply to this email and we’ll get back to you.' },
      { type: 'button', label: 'Open the brief in the app', url: '{{app_link}}', align: 'left' },
    ] },
  { key: 'gift', name: 'A gift is on its way', blurb: 'Soft and personal, with room for a product photo', subject: '{{first_name}}, something’s on its way', preheader: 'A little thank you from all of us.',
    style: Object.assign(P('blush'), { headingFont: 'cormorant', bodyFont: 'dmsans', radius: 'round', layout: 'card', align: 'center' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: '', look: 'plain' },
      { type: 'heading', eyebrow: 'A little thank you', text: 'Something’s *on its way*', size: 'xl' },
      { type: 'image', src: '', alt: '', caption: '' },
      { type: 'text', text: 'We picked this one with {{dog_name|your pup}} in mind. Keep an eye on your inbox for tracking, and when it lands, we’d love to see the unboxing.' },
      { type: 'callout', label: 'When it arrives', text: 'Share an unboxing story within two days and tag us. It counts toward your points.' },
      { type: 'button', label: 'See your gift', url: '{{app_link}}' },
      { type: 'signoff', text: 'With love,', name: 'The {{brand}} team', script: true },
    ] },
  { key: 'event', name: 'You’re invited', blurb: 'An invitation with a date card front and center', subject: 'You’re invited: save the date', preheader: 'Details inside. We hope you can make it.',
    style: Object.assign(P('lilac'), { headingFont: 'dmserif', bodyFont: 'inter', radius: 'soft', layout: 'full', align: 'center' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: 'An invitation', look: 'band' },
      { type: 'heading', eyebrow: 'Save the date', text: 'Come *celebrate* with us', size: 'xl' },
      { type: 'text', text: 'An evening with the team, a first look at what’s next, and plenty of time for photos. Pups very welcome.' },
      { type: 'event', month: 'Jan', day: '10', title: 'Team meetup', details: '4 to 6 PM · details in the app' },
      { type: 'button', label: 'Count me in', url: '{{app_link}}' },
      { type: 'divider', look: 'short' },
      { type: 'text', text: 'Can’t make it? Reply and let us know. We’ll save you a gift.' },
    ] },
  { key: 'note', name: 'A quick note', blurb: 'A simple letter from you, minimal and personal', subject: 'A quick note from {{brand}}', preheader: 'Just a few words from us.',
    style: Object.assign(P('sand'), { headingFont: 'cardo', bodyFont: 'cardo', radius: 'square', layout: 'full', align: 'left', size: 'l' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: '', look: 'plain' },
      { type: 'divider', look: 'short' },
      { type: 'text', text: 'Hi {{first_name|there}},\n\nWrite your note here. Keep it short and warm, the way you’d text a friend.\n\nWe read every reply, so feel free to write back.' },
      { type: 'signoff', text: 'Talk soon,', name: 'The {{brand}} team', script: true },
    ] },
  { key: 'thanks', name: 'Thank you', blurb: 'A big, celebratory thank you with their points', subject: 'Thank you, {{first_name}}', preheader: 'You’ve earned this.',
    style: Object.assign(P('butter'), { headingFont: 'playfair', bodyFont: 'dmsans', radius: 'round', layout: 'card', align: 'center' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: '', look: 'plain' },
      { type: 'divider', look: 'ornament' },
      { type: 'heading', eyebrow: 'From all of us', text: 'Thank you, *{{first_name|friend}}*', size: 'xl' },
      { type: 'stats', items: [{ value: '{{points}}', label: 'Points this season' }, { value: '{{tier}}', label: 'Your tier' }] },
      { type: 'text', text: 'Your posts brought new faces to our little corner of the internet. We noticed, and we’re so grateful.' },
      { type: 'button', label: 'See your rewards', url: '{{app_link}}' },
      { type: 'signoff', text: 'With gratitude,', name: 'The {{brand}} team', script: true },
    ] },
  { key: 'nudge', name: 'Nudge to sign in', blurb: 'For invited reps who haven’t joined: how to sign in, with a polite way to pass', invite: true,
    subject: '{{first_name}}, your spot on the {{brand}} team is waiting', preheader: 'Three quick steps to sign in, and your code is ready.',
    style: Object.assign(P('wine'), { headingFont: 'instrument', bodyFont: 'inter', radius: 'round', layout: 'card', align: 'center' }),
    blocks: [
      { type: 'masthead', name: '{{brand}}', tagline: '', look: 'plain' },
      { type: 'heading', eyebrow: 'A friendly nudge', text: 'Your spot is *saved*, {{first_name|friend}}', size: 'l' },
      { type: 'text', text: 'We’d love to have you on the team this season. Signing in takes about a minute, and everything is ready for you.' },
      { type: 'steps', title: 'How to sign in', items: [
        { title: 'Get The Collabist on your iPhone', text: 'It’s free for reps. Tap the button below.' },
        { title: 'Sign in with {{email}}', text: 'Use this exact email and we’ll match you to your spot. You’ll get a short code to type in. Want to use a different email? [Change it here]({{email_link}}).' },
        { title: 'You’re on the team', text: 'Your challenges, gifts, and points show up right away. You can also customize your code and link in Rewards.' }] },
      { type: 'code', label: 'Your code is ready', code: '{{code}}', note: 'It works the moment you sign in.' },
      { type: 'button', label: 'Get The Collabist', url: '{{app_link}}' },
      { type: 'answers', text: 'Not up for it right now? No hard feelings.\nJust let us know.', pass: 'Not this season', defer: 'Ask me next season' },
    ] },
];
const clone = o => JSON.parse(JSON.stringify(o));
// A brand kit only carries what the brand set, so a template keeps its own look for the rest.
const KIT_KEYS = ['logo', 'logoWidth', 'headingFont', 'bodyFont', 'radius', 'palette', ...COLOR_KEYS.map(c => c[0])];
function fromTemplate(key, kit) {
  const t = TEMPLATES.find(x => x.key === key) || TEMPLATES[0];
  const style = Object.assign({}, t.style);
  if (kit) for (const k of KIT_KEYS) if (kit[k] != null && kit[k] !== '') style[k] = kit[k];
  return { template: t.key, subject: t.subject, preheader: t.preheader, design: { style, blocks: clone(t.blocks) } };
}
function newBlock(type) { const d = BLOCKS[type]; return d ? Object.assign({ type }, clone(d[1])) : null; }

root.CBEmail = { FONTS, HEADING_FONTS, BODY_FONTS, PALETTES, COLOR_KEYS, DEFAULT_STYLE, BLOCKS, BLOCK_ORDER, MERGE, SAMPLE, TEMPLATES, KIT_KEYS,
  render, fromTemplate, newBlock, mergeText, look, esc, okUrl, okImg };
})(typeof window !== 'undefined' ? window : globalThis);
