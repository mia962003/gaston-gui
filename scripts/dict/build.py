"""Turns /tmp/fr.jsonl (French Wiktionary, French words) into Gaston's dictionary.

Output, in public/dict/<2 letters>.json, maps a lowercase word to entries:
  word:  {"w": "chat", "p": "n.m.", "m": [{"l": "Animal", "pt": ["gato"], "en": ["cat"], "x": "Le chat dort."}], "a": "https://...mp3"}
  form:  {"w": "raté", "of": "rater", "t": "participe passé"}
Only words with a Portuguese or English translation are kept, plus the conjugated/plural forms of those words.
scripts/dict/report/ gets a few raw samples and counts, to check the data."""
import json, os, re, unicodedata
from collections import Counter, defaultdict

SRC = '/tmp/fr.jsonl'
OUT = 'public/dict'
REPORT = 'scripts/dict/report'
SAMPLE_WORDS = {'chat', 'rater', 'raté', 'glace', 'se débrouiller', 'débrouille', 'corde', 'cordes', 'boulangerie', 'été', 'est', 'jsp',
                'bref', 'malgré', 'il pleut des cordes', 'faire les courses', 'épuisée', 'lendemain', 'mangeait', 'allons', 'yeux'}
os.makedirs(OUT, exist_ok=True)
os.makedirs(REPORT, exist_ok=True)

def fold(s):
    return unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()

def shard(key):
    f = re.sub(r'[^a-z]', '', fold(key))[:2]
    return f if len(f) == 2 else (f + '_')[:2] if f else '__'

POS = {'noun': 'n.', 'verb': 'v.', 'adj': 'adj.', 'adv': 'adv.', 'phrase': 'expr.', 'idiom': 'expr.', 'prep': 'prép.', 'conj': 'conj.',
       'pron': 'pron.', 'intj': 'interj.', 'interj': 'interj.', 'proverb': 'expr.', 'prep_phrase': 'expr.', 'det': 'dét.', 'article': 'art.',
       'name': 'n. pr.', 'num': 'num.', 'particle': 'part.', 'contraction': 'contr.', 'abbrev': 'abrév.'}
TENSES = [("participe passé", "participe passé"), ("participe présent", "participe présent"), ("présent de l’indicatif", "présent"),
          ("présent de l'indicatif", "présent"), ("imparfait", "imparfait"), ("passé simple", "passé simple"), ("futur", "futur"),
          ("conditionnel", "conditionnel"), ("subjonctif", "subjonctif"), ("impératif", "impératif"), ("pluriel", "pluriel"), ("féminin", "féminin")]

def pos_label(e):
    p = POS.get(e.get('pos', ''), '')
    tags = set(e.get('tags', []))
    if p == 'n.':
        p = 'n.f.' if 'feminine' in tags else 'n.m.' if 'masculine' in tags else 'n.'
    if p == 'v.' and re.match(r"^(se |s'|s’)", e.get('word', '')):
        p = 'v. pron.'
    return p

def form_of(e):
    """For inflected forms: the base word and a short French label for the form."""
    for s in e.get('senses', []):
        for fo in s.get('form_of', []) or []:
            if fo.get('word'):
                return fo['word'], tense_of(' '.join(s.get('glosses', [])))
        g = ' '.join(s.get('glosses', []))
        m = re.search(r"^(.*?)\s+(?:de|d’|d')\s*([\w’'\- ]+?)\.?$", g)
        if m and any(k in g.lower() for k in ('personne', 'participe', 'pluriel', 'féminin', 'forme')):
            return m.group(2).strip(), tense_of(g)
    return None, None

def tense_of(g):
    g = g.lower()
    for k, v in TENSES:
        if k in g: return v
    return ''

def clean_label(t):
    t = re.sub(r'\s*\((?:sens général|sens propre|sens figuré)\)\.?', '', t.strip(), flags=re.I).strip()
    if len(t) > 60: t = t[:57].rsplit(' ', 1)[0] + '…'
    return t.rstrip('.')

def audio(e):
    for s in e.get('sounds', []):
        u = s.get('mp3_url') or s.get('ogg_url')
        if u: return u
    return None

def ipa(e):
    for s in e.get('sounds', []):
        if s.get('ipa'): return s['ipa'].strip('\\/[] ')
    return None

lemmas = defaultdict(list)
forms = []
samples = []
stats = Counter()
pos_count, tag_count, tr_langs, keys_seen = Counter(), Counter(), Counter(), Counter()

