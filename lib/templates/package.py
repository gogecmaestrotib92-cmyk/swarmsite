"""package.py — the package a client downloads: the page of the preview, whole, asking the network for nothing.

    build(slug, d, media_root, out_zip, cache=None, fetch=None) -> {'zip', 'files', 'media', 'fonts', 'bytes', 'page'}
    verify(preview, out_zip, workdir, tolerance=0.005) -> the comparison (lib/qa/package_compare.mjs); ['ok'] says deliver or refuse
    verify_many([(preview, out_zip)], workdir) -> the same for several, in one browser side by side: one result each
    python3 lib/templates/package.py <slug> <data.json> <media root> <out.zip> [--verify]

The zip holds
    index.html   the SAME render as the preview (registry.render), its media beside it under media/
    media/…      only the files the page asks for
    fonts/…      the files of the Google Fonts stylesheet the page links, for the letters the page has; the stylesheet
                 itself is written into the page as @font-face rules that point at them
    data.json    the client's data the page was rendered from
    design/…     the design kit (kit.py): the page taken apart — tokens.css, design.css, design.js, each section as a
                 file of its own, page.html (the page put together again from those parts), DESIGN.md
    README.txt
and no address outside itself that a browser would fetch (links to the client's own pages stay links). build()
refuses — PackageError — when a picture the page asks for is not in `media_root`, when a font cannot be had, or
when any outside request is left in the page.

Identical look is not assumed, it is measured: verify() unpacks the zip into an empty folder, opens it offline in
headless Chrome at 1440 and 390 beside the preview and compares screenshots screen by screen; a package that
differs by more than the tolerance, is of another height, loads other faces or asks for anything outside is refused.
The kit is held to the same: design/page.html is opened beside them and compared with the preview by the same rule,
and a kit whose page differs refuses the package. What the comparison read of the page (its type, corners, measure)
is then written into design/DESIGN.md of the delivered zip — the only file that changes after the comparison, and a
file no page loads.

Fonts are fetched once and kept (cache: $SWARMSITE_FONT_CACHE, else a folder in the system's temp directory). This is
the only network use of the template path, and it happens when a package is built, never when a page is rendered.
"""
import hashlib
import html
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
TOOL = HERE.parent / 'qa' / 'package_compare.mjs'
# The stylesheet a current browser gets: woff2, split by script. Google serves Macs other files (unhinted) than every
# other system (hinted): measured 2026-11-12, all 33 files of one stylesheet differ between a Mac UA and a Linux or
# Windows one. A Linux or Windows browser draws the two sets at different widths and line heights, so a package built
# with the Mac set and compared on the Linux worker was 28 px shorter than its preview and refused on every screen.
# The hinted set is what most visitors' browsers get and draws the same on a Mac (which ignores hinting).
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
FONT_HOSTS = ('https://fonts.googleapis.com/', 'https://fonts.gstatic.com/')
# What the client reads first after the download (owner, 2026-11-15): written for someone who has never put a page
# online. Every sentence is something the product does (tests/test_templates_package.py holds it to the zip).
README = """%(name)s — your design

This folder is your design, and it is yours: the finished page, and the
same page taken apart so you can build the rest of your site in it. Its
HTML and CSS, its pictures and its typefaces are all here. Nothing is
kept back with us. It works on its own: no account, no subscription, and
it loads nothing from anywhere else.

Use it as you like: build your site in this look, hand it to whoever
builds your site (a person or an AI tool), or put the finished page
online as it is.


1. HAVE A LOOK

   Unzip the download, open the folder and double-click index.html.
   It opens in your browser: the same page you saw in the preview.

   This is only you, looking at it on your own computer. Nobody else can
   see it yet. (A phone can keep the zip, but looking at the page and
   working with it is best done on a computer.)


2. BUILD YOUR SITE IN THIS LOOK

   Open the folder design. It holds the page as parts:

     tokens.css    the colours and other values the whole look hangs on
     design.css    every style of the page, typefaces included
     design.js     the page's movement
     sections      each part of the page as a file of its own
     page.html     the page put together from those parts: copy it to
                   start a new page
     DESIGN.md     the look written down, and how to build with it

   Start with DESIGN.md. It says how to make a new page from the parts so
   that it looks like this one, and it ends with a short text to paste to
   Cursor, Claude Code or whichever AI tool writes your pages, so the tool
   keeps to your design instead of inventing its own.

   Keep the folders named as they are and beside each other: the parts
   find the pictures and typefaces by those names.


3. OR PUT THE FINISHED PAGE ONLINE AS IT IS

   A page is on the internet once its files are with a web host. Keep the
   files and folders named as they are.

   You already have hosting (where your present site or your domain is):
     a. Sign in to its control panel and open the file manager, or connect
        with an FTP program.
     b. Open the folder of your site. It is usually called public_html,
        www or htdocs.
     c. If your old site is in there, save a copy of it first.
     d. Upload index.html and the folders media and fonts. index.html must
        lie directly in the site's folder, not inside another folder.
     e. Open your address in a browser. Your new page is there.

   You have no hosting yet:
     Any host for "static" sites will do. Some let you drag this folder
     into the browser and give you an address at once, on a free plan:
     Netlify Drop and Cloudflare Pages are two. Your own domain is added
     afterwards in that host's settings, under "custom domain".

   Someone else looks after your site:
     Send them this zip. It is all they need.

   Once it is online, open it on your phone as well as your computer, and
   press every button and link once: the phone number, the email, the
   booking, the menu. They lead where they led on the page you edited.


4. CHANGE SOMETHING LATER

   The easy way: sign in at swarmsite.si, open your project, press Edit,
   make the change and download again. A design you paid for is paid for
   once, so the next download costs nothing.

   By hand: index.html is plain HTML and opens in any text editor. To swap
   a picture, put the new one in media under the old one's file name. A
   colour changed in design/tokens.css changes on every page you built
   from the parts (index.html keeps its own copy of the styles).


WHAT IS IN THE FOLDER

   index.html   the finished page: its HTML and CSS in one file
   design       the same page as parts to build with (see 2)
   media        its pictures and films
   fonts        its typefaces (open licences; they travel with the page)
   data.json    the words, links and pictures the page was made from;
                the page does not need it online
   README.txt   this note; the page does not need it online

Made with Swarmsite.
"""
# the visitor never reads which reference a template was rebuilt from (owner, 2026-11-12): not here, not in a file name


