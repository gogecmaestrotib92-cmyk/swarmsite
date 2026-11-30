// default_look.mjs — what a page shares with the page everyone gets from the same component library, measured.
//
//   node lib/qa/default_look.mjs <page.html | http(s) url> [more pages…]
//   → one JSON line a page: {page, tells: [...names], readings: {...}}; exit 0 always (a reading, not a gate), 2 when it could not run.
//
// The tells are the ones a default build carries whatever its subject (the list a person makes when they hold a page
// beside "a default shadcn page" — source: the flow quoted in REFACTOR.md 2026-11-30). Each is read from the drawn page
// at 1440 × 900, never from class names:
//
//   two_buttons   the first screen offers two buttons side by side under the heading (a filled one and its outlined twin)
//   card_grid     three or more boxes in a row, the same size, each a painted rounded box holding a heading and a few words
//   accents       more than one saturated hue carries the buttons, links and painted marks (pictures are not read)
//   faces         more than two typefaces are set
//   default_face  most of the running text stands in a face a build gets without choosing one
//   soft_boxes    three or more boxes share the library's surface: hairline border, 6–12 px corners, a faint 1–3 px shadow
//
// Nothing here says a page is bad: a card grid can be right. It says the page has not left the default at that point, so
// a template that shows several of them is one to look at. TELLS is run in the page (page.evaluate(TELLS)).
import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const DEFAULT_FACES = ['inter', 'roboto', 'arial', 'helvetica', 'helvetica neue', 'system-ui', '-apple-system', 'blinkmacsystemfont', 'segoe ui', 'geist', 'geist sans', 'open sans', 'sans-serif', 'ui-sans-serif'];

