import glob, json, re, math, collections, sys
import numpy as np
from matplotlib.path import Path

O = '/home/claude/osm/'
def tags(s):
    d = {}
    for x in s.split('\x1e'):
        if '\x1f' in x:
            k, v = x.split('\x1f', 1); d[k] = v
    return d

# ---------- coordinates ----------
C = {}
for f in glob.glob(O + 'N_*.tsv'):
    for l in open(f, encoding='utf-8', errors='replace'):
        if l[0] == 'C':
            _, i, la, lo = l.rstrip('\n').split('\t'); C[int(i)] = (float(la), float(lo))
print('coords', len(C))

# ---------- boundaries ----------
WAYS = {}
POIW = {}
for f in glob.glob(O + 'W_*.tsv'):
    for l in open(f, encoding='utf-8', errors='replace'):
        p = l.rstrip('\n').split('\t')
        refs = [int(r) for r in p[3].split(',') if r]
        if p[0] == 'B': WAYS[int(p[1])] = refs
        else: POIW[int(p[1])] = (tags(p[2]), refs)
REL = {}
for f in glob.glob(O + 'R_*.tsv'):
    for l in open(f, encoding='utf-8', errors='replace'):
        p = l.rstrip('\n').split('\t')
        REL[int(p[1])] = (tags(p[2]), [(m[0], int(m[1:])) for m in p[3].split(',') if m])