class PackageError(Exception):
    """the package cannot be built as promised"""


def _registry():
    key = 'swarmsite_templates_registry'
    if key not in sys.modules:
        spec = importlib.util.spec_from_file_location(key, HERE / 'registry.py')
        mod = importlib.util.module_from_spec(spec)
        sys.modules[key] = mod
        spec.loader.exec_module(mod)
    return sys.modules[key]


def font_cache():
    d = Path(os.environ.get('SWARMSITE_FONT_CACHE') or Path(tempfile.gettempdir()) / 'swarmsite-fonts')
    d.mkdir(parents=True, exist_ok=True)
    return d


def fetch_cached(url, cache=None):
    """the bytes at a Google Fonts address, from the cache or fetched once"""
    if not url.startswith(FONT_HOSTS):
        raise PackageError('not a Google Fonts address: %s' % url[:80])
    # the same stylesheet address answers each system with other files: what was kept under another UA is not reused
    f = Path(cache or font_cache()) / hashlib.sha256((UA + '\n' + url).encode()).hexdigest()[:32]
    if f.is_file() and f.stat().st_size:
        return f.read_bytes()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30) as r:
            data = r.read()
    except Exception as ex:
        raise PackageError('could not fetch %s: %s' % (url[:80], ex)) from ex
    if not data:
        raise PackageError('nothing at %s' % url[:80])
    tmp = f.with_suffix('.part')
    tmp.write_bytes(data)
    tmp.replace(f)
    return data