export const TELLS = (DEFAULT_FACES) => { const vw = innerWidth, vh = innerHeight;
  const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > .05; };
  const rgb = c => { let m = String(c || '').match(/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/); if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]]; m = String(c || '').match(/[\d.]+/g); return m && m.length >= 3 ? [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1] : null; };
  const filled = cs => { const b = rgb(cs.backgroundColor); return !!(b && b[3] > .05) || cs.backgroundImage !== 'none'; };
  const lined = cs => parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && (rgb(cs.borderTopColor) || [0, 0, 0, 0])[3] > .05;
  const painted = cs => filled(cs) || lined(cs) || cs.boxShadow !== 'none';
  const hue = c => { const [r, g, b] = c.map(x => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2; if (d < .001) return null; const s = d / (1 - Math.abs(2 * l - 1) || 1);
    if (s < .35 || l < .12 || l > .9) return null; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return Math.round(((h * 60) + 360) % 360); };
  const own = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  const words = el => (el.innerText || '').trim().split(/\s+/).filter(Boolean).length;

  // two_buttons — actions on the first screen, outside the bar at the top, standing on one line next to each other
  const acts = [...document.querySelectorAll('a[href],button,[role=button]')].filter(el => vis(el) && !el.closest('nav,header,footer')).map(el => ({ el, r: el.getBoundingClientRect(), cs: getComputedStyle(el) }))
    .filter(a => a.r.top >= 0 && a.r.bottom <= vh && a.r.height >= 30 && a.r.height <= 80 && a.r.width >= 70 && a.r.width <= 420 && words(a.el) >= 1 && words(a.el) <= 6);
  const pairs = []; for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) { const a = acts[i], b = acts[j]; if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const gap = Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right); if (Math.abs(a.r.top - b.r.top) > 10 || Math.abs(a.r.height - b.r.height) > 10 || gap < 0 || gap > 48) continue;
    if (!(filled(a.cs) || filled(b.cs)) || !(painted(a.cs) && painted(b.cs))) continue; pairs.push([(a.el.innerText || '').trim().slice(0, 30), (b.el.innerText || '').trim().slice(0, 30)]); }

  // card_grid and soft_boxes — rows of like boxes
  const isCard = el => { if (!vis(el)) return null; const cs = getComputedStyle(el), r = el.getBoundingClientRect(); if (r.width < 160 || r.width > vw * .45 || r.height < 110 || r.height > 720) return null;
    if (!painted(cs) || parseFloat(cs.borderTopLeftRadius) < 2) return null; if (cs.backgroundImage !== 'none' && /url\(/.test(cs.backgroundImage)) return null;
    const big = [...el.querySelectorAll('img,video,picture,canvas')].some(m => { const q = m.getBoundingClientRect(); return q.width * q.height > r.width * r.height * .3; }); if (big) return null;   // a card led by a picture is a picture, not the library's box
    const head = el.querySelector('h2,h3,h4,h5,strong,b,dt'); const n = words(el); if (!head || n < 6 || n > 90) return null;
    const sh = cs.boxShadow, soft = lined(cs) && parseFloat(cs.borderTopWidth) <= 1.5 && parseFloat(cs.borderTopLeftRadius) >= 6 && parseFloat(cs.borderTopLeftRadius) <= 12 && sh !== 'none' && /\b0px [1-3]px [1-6]px\b/.test(sh);
    return { r, soft }; };
  const grids = [], softs = []; for (const parent of document.body.querySelectorAll('*')) { if (parent.children.length < 3 || parent.children.length > 24) continue; const cards = [...parent.children].map(isCard).filter(Boolean); if (cards.length < 3) continue;
    const rows = new Map(); for (const c of cards) { const k = Math.round(c.r.top / 6) + '|' + Math.round(c.r.width / 4); (rows.get(k) || rows.set(k, []).get(k)).push(c); }
    const row = [...rows.values()].sort((a, b) => b.length - a.length)[0]; if (row.length >= 3) { const pr = parent.getBoundingClientRect(); grids.push({ boxes: cards.length, in_a_row: row.length, y: Math.round(pr.top + scrollY), width: Math.round(row[0].r.width) }); }
    const s = cards.filter(c => c.soft).length; if (s >= 3) softs.push({ boxes: s, y: Math.round(parent.getBoundingClientRect().top + scrollY) }); }

  // accents — the hues of what is painted to be noticed, gathered 40° apart; weighed by how many elements carry each
  const hues = []; for (const el of document.body.querySelectorAll('a,button,[role=button],span,em,strong,b,i,mark,li,div,p,h1,h2,h3,h4,svg,path,circle,rect')) { if (!vis(el)) continue; const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const take = c => { const v = rgb(c); if (!v || v[3] < .5) return; const h = hue(v); if (h !== null) hues.push(h); };
    if (r.width * r.height < vw * vh * .12) take(cs.backgroundColor);   // a small painted thing; a whole band in a colour is a ground, not an accent
    if (own(el).length > 1) take(cs.color); if (el instanceof SVGElement && cs.fill !== 'none') take(cs.fill); }
  const groups = []; for (const h of hues) { const g = groups.find(g => Math.min(Math.abs(g.h - h), 360 - Math.abs(g.h - h)) <= 40); if (g) g.n++; else groups.push({ h, n: 1 }); }
  const total = hues.length || 1, accents = groups.filter(g => g.n >= 3 && g.n / total >= .12).sort((a, b) => b.n - a.n).map(g => ({ hue: g.h, share: +(g.n / total).toFixed(2) }));

  // faces — by the characters set in each
  const chars = new Map(); let all = 0; for (const el of document.body.querySelectorAll('h1,h2,h3,h4,h5,p,li,a,button,span,div,blockquote,figcaption,dt,dd,label,small,strong,em')) { const t = own(el); if (t.length < 2 || !vis(el)) continue;
    const f = getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase(); chars.set(f, (chars.get(f) || 0) + t.length); all += t.length; }
  const faces = [...chars.entries()].filter(([, n]) => n / (all || 1) >= .02).sort((a, b) => b[1] - a[1]).map(([family, n]) => ({ family, share: +(n / (all || 1)).toFixed(2) }));
  const lead = faces[0] ? faces[0].family : '';

  const tells = []; if (pairs.length) tells.push('two_buttons'); if (grids.length) tells.push('card_grid'); if (accents.length > 1) tells.push('accents'); if (faces.length > 2) tells.push('faces');
  if (DEFAULT_FACES.includes(lead)) tells.push('default_face'); if (softs.length) tells.push('soft_boxes');
  return { tells, readings: { two_buttons: pairs.slice(0, 3), card_grid: grids.slice(0, 6), accents, faces, soft_boxes: softs.slice(0, 6) } }; };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pages = process.argv.slice(2); if (!pages.length) { console.error('usage: node lib/qa/default_look.mjs <page.html | url> [more…]'); process.exit(2); }
  let browser; try { const { launch } = await import('./package_compare.mjs'); browser = await launch();
    for (const target of pages) { const url = /^https?:/.test(target) ? target : 'file://' + path.resolve(target); const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); const p = await ctx.newPage();
      try { await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.evaluate(async () => { try { await document.fonts.ready; } catch {} }); await p.waitForTimeout(700);
        console.log(JSON.stringify({ page: target, ...(await p.evaluate(TELLS, DEFAULT_FACES)) })); }
      catch (e) { console.log(JSON.stringify({ page: target, error: String(e).slice(0, 200) })); } await ctx.close(); } }
  catch (e) { console.error(String(e)); process.exitCode = 2; } finally { await browser?.close(); }
}
