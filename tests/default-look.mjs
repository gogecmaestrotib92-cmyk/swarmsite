// default-look.mjs — the measure of what a page shares with a library's default page names what is there and nothing else.
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { launch } from '../lib/qa/package_compare.mjs'; import { TELLS, DEFAULT_FACES } from '../lib/qa/default_look.mjs';
const page = body => `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{background:#fff;color:#111;font:16px/1.5 ${'FACE'}}</style></head><body>${body}</body></html>`;
const card = `<div style="width:300px;height:200px;padding:20px;border:1px solid #e5e5e5;border-radius:10px;box-shadow:0 1px 2px rgba(0,0,0,.06)"><h3>Fast</h3><p>It does the thing you need it to do quickly.</p></div>`;
const DEFAULT = page(`<header><a href="/" style="display:inline-block;padding:10px 16px;background:#111;color:#fff">Sign in</a></header>
 <section style="padding:80px;text-align:center"><h1>Build faster</h1><p>Words under it.</p>
  <a href="#a" style="display:inline-block;padding:12px 20px;height:46px;background:#2563eb;color:#fff;border-radius:8px">Get started</a>
  <a href="#b" style="display:inline-block;padding:12px 20px;height:46px;border:1px solid #ddd;border-radius:8px;margin-left:12px;color:#db2777">Learn more</a></section>
 <section style="display:flex;gap:24px;padding:40px">${card}${card}${card}</section>
 <p><span style="color:#db2777">pink one</span> <span style="color:#db2777">pink two</span> <span style="color:#db2777">pink three</span> <a href="#" style="color:#2563eb">blue</a> <a href="#" style="color:#2563eb">blue</a></p>`).replace('FACE', 'Inter, sans-serif');
const OWN = page(`<header><a href="/" style="display:inline-block;padding:10px 16px;background:#111;color:#fff">Sign in</a></header>
 <section style="padding:80px"><h1 style="font:400 96px/1 Besley,serif">A studio for slow furniture</h1><p>Words under it, a full sentence of them.</p>
  <a href="#a" style="display:inline-block;padding:12px 20px;background:#111;color:#fff">See the work</a></section>
 <section style="padding:40px;display:grid;grid-template-columns:2fr 1fr;gap:40px"><div><h2>Oak</h2><p>One long column of running words about the work.</p></div><div><h2>Ash</h2><p>A narrower one beside it.</p></div></section>`).replace('FACE', 'Besley, serif');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-')); const b = await launch();
const read = async html => { const f = path.join(dir, Math.random().toString(36).slice(2) + '.html'); fs.writeFileSync(f, html); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); await p.goto('file://' + f); const r = await p.evaluate(TELLS, DEFAULT_FACES); await ctx.close(); return r; };
try {
  const d = await read(DEFAULT);
  for (const t of ['two_buttons', 'card_grid', 'accents', 'default_face', 'soft_boxes']) assert.ok(d.tells.includes(t), `the default page shows ${t}: ${JSON.stringify(d.tells)}`);
  assert.equal(d.readings.card_grid[0].in_a_row, 3); assert.deepEqual(d.readings.two_buttons[0], ['Get started', 'Learn more']);
  const o = await read(OWN);
  assert.deepEqual(o.tells, [], `a page with one button, one face, no boxes shows none: ${JSON.stringify(o)}`);
  console.log('default-look: ok');
} finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
