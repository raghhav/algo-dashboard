"""Puts the nine dashboard pages together from src/. Each page comes out as one HTML file with nothing to download.

    python3 build.py                 writes index.html, fno/, basket/, hft/, expiry/, highrisk/, overnight/, us/ and us/buzz/ here
    python3 build.py --check         only says whether those files are up to date
    python3 build.py --india DIR     also copies the India pages into DIR (dashboard/ in the private intraday-algo repo)
    python3 build.py --us DIR        also copies the US pages into DIR (dashboard/ in the private usalgo repo)
"""
import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
YAML = 'https://cdnjs.cloudflare.com'
# page: shared money and time helpers, public path, name of the private copy, browser title
PAGES = {
    'cash': ('india', 'index.html', 'index.html', 'India cash · Trade History'),
    'fno': ('india', 'fno/index.html', 'fno.html', 'India F&amp;O · Trade History'),
    'basket': ('india', 'basket/index.html', 'basket.html', 'Random basket · Trade History'),
    'hft': ('india', 'hft/index.html', 'hft.html', 'India HFT · Trade History'),
    'expiry': ('india', 'expiry/index.html', 'expiry.html', 'India expiry · Trade History'),
    'highrisk': ('india', 'highrisk/index.html', 'highrisk.html', 'India high risk · Trade History'),
    'overnight': ('india', 'overnight/index.html', 'overnight.html', 'India overnight · Trade History'),
    'intraday': ('us', 'us/index.html', 'index.html', 'US intraday · Trade History'),
    'buzz': ('us', 'us/buzz/index.html', 'buzz.html', 'US buzz swing · Trade History'),
}


NO_OLD = {'expiry', 'highrisk', 'overnight'}     # made after the layout from before, so there is no old.html next to them
TO_OLD = ("<script>try { if (localStorage.getItem('algo-layout') === 'old') location.replace('old.html' + location.search + location.hash); } "
          "catch (e) { /* private mode */ }</script>\n")


def read(name):
    return (SRC / name).read_text(encoding='utf-8').strip('\n')


def build(page):
    region, _, _, title = PAGES[page]
    js = '\n\n'.join(read(f) for f in ('common.js', f'{region}.js', 'charts.js', 'analysis.js', f'pages/{page}.js', 'shell.js'))
    if '</script' in js:
        sys.exit(f'{page}: a script may not contain a closing script tag')
    yaml = page == 'cash'
    parts = {'title': title, 'to-old': '' if page in NO_OLD else TO_OLD, 'css': read('fonts.css') + '\n' + read('kit.css'), 'js': js, 'script-src': f' {YAML}' if yaml else '',
             'head': f'<script src="{YAML}/ajax/libs/js-yaml/4.1.0/js-yaml.min.js" defer></script>\n' if yaml else ''}
    return re.sub(r'\{\{([\w-]+)\}\}', lambda m: parts[m[1]], read('page.html')) + '\n'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--india', type=Path)
    ap.add_argument('--us', type=Path)
    a = ap.parse_args()
    stale = []
    for page, (region, public, private, _) in PAGES.items():
        html, copies = build(page), [ROOT / public]
        folder = a.india if region == 'india' else a.us
        if folder:
            copies.append(folder / private)
        for path in copies:
            if path.exists() and path.read_text(encoding='utf-8') == html:
                continue
            stale.append(str(path))
            if not a.check:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(html, encoding='utf-8')
    print('\n'.join(('out of date: ' if a.check else 'written: ') + s for s in stale) or 'up to date')
    return 1 if a.check and stale else 0


if __name__ == '__main__':
    sys.exit(main())