def _in_range(spec, used):
    """does a unicode-range (U+0460-052F, U+20B4, U+4??) hold one of the code points the page uses"""
    for part in spec.split(','):
        m = re.match(r'^\s*U\+([0-9A-Fa-f?]{1,6})(?:-([0-9A-Fa-f]{1,6}))?\s*$', part)
        if not m:
            return True                                              # a range this cannot read: keep the face
        lo = int(m.group(1).replace('?', '0'), 16)
        hi = int(m.group(2), 16) if m.group(2) else int(m.group(1).replace('?', 'F'), 16)
        if any(lo <= c <= hi for c in used):
            return True
    return False


def localise_fonts(page, fetch=None, cache=None):
    """(page, {'fonts/<file>': bytes}) — every Google Fonts stylesheet the page links, written into the page as
    @font-face rules whose files are in fonts/. Only the faces for letters the page has are kept: the ones a browser
    would have fetched for it."""
    fetch = fetch or (lambda url: fetch_cached(url, cache))
    used = {ord(c) for c in html.unescape(page)}
    files = {}

    def one(m):
        tag = m.group(0)
        href = re.search(r'href=(["\'])(.*?)\1', tag)
        if not href or 'stylesheet' not in tag.lower():
            return ''                                                # a preconnect to the font hosts: nothing to connect to any more
        css = fetch(html.unescape(href.group(2)))
        css = css.decode('utf-8') if isinstance(css, bytes) else css
        rules = []
        for block in re.findall(r'@font-face\s*\{[^}]*\}', css):
            rng = re.search(r'unicode-range:\s*([^;}]+)', block)
            if rng and not _in_range(rng.group(1), used):
                continue

            def local(u):
                url = u.group(2)
                ext = (re.search(r'\.(woff2|woff|ttf|otf)(?:$|\?)', url) or [None, 'woff2'])[1]
                name = 'fonts/%s.%s' % (hashlib.sha256(url.encode()).hexdigest()[:16], ext)
                files[name] = fetch(url)
                return 'url(%s)' % name
            rules.append(re.sub(r'\s+', ' ', re.sub(r'url\((["\']?)(https://fonts\.gstatic\.com/[^)"\']+)\1\)', local, block)))
        if not rules:
            raise PackageError('the stylesheet %s gave no face for the page' % href.group(2)[:80])
        return '<style data-fonts="local">' + ''.join(rules) + '</style>'
    page = re.sub(r'<link\b[^>]*https://fonts\.(?:googleapis|gstatic)\.com[^>]*>', one, page)
    return page, files


def outside(page):
    """every address in the page that a browser would fetch from outside the package (a link a visitor may click is
    not one)"""
    found = []
    for tag, attrs in re.findall(r'<(\w+)\b([^>]*)>', re.sub(r'<(script|style)\b[^>]*>.*?</\1>', lambda m: m.group(0).split('>')[0] + '>', page, flags=re.S | re.I)):
        if tag.lower() in ('a', 'area'):
            continue
        if tag.lower() == 'link' and re.search(r'rel=["\']?(?:canonical|alternate|me|author|license|next|prev)\b', attrs, re.I):
            continue
        for m in re.finditer(r'\b(?:src|href|poster|srcset|data|action)=(["\'])\s*((?:https?:)?//[^"\']+)\1', attrs, re.I):
            if tag.lower() != 'form':
                found.append(html.unescape(m.group(2))[:120])
    for block in re.findall(r'<style\b[^>]*>(.*?)</style>', page, flags=re.S | re.I) + re.findall(r'style=(["\'])(.*?)\1', page, flags=re.S):
        css = block if isinstance(block, str) else block[1]
        found += [u[:120] for u in re.findall(r'url\(\s*["\']?((?:https?:)?//[^)"\']+)', css)] + [u[:120] for u in re.findall(r'@import\s+["\']((?:https?:)?//[^"\']+)', css)]
    return list(dict.fromkeys(found))


