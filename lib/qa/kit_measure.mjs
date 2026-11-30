// kit_measure.mjs — what a page sets, read in the browser: the type in use (what it is on the page — heading, button,
// navigation, running text … — the element it is mostly set on, face, size,
// weight, line height, tracking, how often, an example), the corner radii in use, and the width the content runs to.
// Run in the page (page.evaluate(MEASURE)) at 1440. lib/templates/kit.py writes these into the package's
// design/DESIGN.md. They are readings of that one page, not rules invented for it.
export const MEASURE = () => { const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > .05; };
  const own = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  const groups = new Map(), bodyChars = new Map();
  // what a piece of text is on the page, read from where it stands and how it is drawn — never from its size alone:
  // a heading by its element, a button by its painted box, navigation and foot by the region, a label by its capitals
  const painted = el => { const c = getComputedStyle(el); return (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent') || c.borderTopWidth !== '0px' || c.boxShadow !== 'none'; };
  const role = (el, cs, size) => { if (size >= 120) return 'Display word'; const h = el.closest('h1,h2,h3,h4,h5'); if (h) return h.tagName === 'H1' ? 'Main heading' : h.tagName === 'H2' ? 'Section heading' : 'Item heading';
    const act = el.closest('a,button,summary'); if (act && (painted(act) || painted(el)) && act.getBoundingClientRect().height < 90) return 'Button';
    if (el.closest('nav') || (el.closest('header') && act)) return 'Navigation'; if (el.closest('footer')) return 'Foot';
    if (act && act.tagName === 'SUMMARY') return 'Question'; if (act) return 'Link';
    if (cs.textTransform === 'uppercase' && size <= 15) return 'Label'; return 'text'; };
  for (const el of document.body.querySelectorAll('h1,h2,h3,h4,h5,p,li,a,button,span,div,blockquote,figcaption,dt,dd,label,small,strong,em')) { const t = own(el); if (t.length < 2 || !vis(el)) continue; const cs = getComputedStyle(el);
    const size = Math.round(parseFloat(cs.fontSize) * 10) / 10, family = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), lh = parseFloat(cs.lineHeight), ls = parseFloat(cs.letterSpacing);
    const key = [family, size, cs.fontWeight, isNaN(lh) ? 'normal' : Math.round(lh / size * 100) / 100, isNaN(ls) ? 0 : Math.round(ls / size * 1000) / 1000].join('|');
    const g = groups.get(key) || { family, size, weight: cs.fontWeight, line: isNaN(lh) ? 'normal' : Math.round(lh / size * 100) / 100, tracking: isNaN(ls) || !ls ? '0' : (Math.round(ls / size * 1000) / 1000) + 'em', count: 0, chars: 0, tags: {}, roles: {}, example: '' };
    g.count++; g.chars += t.length; const tag = el.closest('h1,h2,h3,h4,button,a.btn,[class*="btn"]')?.tagName || el.tagName; g.tags[tag] = (g.tags[tag] || 0) + 1;
    const r = role(el, cs, size); g.roles[r] = (g.roles[r] || 0) + t.length; if (r === 'text') bodyChars.set(size, (bodyChars.get(size) || 0) + t.length); if (t.length > g.example.length && t.length < 90) g.example = t; groups.set(key, g); }
  const body = [...bodyChars.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 16;   // the size most of the running text is set in
  const label = g => { const top = Object.entries(g.roles).sort((a, b) => b[1] - a[1])[0][0]; return top !== 'text' ? top : g.size >= body * 1.9 ? 'Large statement' : g.size >= body * 1.15 ? 'Lead text' : g.size >= body * 0.97 ? 'Running text' : 'Small text'; };
  const on = g => Object.entries(g.tags).sort((a, b) => b[1] - a[1])[0][0].toLowerCase();
  const type = [...groups.values()].filter(g => g.count >= 2 || g.size >= 28).sort((a, b) => b.size - a.size || b.chars - a.chars).slice(0, 12).map(g => ({ role: label(g), on: on(g), family: g.family, size: g.size, weight: g.weight, line: g.line, tracking: g.tracking, count: g.count, example: g.example }));
  const radii = new Map(); for (const el of document.body.querySelectorAll('*')) { if (!vis(el)) continue; const cs = getComputedStyle(el), r = cs.borderTopLeftRadius; if (!r || r === '0px') continue; const painted = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.borderTopWidth !== '0px' || cs.boxShadow !== 'none' || cs.overflow !== 'visible' || el.tagName === 'IMG'; if (!painted) continue; const rect = el.getBoundingClientRect(); const v = parseFloat(r) >= Math.min(rect.width, rect.height) / 2 - 1 ? 'full (pill or circle)' : Math.round(parseFloat(r)) + 'px'; radii.set(v, (radii.get(v) || 0) + 1); }
  const widths = new Map(); for (const el of document.body.querySelectorAll('h1,h2,h3,p,ul,ol,[class]')) { if (!vis(el)) continue; const w = Math.round(el.getBoundingClientRect().width); if (w < innerWidth * .5 || w > innerWidth - 16) continue; widths.set(w, (widths.get(w) || 0) + 1); }
  const content = [...widths.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  // theme — the few values a component library asks a design for (kit.py writes them as design/shadcn/theme.css): each
  // is the one the page uses most for that job, read off what is drawn; a job the page never does is left out, not guessed
  const col = c => { let m = String(c || '').match(/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/); const v = m ? [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]] : (m = String(c || '').match(/[\d.]+/g)) && m.length >= 3 ? [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1] : null;
    if (!v || v[3] < .04) return null; const hex = '#' + v.slice(0, 3).map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join(''); return v[3] >= .995 ? hex : hex + Math.round(v[3] * 255).toString(16).padStart(2, '0'); };
  const most = map => [...map.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]); const add = (map, k, n = 1) => { if (k) map.set(k, (map.get(k) || 0) + n); };
  const ground = col(getComputedStyle(document.body).backgroundColor) || col(getComputedStyle(document.documentElement).backgroundColor) || '#ffffff';
  const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const inks = new Map(), fills = new Map(), lines = new Map(), boxes = new Map(), headFaces = new Map(), bodyFaces = new Map(); let mono = '';
  // what an element stands on: the nearest painted ground behind it — words on a dark band are not the page's ink
  const under = el => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = col(getComputedStyle(e).backgroundColor); if (c && c.length === 7) return c; if (getComputedStyle(e).backgroundImage !== 'none') return null; } return ground; };
  for (const el of document.body.querySelectorAll('*')) { if (!vis(el)) continue; const cs = getComputedStyle(el), r = el.getBoundingClientRect(), t = own(el), fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    const act = el.matches('a,button,[role=button],input[type=submit]') ? el : null, bg = col(cs.backgroundColor);
    if (act && bg && bg.length === 7 && r.height >= 28 && r.height < 90 && r.width < 480 && (el.innerText || '').trim()) { const ink = col(cs.color) || ''; const rad = parseFloat(cs.borderTopLeftRadius) || 0;
      add(fills, [bg, ink.slice(0, 7), rad >= Math.min(r.width, r.height) / 2 - 1 ? 'full' : Math.round(rad)].join('|')); }
    if (t.length >= 2) { if (/mono|courier|consolas|menlo/i.test(fam) && !mono) mono = fam; if (el.closest('h1,h2,h3')) add(headFaces, fam, t.length); else if (!el.closest('a,button,nav,footer')) add(bodyFaces, fam, t.length);
      if (!el.closest('a,button') && under(el) === ground) add(inks, (col(cs.color) || '').slice(0, 7), t.length); }
    if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && r.width > 40 && under(el.parentElement || el) === ground) add(lines, col(cs.borderTopColor));
    if (!act && bg && bg.length === 7 && bg !== ground && parseFloat(cs.borderTopLeftRadius) > 0 && r.width >= 160 && r.width < innerWidth * .7 && r.height >= 80 && ratio(bg, ground) < 1.6) add(boxes, bg); }
  const btn = (most(fills).find(k => ratio(k.split('|')[0], ground) >= 1.6) || '').split('|'), inkAll = [...inks.values()].reduce((a, b) => a + b, 0) || 1, grey = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) <= 40; };
  // the ink is the strongest colour that carries a real share of the words (a page of grey paragraphs under white headings has white ink and grey quiet text); the quiet text is the most used weaker grey
  const text = most(inks).filter(c => c && inks.get(c) / inkAll >= .12 && ratio(c, ground) >= 4.5).sort((a, b) => ratio(b, ground) - ratio(a, ground))[0] || most(inks).find(c => c && ratio(c, ground) >= 4.5),
    muted = most(inks).find(c => c && c !== text && grey(c) && ratio(c, ground) >= 3 && ratio(c, ground) < ratio(text || c, ground));
  const theme = { ground, text: text || null, muted: muted || null, primary: btn[0] || null, primary_text: btn[1] || null, radius: btn[2] === undefined || btn[2] === '' ? null : btn[2] === 'full' ? 'full' : +btn[2],
    border: most(lines).find(c => c && ratio(c.slice(0, 7), ground) < 4) || null, card: most(boxes)[0] || null, faces: { heading: most(headFaces)[0] || null, body: most(bodyFaces)[0] || null, mono: mono || null } };
  return { at: innerWidth, theme, type, radii: [...radii.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count })), width: { content } }; };
