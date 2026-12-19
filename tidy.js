/* The Collabist: keeps the last two words of every line of copy together, so no word sits alone on the last line.
   Looks only. Skips what people type and what they wrote. Dec 19, 2026. */
(() => {
const NB = '\u00a0', SKIP = 'script,style,textarea,input,select,option,pre,code,svg,[contenteditable],.mtxt,.upbody,[data-raw]';
function block(el) {
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const ns = []; while (tw.nextNode()) ns.push(tw.currentNode);
  const full = ns.map(n => n.data).join(''); if (full.length < 10) return;
  const end = full.replace(/\s+$/, '').length; let i = end - 1; while (i >= 0 && !/[ \n]/.test(full[i])) { if (full[i] === NB) return; i--; }
  if (i < 1) return; let j = i - 1; while (j >= 0 && !/\s/.test(full[j])) j--;
  if (end - j > 26 || j < 0) return;                       // two long words may need to part
  let at = i; for (const n of ns) { if (at < n.data.length) { if (n.data[at] === ' ' && (at === 0 || n.data[at - 1] !== ' ')) n.data = n.data.slice(0, at) + NB + n.data.slice(at + 1); return; } at -= n.data.length; }
}
const inline = el => /^inline$|^contents$|^none$/.test(getComputedStyle(el).display);
function tidy(root) {
  if (root.nodeType !== 1) root = root.parentElement; if (!root || root.closest(SKIP)) return;
  while (root.parentElement && root !== document.body && inline(root)) root = root.parentElement;
  const seen = new Set(), tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const n = tw.currentNode; if (!n.data.trim() || n.parentElement.closest(SKIP)) continue;
    let b = n.parentElement; while (b.parentElement && b !== document.body && inline(b)) b = b.parentElement;
    if (b === document.body || seen.has(b)) continue; seen.add(b); if ([...b.children].some(c => !inline(c) && !c.matches('br'))) continue; block(b); }
}
let todo = new Set(), t = 0;
const run = () => { t = 0; const l = [...todo]; todo = new Set(); mo.disconnect(); for (const n of l) if (n.isConnected) tidy(n); watch(); };
const mo = new MutationObserver(ms => { for (const m of ms) todo.add(m.target.nodeType === 1 ? m.target : m.target.parentElement || document.body); if (!t) t = setTimeout(run, 0); });
const watch = () => mo.observe(document.body, { childList: true, subtree: true, characterData: true });
const go = () => { tidy(document.body); watch(); };
document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go();
})();
