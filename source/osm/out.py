import json, pickle, re, math, collections, os
import numpy as np
from matplotlib.path import Path
O = '/home/claude/osm/'; OUT = '/home/claude/pkg/bharat-hie-portal/data/osm/'
os.makedirs(OUT, exist_ok=True)
rows = json.load(open(O + 'rows.json'))
dist = pickle.load(open(O + 'dist.pkl', 'rb'))
SLUG = lambda s: re.sub(r'[^a-z]+', '-', s.lower()).strip('-')

# Maharashtra registry
s = open('/home/claude/pkg/bharat-hie-portal/data/mh_dir.js').read()
MH = json.loads(s[s.find('{'):s.rstrip().rstrip(';').rfind('}') + 1])
REGD = MH['districts']
def regname(n):
    n0 = n.lower().replace(' district', '').strip()
    for i, d in enumerate(REGD):
        if n0 in d.lower() or d.lower().split(' (')[0] in n0: return i
    alias = {'ahmednagar': 'Ahilyanagar', 'aurangabad': 'Chhatrapati', 'osmanabad': 'Dharashiv', 'mumbai city': 'Mumbai', 'mumbai suburban': 'Mumbai Suburban'}
    for a, b in alias.items():
        if a in n0:
            for i, d in enumerate(REGD):
                if d.startswith(b): return i
    return -1

GEN = set('hospital hospitals clinic clinics dr doctor doctors medical medicals centre center care health multispeciality multi speciality specialty super nursing home pvt ltd private limited the and of road shree shri sri pharmacy chemist chemists druggist store stores general diagnostic diagnostics lab laboratory dental physiotherapy ayurvedic ayurved maternity child eye skin trust charitable'.split())
def toks(n): return {w for w in re.findall(r'[a-z]+', n.lower()) if len(w) > 3 and w not in GEN}
def km(a, b, c, d):
    r = math.pi / 180; x = math.sin((c - a) * r / 2) ** 2 + math.cos(a * r) * math.cos(c * r) * math.sin((d - b) * r / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))

for st in sorted({r['st'] for r in rows}):
    R = [r for r in rows if r['st'] == st]
    D = dist.get(st, [])
    pts = np.array([[r['lo'], r['la']] for r in R])
    di = np.full(len(R), -1)
    names = [n for n, _ in D]
    for k, (n, verts) in enumerate(D):
        for v in verts:
            p = Path(v); e = p.get_extents()
            bb = (pts[:, 0] >= e.x0) & (pts[:, 0] <= e.x1) & (pts[:, 1] >= e.y0) & (pts[:, 1] <= e.y1) & (di < 0)
            if bb.any(): di[np.where(bb)[0][p.contains_points(pts[bb])]] = k
    out = {'state': st, 'src': 'OpenStreetMap contributors (ODbL), Geofabrik extract of 7 Dec 2026', 'districts': names, 'fac': []}
    if st == 'Maharashtra':
        # map OSM districts onto the registry's 36 names, match OSM places to registry places
        out['districts'] = REGD
        dmap = [regname(n) for n in names]
        grid = collections.defaultdict(list)
        for i, f in enumerate(MH['fac']):
            if f[6] is not None: grid[(round(f[6] * 200), round(f[7] * 200))].append(i)
        phones = {}; matched = 0; kept = []
        for r, d in zip(R, di):
            gk = (round(r['la'] * 200), round(r['lo'] * 200)); tk = toks(r['name']); best = None
            if tk:
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        for i in grid.get((gk[0] + dx, gk[1] + dy), []):
                            f = MH['fac'][i]
                            if tk & toks(f[0]) and km(r['la'], r['lo'], f[6], f[7]) < 0.4: best = i; break
            if best is not None:
                matched += 1
                if r['ph'] and best not in phones: phones[best] = r['ph']
                continue
            kept.append((r, dmap[d] if d >= 0 else -1))
        out['phones'] = phones
        out['fac'] = [[r['name'], r['t'], d, r['city'], r['ad'], r['pin'], r['la'], r['lo'], r['own'], r['tf'], r['ph'], r['sp'], r['id']] for r, d in kept]
        print('MH matched', matched, 'registry phones', len(phones), 'new', len(kept), 'new with phone', sum(1 for r, _ in kept if r['ph']))
    else:
        out['fac'] = [[r['name'], r['t'], int(d), r['city'], r['ad'], r['pin'], r['la'], r['lo'], r['own'], r['tf'], r['ph'], r['sp'], r['id']] for r, d in zip(R, di)]
    js = 'window.OSM_DIR=window.OSM_DIR||{};window.OSM_DIR[' + json.dumps(st) + ']=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';'
    open(OUT + SLUG(st) + '.js', 'w').write(js)
    print(st, len(out['fac']), sum(1 for f in out['fac'] if f[10]), 'no-district', sum(1 for f in out['fac'] if f[2] < 0), round(len(js) / 1e6, 2), 'MB')
