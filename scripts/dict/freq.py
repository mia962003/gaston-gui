"""How common each dictionary word is, for the search box: public/dict/freq.json = {"manger": 380, ...}.

Rank 1 is the most common word. A lemma takes the best rank among itself and its forms
("va" makes "aller" common). Source: FrequencyWords, OpenSubtitles 2018, top 50,000 (CC BY-SA 4.0).
Run after build.py (it calls this), or alone: python scripts/dict/freq.py
"""
import json, os, urllib.request

URL = 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/fr/fr_50k.txt'
DICT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'dict')

src = os.environ.get('FREQ_FILE')
text = open(src, encoding='utf-8').read() if src else urllib.request.urlopen(URL).read().decode('utf-8')
rank = {}
for i, line in enumerate(text.splitlines()):
    w = line.split(' ')[0].strip().lower()
    if w and w not in rank: rank[w] = i + 1

best = {}
for name in sorted(os.listdir(DICT)):
    if not name.endswith('.json') or name == 'freq.json': continue
    data = json.load(open(os.path.join(DICT, name), encoding='utf-8'))
    for key, entries in data.items():
        r = rank.get(key.lower())
        if r is None: continue
        for e in entries:
            lemma = (e['of'] if 'of' in e else e['w']).lower()
            if r < best.get(lemma, 10**9): best[lemma] = r

json.dump(dict(sorted(best.items(), key=lambda x: x[1])), open(os.path.join(DICT, 'freq.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'freq.json: {len(best)} words ranked')
