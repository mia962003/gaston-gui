"""Hand fixes on top of Wiktionary, applied after every build (build.py runs it, then borrow.py).

1. fixes.tsv: everyday and slang words whose Wiktionary translations are wrong or missing
   ("sou" -> "Sou", "déconner" -> "decunt"...). One row per meaning; ';' splits a row into several
   meanings. mode "replace" keeps only these meanings, "first" puts them first and keeps the others.
   Words the dictionary doesn't have are added.
2. A translation that is just the French word with a capital ("sou" -> "Sou") is dropped.

Usage: python3 scripts/dict/fixes.py public/dict
"""
import glob, json, os, sys, unicodedata
from collections import OrderedDict

OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/dict'
HERE = os.path.dirname(os.path.abspath(__file__))
def fold(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')
def shard(k):
    f = ''.join(c for c in fold(k) if 'a' <= c <= 'z')[:2]
    return f if len(f) == 2 else (f + '_' if f else '__')
def typo(s):
    import re
    return re.sub(r'\s*([?!:;])', ' \\1', s.replace("'", '’'))

rows = OrderedDict()
for line in open(os.path.join(HERE, 'fixes.tsv'), encoding='utf-8'):
    if not line.strip() or line.startswith('#'): continue
    w, p, pt, en, x, mode = line.rstrip('\n').split('\t')
    rows.setdefault((w.replace('’', "'"), p), []).append((pt, en, x, mode))

files = {}
def data(name):
    if name not in files:
        f = os.path.join(OUT, name + '.json')
        files[name] = json.load(open(f, encoding='utf-8')) if os.path.exists(f) else {}
    return files[name]

dropped = 0
for f in glob.glob(os.path.join(OUT, '*.json')):
    name = os.path.basename(f)[:-5]
    for es in data(name).values():
        for e in es:
            if 'm' not in e: continue
            for m in e['m']:
                for lang in ('pt', 'en'):
                    keep = [t for t in m[lang] if not (fold(t) == fold(e['w']) and t[:1].isupper() and not e['w'][:1].isupper())]
                    dropped += len(m[lang]) - len(keep); m[lang] = keep
            e['m'] = [m for m in e['m'] if m['pt'] or m['en']] or e['m']

fixed = added = 0
for (w, p), rs in rows.items():
    meanings = []
    for pt, en, x, mode in rs:
        pts, ens = pt.split(';'), en.split(';')
        for i in range(max(len(pts), len(ens))):
            meanings.append({'l': '', 'pt': [t.strip() for t in (pts[i] if i < len(pts) else '').split(',') if t.strip()],
                             'en': [t.strip() for t in (ens[i] if i < len(ens) else '').split(',') if t.strip()]})
    meanings[0]['x'] = typo(rs[0][2])
    replace = any(r[3] == 'replace' for r in rs)
    k = w.lower()
    d = data(shard(k)); es = d.setdefault(k, [])
    lem = [e for e in es if 'm' in e and (e['p'] == p or not p)] or [e for e in es if 'm' in e]
    if lem:
        e = lem[0]
        old = [] if replace else [m for m in e['m'] if not any(set(m['en']) & set(n['en']) for n in meanings)]
        for m in old: m.pop('x', None) if False else None
        e['m'] = meanings + old
        e['p'] = p or e['p']
        e.pop('b', None)
        fixed += 1
    else:
        es.insert(0, {'w': w.replace("'", '’') if "'" in w else w, 'p': p, 'm': meanings}); added += 1

for name, d in files.items():
    open(os.path.join(OUT, name + '.json'), 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print({'fixed': fixed, 'added': added, 'self_translations_dropped': dropped})
