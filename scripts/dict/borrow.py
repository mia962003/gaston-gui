"""Give every dictionary word a sentence to show on its card.

Words whose Wiktionary entry has no example borrow one:
  1. from Gaston's packs and word-of-the-day list (written for those words), else
  2. from another entry's example that uses the word as a whole word (shortest readable one).
The borrowed sentence goes in "b" on the entry: it's only used as the card's example, never shown
under a meaning in the definition sheet (it may illustrate another sense).

Usage: python3 scripts/dict/borrow.py public/dict   (build.py runs it at the end)
"""
import glob, json, os, re, sys, unicodedata
from collections import defaultdict

OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/dict'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')

def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s.lower().replace('’', "'")) if unicodedata.category(c) != 'Mn')
def bare(w):
    return re.sub(r"^(le |la |les |l'|un |une |des )", '', w.lower().replace('’', "'")).strip()
TOK = re.compile(r"[a-zà-ÿœæç]+(?:[-'][a-zà-ÿœæç]+)*")

files = {f: json.load(open(f, encoding='utf-8')) for f in glob.glob(os.path.join(OUT, '*.json'))}

ours = {}
for pk in json.load(open(os.path.join(ROOT, 'src/data/packs.json'), encoding='utf-8')):
    for w in pk['words']:
        if w.get('example'): ours.setdefault(bare(w['fr']), w['example'])
for w in json.load(open(os.path.join(ROOT, 'src/data/motsDuJour.json'), encoding='utf-8')):
    if w.get('example'): ours.setdefault(bare(w['fr']), w['example'])

sents = []
for data in files.values():
    for es in data.values():
        for e in es:
            for m in e.get('m', []):
                if m.get('x') and 20 <= len(m['x']) <= 100: sents.append(m['x'])
sents = sorted(set(sents), key=len)
by_tok = defaultdict(list)
for i, s in enumerate(sents):
    for t in set(TOK.findall(s.lower().replace('’', "'"))): by_tok[t].append(i)

def find(w):
    w = w.lower().replace('’', "'")
    parts = TOK.findall(w)
    if not parts: return None
    cand = by_tok.get(parts[0], [])
    if len(parts) > 1:
        cand = [i for i in cand if re.search(r'(?<![a-zà-ÿ])' + re.escape(w) + r'(?![a-zà-ÿ])', sents[i].lower().replace('’', "'"))]
    return sents[cand[0]] if cand else None  # sents are sorted by length: the first is the shortest

n_ours = n_found = n_none = 0
for f, data in files.items():
    changed = False
    for key, es in data.items():
        for e in es:
            if 'm' not in e or any(m.get('x') for m in e['m']): continue
            x = ours.get(bare(e['w'])) or find(e['w'])
            if x:
                if e.get('b') != x: e['b'] = x; changed = True
                if bare(e['w']) in ours: n_ours += 1
                else: n_found += 1
            else: n_none += 1
    if changed:
        open(f, 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print({'from_packs': n_ours, 'borrowed': n_found, 'still_without': n_none})
