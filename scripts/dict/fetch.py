"""Downloads the French entries of French Wiktionary, as extracted by wiktextract (kaikki.org).
Writes /tmp/fr.jsonl and a short report of what it tried."""
import gzip, os, re, shutil, sys, urllib.request
from urllib.parse import quote, urljoin

OUT = '/tmp/fr.jsonl'
REPORT = 'scripts/dict/report'
os.makedirs(REPORT, exist_ok=True)
log = []

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'gaston-dictionnaire (personal project)'})
    return urllib.request.urlopen(req, timeout=120)

base = 'https://kaikki.org/frwiktionary/'
fr = quote('Français')
candidates = []
# 1. links found on the index pages
for page in [base + 'rawdata.html', base + fr + '/index.html', base + 'index.html']:
    try:
        html = get(page).read().decode('utf-8', 'replace')
        links = sorted(set(re.findall(r'href="([^"]+\.jsonl(?:\.gz)?)"', html)))
        log.append(f'{page}: {len(links)} jsonl links: {links[:20]}')
        for l in links:
            u = urljoin(page, l)
            if 'Fran' in u and 'dictionary' in u: candidates.insert(0, u)
            elif 'raw-wiktextract-data' in u: candidates.append(u)
    except Exception as e:
        log.append(f'{page}: {e}')
# 2. usual names
candidates += [base + fr + '/kaikki.org-dictionary-' + fr + '.jsonl.gz', base + fr + '/kaikki.org-dictionary-' + fr + '.jsonl',
               base + 'raw-wiktextract-data.jsonl.gz', base + 'raw-wiktextract-data.json.gz']

ok = None
for u in dict.fromkeys(candidates):
    try:
        r = get(u)
        tmp = '/tmp/download' + ('.gz' if u.endswith('.gz') else '')
        with open(tmp, 'wb') as f: shutil.copyfileobj(r, f, 1 << 20)
        size = os.path.getsize(tmp)
        log.append(f'OK {u} ({size >> 20} MB)')
        if tmp.endswith('.gz'):
            with gzip.open(tmp, 'rb') as g, open(OUT, 'wb') as f: shutil.copyfileobj(g, f, 1 << 20)
            os.remove(tmp)
        else:
            os.replace(tmp, OUT)
        ok = u
        break
    except Exception as e:
        log.append(f'failed {u}: {e}')

log.append(f'source: {ok}')
open(f'{REPORT}/fetch.txt', 'w').write('\n'.join(log) + '\n')
print('\n'.join(log))
if not ok: sys.exit(1)

# Second, optional source: Portuguese Wiktionary (Portuguese words with their French translations,
# and French words explained in Portuguese). Used to fill missing Portuguese translations.
pt_base = 'https://kaikki.org/ptwiktionary/'
pt_candidates = []
for page in [pt_base + 'rawdata.html', pt_base + 'index.html']:
    try:
        html = get(page).read().decode('utf-8', 'replace')
        links = sorted(set(re.findall(r'href="([^"]+\.jsonl(?:\.gz)?)"', html)))
        log.append(f'{page}: {len(links)} jsonl links: {links[:20]}')
        pt_candidates += [urljoin(page, l) for l in links if 'raw-wiktextract-data' in l]
    except Exception as e:
        log.append(f'{page}: {e}')
pt_candidates += [pt_base + 'raw-wiktextract-data.jsonl.gz', pt_base + 'raw-wiktextract-data.jsonl']
for u in dict.fromkeys(pt_candidates):
    try:
        r = get(u)
        tmp = '/tmp/pt-download' + ('.gz' if u.endswith('.gz') else '')
        with open(tmp, 'wb') as f: shutil.copyfileobj(r, f, 1 << 20)
        if tmp.endswith('.gz'):
            with gzip.open(tmp, 'rb') as g, open('/tmp/pt.jsonl', 'wb') as f: shutil.copyfileobj(g, f, 1 << 20)
            os.remove(tmp)
        else:
            os.replace(tmp, '/tmp/pt.jsonl')
        log.append(f'OK portuguese {u} ({os.path.getsize("/tmp/pt.jsonl") >> 20} MB)')
        break
    except Exception as e:
        log.append(f'failed {u}: {e}')
open(f'{REPORT}/fetch.txt', 'w').write('\n'.join(log) + '\n')