def build(slug, d, media_root, out_zip, cache=None, fetch=None, root=None):
    R = _registry()
    data = {k: v for k, v in d.items() if not k.startswith('_')}
    used = R.media_used(slug, data, root)
    nested = all(p.startswith('media/') for p in used)
    base = '' if nested else 'media/'
    page = R.render(slug, data, base, root=root)
    media = {}
    for p in used:
        if '..' in Path(p).parts or Path(p).is_absolute():
            raise PackageError('a media path that leaves the package: %s' % p)
        f = Path(media_root) / p
        if not f.is_file():
            raise PackageError('the page asks for %s, which is not in %s' % (p, media_root))
        media[base + p] = f.read_bytes()
    page, fonts = localise_fonts(page, fetch, cache)
    left = outside(page)
    if left:
        raise PackageError('the page still asks outside the package for: ' + ', '.join(left[:5]))
    name = (data.get('brand') or {}).get('name') or 'Your page'
    try:
        design = _kit().kit(page, None, name)                          # the same page, taken apart to build with
    except Exception as ex:
        raise PackageError('the design kit could not be cut from the page: %s' % str(ex)[:200])
    files = {**design, 'index.html': page.encode('utf-8'), 'data.json': (json.dumps(data, ensure_ascii=False, indent=1) + '\n').encode('utf-8'),
             'README.txt': (README % {'name': name, 'slug': slug}).encode('utf-8'), **media, **fonts}
    out_zip = Path(out_zip)
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED) as z:      # the same input gives the same zip, byte for byte
        for n in sorted(files):
            info = zipfile.ZipInfo(n, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_STORED if n.rsplit('.', 1)[-1].lower() in ('jpg', 'jpeg', 'png', 'webp', 'avif', 'mp4', 'webm', 'woff2', 'woff') else zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, files[n])
    return {'zip': str(out_zip), 'files': sorted(files), 'media': sorted(media), 'fonts': sorted(fonts), 'bytes': out_zip.stat().st_size, 'page': page}


def _kit():
    here = Path(__file__).resolve().parent
    name = 'swarmsite_templates_kit'
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, here / 'kit.py')
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def describe(out_zip, measured):
    """Write what the comparison read of the page (its type, corners, measure) into design/DESIGN.md of the zip. Every
    other file stays byte for byte what was compared; a zip without a kit, or a reading that is not one, is left alone."""
    if not isinstance(measured, dict) or not measured.get('type'):
        return False
    out_zip = Path(out_zip)
    with zipfile.ZipFile(out_zip) as z:
        infos = z.infolist()
        files = {i.filename: z.read(i) for i in infos}
    if 'design/DESIGN.md' not in files or 'index.html' not in files:
        return False
    try:
        name = ((json.loads(files['data.json']).get('brand') or {}).get('name') if 'data.json' in files else '') or 'Your page'
        made = _kit().kit(files['index.html'].decode('utf-8'), measured, name)
        files['design/DESIGN.md'] = made['design/DESIGN.md']
        extra = {k: v for k, v in made.items() if k.startswith('design/shadcn/')}      # the theme exists only once the page was measured
    except Exception:
        return False
    tmp = out_zip.with_suffix(out_zip.suffix + '.part')
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as z:
        for i in infos:
            info = zipfile.ZipInfo(i.filename, date_time=i.date_time)
            info.compress_type, info.external_attr = i.compress_type, i.external_attr
            z.writestr(info, files[i.filename])
        for n in sorted(extra):
            if n not in files:
                info = zipfile.ZipInfo(n, date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type, info.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
                z.writestr(info, extra[n])
    tmp.replace(out_zip)
    return True


def unpack(out_zip, folder):
    """the zip into an EMPTY folder, nothing written outside it"""
    folder = Path(folder)
    if folder.exists() and any(folder.iterdir()):
        raise PackageError('%s is not empty' % folder)
    folder.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip) as z:
        for n in z.namelist():
            if n.startswith('/') or '..' in Path(n).parts:
                raise PackageError('a path in the zip that leaves the folder: %s' % n)
        z.extractall(folder)
    return folder


