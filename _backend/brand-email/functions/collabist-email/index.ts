// @ts-nocheck
// BUILT FILE: edit src.ts and the website's email-kit.js, then run build.sh.
// ---- email-kit.js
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
const keep = html => html.replace(/ ([^ <>]+)$/, '&nbsp;$1');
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
    return row(`<div style="text-align:${al}">${mark}${tag}</div>`, band ? '30px 40px 28px' : '34px 40px 6px', band ? `background:${st.band}` : '');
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
      (out ? `color:${st.button};border:1.5px solid ${st.button};background:transparent` : `color:${st.buttonText};background:${st.button};border:1.5px solid ${st.button}`);
    return row(`<div style="text-align:${al}"><a href="${esc(u)}" style="${css}">${esc(mergeText(b.label, v))}</a></div>`, '26px 40px 4px');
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
    const li = (i, n) => `<tr><td width="44" valign="top" style="padding:14px 0 0"><div style="width:32px;height:32px;line-height:32px;border-radius:${Math.min(st.br, 16)}px;background:${st.tint};color:${st.accent};text-align:center;font:400 ${st.headingSerif ? 19 : 14}px/32px ${st.H};${st.headingSerif ? '' : 'font-weight:600;'}">${n + 1}</div></td>
      <td valign="top" style="padding:14px 0 0;text-align:left"><div style="font:600 ${px(st, 15)}px/1.4 ${st.B};color:${st.text}">${keep(inline(i.title, st, v))}</div>${i.text ? `<div style="margin-top:3px;font:400 ${px(st, 15)}px/1.55 ${st.B};color:${st.muted}">${keep(inline(i.text, st, v))}</div>` : ''}</td></tr>`;
    return row(`${head}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(li).join('')}</table>`, '24px 40px 0');
  }, (b, v) => [b.title && mergeText(b.title, v).toUpperCase(), ...(b.items || []).map((i, n) => `${n + 1}. ${plain(i.title, v)}${i.text ? ': ' + plain(i.text, v) : ''}`)].filter(Boolean).join('\n')],

  rows: ['List with values', { title: '', items: [{ left: 'Maya R.', right: '640 pts' }, { left: 'Ana P.', right: '520 pts' }] }, (b, st, v) => {
    const items = (b.items || []).slice(0, 12);
    const head = b.title ? `<div style="margin:0 0 4px;font:600 11px/1.4 ${st.B};letter-spacing:.18em;text-transform:uppercase;color:${st.muted};text-align:${st.align}">${esc(mergeText(b.title, v))}</div>` : '';
    const tr = (i, n) => `<tr><td style="padding:12px 0;${n ? `border-top:1px solid ${st.line};` : ''}font:500 ${px(st, 15)}px/1.4 ${st.B};color:${st.text};text-align:left">${inline(i.left, st, v)}</td><td align="right" style="padding:12px 0;${n ? `border-top:1px solid ${st.line};` : ''}font:400 ${px(st, 15)}px/1.4 ${st.B};color:${st.muted};text-align:right;white-space:nowrap">${inline(i.right, st, v)}</td></tr>`;
    return row(`${head}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(tr).join('')}</table>`, '24px 40px 0');
  }, (b, v) => [b.title && mergeText(b.title, v).toUpperCase(), ...(b.items || []).map(i => `${plain(i.left, v)}: ${plain(i.right, v)}`)].filter(Boolean).join('\n')],

  callout: ['Highlight box', { label: 'Good to know', text: 'Something worth a second look.' }, (b, st, v) => {
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:${st.tint};border-radius:${st.r}px;padding:20px 24px;text-align:${st.align}">
      ${b.label ? `<div style="margin:0 0 6px;font:600 11px/1.4 ${st.B};letter-spacing:.16em;text-transform:uppercase;color:${st.accent}">${esc(mergeText(b.label, v))}</div>` : ''}
      ${paras(b.text, st, v, `font:400 ${px(st, 15)}px/1.6 ${st.B};color:${st.text}`)}</td></tr></table>`, '24px 40px 0');
  }, (b, v) => [b.label && mergeText(b.label, v).toUpperCase(), plain(b.text, v)].filter(Boolean).join('\n')],

  quote: ['Quote', { text: 'A line worth framing.', by: '' }, (b, st, v) => {
    return row(`<div style="text-align:${st.align}"><div style="font:${st.headingSerif ? 'italic 400' : '500'} ${px(st, st.headingSerif ? 26 : 20)}px/1.3 ${st.H};color:${st.accent}">${keep('“' + inline(b.text, st, v) + '”')}</div>
      ${b.by ? `<div style="margin-top:12px;font:600 11px/1.4 ${st.B};letter-spacing:.16em;text-transform:uppercase;color:${st.muted}">${esc(mergeText(b.by, v))}</div>` : ''}</div>`, '30px 48px 0');
  }, (b, v) => `"${plain(b.text, v)}"${b.by ? ' ' + mergeText(b.by, v) : ''}`],

  event: ['Date card', { month: 'Dec', day: '14', title: 'Launch day', details: '10 AM ET · on Instagram' }, (b, st, v) => {
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${st.line};border-radius:${st.r}px;border-collapse:separate"><tr>
      <td width="112" align="center" valign="middle" style="background:${st.band};border-radius:${st.r}px 0 0 ${st.r}px;padding:22px 10px">
        <div style="font:600 11px/1 ${st.B};letter-spacing:.2em;text-transform:uppercase;color:${st.bandText}">${esc(mergeText(b.month, v))}</div>
        <div style="margin-top:8px;font:400 46px/1 ${st.H};color:${st.bandText}">${esc(mergeText(b.day, v))}</div></td>
      <td valign="middle" style="padding:20px 24px;text-align:left"><div style="font:${st.headingSerif ? `400 ${px(st, 25)}px/1.15` : `600 ${px(st, 18)}px/1.3`} ${st.H};color:${st.accent}">${keep(inline(b.title, st, v))}</div>
        ${b.details ? `<div style="margin-top:6px;font:400 ${px(st, 14)}px/1.5 ${st.B};color:${st.muted}">${inline(b.details, st, v)}</div>` : ''}</td></tr></table>`, '26px 40px 0');
  }, (b, v) => `${mergeText(b.month, v)} ${mergeText(b.day, v)}: ${plain(b.title, v)}${b.details ? ' (' + plain(b.details, v) + ')' : ''}`],

  code: ['Discount code', { label: 'Your code', code: '{{code}}', note: 'Share it with your followers.' }, (b, st, v) => {
    const c = mergeText(b.code, v); if (!c.trim()) return '';
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="border:1.5px dashed ${st.accent};border-radius:${st.r}px;padding:22px 20px">
      <div style="font:600 11px/1.4 ${st.B};letter-spacing:.18em;text-transform:uppercase;color:${st.muted}">${esc(mergeText(b.label, v))}</div>
      <div style="margin:10px 0 0;font:600 ${px(st, 26)}px/1.1 ${st.B};letter-spacing:.12em;color:${st.accent}">${esc(c)}</div>
      ${b.note ? `<div style="margin-top:10px;font:400 ${px(st, 14)}px/1.5 ${st.B};color:${st.muted}">${keep(inline(b.note, st, v))}</div>` : ''}</td></tr></table>`, '26px 40px 0');
  }, (b, v) => `${mergeText(b.label, v)}: ${mergeText(b.code, v)}`],

  divider: ['Divider', { look: 'line' }, (b, st) => {
    if (b.look === 'ornament') return row(`<div style="text-align:center;font:400 16px/1 ${st.H};color:${st.accent};letter-spacing:.6em;padding-left:.6em">✦ ✦ ✦</div>`, '28px 40px 0');
    if (b.look === 'short') return row(`<div style="text-align:${st.align}"><span style="display:inline-block;width:48px;height:2px;background:${st.accent};vertical-align:middle"></span></div>`, '28px 40px 0');
    return row(`<div style="height:1px;line-height:1px;background:${st.line}">&nbsp;</div>`, '28px 40px 0');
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
  answers: ['Not now buttons', { text: 'Not up for it right now? No hard feelings. Just let us know.', pass: 'Not this season', defer: 'Ask me next season' }, (b, st, v, ctx) => {
    const pl = okUrl(v.pass_link) || (ctx.preview ? '#' : ''), dl = okUrl(v.defer_link) || (ctx.preview ? '#' : '');
    if (!pl && !dl) return '';
    const btn = (u, l) => `<a href="${esc(u)}" style="display:inline-block;margin:4px 5px;padding:10px 18px;border-radius:${st.br}px;border:1px solid ${st.line};background:${st.card};color:${st.text};font:500 ${px(st, 14)}px/1 ${st.B};text-decoration:none">${esc(mergeText(l, v))}</a>`;
    return row(`<div style="text-align:center">${b.text ? `<div style="margin:0 0 10px;font:400 ${px(st, 14)}px/1.55 ${st.B};color:${st.muted}">${keep(inline(b.text, st, v))}</div>` : ''}${pl ? btn(pl, b.pass) : ''}${dl ? btn(dl, b.defer) : ''}</div>`, '28px 40px 0');
  }, (b, v) => v.pass_link ? `${plain(b.text, v)}\n${mergeText(b.pass, v)}: ${v.pass_link}\n${mergeText(b.defer, v)}: ${v.defer_link}` : ''],
};
const BLOCK_ORDER = ['masthead', 'heading', 'text', 'button', 'hero', 'image', 'gallery', 'stats', 'steps', 'rows', 'callout', 'quote', 'event', 'code', 'divider', 'spacer', 'signoff', 'social', 'answers'];
function placeholder(st, label, h = 240) {
  return `<div style="height:${h}px;border-radius:${st.r}px;background:${st.tint};border:1px dashed ${st.muted};color:${st.muted};font:500 13px/${h}px ${st.B};text-align:center">${esc(label)}</div>`;
}

// ------------------------------------------------------------------ the whole email
function render(design, ctx) {
  ctx = ctx || {};
  const v = Object.assign({}, ctx.vars || {});
  const st = look(design && design.style);
  const blocks = (design && Array.isArray(design.blocks) ? design.blocks : []).slice(0, 60);
  const body = blocks.map(b => { const def = BLOCKS[b && b.type]; if (!def) return ''; try { return def[2](Object.assign({}, def[1], b), st, v, ctx); } catch (e) { return ''; } }).join('');
  const full = st.layout === 'full';
  const fonts = [...new Set([st.headingFont, st.bodyFont, blocks.some(b => b && b.type === 'signoff' && b.script !== false) ? 'pinyon' : null].filter(Boolean))].map(k => FONTS[k].css);
  const fontLink = fonts.length ? `<link href="https://fonts.googleapis.com/css2?${fonts.map(f => 'family=' + f).join('&')}&display=swap" rel="stylesheet">` : '';
  const addr = String(ctx.address || '').trim();
  const reason = ctx.reason || `You're getting this because you're on the ${v.brand || 'brand'} rep team on The Collabist.`;
  const unsub = ctx.unsubscribeUrl || '#';
  const foot = `<tr><td class="px" style="padding:30px 40px 36px;text-align:center;font:400 12px/1.6 ${st.B};color:${st.muted}">
    ${esc(reason)}<br><a href="${esc(unsub)}" style="color:${st.muted};text-decoration:underline">Unsubscribe from ${esc(v.brand || 'these')} emails</a>${addr ? `<br>${esc(v.brand || '')}${v.brand ? ' · ' : ''}${esc(addr)}` : ''}
    <div style="margin-top:14px;font:400 11px/1.4 ${st.B};color:${st.muted};opacity:.8">Sent with The Collabist</div></td></tr>`;
  const pre = ctx.preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(mergeText(ctx.preheader, v))}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>` : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(mergeText(ctx.subject || '', v))}</title>${fontLink}
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}a{text-decoration-thickness:1px;text-underline-offset:2px}img{-ms-interpolation-mode:bicubic}
@media (max-width:620px){.px{padding-left:24px!important;padding-right:24px!important}.stack{display:block!important;width:100%!important;padding:0 0 12px!important;border-left:0!important}.outer{padding:0!important}.card{border-radius:0!important;border-left:0!important;border-right:0!important}h1{font-size:90%}}</style></head>
<body style="margin:0;padding:0;background:${st.bg}">${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${st.bg}"><tr><td class="outer" align="center" style="padding:${full ? '0' : '28px 14px'}">
<table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:${full ? st.bg : st.card};${full ? '' : `border:1px solid ${st.line};border-radius:${st.r}px;`}overflow:hidden;border-collapse:separate">
${body}<tr><td style="height:40px;line-height:1px;font-size:1px">&nbsp;</td></tr></table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%">${foot}</table>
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
      { type: 'masthead', name: '{{brand}}', tagline: 'Rep team', look: 'plain' },
      { type: 'heading', eyebrow: 'A friendly nudge', text: 'Your spot is *saved*, {{first_name|friend}}', size: 'l' },
      { type: 'text', text: 'We’d love to have you on the team this season. Signing in takes about a minute, and everything is ready for you.' },
      { type: 'steps', title: 'How to sign in', items: [
        { title: 'Get The Collabist on your iPhone', text: 'It’s free for reps. Tap the button below.' },
        { title: 'Sign in with {{email}}', text: 'Use this exact email and we’ll match you to your spot. You’ll get a short code to type in.' },
        { title: 'You’re on the team', text: 'Your challenges, gifts, and points show up right away.' }] },
      { type: 'code', label: 'Your code is ready', code: '{{code}}', note: 'It works the moment you sign in.' },
      { type: 'button', label: 'Get The Collabist', url: '{{app_link}}' },
      { type: 'answers', text: 'Not up for it right now? No hard feelings. Just let us know.', pass: 'Not this season', defer: 'Ask me next season' },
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

// ---- src.ts
// Brand emails to reps + Klaviyo / Mailchimp sync (backend/brand_email.sql).
// The design renderer (email-kit.js from the website repo) is pasted above this line by build.sh,
// so the dashboard preview and the real email come from the same code.
//
// Brand owners (Authorization: Bearer <user JWT>):
//   {action:"count", program_id, audience}          how many people an audience reaches (and who is skipped)
//   {action:"test", id}                             send the draft to the signed-in owner only
//   {action:"send", id}                             send a draft now
//   {action:"schedule", id, send_at} | {action:"unschedule", id} | {action:"cancel", id}
//   {action:"unsub", program_id, email}             the brand marks someone as unsubscribed
//   {action:"connect", program_id, provider, key}   check a Klaviyo / Mailchimp key, store it in Vault, list audiences
//   {action:"lists", id}                            audiences in the connected account
//   {action:"pick_list", id, list_id | create_name} choose (or for Klaviyo, create) where reps go
//   {action:"sync", id} | {action:"settings", id, settings} | {action:"disconnect", id}
// Reps (no account; the token in their email is the check):
//   {action:"unsub_info", t} | {action:"unsubscribe", t} | {action:"resubscribe", t}
//   POST ?u=<token> with List-Unsubscribe=One-Click   (Gmail / Apple Mail one-click unsubscribe)
// Cron: {action:"tick"} sends scheduled emails that are due; {action:"sync_all"} daily integration sync.
//
// Deploy with Verify JWT OFF (unsubscribe links and cron have no user); owner actions check the user themselves.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const SITE = "https://thecollabist.app";
const APP_LINK = "https://apps.apple.com/app/id6843147248";
const MAX_PER_DAY = 4;          // real sends per brand per day (tests don't count)
const MAX_RECIPIENTS = 5000;
const KLAVIYO_REV = "2024-10-15";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const key = (kind: "PUBLISHABLE" | "SECRET") => {
  try { const d = JSON.parse(Deno.env.get(`SUPABASE_${kind}_KEYS`) ?? "{}"); const k = d.default ?? Object.values(d)[0]; if (k) return String(k); } catch { /* fall back */ }
  return Deno.env.get(kind === "SECRET" ? "SUPABASE_SERVICE_ROLE_KEY" : "SUPABASE_ANON_KEY")!;
};
const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, key("SECRET"), { auth: { persistSession: false } });
class Oops extends Error {}
const K = (globalThis as any).CBEmail;