with open(SRC, encoding='utf-8') as f:
    for line in f:
        try:
            e = json.loads(line)
        except ValueError:
            continue
        if e.get('lang_code', 'fr') != 'fr':
            continue
        stats['entries'] += 1
        w = e.get('word', '')
        if not w: continue
        pos_count[e.get('pos', '?')] += 1
        for k in e: keys_seen[k] += 1
        if w.lower() in SAMPLE_WORDS and len(samples) < 60:
            samples.append(e)
        trs = e.get('translations', []) or []
        for t in trs: tr_langs[t.get('lang_code', '?')] += 1
        base, tense = form_of(e)
        if base and not any(t.get('lang_code') in ('pt', 'en') for t in trs):
            forms.append({'w': w, 'of': base, 't': tense})
            for s in e.get('senses', []):
                for tg in s.get('tags', []): tag_count[tg] += 1
            continue
        groups = {}
        popularity = Counter()  # how many languages translate each meaning: the everyday meaning usually has the most
        for t in trs:
            label = clean_label(t.get('sense') or '')
            popularity[label] += 1
            lc = t.get('lang_code')
            if lc not in ('pt', 'en') or not t.get('word'): continue
            g = groups.setdefault(label, {'l': label, 'pt': [], 'en': []})
            if t['word'] not in g[lc] and len(g[lc]) < 3: g[lc].append(t['word'])
        if not groups: continue
        ex = None
        for s in e.get('senses', []):
            for x in s.get('examples', []) or []:
                if x.get('text') and 12 < len(x['text']) <= 110: ex = x['text']; break
            if ex: break
        meanings = sorted((g for g in groups.values() if g['pt'] or g['en']),
                          key=lambda g: (-bool(g['pt']), -popularity[g['l']]))[:3]
        if ex and meanings: meanings[0]['x'] = ex
        entry = {'w': w, 'p': pos_label(e), 'm': meanings}
        if (a := audio(e)): entry['a'] = a
        lemmas[w.lower()].append(entry)
        stats['lemmas'] += 1

# Fill missing Portuguese from Portuguese Wiktionary, when it was downloaded:
#  - Portuguese words translated into French ("ferreiro" -> forgeron): forgeron gets "ferreiro"
#  - French words explained in Portuguese, when the explanation is short enough to be a translation
pt_for = defaultdict(list)
if os.path.exists('/tmp/pt.jsonl'):
    with open('/tmp/pt.jsonl', encoding='utf-8') as f:
        for line in f:
            try: e = json.loads(line)
            except ValueError: continue
            lc, w = e.get('lang_code'), e.get('word', '')
            if lc == 'pt':
                for t in e.get('translations', []) or []:
                    fw = (t.get('word') or '').strip()
                    if t.get('lang_code') == 'fr' and fw and w not in pt_for[fw.lower()] and len(pt_for[fw.lower()]) < 3:
                        pt_for[fw.lower()].append(w)
            elif lc == 'fr':
                for sense in e.get('senses', [])[:2]:
                    g = ' '.join(sense.get('glosses', [])).strip().rstrip('.')
                    if g and len(g) <= 30 and '(' not in g and w not in ('',) and g not in pt_for[w.lower()] and len(pt_for[w.lower()]) < 3:
                        pt_for[w.lower()].append(g)
for k, es in lemmas.items():
    extra = pt_for.get(k)
    if not extra: continue
    for e in es:
        if any(m['pt'] for m in e['m']): continue
        e['m'][0]['pt'] = extra[:3]
        e['m'].sort(key=lambda m: not m['pt'])
        stats['portuguese_filled'] += 1

kept = set(lemmas)
out = defaultdict(dict)
for k, es in lemmas.items():
    out[shard(k)].setdefault(k, []).extend(es)
for fm in forms:
    if fm['of'].lower() in kept:
        out[shard(fm['w'])].setdefault(fm['w'].lower(), []).append(fm)
        stats['forms'] += 1

# reverse index: a Portuguese or English word -> the French words it translates ("gato" -> chat)
rev = defaultdict(lambda: defaultdict(list))
for k, es in lemmas.items():
    for e in es:
        for m in e['m']:
            for t in m['pt'] + m['en']:
                t2 = re.sub(r'^(to|the|a|an|o|a|os|as|um|uma) ', '', fold(t)).strip()
                if 1 < len(t2) < 30 and k not in rev[shard(t2)][t2]:
                    rev[shard(t2)][t2].append(k)
os.makedirs(f'{OUT}/r', exist_ok=True)
for name, data in rev.items():
    open(f'{OUT}/r/{name}.json', 'w', encoding='utf-8').write(json.dumps({t: ks[:6] for t, ks in data.items()}, ensure_ascii=False, separators=(',', ':')))

total = 0
for name, data in out.items():
    s = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    total += len(s.encode())
    open(f'{OUT}/{name}.json', 'w', encoding='utf-8').write(s)
stats['files'] = len(out)
stats['megabytes'] = round(total / 1e6, 1)

json.dump(samples, open(f'{REPORT}/samples.json', 'w'), ensure_ascii=False, indent=1)
json.dump({'stats': stats, 'pos': pos_count.most_common(60), 'form_tags': tag_count.most_common(80),
           'translation_langs': tr_langs.most_common(15), 'keys': keys_seen.most_common(40)},
          open(f'{REPORT}/stats.json', 'w'), ensure_ascii=False, indent=1)
print(dict(stats))

# hand fixes (slang, wrong translations), a sentence for every card, how common each word is (fixes.py, borrow.py, freq.py)
import subprocess, sys
for step in ('fixes.py', 'borrow.py', 'freq.py'):
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), step), OUT], check=True)