def rings(members):
    segs = [WAYS[w] for r, w in members if r == 'o' and w in WAYS and len(WAYS[w]) > 1]
    segs = [s[:] for s in segs]
    out = []
    while segs:
        ring = segs.pop()
        changed = True
        while ring[0] != ring[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == ring[-1]: ring += s[1:]
                elif s[-1] == ring[-1]: ring += s[::-1][1:]
                elif s[-1] == ring[0]: ring = s[:-1] + ring
                elif s[0] == ring[0]: ring = s[::-1][:-1] + ring
                else: continue
                segs.pop(i); changed = True; break
        pts = [C[n][::-1] for n in ring if n in C]  # (lon, lat)
        if len(pts) > 3: out.append(np.array(pts))
    return out

INDIA = {'Himachal Pradesh','Delhi','Uttar Pradesh','Haryana','Rajasthan','Gujarat','Madhya Pradesh','Maharashtra','Bihar','Jharkhand','Chhattisgarh','Odisha','Andhra Pradesh','Telangana','Uttarakhand','Sikkim','West Bengal','Assam','Tripura','Arunachal Pradesh','Meghalaya','Manipur','Nagaland','Mizoram','Punjab','Chandigarh','Jammu and Kashmir','Ladakh','Dadra and Nagar Haveli and Daman and Diu','Karnataka','Goa','Kerala','Tamil Nadu','Puducherry','Lakshadweep','Andaman and Nicobar Islands'}
STATES = {}; DIST = []
for rid, (tg, mem) in REL.items():
    nm = tg.get('name:en') or tg.get('name')
    rs = rings(mem)
    if not rs: continue
    if tg.get('admin_level') == '4' and nm in INDIA and (nm != 'Punjab' or tg.get('ISO3166-2', 'IN-PB').startswith('IN')):
        if nm == 'Punjab' and not tg.get('ISO3166-2', '').startswith('IN'):
            continue
        STATES[nm] = [Path(r) for r in rs]
    elif tg.get('admin_level') == '5':
        DIST.append((nm, [Path(r) for r in rs], np.vstack(rs).mean(0)))
print('states', sorted(STATES), len(DIST))

def inside(paths, pts):
    m = np.zeros(len(pts), bool)
    for pa in paths:
        ext = pa.get_extents()
        bb = (pts[:, 0] >= ext.x0) & (pts[:, 0] <= ext.x1) & (pts[:, 1] >= ext.y0) & (pts[:, 1] <= ext.y1) & ~m
        if bb.any(): m[np.where(bb)[0][pa.contains_points(pts[bb])]] = True
    return m

# ---------- POIs ----------
POI = {}
for f in glob.glob(O + 'N_*.tsv'):
    for l in open(f, encoding='utf-8', errors='replace'):
        if l[0] != 'N': continue
        _, i, la, lo, tg = l.rstrip('\n').split('\t', 4)
        POI['n' + i] = (tags(tg), float(la), float(lo))
for i, (tg, refs) in POIW.items():
    pts = [C[r] for r in refs if r in C]
    if pts: POI['w%d' % i] = (tg, sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
print('pois', len(POI))

def cat(t):
    a, h, s = t.get('amenity', ''), t.get('healthcare', ''), t.get('shop', '')
    sp = (t.get('healthcare:speciality', '') + ' ' + t.get('name', '')).lower()
    if a == 'pharmacy' or s == 'chemist' or h == 'pharmacy': return 'pharm'
    if a == 'dentist' or h == 'dentist': return 'dental'
    if a == 'blood_bank' or h in ('blood_bank', 'blood_donation'): return 'blood'
    if h in ('laboratory', 'sample_collection') or 'patholog' in sp or ' lab' in ' ' + sp: return 'lab'
    if 'dialysis' in sp or h == 'dialysis': return 'dial'
    if 'scan' in sp or 'imaging' in sp or 'x-ray' in sp or 'radiolog' in sp or h == 'radiology': return 'img'
    if h == 'physiotherapist' or 'physio' in sp: return 'physio'
    if h == 'alternative' or re.search(r'ayurved|homoeo|homeo|unani|siddha|naturopath|yoga', sp): return 'ayush'
    if a == 'hospital' or h == 'hospital' or a == 'nursing_home' or h == 'nursing_home': return 'hosp'
    if a in ('clinic', 'doctors', 'health_post') or h in ('clinic', 'doctor', 'centre', 'health_post', 'counselling', 'psychotherapist', 'optometrist', 'audiologist', 'speech_therapist'): return 'clinic'
    if s in ('optician', 'hearing_aids', 'medical_supply'): return 'clinic' if s != 'medical_supply' else 'pharm'
    return 'clinic' if h else None

TK = ['phc','sc','hwc','chc','hosp','mc','clinic','dental','lab','img','dial','pharm','ayush','physio','blood','cath']
def phone(t):
    v = t.get('phone') or t.get('contact:phone') or t.get('mobile') or t.get('contact:mobile') or ''
    parts = [x.strip() for x in re.split(r'[;,/]', v) if re.sub(r'\D', '', x)]
    return ' / '.join(parts[:2])
def addr(t):
    if t.get('addr:full'): return t['addr:full']
    return ', '.join(x for x in [t.get('addr:housenumber'), t.get('addr:street'), t.get('addr:suburb'), t.get('addr:city') or t.get('addr:district')] if x)
def own(t):
    o = (t.get('operator:type') or '').lower()
    if o in ('government', 'public', 'governmental'): return 0
    if o in ('private', 'business', 'commercial'): return 1
    if re.search(r'\b(government|govt|municipal|zilla|district hospital|civil hospital|esic|railway|primary health|community health|urban health)\b', (t.get('name','') + ' ' + t.get('operator','')).lower()): return 0
    return 3

rows = []
for k, (t, la, lo) in POI.items():
    nm = (t.get('name:en') or t.get('name') or '').strip()
    c = cat(t)
    if not nm or not c: continue
    rows.append(dict(id=k, name=nm, t=TK.index(c), la=round(la, 5), lo=round(lo, 5), ph=phone(t), ad=addr(t), pin=t.get('addr:postcode', ''), own=own(t),
                     tf=1 if (t.get('opening_hours') == '24/7' or t.get('emergency') == 'yes') else 0, sp=t.get('healthcare:speciality', ''), city=t.get('addr:city', '')))
print('named rows', len(rows))
pts = np.array([[r['lo'], r['la']] for r in rows])
st = np.array([None] * len(rows), object)
for nm, paths in STATES.items():
    m = inside(paths, pts) & (st == None)
    st[m] = nm
for r, s in zip(rows, st): r['st'] = s
rows = [r for r in rows if r['st']]
print('in India states', len(rows), collections.Counter(r['st'] for r in rows).most_common(40))
json.dump(rows, open(O + 'rows.json', 'w'))
# districts per state
dd = {}
for nm, paths, c in DIST:
    for s, sp in STATES.items():
        if inside(sp, np.array([c]))[0]: dd.setdefault(s, []).append((nm, paths)); break
import pickle
pickle.dump({s: [(n, [p.vertices for p in ps]) for n, ps in v] for s, v in dd.items()}, open(O + 'dist.pkl', 'wb'))
print({s: len(v) for s, v in dd.items()})