const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const isUuid = (s: unknown) => /^[0-9a-f-]{36}$/i.test(String(s ?? ""));
const okEmail = (e: unknown) => /^[^\s@<>",]+@[^\s@<>",]+\.[a-z]{2,}$/i.test(String(e ?? "").trim());
const lower = (e: unknown) => String(e ?? "").trim().toLowerCase();
const handle = (h: unknown) => { const x = String(h ?? "").trim().replace(/^@/, ""); return x ? "@" + x : ""; };

// ---------------------------------------------------------------- brands and plans
async function program(id: string) {
  const { data: p } = await db.from("programs").select("id, name, account_id, instagram_handle, settings").eq("id", id).maybeSingle();
  if (!p) throw new Oops("Brand not found.");
  return p;
}
async function isAdmin(userId: string, p: any) {
  const { data } = await db.from("account_admins").select("user_id").eq("account_id", p.account_id).eq("user_id", userId).maybeSingle();
  return !!data;
}
// Brand plans (collabist_plans.sql): house and paid plans send; a lapsed plan can still read history and test.
// CHECK against the live accounts columns before deploying (written without access to collabist_plans.sql).
async function planOk(p: any) {
  const { data: a } = await db.from("accounts").select("*").eq("id", p.account_id).maybeSingle();
  if (!a) return false;
  const plan = String(a.plan ?? "").toLowerCase();
  if (plan === "house") return true;
  if (!["studio", "growth", "scale", "trial"].includes(plan)) return false;
  for (const k of ["plan_status", "subscription_status", "status"]) if (a[k] && /lapsed|expired|cancel|past_due|paused/i.test(String(a[k]))) return false;
  for (const k of ["plan_ends_at", "trial_ends_at", "paid_through", "expires_at"]) if (a[k] && new Date(a[k]).getTime() < Date.now() - 3 * 86400_000) return false;
  return true;
}
async function kit(pid: string) {
  const { data } = await db.from("email_kits").select("*").eq("program_id", pid).maybeSingle();
  return data ?? { style: {}, social: {} };
}
async function ownerEmails(p: any): Promise<string[]> {
  const { data: admins } = await db.from("account_admins").select("user_id").eq("account_id", p.account_id);
  const out: string[] = [];
  for (const a of admins ?? []) { const { data } = await db.auth.admin.getUserById(a.user_id); if (data?.user?.email) out.push(data.user.email); }
  return out;
}
async function notifyOwners(p: any, body: string) {
  const { data: admins } = await db.from("account_admins").select("user_id").eq("account_id", p.account_id);
  for (const a of admins ?? []) await db.from("notifications").insert({ user_id: a.user_id, program_id: p.id, kind: "email", body });
}