def verify(preview, out_zip, workdir, tolerance=0.005, shots=None, timeout=600):
    """Unpack into workdir/package (must be empty), open it offline beside the preview, compare. The result's 'ok' is
    the verdict: deliver, or refuse. A comparison that could not be made is a refusal."""
    try:
        folder = unpack(out_zip, Path(workdir) / 'package')
    except (PackageError, OSError, zipfile.BadZipFile) as ex:
        return {'ok': False, 'why': ['the package could not be unpacked: %s' % ex]}
    cmd = ['node', str(TOOL), str(preview), str(folder / 'index.html'), '--tolerance', str(tolerance)] + (['--shots', str(shots)] if shots else [])
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        res = json.loads(r.stdout.strip().splitlines()[-1])
        assert isinstance(res.get('ok'), bool)
    except Exception as ex:
        err = locals().get('r')
        return {'ok': False, 'why': ['the comparison could not be made: %s %s' % (type(ex).__name__, (err.stderr if err is not None else str(ex))[-300:])]}
    if res['ok']:
        describe(out_zip, (res.get('kit') or {}).get('measured'))
    return res


def verify_many(pairs, workdir, tolerance=0.005, timeout=None):
    """[(preview, out_zip)] -> one result for each, in order: the designs of one job compared in ONE browser, side by
    side (lib/qa/package_compare.mjs with several pairs). Each result is what verify() gives for that pair; a pair that
    could not be unpacked or compared is refused by itself, the others keep their own verdicts."""
    res, ready = [None] * len(pairs), []
    for k, (preview, out_zip) in enumerate(pairs):
        try:
            ready.append((k, preview, unpack(out_zip, Path(workdir) / str(k) / 'package')))
        except (PackageError, OSError, zipfile.BadZipFile) as ex:
            res[k] = {'ok': False, 'why': ['the package could not be unpacked: %s' % ex]}
    if ready:
        cmd = ['node', str(TOOL)] + [str(x) for _, preview, folder in ready for x in (preview, folder / 'index.html')] + ['--tolerance', str(tolerance)]
        got, why = [], ''
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout or 120 + 80 * len(ready))   # three: 360 s, inside the worker's own limit for the call
            why = (r.stderr or '')[-300:]
            for line in r.stdout.strip().splitlines():
                try:
                    x = json.loads(line)
                except ValueError:
                    continue
                if isinstance(x, dict) and isinstance(x.get('ok'), bool):
                    got.append(x)
        except (OSError, subprocess.SubprocessError) as ex:
            why = '%s %s' % (type(ex).__name__, str(ex)[-300:])
        if len(got) != len(ready):                                    # an answer for every pair, or none of them is trusted
            got = [{'ok': False, 'why': ['the comparison could not be made: %s' % (why or 'the tool answered for %d of %d' % (len(got), len(ready)))]}] * len(ready)
        for (k, _, _), x in zip(ready, got):
            res[k] = x
            if x.get('ok'):
                describe(pairs[k][1], (x.get('kit') or {}).get('measured'))
    return res


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    if len(a) != 4:
        raise SystemExit(__doc__)
    slug, data_file, media_root, out = a
    d = json.loads(Path(data_file).read_text(encoding='utf-8'))
    try:
        rep = build(slug, d, media_root, out)
    except PackageError as ex:
        raise SystemExit('refused: %s' % ex)
    print('%s: %d files, %d media, %d font files, %.0f kB' % (rep['zip'], len(rep['files']), len(rep['media']), len(rep['fonts']), rep['bytes'] / 1000))
    if '--verify' in sys.argv:
        with tempfile.TemporaryDirectory(prefix='package-') as tmp:
            prev = Path(tmp) / 'preview.html'
            prev.write_text(_registry().render(slug, {k: v for k, v in d.items() if not k.startswith('_')}, Path(media_root).resolve().as_uri() + '/'), encoding='utf-8')
            res = verify(prev, out, tmp)
        print(json.dumps({k: v for k, v in res.items() if k != 'widths'}, ensure_ascii=False))
        for w in res.get('widths') or []:
            print('  %s: %d screens, worst %.2f %% of pixels, heights %s / %s' % (w['at'], w['screens'], w['worst'] * 100, w['height_preview'], w['height_package']))
        sys.exit(0 if res['ok'] else 1)