// ---------------------------------------------------------------- who gets it
type Person = { rep_id: string | null; email: string; vars: Record<string, string> };
function tierOf(p: any, pts: number) {
  const tiers = (p.settings?.tiers as any[]) || [{ name: "Rising", min: 0 }, { name: "Insider", min: 600 }, { name: "Icon", min: 1500 }];
  let t = tiers[0]; for (const x of tiers) if (pts >= Number(x.min ?? 0)) t = x; return String(t?.name ?? "");
}
async function team(p: any): Promise<Person[]> {
  const { data: mem } = await db.from("memberships").select("rep_id, status, joined_on, discount_code, referral_link").eq("program_id", p.id).eq("status", "active");
  const ids = (mem ?? []).map((m: any) => m.rep_id);
  if (!ids.length) return [];
  const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const reps: any[] = [], priv: any[] = [], dogs: any[] = [], pts: any[] = [];
  for (const c of chunks(ids, 200)) {
    const [r, pr, d, pt] = await Promise.all([
      db.from("reps").select("id, first_name, last_initial, handle").in("id", c),
      db.from("rep_private").select("rep_id, email").in("rep_id", c),
      db.from("dogs").select("rep_id, name").in("rep_id", c),
      db.from("rep_points").select("rep_id, points").eq("program_id", p.id).in("rep_id", c),
    ]);
    reps.push(...(r.data ?? [])); priv.push(...(pr.data ?? [])); dogs.push(...(d.data ?? [])); pts.push(...(pt.data ?? []));
  }
  const R = new Map(reps.map((x) => [x.id, x])), E = new Map(priv.map((x) => [x.rep_id, x.email])), D = new Map<string, string>(), P = new Map<string, number>();
  for (const d of dogs) if (!D.has(d.rep_id)) D.set(d.rep_id, d.name);
  for (const x of pts) P.set(x.rep_id, (P.get(x.rep_id) ?? 0) + Number(x.points ?? 0));
  return (mem ?? []).map((m: any) => {
    const r = R.get(m.rep_id) ?? {}, points = P.get(m.rep_id) ?? 0;
    return { rep_id: m.rep_id, email: lower(E.get(m.rep_id)), joined_on: m.joined_on, points,
      vars: { first_name: r.first_name ?? "", last_initial: r.last_initial ?? "", brand: p.name, code: m.discount_code ?? "", link: m.referral_link ?? "",
        points: String(points), tier: tierOf(p, points), dog_name: D.get(m.rep_id) ?? "", handle: handle(r.handle), brand_handle: handle(p.instagram_handle), app_link: APP_LINK } } as any;
  });
}
async function audience(p: any, aud: any): Promise<{ people: Person[]; skipped: { email: string; rep_id: string | null; reason: string; first_name: string }[] }> {
  const kind = String(aud?.kind ?? "team");
  let people: any[] = [];
  if (kind === "invited") {
    const { data } = await db.from("rep_invites").select("*").eq("program_id", p.id).is("claimed_at", null);
    people = (data ?? []).map((i: any) => ({ rep_id: null, email: lower(i.email),
      vars: { first_name: i.first_name ?? "", last_initial: i.last_initial ?? "", brand: p.name, code: i.discount_code ?? "", link: "", points: "0", tier: tierOf(p, 0), dog_name: "", handle: handle(i.handle), brand_handle: handle(p.instagram_handle), app_link: APP_LINK } }));
  } else {
    people = await team(p);
    if (kind === "tier") people = people.filter((x) => x.vars.tier === String(aud.tier ?? ""));
    else if (kind === "new") { const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10); people = people.filter((x) => (x.joined_on ?? "") >= since); }
    else if (kind === "people") { const want = new Set((Array.isArray(aud.rep_ids) ? aud.rep_ids : []).filter(isUuid)); people = people.filter((x) => want.has(x.rep_id)); }
    else if (kind === "quiet") {
      const month = new Date().toISOString().slice(0, 7);
      const { data: subs } = await db.from("submissions").select("rep_id").eq("program_id", p.id).eq("status", "approved").in("type", ["reel", "carousel"]).gte("posted_on", month + "-01");
      const posted = new Set((subs ?? []).map((s: any) => s.rep_id));
      people = people.filter((x) => !posted.has(x.rep_id));
    }
  }
  const { data: un } = await db.from("email_unsubs").select("email").eq("program_id", p.id);
  const gone = new Set((un ?? []).map((u: any) => u.email));
  const seen = new Set<string>(), keep: Person[] = [], skipped: any[] = [];
  for (const x of people) {
    if (!okEmail(x.email)) { skipped.push({ email: x.email || "(no email)", rep_id: x.rep_id, reason: "no_email", first_name: x.vars.first_name }); continue; }
    if (seen.has(x.email)) continue; seen.add(x.email);
    if (gone.has(x.email)) { skipped.push({ email: x.email, rep_id: x.rep_id, reason: "unsubscribed", first_name: x.vars.first_name }); continue; }
    keep.push({ rep_id: x.rep_id, email: x.email, vars: x.vars });
  }
  return { people: keep, skipped };
}

// ---------------------------------------------------------------- sending (Resend)
function sender(p: any, k: any) {
  const base = Deno.env.get("COLLABIST_FROM") ?? "The Collabist <hello@thecollabist.app>";
  const addr = (base.match(/<([^>]+)>/) ?? [])[1] ?? base;
  const name = String(k.from_name || p.name).replace(/[<>"\\\r\n]/g, "").slice(0, 60);
  return `${name} via The Collabist <${addr}>`;
}
function build(c: any, p: any, k: any, vars: Record<string, string>, token: string | null, reason?: string) {
  const unsub = token ? `${SITE}/unsubscribe.html?t=${token}` : `${SITE}/unsubscribe.html`;
  const design = { style: { ...(c.design?.style ?? {}) }, blocks: c.design?.blocks ?? [] };
  const { html, text } = K.render(design, { vars, unsubscribeUrl: unsub, address: k.address ?? "", preheader: c.preheader, subject: c.subject, reason });
  const subject = K.mergeText(c.subject, vars).replace(/[\r\n]+/g, " ").slice(0, 200) || p.name;
  const headers: Record<string, string> = token ? {
    "List-Unsubscribe": `<${URL_}/functions/v1/collabist-email?u=${token}>, <mailto:hello@thecollabist.app?subject=unsubscribe%20${token}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  } : {};
  return { subject, html, text, headers };
}
async function resendBatch(items: any[], idem: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) throw new Oops("Email sending isn't set up yet.");
  const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idem }, body: JSON.stringify(items) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: String(j?.message ?? j?.error ?? r.status).slice(0, 300), ids: [] as string[] };
  return { ok: true, ids: (j?.data ?? []).map((x: any) => x.id) as string[] };
}

async function sendTest(c: any, p: any, to: string) {
  const k = await kit(p.id);
  const sample = { ...K.SAMPLE, brand: p.name, brand_handle: handle(p.instagram_handle) || K.SAMPLE.brand_handle, app_link: APP_LINK };
  const m = build(c, p, k, sample, null);
  const r = await resendBatch([{ from: sender(p, k), to: [to], reply_to: k.reply_to || to, subject: "[Test] " + m.subject, html: m.html, text: m.text }], `test-${c.id}-${Date.now()}`);
  if (!r.ok) throw new Oops("The test didn't send: " + r.error);
  await db.from("email_campaigns").update({ test_sent_at: new Date().toISOString() }).eq("id", c.id);
  return { ok: true, to };
}

function checkReady(c: any, k: any) {
  if (!String(c.subject ?? "").trim()) throw new Oops("Add a subject line first.");
  if (!Array.isArray(c.design?.blocks) || !c.design.blocks.length) throw new Oops("The email is empty. Add a block or start from a template.");
  if (!String(k.address ?? "").trim()) throw new Oops("Add your mailing address in Email settings first. US law requires it in every email.");
}
async function sentToday(pid: string) {
  const since = new Date(Date.now() - 86400_000).toISOString();
  const { count } = await db.from("email_campaigns").select("id", { count: "exact", head: true }).eq("program_id", pid).in("status", ["sending", "sent"]).gte("started_at", since);
  return count ?? 0;
}

// Claim the email (only one caller wins), write one row per person, then send in batches of 100.
async function deliver(id: string) {
  const { data: claimed } = await db.from("email_campaigns").update({ status: "sending", started_at: new Date().toISOString(), error: null })
    .eq("id", id).in("status", ["draft", "scheduled"]).select("*").maybeSingle();
  let c = claimed;
  if (!c) { // resume one that stopped part way (function time limit)
    const { data } = await db.from("email_campaigns").select("*").eq("id", id).eq("status", "sending").maybeSingle();
    if (!data) return { ok: false, error: "Already sent or cancelled." };
    c = data;
  }
  const p = await program(c.program_id), k = await kit(p.id);
  if (claimed) {
    const { people, skipped } = await audience(p, c.audience);
    if (people.length > MAX_RECIPIENTS) { await db.from("email_campaigns").update({ status: "failed", error: `Over ${MAX_RECIPIENTS} people. Pick a smaller audience.` }).eq("id", id); return { ok: false }; }
    const rows = [...people.map((x) => ({ campaign_id: id, program_id: p.id, rep_id: x.rep_id, email: x.email, first_name: x.vars.first_name, status: "queued" })),
      ...skipped.filter((s) => okEmail(s.email)).map((s) => ({ campaign_id: id, program_id: p.id, rep_id: s.rep_id, email: s.email, first_name: s.first_name, status: "skipped", reason: s.reason }))];
    for (let i = 0; i < rows.length; i += 500) await db.from("email_sends").upsert(rows.slice(i, i + 500), { onConflict: "campaign_id,email", ignoreDuplicates: true });
    await db.from("email_campaigns").update({ recipients: people.length, skipped: skipped.length,
      snapshot: { from: sender(p, k), reply_to: k.reply_to || null, address: k.address || null, audience: c.audience, no_email: skipped.filter((s) => !okEmail(s.email)).length } }).eq("id", id);
    c.snapshot = { no_email: skipped.filter((s) => !okEmail(s.email)).length };
  }
  // Fresh merge values for everyone still queued.
  const { people } = await audience(p, c.audience);
  const vars = new Map(people.map((x) => [x.email, x.vars]));
  const { data: queued } = await db.from("email_sends").select("id, email, token, rep_id, first_name").eq("campaign_id", id).eq("status", "queued").order("created_at").limit(MAX_RECIPIENTS);
  const from = sender(p, k), owners = k.reply_to ? [] : await ownerEmails(p), reply_to = k.reply_to || owners[0] || "hello@thecollabist.app";
  let sent = 0, failed = 0, lastErr = "";
  for (let i = 0; i < (queued ?? []).length; i += 100) {
    const slice = (queued ?? []).slice(i, i + 100);
    const live = slice.filter((s: any) => vars.has(s.email)), gone = slice.filter((s: any) => !vars.has(s.email));
    if (gone.length) await db.from("email_sends").update({ status: "skipped", reason: "unsubscribed" }).in("id", gone.map((s: any) => s.id)); // left or unsubscribed since
    if (!live.length) continue;
    const items = live.map((s: any) => { const m = build(c, p, k, vars.get(s.email)!, s.token); return { from, to: [s.email], reply_to, subject: m.subject, html: m.html, text: m.text, headers: m.headers }; });
    const r = await resendBatch(items, `camp-${id}-${live[0].id}-${live.length}`);
    const now = new Date().toISOString();
    if (r.ok) { for (let j = 0; j < live.length; j++) await db.from("email_sends").update({ status: "sent", sent_at: now, provider_id: r.ids[j] ?? null }).eq("id", live[j].id); sent += live.length; }
    else { await db.from("email_sends").update({ status: "failed", reason: r.error }).in("id", live.map((s: any) => s.id)); failed += live.length; lastErr = r.error; }
  }
  const { data: tally } = await db.from("email_sends").select("status").eq("campaign_id", id);
  const n = (st: string) => (tally ?? []).filter((t: any) => t.status === st).length;
  const ok = n("sent") > 0 || n("failed") === 0, noEmail = Number(c.snapshot?.no_email ?? 0);
  await db.from("email_campaigns").update({ status: ok ? "sent" : "failed", sent_at: new Date().toISOString(), sent: n("sent"), failed: n("failed"), skipped: n("skipped") + noEmail, error: lastErr || null }).eq("id", id);
  await notifyOwners(p, ok ? `Your email "${String(c.subject).slice(0, 80)}" went to ${n("sent")} ${n("sent") === 1 ? "person" : "people"}.` : `Your email "${String(c.subject).slice(0, 80)}" didn't send: ${lastErr}`);
  return { ok, sent: n("sent"), failed: n("failed"), skipped: n("skipped") + noEmail };
}


// ---------------------------------------------------------------- nudges (invited reps who haven't signed in)
const NUDGE_GAP_DAYS = 3, NUDGE_MAX = 5;
function nudgeDesign(k: any) {
  const n = k.nudge;
  if (n?.design?.blocks?.length) return { subject: n.subject || "", preheader: n.preheader || "", design: n.design };
  const t = K.fromTemplate("nudge", k.style || {});
  return { subject: t.subject, preheader: t.preheader, design: t.design };
}
function inviteVars(i: any, p: any) {
  return { first_name: i.first_name ?? "", last_initial: i.last_initial ?? "", brand: p.name, code: i.discount_code ?? "", link: "", points: "0", tier: tierOf(p, 0), dog_name: "",
    handle: handle(i.handle), brand_handle: handle(p.instagram_handle), app_link: APP_LINK, email: lower(i.email),
    pass_link: `${SITE}/invite.html?t=${i.respond_token}&a=pass`, defer_link: `${SITE}/invite.html?t=${i.respond_token}&a=defer` };
}
const inviteReason = (p: any) => `You're getting this because ${p.name} invited you to its rep team on The Collabist.`;
async function nudge(p: any, ids: string[], userId: string) {
  const k = await kit(p.id); if (!String(k.address ?? "").trim()) throw new Oops("Add your mailing address in Email settings first. US law requires it in every email.");
  const { data: inv } = await db.from("rep_invites").select("*").eq("program_id", p.id).in("id", ids.filter(isUuid).slice(0, 500));
  const { data: un } = await db.from("email_unsubs").select("email").eq("program_id", p.id);
  const gone = new Set((un ?? []).map((u: any) => u.email));
  const d = nudgeDesign(k), from = sender(p, k), owners = k.reply_to ? [] : await ownerEmails(p), reply_to = k.reply_to || owners[0] || "hello@thecollabist.app";
  const skipped: { name: string; why: string }[] = [], go: any[] = [];
  for (const i of inv ?? []) {
    const name = i.first_name || i.email;
    if (i.claimed_at) skipped.push({ name, why: "already joined" });
    else if (i.response === "pass") skipped.push({ name, why: "passed this season" });
    else if (i.response === "defer") skipped.push({ name, why: "asked to wait until next season" });
    else if (!okEmail(i.email)) skipped.push({ name, why: "no email" });
    else if (gone.has(lower(i.email))) skipped.push({ name, why: "unsubscribed" });
    else if ((i.nudge_count ?? 0) >= NUDGE_MAX) skipped.push({ name, why: `already nudged ${NUDGE_MAX} times` });
    else if (i.last_nudged_at && Date.now() - new Date(i.last_nudged_at).getTime() < NUDGE_GAP_DAYS * 86400_000) skipped.push({ name, why: `nudged in the last ${NUDGE_GAP_DAYS} days` });
    else go.push(i);
  }
  let sent = 0; let err = "";
  for (let n = 0; n < go.length; n += 100) {
    const slice = go.slice(n, n + 100);
    const { data: rows } = await db.from("email_sends").insert(slice.map((i) => ({ program_id: p.id, kind: "nudge", invite_id: i.id, email: lower(i.email), first_name: i.first_name, status: "queued" }))).select("id, invite_id, token");
    const tok = new Map((rows ?? []).map((r: any) => [r.invite_id, r]));
    const items = slice.map((i) => { const m = build({ id: "nudge", ...d }, p, k, inviteVars(i, p), tok.get(i.id)?.token ?? null, inviteReason(p)); return { from, to: [lower(i.email)], reply_to, subject: m.subject, html: m.html, text: m.text, headers: m.headers }; });
    const r = await resendBatch(items, `nudge-${p.id}-${(rows ?? [])[0]?.id}`);
    const now = new Date().toISOString();
    if (r.ok) {
      for (let j = 0; j < slice.length; j++) {
        const row = tok.get(slice[j].id);
        if (row) await db.from("email_sends").update({ status: "sent", sent_at: now, provider_id: r.ids[j] ?? null }).eq("id", row.id);
        await db.from("rep_invites").update({ nudge_count: (slice[j].nudge_count ?? 0) + 1, last_nudged_at: now }).eq("id", slice[j].id);
      }
      sent += slice.length;
    } else { err = r.error; await db.from("email_sends").update({ status: "failed", reason: r.error }).in("id", (rows ?? []).map((x: any) => x.id)); }
  }
  if (!sent && err) throw new Oops("The nudge didn't send: " + err);
  return { ok: true, sent, skipped };
}
async function nudgeTest(p: any, to: string) {
  const k = await kit(p.id), d = nudgeDesign(k);
  const v = { ...K.SAMPLE, brand: p.name, brand_handle: handle(p.instagram_handle) || K.SAMPLE.brand_handle, app_link: APP_LINK, email: to, pass_link: `${SITE}/invite.html?t=test&a=pass`, defer_link: `${SITE}/invite.html?t=test&a=defer` };
  const m = build({ id: "nudge", ...d }, p, k, v, null, inviteReason(p));
  const r = await resendBatch([{ from: sender(p, k), to: [to], reply_to: k.reply_to || to, subject: "[Test] " + m.subject, html: m.html, text: m.text }], `nudgetest-${p.id}-${Date.now()}`);
  if (!r.ok) throw new Oops("The test didn't send: " + r.error);
  return { ok: true, to };
}
async function inviteByToken(t: string) {
  if (!isUuid(t)) throw new Oops("This link isn't valid.");
  const { data: i } = await db.from("rep_invites").select("*").eq("respond_token", t).maybeSingle();
  if (!i) throw new Oops("This link isn't valid anymore.");
  return i;
}
// New season started: deferred reps go back to waiting, and the brand is told so it can nudge them.
async function reask() {
  const today = new Date().toISOString().slice(0, 10);
  const { data: def } = await db.from("rep_invites").select("id, program_id, responded_at, reask_season").eq("response", "defer").is("claimed_at", null).limit(2000);
  const byProg = new Map<string, any[]>(); for (const i of def ?? []) byProg.set(i.program_id, [...(byProg.get(i.program_id) ?? []), i]);
  let n = 0;
  for (const [pid, list] of byProg) {
    const { data: s } = await db.from("seasons").select("id, name, starts_on").eq("program_id", pid).lte("starts_on", today).order("starts_on", { ascending: false }).limit(1).maybeSingle();
    if (!s) continue;
    const due = list.filter((i) => i.reask_season !== s.id && String(i.responded_at ?? "").slice(0, 10) < s.starts_on);
    if (!due.length) continue;
    await db.from("rep_invites").update({ response: null, responded_at: null, reask_season: s.id, nudge_count: 0, last_nudged_at: null }).in("id", due.map((i) => i.id));
    n += due.length;
    await notifyOwners(await program(pid), `${s.name ?? "A new season"} started. ${due.length} invited ${due.length === 1 ? "rep" : "reps"} asked to hear from you again now. Nudge them from Reps.`);
  }
  return n;
}

// ---------------------------------------------------------------- unsubscribe
async function byToken(t: string) {
  if (!isUuid(t)) throw new Oops("This link isn't valid.");
  const { data: s } = await db.from("email_sends").select("email, rep_id, program_id").eq("token", t).maybeSingle();
  if (!s) throw new Oops("This link isn't valid anymore.");
  return s;
}
async function unsubscribe(t: string, source: string) {
  const s = await byToken(t);
  await db.from("email_unsubs").upsert({ program_id: s.program_id, email: lower(s.email), rep_id: s.rep_id, source }, { onConflict: "program_id,email", ignoreDuplicates: true });
  // Take them out of the brand's Klaviyo list / Mailchimp tag right away too.
  const { data: ints } = await db.from("email_integrations").select("*").eq("program_id", s.program_id).eq("status", "connected");
  for (const i of ints ?? []) { try { await removeOne(i, lower(s.email)); } catch (e) { console.log("integration unsub", (e as Error).message); } }
  return s;
}
const mask = (e: string) => { const [u, d] = e.split("@"); return (u.length <= 2 ? u[0] + "•" : u.slice(0, 2) + "•".repeat(Math.min(6, u.length - 2))) + "@" + d; };

// ---------------------------------------------------------------- Klaviyo
async function kv(apiKey: string, path: string, init: RequestInit = {}) {
  const r = await fetch("https://a.klaviyo.com/api/" + path, { ...init, headers: { Authorization: `Klaviyo-API-Key ${apiKey}`, revision: KLAVIYO_REV, accept: "application/vnd.api+json", "content-type": "application/vnd.api+json", ...(init.headers ?? {}) } });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Oops("Klaviyo: " + (j?.errors?.[0]?.detail ?? j?.errors?.[0]?.title ?? r.status));
  return j;
}
const klaviyo = {
  async account(k: string) { const j = await kv(k, "accounts/"); return j?.data?.[0]?.attributes?.contact_information?.organization_name ?? "Klaviyo account"; },
  async lists(k: string) {
    const out: any[] = []; let next: string | null = "lists/?fields[list]=name";
    for (let i = 0; next && i < 10; i++) { const j = await kv(k, next); out.push(...(j.data ?? []).map((l: any) => ({ id: l.id, name: l.attributes?.name }))); next = j?.links?.next ? String(j.links.next).replace("https://a.klaviyo.com/api/", "") : null; }
    return out;
  },
  async create(k: string, name: string) { const j = await kv(k, "lists/", { method: "POST", body: JSON.stringify({ data: { type: "list", attributes: { name } } }) }); return { id: j.data.id, name: j.data.attributes.name }; },
  async members(k: string, list: string) {
    const out = new Map<string, string>(); let next: string | null = `lists/${list}/profiles/?fields[profile]=email&page[size]=100`;
    for (let i = 0; next && i < 100; i++) { const j = await kv(k, next); for (const p of j.data ?? []) if (p.attributes?.email) out.set(lower(p.attributes.email), p.id); next = j?.links?.next ? String(j.links.next).replace("https://a.klaviyo.com/api/", "") : null; }
    return out;
  },
  async upsert(k: string, list: string, people: any[]) {
    for (let i = 0; i < people.length; i += 1000) {
      await kv(k, "profile-bulk-import-jobs/", { method: "POST", body: JSON.stringify({ data: { type: "profile-bulk-import-job",
        attributes: { profiles: { data: people.slice(i, i + 1000).map((x) => ({ type: "profile", attributes: { email: x.email, first_name: x.first_name || undefined, last_name: x.last_initial || undefined, properties: x.props } })) } },
        relationships: { lists: { data: [{ type: "list", id: list }] } } } }) });
    }
  },
  async remove(k: string, list: string, ids: string[]) {
    for (let i = 0; i < ids.length; i += 100) await kv(k, `lists/${list}/relationships/profiles/`, { method: "DELETE", body: JSON.stringify({ data: ids.slice(i, i + 100).map((id) => ({ type: "profile", id })) }) });
  },
};

// ---------------------------------------------------------------- Mailchimp
const TAG = "Collabist rep";
async function mc(apiKey: string, path: string, init: RequestInit = {}) {
  const dc = apiKey.split("-")[1];
  if (!dc || !/^[a-z]+\d+$/.test(dc)) throw new Oops("That doesn't look like a Mailchimp API key. It ends in something like -us21.");
  const r = await fetch(`https://${dc}.api.mailchimp.com/3.0/${path}`, { ...init, headers: { Authorization: "Basic " + btoa("collabist:" + apiKey), "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Oops("Mailchimp: " + (j?.detail ?? j?.title ?? r.status));
  return j;
}
async function md5(s: string) { const { createHash } = await import("node:crypto"); return createHash("md5").update(s).digest("hex"); }
const MC_FIELDS: [string, string, string][] = [["IGHANDLE", "Instagram", "text"], ["RCODE", "Rep code", "text"], ["RTIER", "Rep tier", "text"], ["RPOINTS", "Rep points", "number"], ["DOGNAME", "Dog name", "text"]];
const mailchimp = {
  async account(k: string) { const j = await mc(k, "?fields=account_name"); return j.account_name ?? "Mailchimp account"; },
  async lists(k: string) { const j = await mc(k, "lists?count=100&fields=lists.id,lists.name,lists.stats.member_count"); return (j.lists ?? []).map((l: any) => ({ id: l.id, name: l.name, count: l.stats?.member_count })); },
  async fields(k: string, list: string) {
    const j = await mc(k, `lists/${list}/merge-fields?count=100&fields=merge_fields.tag`);
    const have = new Set((j.merge_fields ?? []).map((f: any) => f.tag));
    for (const [tag, name, type] of MC_FIELDS) if (!have.has(tag)) { try { await mc(k, `lists/${list}/merge-fields`, { method: "POST", body: JSON.stringify({ tag, name, type, public: false }) }); } catch (e) { console.log("mc field", tag, (e as Error).message); } }
  },
  async upsert(k: string, list: string, x: any) {
    const h = await md5(x.email);
    await mc(k, `lists/${list}/members/${h}`, { method: "PUT", body: JSON.stringify({ email_address: x.email, status_if_new: "subscribed",
      merge_fields: { FNAME: x.first_name || "", LNAME: x.last_initial || "", IGHANDLE: x.props.instagram || "", RCODE: x.props.collabist_code || "", RTIER: x.props.collabist_tier || "", RPOINTS: Number(x.props.collabist_points || 0), DOGNAME: x.props.dog_name || "" } }) });
    await mc(k, `lists/${list}/members/${h}/tags`, { method: "POST", body: JSON.stringify({ tags: [{ name: TAG, status: "active" }, { name: `${TAG}: ${x.props.collabist_brand}`, status: "active" }] }) });
  },
  async untag(k: string, list: string, email: string, brand: string) {
    const h = await md5(email);
    try { await mc(k, `lists/${list}/members/${h}/tags`, { method: "POST", body: JSON.stringify({ tags: [{ name: TAG, status: "inactive" }, { name: `${TAG}: ${brand}`, status: "inactive" }] }) }); }
    catch (e) { if (!/not found|404/i.test((e as Error).message)) throw e; }
  },
  async tagged(k: string, list: string) {
    const t = await mc(k, `lists/${list}/segments?type=static&count=1000&fields=segments.id,segments.name`);
    const seg = (t.segments ?? []).find((s: any) => s.name === TAG); if (!seg) return [] as string[];
    const out: string[] = [];
    for (let off = 0; off < 20000; off += 1000) { const j = await mc(k, `lists/${list}/segments/${seg.id}/members?count=1000&offset=${off}&fields=members.email_address`); const m = (j.members ?? []).map((x: any) => lower(x.email_address)); out.push(...m); if (m.length < 1000) break; }
    return out;
  },
};

// ---------------------------------------------------------------- sync
async function secret(i: any) { const { data, error } = await db.rpc("email_integration_key", { p_id: i.id }); if (error || !data) throw new Oops("Reconnect: the saved key is missing."); return String(data); }
function contact(x: Person, p: any) {
  return { email: x.email, first_name: x.vars.first_name, last_initial: x.vars.last_initial,
    props: { collabist_brand: p.name, collabist_tier: x.vars.tier, collabist_points: Number(x.vars.points || 0), collabist_code: x.vars.code, collabist_referral_link: x.vars.link, instagram: x.vars.handle, dog_name: x.vars.dog_name, collabist_rep: true } };
}
async function sync(i: any) {
  if (!i.list_id) throw new Oops("Pick where reps should go first.");
  const p = await program(i.program_id), k = await secret(i);
  const { people } = await audience(p, { kind: "team" }); // active reps with an email who haven't unsubscribed
  const want = new Set(people.map((x) => x.email));
  const res = { added: 0, updated: 0, removed: 0, total: people.length };
  try {
    if (i.provider === "klaviyo") {
      const have = await klaviyo.members(k, i.list_id);
      res.added = people.filter((x) => !have.has(x.email)).length; res.updated = people.length - res.added;
      await klaviyo.upsert(k, i.list_id, people.map((x) => contact(x, p)));
      if ((i.settings?.left ?? "remove") === "remove") { const drop = [...have].filter(([e]) => !want.has(e)).map(([, id]) => id); await klaviyo.remove(k, i.list_id, drop); res.removed = drop.length; }
    } else {
      await mailchimp.fields(k, i.list_id);
      const had = new Set(await mailchimp.tagged(k, i.list_id).catch(() => [] as string[]));
      for (const x of people) { await mailchimp.upsert(k, i.list_id, contact(x, p)); if (had.has(x.email)) res.updated++; else res.added++; }
      if ((i.settings?.left ?? "remove") === "remove") for (const e of had) if (!want.has(e)) { await mailchimp.untag(k, i.list_id, e, p.name); res.removed++; }
    }
    await db.from("email_integrations").update({ status: "connected", last_synced_at: new Date().toISOString(), last_result: res, last_error: null }).eq("id", i.id);
    return res;
  } catch (e) {
    await db.from("email_integrations").update({ status: "error", last_error: (e as Error).message.slice(0, 300) }).eq("id", i.id);
    throw e;
  }
}
async function removeOne(i: any, email: string) {
  if (!i.list_id) return;
  const k = await secret(i);
  if (i.provider === "klaviyo") { const have = await klaviyo.members(k, i.list_id); const id = have.get(email); if (id) await klaviyo.remove(k, i.list_id, [id]); }
  else { const p = await program(i.program_id); await mailchimp.untag(k, i.list_id, email, p.name); }
}

// ---------------------------------------------------------------- handler
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  // One-click unsubscribe from the mail app (RFC 8058): POST with List-Unsubscribe=One-Click.
  const u = url.searchParams.get("u");
  if (u) {
    try { await unsubscribe(u, "one_click"); } catch (e) { console.log("one-click", (e as Error).message); }
    return req.method === "POST" ? new Response("ok", { headers: cors }) : Response.redirect(`${SITE}/unsubscribe.html?t=${encodeURIComponent(u)}&done=1`, 302);
  }
  try {
    const b = await req.json().catch(() => ({}));
    const a = String(b.action ?? "");

    // ---- reps (token in the email)
    if (a === "unsub_info") {
      const s = await byToken(String(b.t ?? "")); const p = await program(s.program_id);
      const { data: un } = await db.from("email_unsubs").select("created_at").eq("program_id", s.program_id).eq("email", lower(s.email)).maybeSingle();
      return json({ brand: p.name, email: mask(lower(s.email)), unsubscribed: !!un });
    }
    if (a === "unsubscribe") { const s = await unsubscribe(String(b.t ?? ""), "link"); return json({ ok: true, brand: (await program(s.program_id)).name }); }
    if (a === "resubscribe") {
      const s = await byToken(String(b.t ?? ""));
      await db.from("email_unsubs").delete().eq("program_id", s.program_id).eq("email", lower(s.email)).in("source", ["link", "one_click"]);
      return json({ ok: true, brand: (await program(s.program_id)).name });
    }

    if (a === "invite_info") {
      const i = await inviteByToken(String(b.t ?? "")); const p = await program(i.program_id);
      return json({ brand: p.name, first_name: i.first_name ?? "", response: i.response ?? null, joined: !!i.claimed_at, app_link: APP_LINK, email: mask(lower(i.email)) });
    }
    if (a === "respond") {
      const i = await inviteByToken(String(b.t ?? "")); const p = await program(i.program_id);
      const r = String(b.answer ?? "");
      if (i.claimed_at) return json({ ok: true, joined: true, brand: p.name });
      if (r === "undo") { await db.from("rep_invites").update({ response: null, responded_at: null, response_note: null }).eq("id", i.id); return json({ ok: true, brand: p.name, response: null }); }
      if (!["pass", "defer"].includes(r)) throw new Oops("Pick an answer.");
      const note = str(b.note, 500) || null;
      await db.from("rep_invites").update({ response: r, responded_at: new Date().toISOString(), response_note: note }).eq("id", i.id);
      if (i.response !== r) await notifyOwners(p, `${i.first_name || "An invited rep"} ${r === "pass" ? "is passing this season" : "asked you to check back next season"}.${note ? ` They said: "${note.slice(0, 160)}"` : ""}`);
      return json({ ok: true, brand: p.name, response: r });
    }
    // ---- cron
    if (a === "tick") {
      const { data: due } = await db.from("email_campaigns").select("id").eq("status", "scheduled").lte("send_at", new Date().toISOString()).limit(10);
      const stuck = await db.from("email_campaigns").select("id").eq("status", "sending").lt("started_at", new Date(Date.now() - 4 * 60_000).toISOString()).limit(5);
      const out: any[] = [];
      for (const c of [...(due ?? []), ...(stuck.data ?? [])]) {
        const { data: full } = await db.from("email_campaigns").select("program_id").eq("id", c.id).single();
        const p = await program(full!.program_id);
        if (!(await planOk(p))) { await db.from("email_campaigns").update({ status: "failed", error: "Your plan is paused. Renew to send." }).eq("id", c.id).eq("status", "scheduled"); continue; }
        try { out.push(await deliver(c.id)); } catch (e) { out.push({ id: c.id, error: (e as Error).message }); }
      }
      const reasked = await reask().catch((e) => { console.log("reask", e); return 0; });
      return json({ ok: true, sent: out, reasked });
    }
    if (a === "sync_all") {
      const { data: ints } = await db.from("email_integrations").select("*").in("status", ["connected", "error"]).not("list_id", "is", null);
      const out: any[] = [];
      for (const i of ints ?? []) {
        if (i.settings?.auto === false) continue;
        if (!(await planOk(await program(i.program_id)))) continue;
        try { out.push({ id: i.id, ...(await sync(i)) }); } catch (e) { out.push({ id: i.id, error: (e as Error).message }); }
      }
      return json({ ok: true, out });
    }

    // ---- brand owners
    const auth = req.headers.get("Authorization") ?? "";
    const asUser = createClient(URL_, key("PUBLISHABLE"), { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    if (!user) return json({ error: "Please sign in again." }, 401);
    let c: any = null, i: any = null, p: any;
    if (b.id && ["sync", "lists", "pick_list", "settings", "disconnect"].includes(a)) {
      const { data } = await db.from("email_integrations").select("*").eq("id", b.id).maybeSingle(); if (!data) throw new Oops("Not found.");
      i = data; p = await program(i.program_id);
    } else if (b.id) {
      const { data } = await db.from("email_campaigns").select("*").eq("id", b.id).maybeSingle(); if (!data) throw new Oops("Not found.");
      c = data; p = await program(c.program_id);
    } else p = await program(String(b.program_id ?? ""));
    if (!(await isAdmin(user.id, p))) throw new Oops("Only the brand's owners can do that.");

    if (a === "count") {
      const { people, skipped } = await audience(p, b.audience);
      return json({ count: people.length, unsubscribed: skipped.filter((s) => s.reason === "unsubscribed").length, no_email: skipped.filter((s) => s.reason === "no_email").length,
        names: people.slice(0, 6).map((x) => [x.vars.first_name, x.vars.last_initial ? x.vars.last_initial + "." : ""].filter(Boolean).join(" ")) });
    }
    if (a === "nudge") {
      if (!(await planOk(p))) throw new Oops("Nudges need an active plan.");
      return json(await nudge(p, Array.isArray(b.invite_ids) ? b.invite_ids : [], user.id));
    }
    if (a === "nudge_test") { if (!user.email) throw new Oops("Your sign-in has no email to send a test to."); return json(await nudgeTest(p, user.email)); }
    if (a === "unsub") {
      const e = lower(b.email); if (!okEmail(e)) throw new Oops("That email doesn't look right.");
      await db.from("email_unsubs").upsert({ program_id: p.id, email: e, source: "brand" }, { onConflict: "program_id,email", ignoreDuplicates: true });
      return json({ ok: true });
    }
    if (a === "connect") {
      const provider = String(b.provider ?? ""), apiKey = str(b.key, 200);
      if (!["klaviyo", "mailchimp"].includes(provider)) throw new Oops("Pick Klaviyo or Mailchimp.");
      if (!(await planOk(p))) throw new Oops("Connecting an email tool needs an active plan.");
      if (provider === "klaviyo" && !/^pk_[A-Za-z0-9]{20,}$/.test(apiKey)) throw new Oops("Use a Klaviyo private API key. It starts with pk_.");
      const api = provider === "klaviyo" ? klaviyo : mailchimp;
      const account_name = await api.account(apiKey), lists = await api.lists(apiKey);
      const { data: row, error } = await db.from("email_integrations").upsert({ program_id: p.id, provider, key_hint: apiKey.slice(-4), account_name, status: "connected", last_error: null, created_by: user.id },
        { onConflict: "program_id,provider" }).select("*").single();
      if (error) throw new Oops(error.message);
      const { error: ke } = await db.rpc("email_integration_set_key", { p_id: row.id, p_key: apiKey });
      if (ke) throw new Oops("Couldn't save the key safely. Try again.");
      return json({ ok: true, id: row.id, account_name, lists });
    }
    if (a === "lists") { const k = await secret(i); return json({ lists: await (i.provider === "klaviyo" ? klaviyo : mailchimp).lists(k) }); }
    if (a === "pick_list") {
      const k = await secret(i); let list: { id: string; name: string } | undefined;
      if (b.create_name && i.provider === "klaviyo") list = await klaviyo.create(k, str(b.create_name, 80));
      else { const all = await (i.provider === "klaviyo" ? klaviyo : mailchimp).lists(k); list = all.find((l: any) => l.id === b.list_id); }
      if (!list) throw new Oops("Pick a list from the account.");
      await db.from("email_integrations").update({ list_id: list.id, list_name: list.name }).eq("id", i.id);
      return json({ ok: true, list });
    }
    if (a === "sync") { if (!(await planOk(p))) throw new Oops("Syncing needs an active plan."); return json({ ok: true, ...(await sync({ ...i })) }); }
    if (a === "settings") {
      const s = { auto: b.settings?.auto !== false, left: b.settings?.left === "keep" ? "keep" : "remove" };
      await db.from("email_integrations").update({ settings: s, status: i.status === "paused" ? "connected" : i.status }).eq("id", i.id); return json({ ok: true, settings: s });
    }
    if (a === "disconnect") { await db.rpc("email_integration_drop", { p_id: i.id }); return json({ ok: true }); }

    if (!c) throw new Oops("Pick an email.");
    if (a === "test") {
      if (!user.email) throw new Oops("Your sign-in has no email to send a test to.");
      return json(await sendTest(c, p, user.email));
    }
    if (a === "send" || a === "schedule") {
      if (c.status !== "draft") throw new Oops("Only drafts can be sent. Duplicate it to send again.");
      if (!(await planOk(p))) throw new Oops("Sending needs an active plan. Your drafts are saved.");
      const k = await kit(p.id); checkReady(c, k);
      if ((await sentToday(p.id)) >= MAX_PER_DAY) throw new Oops(`You've sent ${MAX_PER_DAY} emails in the last day. Schedule this one for tomorrow.`);
      const { people } = await audience(p, c.audience);
      if (!people.length) throw new Oops("Nobody in this audience can get email yet.");
      if (a === "schedule") {
        const at = new Date(String(b.send_at ?? "")); if (isNaN(at.getTime()) || at.getTime() < Date.now() + 60_000) throw new Oops("Pick a time at least a few minutes from now.");
        if (at.getTime() > Date.now() + 60 * 86400_000) throw new Oops("Schedule up to 60 days ahead.");
        await db.from("email_campaigns").update({ status: "scheduled", send_at: at.toISOString(), recipients: people.length }).eq("id", c.id).eq("status", "draft");
        return json({ ok: true, scheduled: at.toISOString(), count: people.length });
      }
      return json(await deliver(c.id));
    }
    if (a === "unschedule") { await db.from("email_campaigns").update({ status: "draft", send_at: null }).eq("id", c.id).eq("status", "scheduled"); return json({ ok: true }); }
    if (a === "cancel") { await db.from("email_campaigns").update({ status: "cancelled" }).eq("id", c.id).in("status", ["draft", "scheduled"]); return json({ ok: true }); }
    throw new Oops("unknown action");
  } catch (e) {
    if (e instanceof Oops) return json({ error: e.message }, 400);
    console.log("collabist-email", (e as Error).stack ?? e);
    return json({ error: "Something went wrong. Try again in a minute." }, 500);
  }
});
